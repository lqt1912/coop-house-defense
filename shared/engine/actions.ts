import { VOTE_CARD_MAP } from '../data/chapters';
import { findFusionRecipe, WEAPON_MAP } from '../data/weapons';
import {
  BOARD_TOTAL_SLOTS,
  DEFAULT_INITIAL_WEAPONS,
  GIFTED_TEMP_BUFF_MS,
  MOVE_BYPASS_GOLD,
  MOVE_COOLDOWN_MS,
  REINFORCEMENT_COOLDOWN_MS,
  REROLL_VOTE_COST_GOLD,
} from '../protocol';
import type {
  BoardCell,
  ElementType,
  FusionRecipeDef,
  MatchAction,
  MatchState,
  OccupiedCell,
  PlayerSaveData,
  ReactionDef,
  WeaponId,
} from '../protocol';
import {
  calculateSellRefund,
  getVoteModifiers,
  STAR_ATK_MULT,
} from './economy';
import { mulberry32 } from './rng';
import {
  applyElementalHit,
  cleanupDefeatedEnemies,
  cloneMatchState,
} from './step';
import { pickVoteOptions, spawnWaveEnemies } from './waves';

export interface ActionResult {
  state: MatchState;
  ok: boolean;
  error?: string;
  reactionTriggered?: ReactionDef;
  fusionCreated?: FusionRecipeDef;
}

function getActiveDeck(save: PlayerSaveData): WeaponId[] {
  const deck = save.decks[save.activeDeckIndex];
  if (deck && deck.length > 0) {
    return deck.filter((id) => Boolean(WEAPON_MAP[id]));
  }
  return DEFAULT_INITIAL_WEAPONS;
}

function applyMergedGiftedFlags(
  target: OccupiedCell,
  source: OccupiedCell,
  fromReinforcement: boolean,
  currentMs: number
): Partial<OccupiedCell> {
  const hasGifted = Boolean(source.gifted || target.gifted || fromReinforcement);
  const hasPerm = Boolean(source.giftedPermBuff || target.giftedPermBuff || fromReinforcement);
  if (!hasGifted && !hasPerm) return {};

  const maxUntil = Math.max(
    source.giftedBuffUntilMs ?? 0,
    target.giftedBuffUntilMs ?? 0,
    fromReinforcement ? currentMs + GIFTED_TEMP_BUFF_MS : 0
  );

  return {
    gifted: hasGifted,
    giftedPermBuff: hasPerm,
    giftedBuffUntilMs: maxUntil > 0 ? maxUntil : undefined,
  };
}

