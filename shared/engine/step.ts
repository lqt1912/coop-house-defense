import { findReaction, FUSION_MAP, WEAPON_MAP } from '../data/weapons';
import {
  BOARD_COLS,
  BOARD_TOTAL_SLOTS,
  GIFTED_PERM_BUFF_MULT,
  GIFTED_TEMP_BUFF_MULT,
} from '../protocol';
import type {
  AnyTowerId,
  BoardCell,
  ChapterDef,
  ElementType,
  EnemyEntity,
  FusionId,
  MatchState,
  OccupiedCell,
  PlayerSaveData,
  ReactionDef,
  ReactionEvent,
  ReinforcementSlot,
  ShotEvent,
  WeaponId,
} from '../protocol';
import {
  calculateTowerDamage,
  getEnemyKillBounty,
  getVoteModifiers,
  STAR_ATK_MULT,
  STAR_SPD_MULT,
} from './economy';
import { getEnemyGaitAndCornerMult, getSlotPosition, interpolateWaypoints } from './pathing';
import { mulberry32 } from './rng';
import {
  getChapterForState,
  isBreatherWave,
  pickVoteOptions,
  spawnWaveEnemies,
} from './waves';

const RANGE_PX_NORM_DIVISOR = 255;
const ELEMENT_AURA_DURATION_MS = 4000;
const PURE_MELEE_IDS = new Set<AnyTowerId>([
  'duster',
  'pan',
  'teddy',
  'soap',
  'toothbrush',
]);

export interface StepResult {
  state: MatchState;
  spawnedWave?: number;
  clearedWave?: number;
  reactions: ReactionDef[];
  shotEvents: ShotEvent[];
  reactionEvents: ReactionEvent[];
  defeatedCount: number;
  bossDefeated: boolean;
  houseHpLost: number;
  bossSpawned: boolean;
}

function cloneCell(cell: BoardCell): BoardCell {
  if (!cell) return null;
  return { ...cell };
}

function cloneReinforcement(slot: ReinforcementSlot): ReinforcementSlot {
  return {
    ...slot,
    tower: slot.tower ? { ...slot.tower } : null,
  };
}

function cloneEnemy(enemy: EnemyEntity): EnemyEntity {
  return {
    ...enemy,
    statuses: { ...enemy.statuses },
  };
}

/** Deep-clones a MatchState for immutable simulation steps and actions. */
export function cloneMatchState(state: MatchState): MatchState {
  return {
    ...state,
    activeVoteCards: [...state.activeVoteCards],
    pendingVoteOptions: state.pendingVoteOptions
      ? state.pendingVoteOptions.map((c) => ({ ...c }))
      : undefined,
    board: state.board.map(cloneCell),
    reinforcements: [
      cloneReinforcement(state.reinforcements[0]),
      cloneReinforcement(state.reinforcements[1]),
    ],
    enemies: state.enemies.map(cloneEnemy),
  };
}

/** Removes enemies at <= 0 HP, awarding wave/chapter bounties and optional ultimate charge. */
export function cleanupDefeatedEnemies(
  state: MatchState,
  chargeUlt = true
): { defeatedCount: number; bossDefeated: boolean } {
  const survivors: EnemyEntity[] = [];
  let defeatedCount = 0;
  let bossDefeated = false;

  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) {
      state.enemiesDefeated += 1;
      defeatedCount += 1;
      if (enemy.isBoss) {
        bossDefeated = true;
      }
      state.gold += getEnemyKillBounty(enemy, state.wave, state.chapterId);
      if (chargeUlt) {
        state.sharedUltimateGauge = Math.min(
          100,
          state.sharedUltimateGauge + (enemy.isBoss ? 25 : 4)
        );
      }
    } else {
      survivors.push(enemy);
    }
  }

  state.enemies = survivors;
  return { defeatedCount, bossDefeated };
}

