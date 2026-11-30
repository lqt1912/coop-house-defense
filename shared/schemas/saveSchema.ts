import * as v from 'valibot';
import { ALL_WEAPON_IDS } from '../constants';

const WeaponIdSchema = v.picklist(ALL_WEAPON_IDS as [string, ...string[]]);

export const GearItemSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(80)),
  slot: v.picklist(['HANDLE', 'SPICE', 'CHARM', 'LID']),
  rarity: v.picklist(['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC']),
  level: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(15)),
  pityCounter: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(10)),
  atkBonusPct: v.pipe(v.number(), v.minValue(0), v.maxValue(200)),
  speedBonusPct: v.pipe(v.number(), v.minValue(0), v.maxValue(200)),
  equippedTo: v.optional(WeaponIdSchema),
});

export const PlayerWeaponProgressSchema = v.object({
  unlocked: v.boolean(),
  level: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(15)),
  masteryXp: v.pipe(v.number(), v.minValue(0), v.maxValue(10_000_000)),
  prestigeCount: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(100)),
  skinId: v.optional(v.string()),
});

export const SettingsSchema = v.object({
  sfxMuted: v.boolean(),
  bgmMuted: v.optional(v.boolean(), false),
  batterySaver30Fps: v.boolean(),
  autoMergeTower: v.boolean(),
  loopTowerFloor: v.boolean(),
  reduceMotion: v.optional(v.boolean(), false),
  language: v.optional(v.picklist(['vi', 'en']), 'vi'),
});

export const SaveDataSchema = v.object({
  weapons: v.record(v.string(), PlayerWeaponProgressSchema),
  decks: v.tuple([
    v.array(WeaponIdSchema),
    v.array(WeaponIdSchema),
    v.array(WeaponIdSchema),
  ]),
  activeDeckIndex: v.picklist([0, 1, 2]),
  gear: v.array(GearItemSchema),
  skins: v.array(v.string()),
  questStep: v.pipe(v.number(), v.integer(), v.minValue(1)),
  ftueCompleted: v.boolean(),
  afkClaimedAtMs: v.pipe(v.number(), v.minValue(0)),
  petInteractAtMs: v.pipe(v.number(), v.minValue(0)),
  towerDailyCoinsEarned: v.pipe(v.number(), v.minValue(0), v.maxValue(10_000_000)),
  towerDailyDustEarned: v.pipe(v.number(), v.minValue(0), v.maxValue(1_000_000)),
  towerDayKey: v.pipe(v.string(), v.minLength(1), v.maxLength(32)),
  dailyDayKey: v.optional(v.pipe(v.string(), v.minLength(1), v.maxLength(32))),
  dailyBestScore: v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(1_000_000))),
  coupleCode: v.optional(v.string()),
  partnerNickname: v.optional(v.string()),
  lastCoupleMealDayKey: v.optional(v.string()),
  settings: SettingsSchema,
});

export const SyncRequestSchema = v.object({
  playerId: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  nickname: v.optional(v.pipe(v.string(), v.maxLength(32))),
  coins: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(10_000_000)),
  gems: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(1_000_000)),
  dust: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(1_000_000)),
  tickets: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(100_000)),
  highestChapter: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(8)),
  highestTowerFloor: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(99_999)),
  saveData: SaveDataSchema,
  saveVersion: v.pipe(v.number(), v.integer(), v.minValue(0)),
  stateSig: v.pipe(v.string(), v.minLength(16)),
});
