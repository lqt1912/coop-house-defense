import type {
  AnyTowerId,
  ElementType,
  I18nMessage,
  ReactionDef,
  ReactionId,
  VoteCardDef,
  WeaponId,
} from './domain';

export type MatchMode = 'CAMPAIGN' | 'COOP' | 'TOWER' | 'FTUE' | 'DAILY';

export type TargetPriority = 'FIRST' | 'STRONGEST' | 'LOWEST_HP';

export type ProjectileKind = 'HOMING' | 'MORTAR_AOE' | 'CHAIN' | 'PIERCE_PATH' | 'BOOMERANG';

export type HazardKind = 'SLIP_TRAP' | 'PAPER_TUNNEL' | 'TEDDY_BLOCKER' | 'RC_CAR' | 'LEGO_MINI';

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
  cooldownRemainingMs?: number;
  windupRemainingMs?: number;
  pendingTargetId?: string;
  beamTargetId?: string;
  beamRampMs?: number;
  shotsFiredCount?: number;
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
  laneIndex?: number;
  distWu?: number;
  x: number;
  y: number;
  statuses: Partial<Record<ElementType, number>>;
  stunUntilMs: number;
  slowUntilMs?: number;
  slowFactor?: number;
  reverseUntilMs?: number;
  freezeStacks?: number;
  dotBurnMs?: number;
  dotBurnDps?: number;
}

export interface ProjectileEntity {
  id: string;
  kind: ProjectileKind;
  sourceSlot: number;
  fromPartner?: boolean;
  towerId: AnyTowerId | 'cannon';
  element: ElementType;
  x: number;
  y: number;
  zArcWu: number;
  startX: number;
  startY: number;
  targetEnemyId: string | null;
  targetX: number;
  targetY: number;
  pathDistWu?: number;
  laneIndex: number;
  speedWuPerSec: number;
  hitRadiusWu: number;
  damage: number;
  isCrit: boolean;
  aoeRadiusWu: number;
  chainRemaining: number;
  visitedEnemyIds: string[];
  ccPayload?: {
    stunMs?: number;
    slowPct?: number;
    slowMs?: number;
    knockbackWu?: number;
    freezeStack?: boolean;
    panicReverseMs?: number;
    armorBreakPct?: number;
    debtMark?: boolean;
    pullToCenterDistWu?: number;
    dotBurnMs?: number;
    dotBurnDps?: number;
  };
  spawnedAtMs: number;
  maxLifetimeMs: number;
}

export interface HazardEntity {
  id: string;
  kind: HazardKind;
  ownerSlot: number;
  laneIndex: number;
  pathDistWu: number;
  x: number;
  y: number;
  radiusWu: number;
  hp?: number;
  maxHp?: number;
  triggersRemaining: number;
  expiresAtMs: number;
  element: ElementType;
  damage: number;
}

export type CombatEvent =
  | { type: 'TOWER_WINDUP'; slotIndex: number; towerId: AnyTowerId | 'cannon' }
  | {
      type: 'PROJECTILE_FIRED';
      projectileId: string;
      slotIndex: number;
      fromX: number;
      fromY: number;
      element: ElementType;
    }
  | {
      type: 'PROJECTILE_IMPACT';
      x: number;
      y: number;
      enemyId: string;
      damage: number;
      isCrit: boolean;
      element: ElementType;
      aoeRadiusWu: number;
    }
  | {
      type: 'BEAM_TICK';
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      element: ElementType;
      damage: number;
    }
  | { type: 'REACTION_TRIGGERED'; reactionId: ReactionId; reaction: ReactionDef; x: number; y: number }
  | { type: 'ENEMY_KILLED'; enemyId: string; x: number; y: number; bountyGold: number; isBoss: boolean }
  | { type: 'BOSS_TELEGRAPH'; enemyId: string; x: number; y: number; hintKey: string }
  | { type: 'BOSS_SKILL_CAST'; enemyId: string; skillKey: string }
  | { type: 'BOSS_SKILL_INTERRUPTED'; enemyId: string; x: number; y: number }
  | { type: 'HOUSE_HIT'; damage: number; remainingHp: number }
  | { type: 'LEVEL_UP'; level: number };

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
  dailyThemeIndex?: number;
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
  matchLevel: number;
  matchExp: number;
  matchNextExp: number;
  pendingLevelUps?: number;
  activeVoteCards: string[];
  pendingVoteOptions?: VoteCardDef[];
  voteRerolled?: boolean;
  board: BoardCell[];
  reinforcements: [ReinforcementSlot, ReinforcementSlot];
  enemies: EnemyEntity[];
  projectiles?: ProjectileEntity[];
  hazards?: HazardEntity[];
  totalDamageDealt: number;
  reactionsTriggered: number;
  enemiesDefeated: number;
  cannonContribution: number;
  isPaused: boolean;
  isVictory: boolean;
  isGameOver: boolean;
  elapsedMs: number;
  lastEvent?: string;
  lastEventMsg?: I18nMessage;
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