/** Applies an elemental aura or triggers a cross-element reaction with optional splash damage. */
export function applyElementalHit(
  target: EnemyEntity,
  element: ElementType,
  baseDamage: number,
  allEnemies: EnemyEntity[],
  currentMs: number,
  reactionsOut: ReactionDef[],
  reactionEventsOut?: ReactionEvent[],
  reactionDmgMult = 1
): number {
  if (element === 'PHYS') return 0;

  let triggered: ReactionDef | undefined;
  let matchedExisting: ElementType | undefined;

  const statusKeys = Object.keys(target.statuses) as ElementType[];
  for (const existing of statusKeys) {
    const expiry = target.statuses[existing];
    if (expiry !== undefined && expiry > currentMs && existing !== element) {
      const candidate = findReaction(existing, element);
      if (candidate) {
        triggered = candidate;
        matchedExisting = existing;
        break;
      }
    }
  }

  if (!triggered || !matchedExisting) {
    target.statuses[element] = currentMs + ELEMENT_AURA_DURATION_MS;
    return 0;
  }

  delete target.statuses[matchedExisting];
  reactionsOut.push(triggered);
  if (reactionEventsOut) {
    reactionEventsOut.push({
      reaction: triggered,
      x: target.x,
      y: target.y,
    });
  }

  const effectiveMult = Math.max(1, triggered.damageMult * reactionDmgMult);
  const bonusDmg = baseDamage * (effectiveMult - 1);
  let extraTotal = bonusDmg;
  target.hp -= bonusDmg;

  if (triggered.armorBreakPct) {
    target.armor = Math.max(0, target.armor - triggered.armorBreakPct);
  }
  if (triggered.stunSec) {
    target.stunUntilMs = Math.max(target.stunUntilMs, currentMs + triggered.stunSec * 1000);
  }

  if (triggered.splashRadius && triggered.splashRadius > 0) {
    const splashNorm = triggered.splashRadius / RANGE_PX_NORM_DIVISOR;
    for (const other of allEnemies) {
      if (other.id === target.id || other.hp <= 0 || other.pathProgress < 0) continue;
      const dist = Math.hypot(other.x - target.x, other.y - target.y);
      if (dist <= splashNorm) {
        const splashDmg = baseDamage * 0.75 * reactionDmgMult;
        other.hp -= splashDmg;
        extraTotal += splashDmg;
        if (triggered.stunSec) {
          other.stunUntilMs = Math.max(
            other.stunUntilMs,
            currentMs + triggered.stunSec * 600
          );
        }
      }
    }
  }

  return extraTotal;
}

function getTowerStats(
  tower: OccupiedCell,
  save: PlayerSaveData
): {
  baseAtk: number;
  attackSpeed: number;
  rangePx: number;
  critChance: number;
  critMult: number;
  element: ElementType;
  aoeRadiusPx: number;
  chainTargets: number;
  gearAtkPct: number;
  gearSpdPct: number;
  masteryLevel: number;
} {
  let gearAtkPct = 0;
  let gearSpdPct = 0;
  for (const item of save.gear) {
    if (item.equippedTo === tower.towerId) {
      gearAtkPct += item.atkBonusPct;
      gearSpdPct += item.speedBonusPct;
    }
  }
  const progress = save.weapons[tower.towerId];
  const masteryLevel = progress ? Math.floor(progress.masteryXp / 100) : 0;

  if (tower.stars === 4) {
    const fusion = FUSION_MAP[tower.towerId as FusionId];
    if (fusion) {
      const fusionAoe =
        fusion.id === 'blackhole_pot'
          ? 125
          : fusion.id === 'thunder_bath'
            ? 130
            : 95;
      const fusionChains =
        fusion.id === 'kitchen_reactor'
          ? 6
          : fusion.id === 'toy_train'
            ? 5
            : 4;
      const fusionCritMult = fusion.id === 'parent_combo' ? 3.2 : 2.2;
      return {
        baseAtk: fusion.baseAtk,
        attackSpeed: fusion.attackSpeed,
        rangePx: fusion.rangePx,
        critChance: fusion.id === 'parent_combo' ? 0.35 : 0.25,
        critMult: fusionCritMult,
        element: fusion.element,
        aoeRadiusPx: fusionAoe,
        chainTargets: fusionChains,
        gearAtkPct,
        gearSpdPct,
        masteryLevel,
      };
    }
  }

  const weapon = WEAPON_MAP[tower.towerId as WeaponId] ?? WEAPON_MAP.duck;
  const starForm = weapon.starForms[Math.min(2, Math.max(0, tower.stars - 1))];
  return {
    baseAtk: weapon.baseAtk,
    attackSpeed: weapon.attackSpeed,
    rangePx: starForm.attackRangePx,
    critChance: weapon.critChance,
    critMult: weapon.critMult,
    element: weapon.element,
    aoeRadiusPx: weapon.aoeRadiusPx ?? 0,
    chainTargets: weapon.chainTargets ?? 1,
    gearAtkPct,
    gearSpdPct,
    masteryLevel,
  };
}

