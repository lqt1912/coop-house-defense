import {
  DEFAULT_HIT_RADIUS_WU,
  DEFAULT_PROJECTILE_SPEED_WU,
  RANGE_PX_TO_WU,
} from '../constants';
import { FUSION_MAP, WEAPON_MAP } from '../data/weapons';
import type {
  AnyTowerId,
  ElementType,
  EnemyEntity,
  FusionId,
  HazardKind,
  OccupiedCell,
  PlayerSaveData,
  ProjectileEntity,
  ProjectileKind,
  WeaponId,
} from '../protocol';

export interface TowerCombatStats {
  baseAtk: number;
  attackSpeed: number;
  rangeWu: number;
  critChance: number;
  critMult: number;
  element: ElementType;
  aoeRadiusWu: number;
  chainTargets: number;
  gearAtkPct: number;
  gearSpdPct: number;
  masteryLevel: number;
}

export type WeaponDeliveryMode =
  | { mode: 'PROJECTILE'; kind: ProjectileKind; speedWuPerSec: number }
  | { mode: 'INSTANT_MELEE_CONE' }
  | { mode: 'INSTANT_BEAM' }
  | { mode: 'HAZARD'; hazardKind: HazardKind };

export const PURE_MELEE_IDS = new Set<AnyTowerId>([
  'duster',
  'pan',
  'teddy',
  'soap',
  'toothbrush',
]);

export function getTowerStats(tower: OccupiedCell, save: PlayerSaveData): TowerCombatStats {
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
        fusion.id === 'blackhole_pot' ? 125 : fusion.id === 'thunder_bath' ? 130 : 95;
      const fusionChains =
        fusion.id === 'kitchen_reactor' ? 6 : fusion.id === 'toy_train' ? 5 : 4;
      const fusionCritMult = fusion.id === 'parent_combo' ? 3.2 : 2.2;
      return {
        baseAtk: fusion.baseAtk,
        attackSpeed: fusion.attackSpeed,
        rangeWu: fusion.rangePx * RANGE_PX_TO_WU,
        critChance: fusion.id === 'parent_combo' ? 0.35 : 0.25,
        critMult: fusionCritMult,
        element: fusion.element,
        aoeRadiusWu: fusionAoe * RANGE_PX_TO_WU,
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
    rangeWu: starForm.attackRangePx * RANGE_PX_TO_WU,
    critChance: weapon.critChance,
    critMult: weapon.critMult,
    element: weapon.element,
    aoeRadiusWu: (weapon.aoeRadiusPx ?? 0) * RANGE_PX_TO_WU,
    chainTargets: weapon.chainTargets ?? 1,
    gearAtkPct,
    gearSpdPct,
    masteryLevel,
  };
}

export function getWeaponDeliveryMode(towerId: AnyTowerId): WeaponDeliveryMode {
  switch (towerId) {
    case 'duster':
    case 'toothbrush':
      return { mode: 'INSTANT_MELEE_CONE' };
    case 'induction':
    case 'shower':
    case 'kitchen_reactor':
      return { mode: 'INSTANT_BEAM' };
    case 'cooker':
    case 'blackhole_pot':
      return { mode: 'PROJECTILE', kind: 'MORTAR_AOE', speedWuPerSec: 270 };
    case 'pan':
    case 'microwave':
    case 'storm_duck':
    case 'thunder_bath':
      return { mode: 'PROJECTILE', kind: 'CHAIN', speedWuPerSec: 390 };
    case 'sandal':
    case 'parent_combo':
      return { mode: 'PROJECTILE', kind: 'BOOMERANG', speedWuPerSec: 400 };
    case 'spinner':
      return { mode: 'PROJECTILE', kind: 'PIERCE_PATH', speedWuPerSec: 290 };
    case 'soap':
      return { mode: 'HAZARD', hazardKind: 'SLIP_TRAP' };
    case 'tp_roll':
      return { mode: 'HAZARD', hazardKind: 'PAPER_TUNNEL' };
    case 'teddy':
    case 'immortal_bear':
      return { mode: 'HAZARD', hazardKind: 'TEDDY_BLOCKER' };
    case 'rc_car':
    case 'toy_train':
      return { mode: 'HAZARD', hazardKind: 'RC_CAR' };
    case 'lego':
      return { mode: 'HAZARD', hazardKind: 'LEGO_MINI' };
    default:
      return { mode: 'PROJECTILE', kind: 'HOMING', speedWuPerSec: DEFAULT_PROJECTILE_SPEED_WU };
  }
}

