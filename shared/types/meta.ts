import type { SupportedLocale, WeaponId } from './domain';
import type { MatchAction } from './match';

export type LeaderboardMode = 'tower' | 'coop' | 'daily';

export interface GearItem {
  id: string;
  name: string;
  slot: 'HANDLE' | 'SPICE' | 'CHARM';
  rarity: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY' | 'MYTHIC';
  level: number;
  pityCounter: number;
  atkBonusPct: number;
  speedBonusPct: number;
  equippedTo?: WeaponId;
}

export interface PlayerWeaponProgress {
  unlocked: boolean;
  level: number;
  masteryXp: number;
  prestigeCount: number;
  skinId?: string;
}

export interface PlayerSaveData {
  weapons: Record<string, PlayerWeaponProgress>;
  decks: [WeaponId[], WeaponId[], WeaponId[]];
  activeDeckIndex: 0 | 1 | 2;
  gear: GearItem[];
  skins: string[];
  questStep: number;
  ftueCompleted: boolean;
  afkClaimedAtMs: number;
  petInteractAtMs: number;
  towerDailyCoinsEarned: number;
  towerDailyDustEarned: number;
  towerDayKey: string;
  dailyDayKey?: string;
  dailyBestScore?: number;
  coupleCode?: string;
  partnerNickname?: string;
  lastCoupleMealDayKey?: string;
  settings: {
    sfxMuted: boolean;
    batterySaver30Fps: boolean;
    autoMergeTower: boolean;
    loopTowerFloor: boolean;
    reduceMotion?: boolean;
    bgmMuted?: boolean;
    language?: SupportedLocale;
  };
}

export interface BootResponse {
  playerId: string;
  nickname: string;
  recoveryCode: string;
  hasPin: boolean;
  googleLinked: boolean;
  coins: number;
  gems: number;
  dust: number;
  tickets: number;
  highestChapter: number;
  highestTowerFloor: number;
  saveData: PlayerSaveData;
  saveVersion: number;
  stateSig: string;
  serverTimeMs: number;
  sessionToken?: string;
}

export interface SyncRequest {
  playerId: string;
  nickname?: string;
  coins: number;
  gems: number;
  dust: number;
  tickets: number;
  highestChapter: number;
  highestTowerFloor: number;
  saveData: PlayerSaveData;
  saveVersion: number;
  stateSig: string;
}

export interface LeaderboardEntry {
  userId: string;
  nickname: string;
  partnerNickname: string;
  mode: LeaderboardMode;
  score: number;
  updatedAt: number;
}

export interface WSRelayMessage {
  kind:
    | 'ROOM_STATE'
    | 'PLAYER_ACTION'
    | 'BOT_EVENT'
    | 'PLAYER_RECONNECTED'
    | 'PLAYER_DISCONNECTED'
    | 'ERROR';
  roomCode: string;
  senderId: string;
  senderName: string;
  action?: MatchAction;
  peers?: string[];
  hasBotPartner?: boolean;
  message?: string;
  eventKey?: string;
  eventParams?: Record<string, string | number>;
  ts: number;
}