function getAdjacentSpeedBonus(
  board: BoardCell[],
  slotIndex: number,
  currentMs: number
): number {
  const col = slotIndex % BOARD_COLS;
  const row = Math.floor(slotIndex / BOARD_COLS);
  let bonus = 0;
  for (let i = 0; i < BOARD_TOTAL_SLOTS; i += 1) {
    if (i === slotIndex) continue;
    const cell = board[i];
    if (!cell || cell.kind !== 'TOWER') continue;
    if (cell.lockedUntilMs && currentMs < cell.lockedUntilMs) continue;
    const c = i % BOARD_COLS;
    const r = Math.floor(i / BOARD_COLS);
    if (Math.abs(c - col) + Math.abs(r - row) === 1) {
      if (cell.towerId === 'speaker') bonus += 0.12;
      if (cell.towerId === 'router') bonus += 0.15;
    }
  }
  return bonus;
}

function sortTargetsByPriority(
  candidates: EnemyEntity[],
  priority: OccupiedCell['targetPriority']
): EnemyEntity[] {
  const sorted = [...candidates];
  if (priority === 'STRONGEST') {
    sorted.sort((a, b) => b.hp - a.hp || b.pathProgress - a.pathProgress);
  } else if (priority === 'LOWEST_HP') {
    sorted.sort((a, b) => a.hp - b.hp || b.pathProgress - a.pathProgress);
  } else {
    sorted.sort((a, b) => b.pathProgress - a.pathProgress);
  }
  return sorted;
}

function boardHasActiveWeapon(
  board: BoardCell[],
  weaponIds: AnyTowerId[],
  currentMs: number
): boolean {
  return board.some(
    (cell) =>
      cell?.kind === 'TOWER' &&
      weaponIds.includes(cell.towerId) &&
      !(cell.lockedUntilMs && currentMs < cell.lockedUntilMs)
  );
}

function applyEnvironmentalHazards(
  next: MatchState,
  chapter: ChapterDef,
  prevElapsed: number,
  nextElapsed: number,
  currentMs: number,
  hasFan: boolean
): void {
  if (
    (chapter.id === 3 || chapter.id === 7) &&
    Math.floor(nextElapsed / 5000) > Math.floor(prevElapsed / 5000)
  ) {
    for (const enemy of next.enemies) {
      if (enemy.pathProgress >= 0 && enemy.hp > 0) {
        enemy.statuses.WET = currentMs + ELEMENT_AURA_DURATION_MS;
      }
    }
    if (chapter.id === 3 && !hasFan) {
      const towerIndices: number[] = [];
      for (let i = 0; i < BOARD_TOTAL_SLOTS; i += 1) {
        const c = next.board[i];
        if (c?.kind === 'TOWER') towerIndices.push(i);
      }
      if (towerIndices.length > 0) {
        const hzRng = mulberry32(next.matchSeed ^ Math.floor(nextElapsed));
        const pick = towerIndices[Math.floor(hzRng() * towerIndices.length)];
        const pickedCell = next.board[pick];
        if (pickedCell?.kind === 'TOWER') {
          pickedCell.wetUntilMs = currentMs + 2500;
        }
      }
    }
  }

  for (let i = 0; i < BOARD_TOTAL_SLOTS; i += 1) {
    const cell = next.board[i];
    if (!cell || cell.kind !== 'TOWER') continue;
    if (cell.lockedUntilMs && currentMs >= cell.lockedUntilMs) {
      cell.lockedUntilMs = undefined;
    }
    if (hasFan || cell.towerId === 'fan' || (cell.wetUntilMs && currentMs >= cell.wetUntilMs)) {
      cell.wetUntilMs = undefined;
    }
  }
}

