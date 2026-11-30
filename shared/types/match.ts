import type { AnyTowerId, ElementType, ReactionDef, VoteCardDef, WeaponId } from './domain';

export type MatchMode = 'CAMPAIGN' | 'COOP' | 'TOWER' | 'FTUE' | 'DAILY';

export type TargetPriority = 'FIRST' | 'STRONGEST' | 'LOWEST_HP';

export interface OccupiedCell {
  kind: 'TOWER';
  towerId: AnyTowerId;
  stars: 1 | 2 | 3 | 4;
  level: number;
  gifted?: boolean;
  giftedBuffUntilMs?: number;
  giftedPermBuff?: boolean;
  targetPriority: TargetPriority;
  lastMovedAtMs?: number;
  lockedUntilMs?: number;
  wetUntilMs?: number;
}

export interface ClutteredCell {
  kind: 'CLUTTER';
  propName: string;
  svgPath: string;
  cleanCostGold: number;
}

export type BoardCell = OccupiedCell | ClutteredCell | null;

export interface ReinforcementSlot {
  slotIndex: 0 | 1;
  tower: OccupiedCell | null;
  senderName?: string;
  receivedAtMs?: number;
}

export interface EnemyEntity {
  id: string;
  defId: string;
  name: string;
  svgPath: string;
  hp: number;
  maxHp: number;
  speed: number;
  armor: number;
  isBoss: boolean;
  isFlying?: boolean;
  isMiniSpawn?: boolean;
  bossSkillCooldownMs?: number;
  bossDebtMarked?: boolean;
  pathProgress: number;
  x: number;
  y: number;
  statuses: Partial<Record<ElementType, number>>;
  stunUntilMs: number;
}

export interface ShotEvent {
  fromSlotIndex: number;
  fromPartner?: boolean;
  toEnemyId: string;
  toX: number;
  toY: number;
  element: ElementType;
  towerId: AnyTowerId | 'cannon';
  damage: number;
  isCrit?: boolean;
  aoeRadiusNorm?: number;
}

export interface ReactionEvent {
  reaction: ReactionDef;
  x: number;
  y: number;
}

export interface WavePreviewInfo {
  wave: number;
  totalCount: number;
  flyingCount: number;
  armoredCount: number;
  bossName?: string;
  isBreather: boolean;
  summary: string;
}

export interface DailyChallengeInfo {
  dayKey: string;
  seed: number;
  chapterId: number;
  chapterName: string;
  title: string;
  modifierCardId: string;
  modifierName: string;
  modifierDesc: string;
}

export interface MatchState {
  matchSeed: number;
  chapterId: number;
  mode: MatchMode;
  towerFloor: number;
  wave: number;
  maxWaves: number;
  houseHp: number;
  maxHouseHp: number;
  gold: number;
  summonCost: number;
  moveCooldownUntilMs: number;
  reinforcementCooldownUntilMs: number;
  sharedUltimateGauge: number;
  activeVoteCards: string[];
  pendingVoteOptions?: VoteCardDef[];
  voteRerolled?: boolean;
  board: BoardCell[];
  reinforcements: [ReinforcementSlot, ReinforcementSlot];
  enemies: EnemyEntity[];
  totalDamageDealt: number;
  reactionsTriggered: number;
  enemiesDefeated: number;
  cannonContribution: number;
  isPaused: boolean;
  isVictory: boolean;
  isGameOver: boolean;
  elapsedMs: number;
  lastEvent?: string;
}

export type MatchAction =
  | { type: 'SUMMON'; preferredWeaponId?: WeaponId }
  | { type: 'MERGE'; fromIndex: number; toIndex: number; fromReinforcementSlot?: 0 | 1 }
  | { type: 'MOVE'; fromIndex: number; toIndex: number; payGoldOverride?: boolean }
  | { type: 'SELL_TOWER'; index: number }
  | { type: 'CLEAN_CLUTTER'; index: number }
  | { type: 'CALL_WAVE_EARLY' }
  | { type: 'SEND_TOWER'; fromIndex: number; tower?: OccupiedCell }
  | { type: 'RECEIVE_REINFORCEMENT'; slotIndex?: 0 | 1; tower: OccupiedCell; senderName: string }
  | {
      type: 'PARTNER_SHOOT';
      partnerSlot?: number;
      towerId?: WeaponId;
      stars?: 1 | 2 | 3;
      damage?: number;
      element?: ElementType;
    }
  | { type: 'SEND_GOLD'; amount: number }
  | { type: 'FUND_CANNON'; amount: number }
  | { type: 'BONK'; senderName?: string }
  | { type: 'VOTE_CARD'; cardId: string }
  | { type: 'REROLL_VOTE' }
  | { type: 'ULTIMATE' }
  | { type: 'SET_PRIORITY'; index: number; priority: TargetPriority }
  | { type: 'AUTO_MERGE_TICK' }
  | { type: 'PING'; senderName?: string };
