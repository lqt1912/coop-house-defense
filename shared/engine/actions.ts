import { WORLD_H } from '../constants';
import { VOTE_CARD_MAP } from '../data/chapters';
import { findFusionRecipe, WEAPON_MAP } from '../data/weapons';
import { getFusionText, getVoteCardText, getWeaponText, t } from '../i18n';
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
  errorKey?: string;
  errorParams?: Record<string, string | number>;
  reactionTriggered?: ReactionDef;
  fusionCreated?: FusionRecipeDef;
}

function failAction(
  state: MatchState,
  errorKey: string,
  errorParams?: Record<string, string | number>
): ActionResult {
  return {
    state,
    ok: false,
    errorKey,
    errorParams,
    error: t(`errors:${errorKey}`, errorParams),
  };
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
    return failAction(state, 'ACTION_UNAVAILABLE');
  }

  const currentMs = nowMs ?? state.elapsedMs;

  switch (action.type) {
    case 'SUMMON': {
      const emptyIndex = state.board.findIndex((cell) => cell === null);
      if (emptyIndex < 0) {
        return failAction(state, 'BOARD_FULL');
      }

      const voteMods = getVoteModifiers(state.activeVoteCards);
      const effectiveCost = Math.max(15, state.summonCost - voteMods.summonDiscountGold);
      if (state.gold < effectiveCost) {
        return failAction(state, 'NOT_ENOUGH_GOLD', { need: effectiveCost });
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
        cooldownRemainingMs: 0,
        windupRemainingMs: 0,
        shotsFiredCount: 0,
      };
      next.lastEvent = `${getWeaponText(pickedId).name} (${summonedStars}★)`;
      return { state: next, ok: true };
    }

    case 'MERGE': {
      const { toIndex, fromIndex, fromReinforcementSlot } = action;
      if (toIndex < 0 || toIndex >= BOARD_TOTAL_SLOTS) {
        return failAction(state, 'INVALID_CELL');
      }
      const rawTarget = state.board[toIndex];
      const fromReinforcement = fromReinforcementSlot !== undefined;

      if (fromReinforcement && rawTarget === null) {
        const slot = state.reinforcements[fromReinforcementSlot];
        const sourceUnit = slot ? slot.tower : null;
        if (!sourceUnit) {
          return failAction(state, 'REINFORCE_EMPTY');
        }
        const next = cloneMatchState(state);
        const giftedFlags = applyMergedGiftedFlags(sourceUnit, sourceUnit, true, currentMs);
        next.board[toIndex] = {
          ...sourceUnit,
          kind: 'TOWER',
          cooldownRemainingMs: 0,
          windupRemainingMs: 0,
          shotsFiredCount: 0,
          ...giftedFlags,
        };
        next.reinforcements[fromReinforcementSlot] = {
          slotIndex: fromReinforcementSlot,
          tower: null,
        };
        next.lastEvent = t('combat:sentTowerToast');
        return { state: next, ok: true };
      }

      const targetCell = rawTarget;
      if (!targetCell || targetCell.kind !== 'TOWER') {
        return failAction(state, 'INVALID_CELL');
      }

      let sourceCell: OccupiedCell | null = null;

      if (fromReinforcement) {
        const slot = state.reinforcements[fromReinforcementSlot];
        sourceCell = slot ? slot.tower : null;
      } else {
        if (fromIndex === toIndex || fromIndex < 0 || fromIndex >= BOARD_TOTAL_SLOTS) {
          return failAction(state, 'INVALID_CELL');
        }
        const cell = state.board[fromIndex];
        sourceCell = cell && cell.kind === 'TOWER' ? cell : null;
      }

      if (!sourceCell) {
        return failAction(state, 'INVALID_CELL');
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
          cooldownRemainingMs: 0,
          windupRemainingMs: 0,
          shotsFiredCount: 0,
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
        next.lastEvent = `${getWeaponText(targetCell.towerId).name} (${nextStars}★)`;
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
          return failAction(state, 'CANNOT_MERGE_PAIR');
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
          cooldownRemainingMs: 0,
          windupRemainingMs: 0,
          shotsFiredCount: 0,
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
        const fusionName = getFusionText(recipe.id).name;
        next.lastEvent = t('combat:fusionBanner', { name: fusionName });
        next.lastEventMsg = { key: 'combat:fusionBanner', params: { name: fusionName } };
        return { state: next, ok: true, fusionCreated: recipe };
      }

      return failAction(state, 'CANNOT_MERGE_PAIR');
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
        return failAction(state, 'INVALID_CELL');
      }
      const fromCell = state.board[fromIndex];
      const toCell = state.board[toIndex];
      if (!fromCell || fromCell.kind !== 'TOWER') {
        return failAction(state, 'INVALID_CELL');
      }
      if (toCell && toCell.kind === 'CLUTTER') {
        return failAction(state, 'INVALID_CELL');
      }

      const onCooldown = currentMs < state.moveCooldownUntilMs;
      if (onCooldown) {
        if (!payGoldOverride) {
          return failAction(state, 'MOVE_ON_COOLDOWN', { cost: MOVE_BYPASS_GOLD });
        }
        if (state.gold < MOVE_BYPASS_GOLD) {
          return failAction(state, 'NOT_ENOUGH_GOLD', { need: MOVE_BYPASS_GOLD });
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
      next.lastEvent = t('combat:moveReady');
      return { state: next, ok: true };
    }

    case 'SELL_TOWER': {
      const { index } = action;
      if (index < 0 || index >= BOARD_TOTAL_SLOTS) {
        return failAction(state, 'INVALID_CELL');
      }
      const cell = state.board[index];
      if (!cell || cell.kind !== 'TOWER') {
        return failAction(state, 'INVALID_CELL');
      }
      const refund = calculateSellRefund(state.summonCost, cell.stars);
      const next = cloneMatchState(state);
      next.gold += refund;
      next.board[index] = null;
      next.lastEvent = t('combat:soldTowerToast', { gold: refund });
      next.lastEventMsg = { key: 'combat:soldTowerToast', params: { gold: refund } };
      return { state: next, ok: true };
    }

    case 'CLEAN_CLUTTER': {
      const { index } = action;
      if (index < 0 || index >= BOARD_TOTAL_SLOTS) {
        return failAction(state, 'INVALID_CELL');
      }
      const cell = state.board[index];
      if (!cell || cell.kind !== 'CLUTTER') {
        return failAction(state, 'INVALID_CELL');
      }
      if (state.gold < cell.cleanCostGold) {
        return failAction(state, 'NOT_ENOUGH_GOLD', { need: cell.cleanCostGold });
      }
      const next = cloneMatchState(state);
      next.gold -= cell.cleanCostGold;
      next.board[index] = null;
      next.lastEvent = t('combat:cleanedToast');
      next.lastEventMsg = { key: 'combat:cleanedToast' };
      return { state: next, ok: true };
    }

    case 'CALL_WAVE_EARLY': {
      if (state.wave >= state.maxWaves) {
        return failAction(state, 'ACTION_UNAVAILABLE');
      }
      const next = cloneMatchState(state);
      next.gold += 15;
      next.wave += 1;
      const incoming = spawnWaveEnemies(next);
      next.enemies.push(...incoming);
      next.lastEvent = t('combat:calledEarlyToast', { wave: next.wave, gold: 15 });
      next.lastEventMsg = { key: 'combat:calledEarlyToast', params: { wave: next.wave, gold: 15 } };
      return { state: next, ok: true };
    }

    case 'SEND_TOWER': {
      const { fromIndex } = action;
      if (fromIndex < 0 || fromIndex >= BOARD_TOTAL_SLOTS) {
        return failAction(state, 'INVALID_CELL');
      }
      const cell = state.board[fromIndex];
      if (!cell || cell.kind !== 'TOWER') {
        return failAction(state, 'INVALID_CELL');
      }
      if (currentMs < state.reinforcementCooldownUntilMs) {
        return failAction(state, 'REINFORCE_COOLDOWN');
      }
      const next = cloneMatchState(state);
      next.board[fromIndex] = null;
      next.reinforcementCooldownUntilMs = currentMs + REINFORCEMENT_COOLDOWN_MS;
      next.lastEvent = t('combat:sentTowerToast');
      next.lastEventMsg = { key: 'combat:sentTowerToast' };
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
        return failAction(state, 'REINFORCE_SLOTS_FULL');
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
          cooldownRemainingMs: 0,
          windupRemainingMs: 0,
          shotsFiredCount: 0,
        },
        senderName: action.senderName,
        receivedAtMs: currentMs,
      };
      next.lastEvent = t('combat:sentTowerToast');
      return { state: next, ok: true };
    }

    case 'PARTNER_SHOOT': {
      const activeEnemies = state.enemies.filter((e) => e.hp > 0 && e.pathProgress >= 0);
      if (activeEnemies.length === 0) {
        return failAction(state, 'ACTION_UNAVAILABLE');
      }

      const topLane = activeEnemies.filter((e) => e.y < WORLD_H * 0.42);
      const pool = topLane.length > 0 ? topLane : activeEnemies;
      pool.sort((a, b) => b.pathProgress - a.pathProgress);

      const next = cloneMatchState(state);
      const target = next.enemies.find((e) => e.id === pool[0].id);
      if (!target) {
        return failAction(state, 'ACTION_UNAVAILABLE');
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
        return failAction(state, 'NOT_ENOUGH_GOLD', { need: Math.max(0, action.amount) });
      }
      const next = cloneMatchState(state);
      next.gold -= action.amount;
      next.lastEvent = `+${action.amount}g`;
      return { state: next, ok: true };
    }

    case 'FUND_CANNON': {
      if (action.amount <= 0 || state.gold < action.amount) {
        return failAction(state, 'NOT_ENOUGH_GOLD', { need: Math.max(0, action.amount) });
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
        next.lastEvent = t('combat:cannonLabel', { progress: 50 });
      } else {
        next.lastEvent = t('combat:cannonLabel', { progress: next.cannonContribution });
      }

      return { state: next, ok: true, reactionTriggered };
    }

    case 'BONK': {
      const next = cloneMatchState(state);
      next.sharedUltimateGauge = Math.min(100, next.sharedUltimateGauge + 15);
      next.lastEvent = `${action.senderName ?? t('combat:botName')} +15%`;
      return { state: next, ok: true };
    }

    case 'VOTE_CARD': {
      const card = VOTE_CARD_MAP[action.cardId];
      if (!card) {
        return failAction(state, 'NO_PENDING_VOTE');
      }
      const next = cloneMatchState(state);
      next.activeVoteCards.push(card.id);
      if (card.goldBonus) {
        next.gold = Math.max(0, next.gold + card.goldBonus);
      }
      if ((next.pendingLevelUps ?? 0) > 0) {
        next.pendingLevelUps = (next.pendingLevelUps ?? 1) - 1;
        next.pendingVoteOptions = pickVoteOptions(
          next,
          next.matchLevel * 131 + next.activeVoteCards.length * 37
        );
        next.voteRerolled = false;
      } else {
        next.pendingVoteOptions = undefined;
        next.voteRerolled = false;
      }
      next.lastEvent = getVoteCardText(card.id).title;
      return { state: next, ok: true };
    }

    case 'REROLL_VOTE': {
      if (!state.pendingVoteOptions || state.pendingVoteOptions.length === 0) {
        return failAction(state, 'NO_PENDING_VOTE');
      }
      if (state.voteRerolled) {
        return failAction(state, 'ALREADY_REROLLED');
      }
      if (state.gold < REROLL_VOTE_COST_GOLD) {
        return failAction(state, 'NOT_ENOUGH_GOLD', { need: REROLL_VOTE_COST_GOLD });
      }
      const next = cloneMatchState(state);
      next.gold -= REROLL_VOTE_COST_GOLD;
      next.voteRerolled = true;
      next.pendingVoteOptions = pickVoteOptions(
        state,
        0x9e3779b9 ^ ((state.matchLevel ?? 1) * 131),
        new Set(state.pendingVoteOptions.map((c) => c.id))
      );
      next.lastEvent = t('combat:rerolledToast');
      next.lastEventMsg = { key: 'combat:rerolledToast' };
      return { state: next, ok: true };
    }

    case 'ULTIMATE': {
      if (state.sharedUltimateGauge < 100) {
        return failAction(state, 'ULTIMATE_NOT_READY');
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
      next.lastEvent = t('combat:panReady');
      return { state: next, ok: true };
    }

    case 'SET_PRIORITY': {
      const { index, priority } = action;
      if (index < 0 || index >= BOARD_TOTAL_SLOTS) {
        return failAction(state, 'INVALID_CELL');
      }
      const cell = state.board[index];
      if (!cell || cell.kind !== 'TOWER') {
        return failAction(state, 'INVALID_CELL');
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
            cooldownRemainingMs: 0,
            windupRemainingMs: 0,
            shotsFiredCount: 0,
            ...giftedFlags,
          };
          next.board[i] = null;
          next.lastEvent = `${getWeaponText(prevCell.towerId).name} (2★)`;
          return { state: next, ok: true };
        }
        firstByWeapon.set(cell.towerId, i);
      }
      return failAction(state, 'CANNOT_MERGE_PAIR');
    }

    case 'PING': {
      const next = cloneMatchState(state);
      next.lastEvent = `${action.senderName ?? t('combat:botName')}: Ping!`;
      return { state: next, ok: true };
    }
  }
}