function triggerBossSkills(
  next: MatchState,
  chapter: ChapterDef,
  currentMs: number,
  hasVacuum: boolean,
  hasPanOrSpeaker: boolean,
  hasFan: boolean
): void {
  const bossSpawns: EnemyEntity[] = [];

  for (const enemy of next.enemies) {
    if (
      !enemy.isBoss ||
      enemy.isMiniSpawn ||
      enemy.hp <= 0 ||
      enemy.pathProgress < 0 ||
      currentMs < enemy.stunUntilMs ||
      currentMs < (enemy.bossSkillCooldownMs ?? 6000)
    ) {
      continue;
    }

    enemy.bossSkillCooldownMs = currentMs + 6000;
    const skillRng = mulberry32(
      next.matchSeed ^ Math.floor(currentMs) ^ (next.wave * 313)
    );

    if (chapter.id === 1) {
      const miniHp = Math.max(40, Math.round(enemy.maxHp * 0.16));
      const miniProgress = Math.max(0, enemy.pathProgress - 0.03);
      const miniPos = interpolateWaypoints(chapter.waypoints, miniProgress);
      bossSpawns.push({
        id: `mini_${enemy.id}_${Math.floor(currentMs)}`,
        defId: 'roach',
        name: 'Mèo Con Ăn Vạ',
        svgPath: '/assets/enemies/boss_cat.svg',
        hp: miniHp,
        maxHp: miniHp,
        speed: 0.052,
        armor: 0,
        isBoss: false,
        isMiniSpawn: true,
        pathProgress: miniProgress,
        x: miniPos.x,
        y: miniPos.y,
        statuses: {},
        stunUntilMs: 0,
      });
      next.lastEvent = 'Boss Mèo Mướp ăn vạ gọi Mèo Con!';
    }

    if (chapter.id >= 2 && !hasVacuum) {
      const unlockedTowers: number[] = [];
      for (let i = 0; i < BOARD_TOTAL_SLOTS; i += 1) {
        const c = next.board[i];
        if (c?.kind === 'TOWER' && !(c.lockedUntilMs && currentMs < c.lockedUntilMs)) {
          unlockedTowers.push(i);
        }
      }
      if (unlockedTowers.length > 0) {
        const pick = unlockedTowers[Math.floor(skillRng() * unlockedTowers.length)];
        const pickedCell = next.board[pick];
        if (pickedCell?.kind === 'TOWER') {
          pickedCell.lockedUntilMs = currentMs + 4000;
          next.lastEvent = 'Boss khóa 1 trụ trong 4s (Cần Máy Hút Bụi)!';
        }
      }
    }

    if (chapter.id >= 3 && !hasPanOrSpeaker && !hasFan) {
      const targetTowers: number[] = [];
      for (let i = 0; i < BOARD_TOTAL_SLOTS; i += 1) {
        const c = next.board[i];
        if (c?.kind === 'TOWER') targetTowers.push(i);
      }
      if (targetTowers.length > 0) {
        const pick = targetTowers[Math.floor(skillRng() * targetTowers.length)];
        const pickedCell = next.board[pick];
        if (pickedCell?.kind === 'TOWER') {
          pickedCell.wetUntilMs = currentMs + 4000;
          next.lastEvent = 'Boss gây ẩm ướt -50% tốc đánh (Cần Chảo/Loa/Quạt)!';
        }
      }
    }
  }

  if (bossSpawns.length > 0) {
    next.enemies.push(...bossSpawns);
  }
}

function advanceEnemies(
  next: MatchState,
  chapter: ChapterDef,
  dtMs: number,
  currentMs: number
): number {
  const hpBefore = next.houseHp;
  const remainingEnemies: EnemyEntity[] = [];

  for (const enemy of next.enemies) {
    if (currentMs >= enemy.stunUntilMs) {
      let slowFactor = 1;
      if (enemy.statuses.SPICE && currentMs < enemy.statuses.SPICE) slowFactor *= 0.6;
      if (enemy.statuses.COLD && currentMs < enemy.statuses.COLD) slowFactor *= 0.72;
      if (enemy.statuses.SOUND && currentMs < enemy.statuses.SOUND) slowFactor *= 0.85;
      const gaitCornerMult = getEnemyGaitAndCornerMult(chapter.waypoints, enemy, currentMs);
      enemy.pathProgress += enemy.speed * gaitCornerMult * slowFactor * (dtMs / 1000);
    }

    if (enemy.pathProgress >= 1) {
      next.houseHp = Math.max(0, next.houseHp - (enemy.isBoss ? 5 : 1));
      continue;
    }

    const pos =
      enemy.speed > 0
        ? interpolateWaypoints(
            chapter.waypoints,
            Math.max(0, enemy.pathProgress),
            enemy.id,
            enemy.defId
          )
        : interpolateWaypoints(chapter.waypoints, Math.max(0, enemy.pathProgress));
    enemy.x = pos.x;
    enemy.y = pos.y;

    for (const key of Object.keys(enemy.statuses) as ElementType[]) {
      const exp = enemy.statuses[key];
      if (exp !== undefined && exp <= currentMs) {
        delete enemy.statuses[key];
      }
    }
    remainingEnemies.push(enemy);
  }

  next.enemies = remainingEnemies;
  return Math.max(0, hpBefore - next.houseHp);
}

