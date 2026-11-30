import { VOTE_CARD_MAP } from '../data/chapters';
import { TOWER_DAILY_COIN_CAP, TOWER_DAILY_DUST_CAP } from '../protocol';
import type { EnemyEntity, GearItem } from '../protocol';

export const STAR_ATK_MULT: Record<1 | 2 | 3 | 4, number> = {
  1: 1.0,
  2: 2.3,
  3: 5.4,
  4: 14.0,
};

export const STAR_SPD_MULT: Record<1 | 2 | 3 | 4, number> = {
  1: 1.0,
  2: 1.12,
  3: 1.28,
  4: 1.45,
};

export interface VoteModifiers {
  atkMult: number;
  speedMult: number;
  summonDiscountGold: number;
  reactionDmgMult: number;
  extraChainTargets: number;
  doubleStarChance: number;
}

/** Linear tower damage formula combining star tier, meta level, mastery, gear, skins, and vote buffs. */
export function calculateTowerDamage(params: {
  baseAtk: number;
  stars: 1 | 2 | 3 | 4;
  metaLevel: number;
  masteryLevel: number;
  gearBonusPct: number;
  inMatchBuffMult: number;
  skinCount?: number;
}): number {
  const starMult = STAR_ATK_MULT[params.stars];
  const clampedLv = Math.max(1, params.metaLevel);
  const metaBonus = Math.min(0.84, Math.max(0, 0.06 * (clampedLv - 1)));
  const masteryPct = Math.min(0.35, Math.max(0, params.masteryLevel * 0.0035));
  const gearPct = Math.min(0.8, Math.max(0, params.gearBonusPct / 100));
  const skinMult = 1 + Math.max(0, (params.skinCount ?? 0) * 0.03);
  const raw =
    params.baseAtk *
    starMult *
    (1 + metaBonus + masteryPct + gearPct) *
    Math.max(0, params.inMatchBuffMult) *
    skinMult;
  return Math.round(raw * 10000) / 10000;
}

/** Gold refunded when selling a tower on the board (min 15g). */
export function calculateSellRefund(summonCost: number, stars: 1 | 2 | 3 | 4): number {
  return Math.max(15, Math.round(summonCost * 0.55 * stars));
}

/** Gold bounty awarded for defeating an enemy scaled by wave and chapter. */
export function getEnemyKillBounty(
  enemy: Pick<EnemyEntity, 'isBoss' | 'isMiniSpawn'>,
  wave: number,
  chapterId: number
): number {
  if (enemy.isMiniSpawn) return 4;
  if (enemy.isBoss) return 60 + wave * 6 + (chapterId - 1) * 10;
  return 12 + Math.floor(wave * 1.5) + (chapterId - 1) * 2;
}

/** EXP required in-match to advance from `level` to `level + 1`. */
export function getExpForNextLevel(level: number): number {
  return 80 + Math.max(0, level - 1) * 85;
}

/** Match EXP awarded on enemy defeat to drive in-match tactical card drafts. */
export function getEnemyKillExp(
  enemy: Pick<EnemyEntity, 'isBoss' | 'isMiniSpawn' | 'armor' | 'isFlying'>
): number {
  if (enemy.isBoss) return 55;
  if (enemy.isMiniSpawn) return 4;
  if (enemy.armor > 0 || enemy.isFlying) return 16;
  return 12;
}

/** Aggregates active tactical vote card multipliers and discounts. */
export function getVoteModifiers(activeVoteCards: string[]): VoteModifiers {
  let atkMult = 1;
  let speedMult = 1;
  let summonDiscountGold = 0;
  let reactionDmgMult = 1;
  let extraChainTargets = 0;
  let doubleStarChance = 0;

  for (const cardId of activeVoteCards) {
    const card = VOTE_CARD_MAP[cardId];
    if (!card) continue;
    if (card.atkMult) atkMult *= card.atkMult;
    if (card.speedMult) speedMult *= card.speedMult;
    if (card.summonDiscountGold) summonDiscountGold += card.summonDiscountGold;
    if (card.reactionDmgMult) reactionDmgMult *= card.reactionDmgMult;
    if (card.extraChainTargets) extraChainTargets += card.extraChainTargets;
    if (card.doubleStarChance) doubleStarChance += card.doubleStarChance;
  }

  return {
    atkMult: Math.max(0.3, atkMult),
    speedMult: Math.max(0.3, speedMult),
    summonDiscountGold: Math.max(0, summonDiscountGold),
    reactionDmgMult: Math.max(0.5, reactionDmgMult),
    extraChainTargets: Math.max(0, extraChainTargets),
    doubleStarChance: Math.min(0.85, Math.max(0, doubleStarChance)),
  };
}

