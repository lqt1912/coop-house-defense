import {
  RANGE_PX_TO_WU,
  TOWER_WINDUP_MS,
} from '../constants';
import { findReaction } from '../data/weapons';
import { getChapterText, t } from '../i18n';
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
  CombatEvent,
  ElementType,
  EnemyEntity,
  MatchState,
  OccupiedCell,
  PathLut,
  PlayerSaveData,
  ReactionDef,
  ReactionEvent,
  ReinforcementSlot,
  ShotEvent,
} from '../protocol';
import {
  calculateTowerDamage,
  getEnemyKillBounty,
  getEnemyKillExp,
  getExpForNextLevel,
  getVoteModifiers,
  STAR_SPD_MULT,
} from './economy';
import { spawnHazardFromTower, stepHazards } from './hazards';
import { getEnemyGaitAndCornerMult } from './pathing';
import { advanceProjectiles } from './projectiles';
import { mulberry32 } from './rng';
import {
  buildChapterLuts,
  getSlotPosition,
  samplePathAtDistance,
} from './spline';
import {
  getChapterForState,
  isBreatherWave,
  pickVoteOptions,
  spawnWaveEnemies,
} from './waves';
import {
  buildCcPayload,
  createTowerProjectile,
  getTowerStats,
  getWeaponDeliveryMode,
  PURE_MELEE_IDS,
} from './weapons';

const ELEMENT_AURA_DURATION_MS = 4000;
const MAX_SHOTS_PER_STEP = 6;

export interface StepResult {
  state: MatchState;
  spawnedWave?: number;
  clearedWave?: number;
  reactions: ReactionDef[];
  shotEvents: ShotEvent[];
  reactionEvents: ReactionEvent[];
  combatEvents: CombatEvent[];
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
    projectiles: (state.projectiles ?? []).map((p) => ({
      ...p,
      visitedEnemyIds: [...p.visitedEnemyIds],
      ccPayload: p.ccPayload ? { ...p.ccPayload } : undefined,
    })),
    hazards: (state.hazards ?? []).map((h) => ({ ...h })),
  };
}