/** Advances deterministic match simulation by dtMs milliseconds. */
export function stepSimulation(
  state: MatchState,
  dtMs: number,
  save: PlayerSaveData,
  nowMs?: number
): StepResult {
  if (state.isPaused || state.isVictory || state.isGameOver || dtMs <= 0) {
    return {
      state,
      reactions: [],
      shotEvents: [],
      reactionEvents: [],
      defeatedCount: 0,
      bossDefeated: false,
      houseHpLost: 0,
      bossSpawned: false,
    };
  }

  const next = cloneMatchState(state);
  const prevElapsed = state.elapsedMs;
  const nextElapsed = prevElapsed + dtMs;
  next.elapsedMs = nextElapsed;

  const currentMs = nowMs ?? nextElapsed;
  const chapter = getChapterForState(next);
  const reactions: ReactionDef[] = [];
  const shotEvents: ShotEvent[] = [];
  const reactionEvents: ReactionEvent[] = [];
  let spawnedWave: number | undefined;
  let clearedWave: number | undefined;
  let bossSpawned = false;

  if (prevElapsed === 0 && next.enemies.length === 0 && next.wave === 1) {
    next.enemies = spawnWaveEnemies(next);
    spawnedWave = 1;
    if (next.enemies.some((e) => e.isBoss)) {
      bossSpawned = true;
    }
  }

  const voteMods = getVoteModifiers(next.activeVoteCards);
  const skinCount = save.skins?.length ?? 0;

  const hasFan = boardHasActiveWeapon(
    next.board,
    ['fan', 'storm_duck', 'royal_tp_storm'],
    currentMs
  );
  const hasVacuum = boardHasActiveWeapon(next.board, ['vacuum', 'blackhole_pot'], currentMs);
  const hasPanOrSpeaker = boardHasActiveWeapon(
    next.board,
    ['pan', 'speaker', 'boba_disco', 'immortal_bear'],
    currentMs
  );
  const hasLv5Ledger = next.board.some(
    (c) => c?.kind === 'TOWER' && c.towerId === 'ledger' && c.level >= 5
  );

  applyEnvironmentalHazards(next, chapter, prevElapsed, nextElapsed, currentMs, hasFan);

  for (let slotIdx = 0; slotIdx < BOARD_TOTAL_SLOTS; slotIdx += 1) {
    const cell = next.board[slotIdx];
    if (!cell || cell.kind !== 'TOWER') continue;
    if (cell.lockedUntilMs && currentMs < cell.lockedUntilMs) continue;

    const stats = getTowerStats(cell, save);
    const lv = cell.level;
    const towerPos = getSlotPosition(slotIdx);
    const rangeNorm = stats.rangePx / RANGE_PX_NORM_DIVISOR;

    const isWet = Boolean(cell.wetUntilMs && currentMs < cell.wetUntilMs);
    const wetSpeedMult = isWet ? 0.5 : 1;
    const adjSpeedBonus = getAdjacentSpeedBonus(next.board, slotIdx, currentMs);
    const bossNearBonus =
      cell.towerId === 'duster' &&
      lv >= 15 &&
      next.enemies.some(
        (e) =>
          e.isBoss &&
          e.hp > 0 &&
          Math.hypot(e.x - towerPos.x, e.y - towerPos.y) <= rangeNorm
      )
        ? 0.1
        : 0;

    const effectiveSpeed =
      stats.attackSpeed *
      STAR_SPD_MULT[cell.stars] *
      voteMods.speedMult *
      wetSpeedMult *
      (1 + Math.min(0.6, stats.gearSpdPct / 100) + adjSpeedBonus + bossNearBonus);
    const intervalMs = 1000 / Math.max(0.1, effectiveSpeed);
    const phaseMs = (slotIdx * 137) % intervalMs;
    const shots =
      Math.floor((nextElapsed + phaseMs) / intervalMs) -
      Math.floor((prevElapsed + phaseMs) / intervalMs);

    if (shots <= 0) continue;

    let inMatchBuffMult = voteMods.atkMult;
    if (cell.giftedPermBuff) {
      inMatchBuffMult *= 1 + GIFTED_PERM_BUFF_MULT;
    }
    if (cell.giftedBuffUntilMs !== undefined && currentMs < cell.giftedBuffUntilMs) {
      inMatchBuffMult *= 1 + GIFTED_TEMP_BUFF_MULT;
    }

    const baseShotDamage = calculateTowerDamage({
      baseAtk: stats.baseAtk,
      stars: cell.stars,
      metaLevel: cell.level,
      masteryLevel: stats.masteryLevel,
      gearBonusPct: stats.gearAtkPct,
      inMatchBuffMult,
      skinCount,
    });

    const isPureMelee = cell.stars < 3 && PURE_MELEE_IDS.has(cell.towerId);

    for (let s = 0; s < shots; s += 1) {
      const inRange = next.enemies.filter((enemy) => {
        if (enemy.hp <= 0 || enemy.pathProgress < 0) return false;
        if (isPureMelee && enemy.isFlying) return false;
        const dist = Math.hypot(enemy.x - towerPos.x, enemy.y - towerPos.y);
        return dist <= rangeNorm;
      });
      if (inRange.length === 0) break;

      const sortedTargets = sortTargetsByPriority(inRange, cell.targetPriority);

      let maxTargets = stats.chainTargets + voteMods.extraChainTargets;
      if (cell.towerId === 'duck' && lv >= 10 && cell.stars >= 3) {
        maxTargets = Math.max(maxTargets, 4 + voteMods.extraChainTargets);
      } else if (cell.towerId === 'sandal' && lv >= 15 && cell.stars >= 3) {
        maxTargets = Math.max(maxTargets, 2 + voteMods.extraChainTargets);
      } else if (cell.towerId === 'fan' && lv >= 10) {
        maxTargets = Math.max(maxTargets, 2 + voteMods.extraChainTargets);
      } else if (cell.towerId === 'pan' && lv >= 5) {
        maxTargets = Math.max(maxTargets, 3 + voteMods.extraChainTargets);
      } else if (cell.towerId === 'microwave' && lv >= 5) {
        maxTargets = Math.max(maxTargets, 5 + voteMods.extraChainTargets);
      } else if (cell.towerId === 'tp_roll' && lv >= 5) {
        maxTargets = Math.max(maxTargets, 2 + voteMods.extraChainTargets);
      } else if (cell.towerId === 'rc_car') {
        maxTargets = Math.max(maxTargets, (lv >= 5 ? 4 : 3) + voteMods.extraChainTargets);
      } else if (cell.towerId === 'spinner') {
        maxTargets = Math.max(maxTargets, 5 + voteMods.extraChainTargets);
      }

      const primaryTargets = sortedTargets.slice(0, Math.max(1, maxTargets));
      const shotRng = mulberry32(
        next.matchSeed ^ Math.floor(nextElapsed) ^ (slotIdx * 53) ^ (s * 19)
      );
      const shotOrdinal = Math.floor((nextElapsed + phaseMs) / intervalMs) - shots + s + 1;

      if (
        (cell.towerId === 'vacuum' || cell.towerId === 'blackhole_pot') &&
        primaryTargets.length > 0
      ) {
        const anchor = primaryTargets[0];
        for (const other of inRange) {
          if (other.id === anchor.id) continue;
          other.pathProgress += (anchor.pathProgress - other.pathProgress) * 0.25;
        }
      }

      let targetIdx = 0;
      for (const target of primaryTargets) {
        const isCrit = shotRng() < stats.critChance;
        let effectiveCritMult = stats.critMult;
        if (cell.towerId === 'sandal' && lv >= 5) {
          effectiveCritMult = Math.max(effectiveCritMult, 2.15);
        }

        let dmgMult = isCrit ? effectiveCritMult : 1;

        if (cell.towerId === 'sandal' && lv >= 10 && shotRng() < 0.2) {
          dmgMult *= 2;
        }
        if (cell.towerId === 'duck' && lv >= 15 && currentMs < target.stunUntilMs) {
          dmgMult *= 1.8;
        }
        if (cell.towerId === 'spray' && target.isFlying) {
          dmgMult *= lv >= 10 ? 1.75 : 1.5;
        }
        if (cell.towerId === 'pan' && lv >= 15 && targetIdx > 0) {
          dmgMult *= 1 + 0.15 * targetIdx;
        }
        if (cell.towerId === 'spinner' && lv >= 10 && targetIdx > 0) {
          dmgMult *= 1 + 0.08 * targetIdx;
        }
        if (cell.towerId === 'ledger') {
          target.bossDebtMarked = true;
        }
        if (target.bossDebtMarked) {
          dmgMult *= hasLv5Ledger || (cell.towerId === 'ledger' && lv >= 5) ? 1.28 : 1.18;
        }

        const effectiveArmor =
          (cell.towerId === 'microwave' && lv >= 15) ||
          (cell.towerId === 'induction' && lv >= 10)
            ? target.armor * 0.6
            : target.armor;
        const armorFactor = Math.max(0.25, 1 - Math.max(0, effectiveArmor) / 100);
        const finalDmg = baseShotDamage * dmgMult * armorFactor;

        target.hp -= finalDmg;
        next.totalDamageDealt += finalDmg;

        if (cell.towerId === 'duck') {
          const stunMs = lv >= 5 ? 750 : 550;
          target.stunUntilMs = Math.max(target.stunUntilMs, currentMs + stunMs);
        } else if (cell.towerId === 'fan') {
          const push = lv >= 5 || cell.stars >= 2 ? 0.024 : 0.012;
          target.pathProgress = Math.max(0, target.pathProgress - push);
          if (lv >= 15) {
            target.stunUntilMs = Math.max(target.stunUntilMs, currentMs + 400);
          }
        } else if (cell.towerId === 'duster' && lv >= 10 && isCrit) {
          target.pathProgress = Math.max(0, target.pathProgress - 0.025);
        } else if (cell.towerId === 'cooker') {
          if (lv >= 5) {
            target.armor = Math.max(0, Math.floor(target.armor * 0.75));
          }
        } else if (cell.towerId === 'boba') {
          target.statuses.SPICE =
            currentMs + (lv >= 5 ? 5000 : ELEMENT_AURA_DURATION_MS);
          if (lv >= 15) {
            target.armor = Math.max(0, target.armor - 4);
          }
        } else if (cell.towerId === 'soap') {
          target.stunUntilMs = Math.max(target.stunUntilMs, currentMs + 700);
          target.statuses.WET = currentMs + ELEMENT_AURA_DURATION_MS;
          if (lv >= 10) {
            target.pathProgress = Math.max(0, target.pathProgress - 0.015);
          }
        } else if (cell.towerId === 'spray') {
          const burnTick = 18 * STAR_ATK_MULT[cell.stars] * 0.5;
          target.hp -= burnTick;
          next.totalDamageDealt += burnTick;
        } else if (cell.towerId === 'ac') {
          const freezeEvery = lv >= 5 ? 3 : 4;
          if (shotOrdinal % freezeEvery === 0) {
            target.stunUntilMs = Math.max(target.stunUntilMs, currentMs + 1200);
            if (lv >= 10) {
              target.armor = Math.max(0, target.armor - 8);
            }
          }
        } else if (cell.towerId === 'piggy') {
          next.gold += lv >= 5 ? 5 : 3;
        } else if (cell.towerId === 'toothbrush') {
          target.armor = Math.max(0, target.armor - (lv >= 5 ? 4 : 3));
        } else if (cell.towerId === 'shower') {
          target.pathProgress = Math.max(
            0,
            target.pathProgress - (lv >= 5 ? 0.012 : 0.008)
          );
        } else if (cell.towerId === 'tp_roll') {
          target.stunUntilMs = Math.max(target.stunUntilMs, currentMs + 1000);
        } else if (cell.towerId === 'rc_car' && lv >= 10) {
          target.stunUntilMs = Math.max(target.stunUntilMs, currentMs + 400);
        } else if (cell.towerId === 'storm_duck') {
          target.stunUntilMs = Math.max(target.stunUntilMs, currentMs + 850);
          target.pathProgress = Math.max(0, target.pathProgress - 0.025);
        } else if (cell.towerId === 'freeze_ping') {
          target.stunUntilMs = Math.max(target.stunUntilMs, currentMs + 1400);
          if (targetIdx === 0) {
            target.pathProgress = Math.max(0, target.pathProgress - 0.08);
          }
        } else if (cell.towerId === 'boba_disco') {
          target.stunUntilMs = Math.max(target.stunUntilMs, currentMs + 600);
        } else if (cell.towerId === 'kitchen_reactor') {
          target.armor = Math.max(0, Math.floor(target.armor * 0.75));
        } else if (cell.towerId === 'immortal_bear') {
          target.stunUntilMs = Math.max(target.stunUntilMs, currentMs + 1000);
        } else if (cell.towerId === 'royal_tp_storm') {
          target.stunUntilMs = Math.max(target.stunUntilMs, currentMs + 1200);
          target.pathProgress = Math.max(0, target.pathProgress - 0.015);
        }

        let effectiveAoePx = stats.aoeRadiusPx;
        if (cell.towerId === 'cooker' && lv >= 15) {
          effectiveAoePx *= 1.35;
        } else if (cell.towerId === 'duster' && lv >= 5) {
          effectiveAoePx *= 1.25;
        }
        const aoeRadiusNorm =
          effectiveAoePx > 0 ? effectiveAoePx / RANGE_PX_NORM_DIVISOR : undefined;

        if (aoeRadiusNorm) {
          const cookerDouble = cell.towerId === 'cooker' && lv >= 10 && shotOrdinal % 4 === 0;
          const vacuumBoost = cell.towerId === 'vacuum' && lv >= 10 ? 1.2 : 1;
          const splashRatio =
            (cell.towerId === 'blackhole_pot' ? 0.9 : 0.55) *
            (cookerDouble ? 1.5 : 1) *
            vacuumBoost;
          for (const other of inRange) {
            if (other.id === target.id || other.hp <= 0) continue;
            if (Math.hypot(other.x - target.x, other.y - target.y) <= aoeRadiusNorm) {
              const splashDmg = finalDmg * splashRatio;
              other.hp -= splashDmg;
              next.totalDamageDealt += splashDmg;
              if (cell.towerId === 'thunder_bath') {
                other.statuses.WET = currentMs + ELEMENT_AURA_DURATION_MS;
              }
            }
          }
        }

        const reactionDmg = applyElementalHit(
          target,
          stats.element,
          finalDmg,
          next.enemies,
          currentMs,
          reactions,
          reactionEvents,
          voteMods.reactionDmgMult
        );
        next.totalDamageDealt += reactionDmg;

        shotEvents.push({
          fromSlotIndex: slotIdx,
          toEnemyId: target.id,
          toX: target.x,
          toY: target.y,
          element: stats.element,
          towerId: cell.towerId,
          damage: Math.round(finalDmg),
          isCrit,
          aoeRadiusNorm,
        });

        targetIdx += 1;
      }
    }
  }

  if (reactions.length > 0) {
    next.reactionsTriggered += reactions.length;
  }

  const { defeatedCount, bossDefeated } = cleanupDefeatedEnemies(next);

  triggerBossSkills(next, chapter, currentMs, hasVacuum, hasPanOrSpeaker, hasFan);

  const houseHpLost = advanceEnemies(next, chapter, dtMs, currentMs);

  if (next.houseHp <= 0) {
    next.isGameOver = true;
    next.lastEvent = 'Nồi Thịt Kho đã bị phá!';
    return {
      state: next,
      spawnedWave,
      clearedWave,
      reactions,
      shotEvents,
      reactionEvents,
      defeatedCount,
      bossDefeated,
      houseHpLost,
      bossSpawned,
    };
  }

  if (next.enemies.length === 0) {
    clearedWave = next.wave;
    const breatherBonus = isBreatherWave(clearedWave, next.maxWaves) ? 15 : 0;
    next.gold += 25 + next.wave * 5 + breatherBonus;
    if (next.wave >= next.maxWaves) {
      next.isVictory = true;
      next.lastEvent = 'Chiến thắng trọn vẹn!';
    } else {
      if (clearedWave % 5 === 0) {
        next.pendingVoteOptions = pickVoteOptions(next);
        next.voteRerolled = false;
      }
      next.wave += 1;
      const incoming = spawnWaveEnemies(next);
      next.enemies = incoming;
      spawnedWave = next.wave;
      if (incoming.some((e) => e.isBoss)) {
        bossSpawned = true;
      }
    }
  }

  return {
    state: next,
    spawnedWave,
    clearedWave,
    reactions,
    shotEvents,
    reactionEvents,
    defeatedCount,
    bossDefeated,
    houseHpLost,
    bossSpawned,
  };
}