const RARITY_UPGRADE_SCALE: Record<GearItem['rarity'], number> = {
  COMMON: 1.0,
  RARE: 1.25,
  EPIC: 1.5,
  LEGENDARY: 1.8,
  MYTHIC: 2.2,
};

/** Upgrades a gear item using dust, guaranteeing success on the 6th attempt (pityCounter >= 5). */
export function upgradeGearWithPity(
  item: GearItem,
  availableDust: number,
  rng?: () => number
): {
  item: GearItem;
  dustCost: number;
  remainingDust: number;
  upgraded: boolean;
  pityTriggered: boolean;
  error?: string;
} {
  if (item.level >= 15) {
    return {
      item,
      dustCost: 0,
      remainingDust: availableDust,
      upgraded: false,
      pityTriggered: false,
      error: 'Phụ kiện đã đạt cấp tối đa +15!',
    };
  }

  const dustCost = 10 + item.level * 8;
  if (availableDust < dustCost) {
    return {
      item,
      dustCost,
      remainingDust: availableDust,
      upgraded: false,
      pityTriggered: false,
      error: 'Không đủ Bụi Gia Dụng để cường hóa!',
    };
  }

  const successChance =
    item.level < 4
      ? 0.9
      : item.level < 7
        ? 0.7
        : item.level < 10
          ? 0.5
          : item.level < 13
            ? 0.35
            : 0.25;

  const pityTriggered = item.pityCounter >= 5;
  const roll = (rng ?? Math.random)();
  const upgraded = pityTriggered || roll < successChance;
  const remainingDust = availableDust - dustCost;

  if (!upgraded) {
    return {
      item: {
        ...item,
        pityCounter: item.pityCounter + 1,
      },
      dustCost,
      remainingDust,
      upgraded: false,
      pityTriggered: false,
    };
  }

  const scale = RARITY_UPGRADE_SCALE[item.rarity] ?? 1;
  const atkGain = Math.max(1, Math.round(2 * scale));
  const spdGain = item.level % 2 === 0 ? 1 : 0;

  return {
    item: {
      ...item,
      level: item.level + 1,
      pityCounter: 0,
      atkBonusPct: item.atkBonusPct + atkGain,
      speedBonusPct: item.speedBonusPct + spdGain,
    },
    dustCost,
    remainingDust,
    upgraded: true,
    pityTriggered,
  };
}

/** Computes tower floor rewards with 100% rate on new floors or 25% repeat rate past daily caps. */
export function computeTowerDailyRewards(params: {
  floor: number;
  isNewFloor: boolean;
  earnedCoinsToday: number;
  earnedDustToday: number;
}): { coins: number; dust: number; ratePct: 100 | 25 } {
  const safeFloor = Math.max(1, Math.floor(params.floor));
  const baseCoins = 120 + safeFloor * 18;
  const baseDust = 8 + Math.floor(safeFloor * 0.8);

  if (params.isNewFloor) {
    return {
      coins: baseCoins,
      dust: baseDust,
      ratePct: 100,
    };
  }

  const coinCapped = params.earnedCoinsToday >= TOWER_DAILY_COIN_CAP;
  const dustCapped = params.earnedDustToday >= TOWER_DAILY_DUST_CAP;
  const overDailyCap = coinCapped || dustCapped;

  const coins = coinCapped ? Math.round(baseCoins * 0.25) : baseCoins;
  const dust = dustCapped ? Math.max(1, Math.round(baseDust * 0.25)) : baseDust;

  return {
    coins,
    dust,
    ratePct: overDailyCap ? 25 : 100,
  };
}
