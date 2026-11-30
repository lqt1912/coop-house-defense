import { ALL_WEAPON_IDS, DEFAULT_INITIAL_WEAPONS } from './constants';
import type { WeaponId } from './types/domain';
import type { PlayerSaveData, PlayerWeaponProgress } from './types/meta';

export * from './constants';
export * from './types/domain';
export * from './types/match';
export * from './types/meta';

export function createDefaultSaveData(nowMs = Date.now()): PlayerSaveData {
  const starterUnlocked = new Set<WeaponId>([
    ...DEFAULT_INITIAL_WEAPONS,
    'duster',
    'pan',
  ]);
  const weapons: Record<string, PlayerWeaponProgress> = {};
  for (const id of ALL_WEAPON_IDS) {
    weapons[id] = {
      unlocked: starterUnlocked.has(id),
      level: 1,
      masteryXp: 0,
      prestigeCount: 0,
    };
  }

  const dayKey = new Date(nowMs + 7 * 3600 * 1000).toISOString().slice(0, 10);

  return {
    weapons,
    decks: [
      ['duck', 'sandal', 'fan', 'cooker', 'boba', 'soap'],
      ['duck', 'fan', 'cooker', 'boba', 'sandal', 'duster'],
      ['duck', 'sandal', 'fan', 'soap', 'cooker', 'pan'],
    ],
    activeDeckIndex: 0,
    gear: [
      {
        id: 'gear_starter_1',
        name: 'Tay Cầm Nhựa Dẻo',
        slot: 'HANDLE',
        rarity: 'COMMON',
        level: 1,
        pityCounter: 0,
        atkBonusPct: 6,
        speedBonusPct: 3,
        equippedTo: 'duck',
      },
    ],
    skins: ['skin_duck_classic'],
    questStep: 1,
    ftueCompleted: false,
    afkClaimedAtMs: Math.max(0, nowMs - 3_600_000),
    petInteractAtMs: 0,
    towerDailyCoinsEarned: 0,
    towerDailyDustEarned: 0,
    towerDayKey: dayKey,
    dailyDayKey: dayKey,
    dailyBestScore: 0,
    settings: {
      sfxMuted: false,
      bgmMuted: false,
      batterySaver30Fps: false,
      autoMergeTower: true,
      loopTowerFloor: true,
      reduceMotion: false,
      language: 'vi',
    },
  };
}
