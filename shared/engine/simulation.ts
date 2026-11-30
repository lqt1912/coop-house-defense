import { CHAPTER_MAP, CLUTTER_PROPS } from '../data/chapters';
import { BOARD_TOTAL_SLOTS } from '../protocol';
import type { BoardCell, MatchMode, MatchState } from '../protocol';
import { getExpForNextLevel } from './economy';
import { computeDailyMenuConfig, getVnDayKeyShared } from './rng';

export * from './rng';
export * from './pathing';
export * from './spline';
export * from './weapons';
export * from './projectiles';
export * from './hazards';
export * from './economy';
export * from './waves';
export * from './actions';
export * from './step';

/** Initializes a fresh deterministic MatchState for any supported game mode. */
export function createInitialMatchState(opts: {
  matchSeed?: number;
  chapterId?: number;
  mode?: MatchMode;
  towerFloor?: number;
  nowMs?: number;
}): MatchState {
  const mode: MatchMode = opts.mode ?? 'CAMPAIGN';
  const daily =
    mode === 'DAILY'
      ? computeDailyMenuConfig(
          opts.nowMs !== undefined ? getVnDayKeyShared(opts.nowMs) : getVnDayKeyShared()
        )
      : undefined;

  const chapterId = opts.chapterId ?? daily?.chapterId ?? 1;
  const matchSeed = opts.matchSeed ?? daily?.seed ?? 1;
  const towerFloor = opts.towerFloor ?? 1;
  const chapter = CHAPTER_MAP[chapterId] ?? CHAPTER_MAP[1];

  const board: BoardCell[] = new Array<BoardCell>(BOARD_TOTAL_SLOTS).fill(null);
  for (let i = 0; i < CLUTTER_PROPS.length; i += 1) {
    const slotIdx = 9 + i;
    const prop = CLUTTER_PROPS[i];
    if (slotIdx < BOARD_TOTAL_SLOTS) {
      board[slotIdx] = {
        kind: 'CLUTTER',
        propName: prop.propName,
        svgPath: prop.svgPath,
        cleanCostGold: prop.cleanCostGold,
      };
    }
  }

  const maxWaves =
    mode === 'DAILY' ? 12 : mode === 'FTUE' || mode === 'TOWER' ? 5 : chapter.waves;

  return {
    matchSeed,
    chapterId: chapter.id,
    mode,
    towerFloor,
    wave: 1,
    maxWaves,
    houseHp: 20,
    maxHouseHp: 20,
    gold: 180,
    summonCost: 30,
    moveCooldownUntilMs: 0,
    reinforcementCooldownUntilMs: 0,
    sharedUltimateGauge: 0,
    matchLevel: 1,
    matchExp: 0,
    matchNextExp: getExpForNextLevel(1),
    pendingLevelUps: 0,
    activeVoteCards: daily ? [daily.modifierCardId] : [],
    board,
    reinforcements: [
      { slotIndex: 0, tower: null },
      { slotIndex: 1, tower: null },
    ],
    enemies: [],
    projectiles: [],
    hazards: [],
    totalDamageDealt: 0,
    reactionsTriggered: 0,
    enemiesDefeated: 0,
    cannonContribution: 0,
    isPaused: false,
    isVictory: false,
    isGameOver: false,
    elapsedMs: 0,
    lastEvent: daily?.title,
  };
}