export function buildCcPayload(
  towerId: AnyTowerId,
  stars: 1 | 2 | 3 | 4,
  lv: number,
  isCrit: boolean,
  shotOrdinal: number
): ProjectileEntity['ccPayload'] | undefined {
  switch (towerId) {
    case 'duck':
      return { stunMs: lv >= 5 ? 750 : 550 };
    case 'fan':
      return {
        knockbackWu: lv >= 5 || stars >= 2 ? 22 : 12,
        stunMs: lv >= 15 ? 400 : undefined,
      };
    case 'duster':
      return lv >= 10 && isCrit ? { knockbackWu: 20 } : undefined;
    case 'cooker':
      return lv >= 5 ? { armorBreakPct: 25 } : undefined;
    case 'boba':
      return {
        slowPct: lv >= 5 ? 0.45 : 0.35,
        slowMs: lv >= 5 ? 2400 : 1800,
        armorBreakPct: lv >= 15 ? 8 : undefined,
      };
    case 'spray':
      return { dotBurnMs: 3000, dotBurnDps: 18 * (lv >= 5 ? 1.5 : 1) };
    case 'ac': {
      const freezeEvery = lv >= 5 ? 3 : 4;
      if (shotOrdinal % freezeEvery === 0) {
        return { stunMs: 1200, freezeStack: true, armorBreakPct: lv >= 10 ? 8 : undefined };
      }
      return { freezeStack: true, slowPct: 0.25, slowMs: 1400 };
    }
    case 'speaker':
      return { slowPct: 0.25, slowMs: 1600 };
    case 'vacuum':
    case 'blackhole_pot':
      return { pullToCenterDistWu: 28 };
    case 'ledger':
      return { debtMark: true };
    case 'storm_duck':
      return { stunMs: 850, knockbackWu: 22 };
    case 'freeze_ping':
      return { stunMs: 1400, knockbackWu: 55 };
    case 'boba_disco':
      return { stunMs: 600, slowPct: 0.5, slowMs: 2000 };
    case 'royal_tp_storm':
      return { stunMs: 1200, knockbackWu: 15 };
    default:
      return undefined;
  }
}

export function createTowerProjectile(params: {
  id: string;
  kind: ProjectileKind;
  slotIndex: number;
  towerId: AnyTowerId | 'cannon';
  element: ElementType;
  origin: { x: number; y: number };
  target: EnemyEntity;
  damage: number;
  isCrit: boolean;
  aoeRadiusWu: number;
  chainRemaining: number;
  speedWuPerSec: number;
  ccPayload?: ProjectileEntity['ccPayload'];
  elapsedMs: number;
}): ProjectileEntity {
  return {
    id: params.id,
    kind: params.kind,
    sourceSlot: params.slotIndex,
    towerId: params.towerId,
    element: params.element,
    x: params.origin.x,
    y: params.origin.y,
    zArcWu: 0,
    startX: params.origin.x,
    startY: params.origin.y,
    targetEnemyId: params.target.id,
    targetX: params.target.x,
    targetY: params.target.y,
    pathDistWu: params.target.distWu ?? 0,
    laneIndex: params.target.laneIndex ?? 0,
    speedWuPerSec: params.speedWuPerSec,
    hitRadiusWu: DEFAULT_HIT_RADIUS_WU,
    damage: params.damage,
    isCrit: params.isCrit,
    aoeRadiusWu: params.aoeRadiusWu,
    chainRemaining: params.chainRemaining,
    visitedEnemyIds: [],
    ccPayload: params.ccPayload,
    spawnedAtMs: params.elapsedMs,
    maxLifetimeMs: 2600,
  };
}