/** Applies a player or co-op match action deterministically, returning the next MatchState. */
export function applyMatchAction(
  state: MatchState,
  action: MatchAction,
  save: PlayerSaveData,
  nowMs?: number
): ActionResult {
  if (state.isGameOver || state.isVictory) {
    return { state, ok: false, error: 'Trận đấu đã kết thúc!' };
  }

  const currentMs = nowMs ?? state.elapsedMs;

  switch (action.type) {
    case 'SUMMON': {
      const emptyIndex = state.board.findIndex((cell) => cell === null);
      if (emptyIndex < 0) {
        return { state, ok: false, error: 'Bàn cờ đã đầy, hãy ghép hoặc dọn ô bừa bộn!' };
      }

      const voteMods = getVoteModifiers(state.activeVoteCards);
      const effectiveCost = Math.max(15, state.summonCost - voteMods.summonDiscountGold);
      if (state.gold < effectiveCost) {
        return { state, ok: false, error: 'Không đủ Vàng để triệu hồi!' };
      }

      const deck = getActiveDeck(save);
      const preferred =
        action.preferredWeaponId && WEAPON_MAP[action.preferredWeaponId]
          ? action.preferredWeaponId
          : undefined;
      const towerCount = state.board.filter((c) => c?.kind === 'TOWER').length;
      const rng = mulberry32(
        state.matchSeed ^
          ((towerCount + 1) * 977) ^
          (state.summonCost * 131) ^
          Math.floor(currentMs)
      );
      const pickedId = preferred ?? deck[Math.floor(rng() * deck.length)] ?? 'duck';
      const starRoll = rng();
      const summonedStars: 1 | 2 =
        voteMods.doubleStarChance > 0 && starRoll < voteMods.doubleStarChance ? 2 : 1;
      const metaLevel = save.weapons[pickedId]?.level ?? 1;

      const next = cloneMatchState(state);
      next.gold -= effectiveCost;
      next.summonCost += 10;
      next.board[emptyIndex] = {
        kind: 'TOWER',
        towerId: pickedId,
        stars: summonedStars,
        level: metaLevel,
        targetPriority: 'FIRST',
      };
      next.lastEvent = `Triệu hồi ${WEAPON_MAP[pickedId].name} ${summonedStars} sao`;
      return { state: next, ok: true };
    }

    case 'MERGE': {
      const { toIndex, fromIndex, fromReinforcementSlot } = action;
      if (toIndex < 0 || toIndex >= BOARD_TOTAL_SLOTS) {
        return { state, ok: false, error: 'Ô đích không hợp lệ!' };
      }
      const rawTarget = state.board[toIndex];
      const fromReinforcement = fromReinforcementSlot !== undefined;

      if (fromReinforcement && rawTarget === null) {
        const slot = state.reinforcements[fromReinforcementSlot];
        const sourceUnit = slot ? slot.tower : null;
        if (!sourceUnit) {
          return { state, ok: false, error: 'Không tìm thấy trụ nguồn để ghép!' };
        }
        const next = cloneMatchState(state);
        const giftedFlags = applyMergedGiftedFlags(sourceUnit, sourceUnit, true, currentMs);
        next.board[toIndex] = {
          ...sourceUnit,
          kind: 'TOWER',
          ...giftedFlags,
        };
        next.reinforcements[fromReinforcementSlot] = {
          slotIndex: fromReinforcementSlot,
          tower: null,
        };
        next.lastEvent = 'Đã đặt Trụ Tiếp Viện xuống bàn (+20% Hưng Phấn)!';
        return { state: next, ok: true };
      }

      const targetCell = rawTarget;
      if (!targetCell || targetCell.kind !== 'TOWER') {
        return { state, ok: false, error: 'Ô đích phải là một trụ hợp lệ!' };
      }

      let sourceCell: OccupiedCell | null = null;

      if (fromReinforcement) {
        const slot = state.reinforcements[fromReinforcementSlot];
        sourceCell = slot ? slot.tower : null;
      } else {
        if (fromIndex === toIndex || fromIndex < 0 || fromIndex >= BOARD_TOTAL_SLOTS) {
          return { state, ok: false, error: 'Ô nguồn ghép không hợp lệ!' };
        }
        const cell = state.board[fromIndex];
        sourceCell = cell && cell.kind === 'TOWER' ? cell : null;
      }

      if (!sourceCell) {
        return { state, ok: false, error: 'Không tìm thấy trụ nguồn để ghép!' };
      }

      if (
        sourceCell.towerId === targetCell.towerId &&
        sourceCell.stars === targetCell.stars &&
        targetCell.stars < 3
      ) {
        const next = cloneMatchState(state);
        const nextStars = (targetCell.stars + 1) as 2 | 3;
        const giftedFlags = applyMergedGiftedFlags(
          targetCell,
          sourceCell,
          fromReinforcement,
          currentMs
        );
        next.board[toIndex] = {
          kind: 'TOWER',
          towerId: targetCell.towerId,
          stars: nextStars,
          level: Math.max(sourceCell.level, targetCell.level),
          targetPriority: targetCell.targetPriority,
          ...giftedFlags,
        };
        if (fromReinforcement && fromReinforcementSlot !== undefined) {
          next.reinforcements[fromReinforcementSlot] = {
            slotIndex: fromReinforcementSlot,
            tower: null,
          };
        } else {
          next.board[fromIndex] = null;
        }
        next.lastEvent = `Ghép thành công lên ${nextStars} sao!`;
        return { state: next, ok: true };
      }

      if (
        sourceCell.stars === 3 &&
        targetCell.stars === 3 &&
        sourceCell.towerId !== targetCell.towerId
      ) {
        const recipe = findFusionRecipe(
          sourceCell.towerId as WeaponId,
          targetCell.towerId as WeaponId
        );
        if (!recipe) {
          return {
            state,
            ok: false,
            error: 'Hai trụ 3 sao này chưa khớp công thức 4 sao!',
          };
        }
        const next = cloneMatchState(state);
        const giftedFlags = applyMergedGiftedFlags(
          targetCell,
          sourceCell,
          fromReinforcement,
          currentMs
        );
        next.board[toIndex] = {
          kind: 'TOWER',
          towerId: recipe.id,
          stars: 4,
          level: Math.max(sourceCell.level, targetCell.level),
          targetPriority: targetCell.targetPriority,
          ...giftedFlags,
        };
        if (fromReinforcement && fromReinforcementSlot !== undefined) {
          next.reinforcements[fromReinforcementSlot] = {
            slotIndex: fromReinforcementSlot,
            tower: null,
          };
        } else {
          next.board[fromIndex] = null;
        }
        next.lastEvent = `Đột biến 4 sao: ${recipe.name}!`;
        return { state: next, ok: true, fusionCreated: recipe };
      }

      return {
        state,
        ok: false,
        error: 'Chỉ ghép được 2 trụ cùng loại cùng sao hoặc công thức 4 sao!',
      };
    }

    case 'MOVE': {
      const { fromIndex, toIndex, payGoldOverride } = action;
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        fromIndex >= BOARD_TOTAL_SLOTS ||
        toIndex < 0 ||
        toIndex >= BOARD_TOTAL_SLOTS
      ) {
        return { state, ok: false, error: 'Vị trí dời trụ không hợp lệ!' };
      }
      const fromCell = state.board[fromIndex];
      const toCell = state.board[toIndex];
      if (!fromCell || fromCell.kind !== 'TOWER') {
        return { state, ok: false, error: 'Ô nguồn không có trụ để dời!' };
      }
      if (toCell && toCell.kind === 'CLUTTER') {
        return { state, ok: false, error: 'Cần dọn ô bừa bộn trước khi đặt trụ!' };
      }

      const onCooldown = currentMs < state.moveCooldownUntilMs;
      if (onCooldown) {
        if (!payGoldOverride) {
          return { state, ok: false, error: 'Dời trụ đang hồi chiêu 10 giây!' };
        }
        if (state.gold < MOVE_BYPASS_GOLD) {
          return { state, ok: false, error: 'Không đủ 15 Vàng để dời trụ ngay!' };
        }
      }

      const next = cloneMatchState(state);
      if (onCooldown) {
        next.gold -= MOVE_BYPASS_GOLD;
      } else {
        next.moveCooldownUntilMs = currentMs + MOVE_COOLDOWN_MS;
      }

      const movedFrom: OccupiedCell = { ...fromCell, lastMovedAtMs: currentMs };
      const movedTo: BoardCell =
        toCell && toCell.kind === 'TOWER'
          ? { ...toCell, lastMovedAtMs: currentMs }
          : null;

      next.board[toIndex] = movedFrom;
      next.board[fromIndex] = movedTo;
      next.lastEvent = onCooldown ? 'Dời trụ tức thì (-15 Vàng)' : 'Đã đổi vị trí trụ';
      return { state: next, ok: true };
    }

    case 'SELL_TOWER': {
      const { index } = action;
      if (index < 0 || index >= BOARD_TOTAL_SLOTS) {
        return { state, ok: false, error: 'Vị trí ô bán trụ không hợp lệ!' };
      }
      const cell = state.board[index];
      if (!cell || cell.kind !== 'TOWER') {
        return { state, ok: false, error: 'Ô được chọn không có trụ để bán!' };
      }
      const refund = calculateSellRefund(state.summonCost, cell.stars);
      const next = cloneMatchState(state);
      next.gold += refund;
      next.board[index] = null;
      next.lastEvent = `Đã bán trụ thu hồi +${refund} Vàng`;
      return { state: next, ok: true };
    }

    case 'CLEAN_CLUTTER': {
      const { index } = action;
      if (index < 0 || index >= BOARD_TOTAL_SLOTS) {
        return { state, ok: false, error: 'Vị trí ô không hợp lệ!' };
      }
      const cell = state.board[index];
      if (!cell || cell.kind !== 'CLUTTER') {
        return { state, ok: false, error: 'Ô này không có rác bừa bộn!' };
      }
      if (state.gold < cell.cleanCostGold) {
        return { state, ok: false, error: 'Không đủ Vàng để dọn ô bừa bộn!' };
      }
      const next = cloneMatchState(state);
      next.gold -= cell.cleanCostGold;
      next.board[index] = null;
      next.lastEvent = `Đã dọn ${cell.propName} (-${cell.cleanCostGold}g)`;
      return { state: next, ok: true };
    }

    case 'CALL_WAVE_EARLY': {
      if (state.wave >= state.maxWaves) {
        return { state, ok: false, error: 'Đã đến đợt quái cuối cùng!' };
      }
      const next = cloneMatchState(state);
      next.gold += 15;
      next.wave += 1;
      const incoming = spawnWaveEnemies(next);
      next.enemies.push(...incoming);
      next.lastEvent = `Gọi sớm Đợt ${next.wave} (+15 Vàng)!`;
      return { state: next, ok: true };
    }

    case 'SEND_TOWER': {
      const { fromIndex } = action;
      if (fromIndex < 0 || fromIndex >= BOARD_TOTAL_SLOTS) {
        return { state, ok: false, error: 'Vị trí trụ gửi đi không hợp lệ!' };
      }
      const cell = state.board[fromIndex];
      if (!cell || cell.kind !== 'TOWER') {
        return { state, ok: false, error: 'Ô được chọn không có trụ!' };
      }
      if (currentMs < state.reinforcementCooldownUntilMs) {
        return { state, ok: false, error: 'Bắn trụ tiếp viện đang hồi chiêu 25 giây!' };
      }
      const next = cloneMatchState(state);
      next.board[fromIndex] = null;
      next.reinforcementCooldownUntilMs = currentMs + REINFORCEMENT_COOLDOWN_MS;
      next.lastEvent = 'Đã bắn trụ sang Ô Tiếp Viện đồng đội!';
      return { state: next, ok: true };
    }

    case 'RECEIVE_REINFORCEMENT': {
      let targetSlot: 0 | 1 | undefined;
      if (action.slotIndex !== undefined) {
        if (state.reinforcements[action.slotIndex].tower === null) {
          targetSlot = action.slotIndex;
        }
      } else {
        if (state.reinforcements[0].tower === null) {
          targetSlot = 0;
        } else if (state.reinforcements[1].tower === null) {
          targetSlot = 1;
        }
      }

      if (targetSlot === undefined) {
        return { state, ok: false, error: 'Cả 2 Ô Tiếp Viện đều đã đầy!' };
      }

      const next = cloneMatchState(state);
      next.reinforcements[targetSlot] = {
        slotIndex: targetSlot,
        tower: {
          ...action.tower,
          kind: 'TOWER',
          gifted: true,
          giftedPermBuff: true,
          giftedBuffUntilMs: currentMs + GIFTED_TEMP_BUFF_MS,
        },
        senderName: action.senderName,
        receivedAtMs: currentMs,
      };
      next.lastEvent = `Nhận trụ tiếp viện từ ${action.senderName} (+20% Hưng Phấn 20s)!`;
      return { state: next, ok: true };
    }

    case 'PARTNER_SHOOT': {
      const activeEnemies = state.enemies.filter((e) => e.hp > 0 && e.pathProgress >= 0);
      if (activeEnemies.length === 0) {
        return { state, ok: false, error: 'Chưa có quái trên đường để đồng đội bắn!' };
      }

      const topLane = activeEnemies.filter((e) => e.y < 0.4);
      const pool = topLane.length > 0 ? topLane : activeEnemies;
      pool.sort((a, b) => b.pathProgress - a.pathProgress);

      const next = cloneMatchState(state);
      const target = next.enemies.find((e) => e.id === pool[0].id);
      if (!target) {
        return { state, ok: false, error: 'Không tìm thấy mục tiêu cho đồng đội!' };
      }

      const weaponId =
        action.towerId && WEAPON_MAP[action.towerId] ? action.towerId : 'duck';
      const wDef = WEAPON_MAP[weaponId];
      const element: ElementType = action.element ?? wDef.element;
      const rawDamage =
        action.damage ??
        (action.stars ? Math.round(wDef.baseAtk * STAR_ATK_MULT[action.stars]) : 24);
      const armorFactor = Math.max(0.25, 1 - Math.max(0, target.armor) / 100);
      const debtMult = target.bossDebtMarked ? 1.18 : 1;
      const finalDmg = rawDamage * armorFactor * debtMult;

      target.hp -= finalDmg;
      next.totalDamageDealt += finalDmg;

      const voteMods = getVoteModifiers(next.activeVoteCards);
      const triggeredList: ReactionDef[] = [];
      const reactionDmg = applyElementalHit(
        target,
        element,
        finalDmg,
        next.enemies,
        currentMs,
        triggeredList,
        undefined,
        voteMods.reactionDmgMult
      );
      next.totalDamageDealt += reactionDmg;

      let reactionTriggered: ReactionDef | undefined;
      if (triggeredList.length > 0) {
        next.reactionsTriggered += triggeredList.length;
        reactionTriggered = triggeredList[0];
      }
      cleanupDefeatedEnemies(next);
      return { state: next, ok: true, reactionTriggered };
    }

    case 'SEND_GOLD': {
      if (action.amount <= 0 || state.gold < action.amount) {
        return { state, ok: false, error: 'Không đủ Vàng để gửi đồng đội!' };
      }
      const next = cloneMatchState(state);
      next.gold -= action.amount;
      next.lastEvent = `Đã gửi ${action.amount} Vàng cho đồng đội`;
      return { state: next, ok: true };
    }

    case 'FUND_CANNON': {
      if (action.amount <= 0 || state.gold < action.amount) {
        return { state, ok: false, error: 'Không đủ Vàng để góp đạn Đại Bác!' };
      }
      const next = cloneMatchState(state);
      next.gold -= action.amount;
      next.cannonContribution += action.amount;

      let reactionTriggered: ReactionDef | undefined;
      if (next.cannonContribution >= 50) {
        next.cannonContribution -= 50;
        const voteMods = getVoteModifiers(next.activeVoteCards);
        const cannonDmg = 220 + next.wave * 35;
        const triggeredList: ReactionDef[] = [];
        for (const enemy of next.enemies) {
          if (enemy.pathProgress < 0 || enemy.hp <= 0) continue;
          enemy.hp -= cannonDmg;
          next.totalDamageDealt += cannonDmg;
          const bonus = applyElementalHit(
            enemy,
            'HEAT',
            cannonDmg,
            next.enemies,
            currentMs,
            triggeredList,
            undefined,
            voteMods.reactionDmgMult
          );
          next.totalDamageDealt += bonus;
        }
        if (triggeredList.length > 0) {
          next.reactionsTriggered += triggeredList.length;
          reactionTriggered = triggeredList[0];
        }
        cleanupDefeatedEnemies(next);
        next.lastEvent = 'Đại Bác Chung khai hỏa!';
      } else {
        next.lastEvent = `Đã góp ${action.amount}g vào Đại Bác Chung`;
      }

      return { state: next, ok: true, reactionTriggered };
    }

    case 'BONK': {
      const next = cloneMatchState(state);
      next.sharedUltimateGauge = Math.min(100, next.sharedUltimateGauge + 15);
      next.lastEvent = `${action.senderName ?? 'Đồng đội'} Nhắc Nhẹ! (+15% nhịp đánh)`;
      return { state: next, ok: true };
    }

    case 'VOTE_CARD': {
      const card = VOTE_CARD_MAP[action.cardId];
      if (!card) {
        return { state, ok: false, error: 'Thẻ nâng cấp không tồn tại!' };
      }
      const next = cloneMatchState(state);
      next.activeVoteCards.push(card.id);
      if (card.goldBonus) {
        next.gold = Math.max(0, next.gold + card.goldBonus);
      }
      next.pendingVoteOptions = undefined;
      next.voteRerolled = false;
      next.lastEvent = `Đã chọn thẻ: ${card.title}`;
      return { state: next, ok: true };
    }

    case 'REROLL_VOTE': {
      if (!state.pendingVoteOptions || state.pendingVoteOptions.length === 0) {
        return { state, ok: false, error: 'Hiện không có thẻ để đổi!' };
      }
      if (state.voteRerolled) {
        return { state, ok: false, error: 'Mỗi lượt chọn thẻ chỉ được đổi 1 lần!' };
      }
      if (state.gold < REROLL_VOTE_COST_GOLD) {
        return { state, ok: false, error: `Không đủ ${REROLL_VOTE_COST_GOLD} Vàng để đổi thẻ!` };
      }
      const next = cloneMatchState(state);
      next.gold -= REROLL_VOTE_COST_GOLD;
      next.voteRerolled = true;
      next.pendingVoteOptions = pickVoteOptions(
        state,
        0x9e3779b9,
        new Set(state.pendingVoteOptions.map((c) => c.id))
      );
      next.lastEvent = 'Đã đổi 3 thẻ chiến thuật mới (-25 Vàng)!';
      return { state: next, ok: true };
    }

    case 'ULTIMATE': {
      if (state.sharedUltimateGauge < 100) {
        return { state, ok: false, error: 'Thanh Chiêu Cuối Chung chưa đầy 100%!' };
      }
      const next = cloneMatchState(state);
      next.sharedUltimateGauge = 0;
      const ultDmg = 360 + next.wave * 60;
      for (const enemy of next.enemies) {
        if (enemy.pathProgress < 0 || enemy.hp <= 0) continue;
        enemy.hp -= ultDmg;
        enemy.stunUntilMs = Math.max(enemy.stunUntilMs, currentMs + 1500);
        next.totalDamageDealt += ultDmg;
      }
      cleanupDefeatedEnemies(next, false);
      next.lastEvent = 'Siêu Chảo Chống Dính quét sạch toàn đường!';
      return { state: next, ok: true };
    }

    case 'SET_PRIORITY': {
      const { index, priority } = action;
      if (index < 0 || index >= BOARD_TOTAL_SLOTS) {
        return { state, ok: false, error: 'Ô chọn không hợp lệ!' };
      }
      const cell = state.board[index];
      if (!cell || cell.kind !== 'TOWER') {
        return { state, ok: false, error: 'Ô được chọn không có trụ!' };
      }
      const next = cloneMatchState(state);
      next.board[index] = { ...cell, targetPriority: priority };
      return { state: next, ok: true };
    }

    case 'AUTO_MERGE_TICK': {
      const firstByWeapon = new Map<string, number>();
      for (let i = 0; i < BOARD_TOTAL_SLOTS; i += 1) {
        const cell = state.board[i];
        if (!cell || cell.kind !== 'TOWER' || cell.stars !== 1) continue;
        const prevIndex = firstByWeapon.get(cell.towerId);
        if (prevIndex !== undefined) {
          const prevCell = state.board[prevIndex] as OccupiedCell;
          const next = cloneMatchState(state);
          const giftedFlags = applyMergedGiftedFlags(prevCell, cell, false, currentMs);
          next.board[prevIndex] = {
            kind: 'TOWER',
            towerId: prevCell.towerId,
            stars: 2,
            level: Math.max(prevCell.level, cell.level),
            targetPriority: prevCell.targetPriority,
            ...giftedFlags,
          };
          next.board[i] = null;
          next.lastEvent = 'Auto-Merge ghép 1 sao lên 2 sao!';
          return { state: next, ok: true };
        }
        firstByWeapon.set(cell.towerId, i);
      }
      return { state, ok: false, error: 'Không có cặp trụ 1 sao cùng loại để ghép!' };
    }

    case 'PING': {
      const next = cloneMatchState(state);
      next.lastEvent = `${action.senderName ?? 'Đồng đội'} đã đánh dấu bản đồ!`;
      return { state: next, ok: true };
    }
  }
}