/** Removes enemies at <= 0 HP, awarding wave/chapter bounties and optional ultimate charge. */
export function cleanupDefeatedEnemies(
  state: MatchState,
  chargeUlt = true,
  combatEvents?: CombatEvent[]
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
      const bounty = getEnemyKillBounty(enemy, state.wave, state.chapterId);
      state.gold += bounty;
      if (chargeUlt) {
        state.sharedUltimateGauge = Math.min(
          100,
          state.sharedUltimateGauge + (enemy.isBoss ? 25 : 4)
        );
      }
      if (state.mode !== 'FTUE') {
        state.matchExp += getEnemyKillExp(enemy);
      }
      if (combatEvents) {
        combatEvents.push({
          type: 'ENEMY_KILLED',
          enemyId: enemy.id,
          x: enemy.x,
          y: enemy.y,
          bountyGold: bounty,
          isBoss: enemy.isBoss,
        });
      }
    } else {
      survivors.push(enemy);
    }
  }

  state.enemies = survivors;

  if (state.mode !== 'FTUE') {
    while (state.matchExp >= state.matchNextExp) {
      state.matchExp -= state.matchNextExp;
      state.matchLevel += 1;
      state.matchNextExp = getExpForNextLevel(state.matchLevel);
      state.pendingLevelUps = (state.pendingLevelUps ?? 0) + 1;
      if (combatEvents) {
        combatEvents.push({ type: 'LEVEL_UP', level: state.matchLevel });
      }
    }
    if ((!state.pendingVoteOptions || state.pendingVoteOptions.length === 0) && (state.pendingLevelUps ?? 0) > 0) {
      state.pendingLevelUps = (state.pendingLevelUps ?? 1) - 1;
      state.pendingVoteOptions = pickVoteOptions(
        state,
        state.matchLevel * 131 + state.activeVoteCards.length * 37
      );
      state.voteRerolled = false;
    }
  }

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
    const splashWu = triggered.splashRadius * RANGE_PX_TO_WU;
    for (const other of allEnemies) {
      if (other.id === target.id || other.hp <= 0 || other.pathProgress < 0) continue;
      const dist = Math.hypot(other.x - target.x, other.y - target.y);
      if (dist <= splashWu) {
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
  dtMs: number,
  luts: PathLut[],
  hasVacuum: boolean,
  hasPanOrSpeaker: boolean,
  hasFan: boolean,
  combatEvents: CombatEvent[]
): void {
  const bossSpawns: EnemyEntity[] = [];
  const chText = getChapterText(chapter.id);

  for (const enemy of next.enemies) {
    if (!enemy.isBoss || enemy.isMiniSpawn || enemy.hp <= 0 || enemy.pathProgress < 0) {
      continue;
    }
    const cd = enemy.bossSkillCooldownMs ?? 6000;

    // 3s boss skill telegraph window
    if (currentMs >= cd - 3000 && currentMs < cd) {
      if (currentMs < enemy.stunUntilMs) {
        enemy.bossSkillCooldownMs = currentMs + 3000;
        combatEvents.push({
          type: 'BOSS_SKILL_INTERRUPTED',
          enemyId: enemy.id,
          x: enemy.x,
          y: enemy.y,
        });
        continue;
      }
      if (currentMs - dtMs < cd - 3000) {
        combatEvents.push({
          type: 'BOSS_TELEGRAPH',
          enemyId: enemy.id,
          x: enemy.x,
          y: enemy.y,
          hintKey: chText.bossHint,
        });
      }
      continue;
    }

    if (currentMs < enemy.stunUntilMs || currentMs < cd) {
      continue;
    }

    enemy.bossSkillCooldownMs = currentMs + 6000;
    combatEvents.push({
      type: 'BOSS_SKILL_CAST',
      enemyId: enemy.id,
      skillKey: `ch_${chapter.id}_boss`,
    });
    const skillRng = mulberry32(
      next.matchSeed ^ Math.floor(currentMs) ^ (next.wave * 313)
    );

    if (chapter.id === 1) {
      const lut = luts[enemy.laneIndex ?? 0] ?? luts[0];
      const miniHp = Math.max(40, Math.round(enemy.maxHp * 0.16));
      const miniDistWu = Math.max(
        0,
        (enemy.distWu ?? enemy.pathProgress * lut.totalLengthWu) - 18
      );
      const miniProgress = lut.totalLengthWu > 0 ? miniDistWu / lut.totalLengthWu : 0;
      const miniPos = samplePathAtDistance(lut, miniDistWu);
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
        laneIndex: enemy.laneIndex ?? 0,
        distWu: miniDistWu,
        x: miniPos.x,
        y: miniPos.y,
        statuses: {},
        stunUntilMs: 0,
      });
      next.lastEvent = `${chText.bossName}: ${chText.bossHint}`;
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
          next.lastEvent = `${chText.bossName}: ${chText.bossHint}`;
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
          next.lastEvent = `${chText.bossName}: ${chText.bossHint}`;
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
  luts: PathLut[],
  dtMs: number,
  currentMs: number,
  blockedEnemyIds: Set<string>,
  combatEvents: CombatEvent[]
): number {
  const hpBefore = next.houseHp;
  const remainingEnemies: EnemyEntity[] = [];

  for (const enemy of next.enemies) {
    const laneIdx = enemy.laneIndex ?? 0;
    const lut = luts[laneIdx] ?? luts[0];
    const totalLen = Math.max(1, lut.totalLengthWu);

    if (currentMs >= enemy.stunUntilMs && !blockedEnemyIds.has(enemy.id)) {
      let slowFactor =
        enemy.slowUntilMs && currentMs < enemy.slowUntilMs ? (enemy.slowFactor ?? 1) : 1;
      if (enemy.statuses.SPICE && currentMs < enemy.statuses.SPICE) slowFactor *= 0.6;
      if (enemy.statuses.COLD && currentMs < enemy.statuses.COLD) slowFactor *= 0.72;
      if (enemy.statuses.SOUND && currentMs < enemy.statuses.SOUND) slowFactor *= 0.85;
      slowFactor = Math.max(0.25, slowFactor);

      const gaitCornerMult = getEnemyGaitAndCornerMult(chapter.waypoints, enemy, currentMs);
      const curDist = enemy.distWu ?? enemy.pathProgress * totalLen;
      const nextDist = curDist + enemy.speed * totalLen * gaitCornerMult * slowFactor * (dtMs / 1000);
      enemy.distWu = nextDist;
      enemy.pathProgress = nextDist / totalLen;
    }

    if (enemy.pathProgress >= 1) {
      const dmg = enemy.isBoss ? 5 : 1;
      next.houseHp = Math.max(0, next.houseHp - dmg);
      combatEvents.push({
        type: 'HOUSE_HIT',
        damage: dmg,
        remainingHp: next.houseHp,
      });
      continue;
    }

    const curDist = enemy.distWu ?? enemy.pathProgress * totalLen;
    const pos =
      enemy.speed > 0 && curDist >= 0
        ? samplePathAtDistance(lut, curDist, enemy.id, enemy.defId)
        : samplePathAtDistance(lut, Math.max(0, curDist));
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

function executeTowerShot(params: {
  next: MatchState;
  cell: OccupiedCell;
  slotIdx: number;
  towerPos: { x: number; y: number };
  inRange: EnemyEntity[];
  stats: ReturnType<typeof getTowerStats>;
  baseShotDamage: number;
  luts: PathLut[];
  voteMods: ReturnType<typeof getVoteModifiers>;
  hasLv5Ledger: boolean;
  currentMs: number;
  nextElapsed: number;
  shotCounter: number;
  reactions: ReactionDef[];
  reactionEvents: ReactionEvent[];
  shotEvents: ShotEvent[];
  combatEvents: CombatEvent[];
}): void {
  const {
    next,
    cell,
    slotIdx,
    towerPos,
    inRange,
    stats,
    baseShotDamage,
    luts,
    voteMods,
    hasLv5Ledger,
    currentMs,
    nextElapsed,
    shotCounter,
    reactions,
    reactionEvents,
    shotEvents,
    combatEvents,
  } = params;

  const lv = cell.level;
  cell.shotsFiredCount = (cell.shotsFiredCount ?? 0) + 1;
  const shotOrdinal = cell.shotsFiredCount;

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
    next.matchSeed ^ Math.floor(nextElapsed) ^ (slotIdx * 53) ^ (shotCounter * 19)
  );

  // Instant pull aura for Vacuum / Blackhole Pot on attack trigger
  if (
    (cell.towerId === 'vacuum' || cell.towerId === 'blackhole_pot') &&
    primaryTargets.length > 0
  ) {
    const anchor = primaryTargets[0];
    const lut = luts[anchor.laneIndex ?? 0] ?? luts[0];
    const anchorDist = anchor.distWu ?? anchor.pathProgress * lut.totalLengthWu;
    for (const other of inRange) {
      if (other.id === anchor.id) continue;
      const cur = other.distWu ?? other.pathProgress * lut.totalLengthWu;
      const nextDist = cur + (anchorDist - cur) * 0.25;
      other.distWu = nextDist;
      other.pathProgress = lut.totalLengthWu > 0 ? nextDist / lut.totalLengthWu : other.pathProgress;
    }
  }

  const delivery = getWeaponDeliveryMode(cell.towerId);
  if (!next.projectiles) next.projectiles = [];
  if (!next.hazards) next.hazards = [];

  if (cell.towerId === 'piggy') {
    next.gold += lv >= 5 ? 5 : 3;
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
    if (target.bossDebtMarked || cell.towerId === 'ledger') {
      dmgMult *= hasLv5Ledger || (cell.towerId === 'ledger' && lv >= 5) ? 1.28 : 1.18;
    }

    const effectiveArmor =
      (cell.towerId === 'microwave' && lv >= 15) ||
      (cell.towerId === 'induction' && lv >= 10)
        ? target.armor * 0.6
        : target.armor;
    const armorFactor = Math.max(0.25, 1 - Math.max(0, effectiveArmor) / 100);
    const finalDmg = baseShotDamage * dmgMult * armorFactor;

    let effectiveAoeWu = stats.aoeRadiusWu;
    if (cell.towerId === 'cooker' && lv >= 15) {
      effectiveAoeWu *= 1.35;
    } else if (cell.towerId === 'duster' && lv >= 5) {
      effectiveAoeWu *= 1.25;
    }

    if (delivery.mode === 'INSTANT_MELEE_CONE' || delivery.mode === 'INSTANT_BEAM') {
      target.hp -= finalDmg;
      next.totalDamageDealt += finalDmg;

      if (cell.towerId === 'duster' && lv >= 10 && isCrit) {
        const lut = luts[target.laneIndex ?? 0] ?? luts[0];
        const d = Math.max(0, (target.distWu ?? target.pathProgress * lut.totalLengthWu) - 20);
        target.distWu = d;
        target.pathProgress = lut.totalLengthWu > 0 ? d / lut.totalLengthWu : target.pathProgress;
      } else if (cell.towerId === 'toothbrush') {
        target.armor = Math.max(0, target.armor - (lv >= 5 ? 4 : 3));
      } else if (cell.towerId === 'shower') {
        const lut = luts[target.laneIndex ?? 0] ?? luts[0];
        const pushWu = lv >= 5 ? 14 : 9;
        const d = Math.max(0, (target.distWu ?? target.pathProgress * lut.totalLengthWu) - pushWu);
        target.distWu = d;
        target.pathProgress = lut.totalLengthWu > 0 ? d / lut.totalLengthWu : target.pathProgress;
      } else if (cell.towerId === 'kitchen_reactor') {
        target.armor = Math.max(0, Math.floor(target.armor * 0.75));
      }

      if (effectiveAoeWu > 0) {
        const splashRatio = 0.55;
        for (const other of inRange) {
          if (other.id === target.id || other.hp <= 0) continue;
          if (Math.hypot(other.x - target.x, other.y - target.y) <= effectiveAoeWu) {
            const splashDmg = finalDmg * splashRatio;
            other.hp -= splashDmg;
            next.totalDamageDealt += splashDmg;
          }
        }
      }

      const beforeLen = reactions.length;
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
      for (let ri = beforeLen; ri < reactions.length; ri += 1) {
        combatEvents.push({
          type: 'REACTION_TRIGGERED',
          reactionId: reactions[ri].id,
          reaction: reactions[ri],
          x: target.x,
          y: target.y,
        });
      }

      if (delivery.mode === 'INSTANT_BEAM') {
        combatEvents.push({
          type: 'BEAM_TICK',
          fromX: towerPos.x,
          fromY: towerPos.y,
          toX: target.x,
          toY: target.y,
          element: stats.element,
          damage: Math.round(finalDmg),
        });
      } else {
        combatEvents.push({
          type: 'PROJECTILE_IMPACT',
          x: target.x,
          y: target.y,
          enemyId: target.id,
          damage: Math.round(finalDmg),
          isCrit,
          element: stats.element,
          aoeRadiusWu: effectiveAoeWu,
        });
      }
    } else if (delivery.mode === 'HAZARD' && delivery.hazardKind !== 'LEGO_MINI') {
      const hazardId = `h_${Math.floor(nextElapsed)}_${slotIdx}_${shotOrdinal}_${targetIdx}`;
      if (next.hazards.length >= 24) {
        next.hazards.shift();
      }
      next.hazards.push(
        spawnHazardFromTower({
          id: hazardId,
          hazardKind: delivery.hazardKind,
          slotIndex: slotIdx,
          target,
          luts,
          damage: finalDmg,
          element: stats.element,
          currentMs,
        })
      );
      combatEvents.push({
        type: 'PROJECTILE_FIRED',
        projectileId: hazardId,
        slotIndex: slotIdx,
        fromX: towerPos.x,
        fromY: towerPos.y,
        element: stats.element,
      });
    } else {
      // Projectile mode (including LEGO_MINI ally homing micro-darts)
      const projKind = delivery.mode === 'PROJECTILE' ? delivery.kind : 'HOMING';
      const speedWu = delivery.mode === 'PROJECTILE' ? delivery.speedWuPerSec : 360;
      const projId = `p_${Math.floor(nextElapsed)}_${slotIdx}_${shotOrdinal}_${targetIdx}`;
      const ccPayload = buildCcPayload(cell.towerId, cell.stars, lv, isCrit, shotOrdinal);
      const chainRem = projKind === 'CHAIN' ? Math.max(0, maxTargets - 1) : 0;

      next.projectiles.push(
        createTowerProjectile({
          id: projId,
          kind: projKind,
          slotIndex: slotIdx,
          towerId: cell.towerId,
          element: stats.element,
          origin: towerPos,
          target,
          damage: finalDmg,
          isCrit,
          aoeRadiusWu: effectiveAoeWu,
          chainRemaining: chainRem,
          speedWuPerSec: speedWu,
          ccPayload,
          elapsedMs: nextElapsed,
        })
      );

      combatEvents.push({
        type: 'PROJECTILE_FIRED',
        projectileId: projId,
        slotIndex: slotIdx,
        fromX: towerPos.x,
        fromY: towerPos.y,
        element: stats.element,
      });

      // Chain weapon fires 1 physical arcing orb that bounces in advanceProjectiles
      if (projKind === 'CHAIN') {
        shotEvents.push({
          fromSlotIndex: slotIdx,
          toEnemyId: target.id,
          toX: target.x,
          toY: target.y,
          element: stats.element,
          towerId: cell.towerId,
          damage: Math.round(finalDmg),
          isCrit,
          aoeRadiusNorm: effectiveAoeWu > 0 ? effectiveAoeWu : undefined,
        });
        break;
      }
    }

    shotEvents.push({
      fromSlotIndex: slotIdx,
      toEnemyId: target.id,
      toX: target.x,
      toY: target.y,
      element: stats.element,
      towerId: cell.towerId,
      damage: Math.round(finalDmg),
      isCrit,
      aoeRadiusNorm: effectiveAoeWu > 0 ? effectiveAoeWu : undefined,
    });

    targetIdx += 1;
  }
}

/** Advances deterministic match simulation by dtMs milliseconds in 360x480 WU. */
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
      combatEvents: [],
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
  const luts = buildChapterLuts(chapter.id, next.wave);
  const reactions: ReactionDef[] = [];
  const shotEvents: ShotEvent[] = [];
  const reactionEvents: ReactionEvent[] = [];
  const combatEvents: CombatEvent[] = [];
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

  // 1. Environmental chapter hazards & debuff expiry
  applyEnvironmentalHazards(next, chapter, prevElapsed, nextElapsed, currentMs, hasFan);

  // 2. Tower windup, cadence & firing into projectiles / hazards / beams
  for (let slotIdx = 0; slotIdx < BOARD_TOTAL_SLOTS; slotIdx += 1) {
    const cell = next.board[slotIdx];
    if (!cell || cell.kind !== 'TOWER') continue;
    if (cell.lockedUntilMs && currentMs < cell.lockedUntilMs) continue;

    const stats = getTowerStats(cell, save);
    const lv = cell.level;
    const towerPos = getSlotPosition(slotIdx, chapter.id);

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
          Math.hypot(e.x - towerPos.x, e.y - towerPos.y) <= stats.rangeWu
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
    const getInRange = (): EnemyEntity[] =>
      next.enemies.filter((enemy) => {
        if (enemy.hp <= 0 || enemy.pathProgress < 0) return false;
        if (isPureMelee && enemy.isFlying) return false;
        return Math.hypot(enemy.x - towerPos.x, enemy.y - towerPos.y) <= stats.rangeWu;
      });

    let shotCounter = 0;
    let remainingDt = dtMs;

    if (cell.windupRemainingMs && cell.windupRemainingMs > 0) {
      cell.windupRemainingMs -= remainingDt;
      if (cell.windupRemainingMs > 0) {
        continue;
      }
      remainingDt = -cell.windupRemainingMs;
      cell.windupRemainingMs = 0;

      const inRange = getInRange();
      if (inRange.length > 0) {
        executeTowerShot({
          next,
          cell,
          slotIdx,
          towerPos,
          inRange,
          stats,
          baseShotDamage,
          luts,
          voteMods,
          hasLv5Ledger,
          currentMs,
          nextElapsed,
          shotCounter: shotCounter++,
          reactions,
          reactionEvents,
          shotEvents,
          combatEvents,
        });
        cell.cooldownRemainingMs = Math.max(0, intervalMs - remainingDt);
        remainingDt = 0;
      } else {
        cell.cooldownRemainingMs = 0;
        continue;
      }
    }

    if (remainingDt > 0) {
      let cdMs: number = (cell.cooldownRemainingMs ?? 0) - remainingDt;
      while (cdMs <= 0 && shotCounter < MAX_SHOTS_PER_STEP) {
        const inRange = getInRange();
        if (inRange.length === 0) {
          cdMs = 0;
          break;
        }
        const overshoot: number = -cdMs;
        combatEvents.push({
          type: 'TOWER_WINDUP',
          slotIndex: slotIdx,
          towerId: cell.towerId,
        });
        if (overshoot < TOWER_WINDUP_MS) {
          cell.windupRemainingMs = TOWER_WINDUP_MS - overshoot;
          cdMs = 0;
          break;
        }
        const afterWindupOvershoot: number = overshoot - TOWER_WINDUP_MS;
        executeTowerShot({
          next,
          cell,
          slotIdx,
          towerPos,
          inRange,
          stats,
          baseShotDamage,
          luts,
          voteMods,
          hasLv5Ledger,
          currentMs,
          nextElapsed,
          shotCounter: shotCounter++,
          reactions,
          reactionEvents,
          shotEvents,
          combatEvents,
        });
        cdMs = intervalMs - afterWindupOvershoot;
      }
      cell.cooldownRemainingMs = cdMs;
    }
  }

  // 3. Advance flying projectiles & resolve true impacts
  advanceProjectiles({
    state: next,
    luts,
    dtMs,
    currentMs,
    reactionDmgMult: voteMods.reactionDmgMult,
    reactions,
    reactionEvents,
    combatEvents,
    applyElementalHitFn: applyElementalHit,
  });

  // 4. Advance & trigger deployed hazards (Slip traps, Paper tunnels, Teddy blockers, RC cars)
  const blockedEnemyIds = stepHazards({
    state: next,
    luts,
    dtMs,
    currentMs,
    reactionDmgMult: voteMods.reactionDmgMult,
    reactions,
    reactionEvents,
    combatEvents,
    applyElementalHitFn: applyElementalHit,
  });

  // 5. Tick active burn DOTs
  const dtSec = dtMs / 1000;
  for (const enemy of next.enemies) {
    if (enemy.hp <= 0) continue;
    if (enemy.dotBurnMs && enemy.dotBurnMs > 0 && enemy.dotBurnDps) {
      const tickMs = Math.min(dtMs, enemy.dotBurnMs);
      const burnDmg = (enemy.dotBurnDps * tickMs) / 1000;
      enemy.hp -= burnDmg;
      next.totalDamageDealt += burnDmg;
      enemy.dotBurnMs = Math.max(0, enemy.dotBurnMs - dtMs);
    }
    if (enemy.dotBurnMs !== undefined && enemy.dotBurnMs <= 0) {
      enemy.dotBurnMs = undefined;
      enemy.dotBurnDps = undefined;
    }
    if (enemy.slowUntilMs !== undefined && currentMs >= enemy.slowUntilMs) {
      enemy.slowUntilMs = undefined;
      enemy.slowFactor = undefined;
    }
  }
  void dtSec;

  if (reactions.length > 0) {
    next.reactionsTriggered += reactions.length;
  }

  // 6. Cleanup defeated enemies (exact impact coords for death bursts & bounties)
  const { defeatedCount, bossDefeated } = cleanupDefeatedEnemies(next, true, combatEvents);

  // 7. Boss skill telegraphs & activations
  triggerBossSkills(
    next,
    chapter,
    currentMs,
    dtMs,
    luts,
    hasVacuum,
    hasPanOrSpeaker,
    hasFan,
    combatEvents
  );

  // 8. Advance surviving enemies along LUT spline
  const houseHpLost = advanceEnemies(
    next,
    chapter,
    luts,
    dtMs,
    currentMs,
    blockedEnemyIds,
    combatEvents
  );

  if (next.houseHp <= 0) {
    next.isGameOver = true;
    next.lastEvent = `${t('combat:potLabel')}!`;
    return {
      state: next,
      spawnedWave,
      clearedWave,
      reactions,
      shotEvents,
      reactionEvents,
      combatEvents,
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
      next.lastEvent = t('ui:victory');
    } else {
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
    combatEvents,
    defeatedCount,
    bossDefeated,
    houseHpLost,
    bossSpawned,
  };
}
