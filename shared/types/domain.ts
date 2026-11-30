export type ElementType = 'HEAT' | 'COLD' | 'WET' | 'SPICE' | 'SOUND' | 'PHYS';

export type ReactionId =
  | 'BOIL_EXPLOSION'
  | 'THERMAL_CRACK'
  | 'SPICY_BOMB'
  | 'SONIC_SPLASH'
  | 'AROMA_SHOCK';

export interface ReactionDef {
  id: ReactionId;
  name: string;
  trigger: [ElementType, ElementType];
  effectSummary: string;
  damageMult: number;
  armorBreakPct?: number;
  stunSec?: number;
  splashRadius?: number;
}

export type WeaponId =
  | 'duck'
  | 'sandal'
  | 'fan'
  | 'duster'
  | 'boba'
  | 'cooker'
  | 'pan'
  | 'piggy'
  | 'vacuum'
  | 'speaker'
  | 'spray'
  | 'ac'
  | 'router'
  | 'induction'
  | 'microwave'
  | 'ledger'
  | 'rc_car'
  | 'teddy'
  | 'lego'
  | 'spinner'
  | 'soap'
  | 'shower'
  | 'toothbrush'
  | 'tp_roll';

export type FusionId =
  | 'storm_duck'
  | 'blackhole_pot'
  | 'parent_combo'
  | 'boba_disco'
  | 'freeze_ping'
  | 'kitchen_reactor'
  | 'toy_train'
  | 'thunder_bath'
  | 'immortal_bear'
  | 'royal_tp_storm';

export type AnyTowerId = WeaponId | FusionId;

export type WeaponGroup = 'MELEE' | 'RANGED' | 'MAGIC' | 'SUPPORT';
export type WeaponRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';

export interface WeaponStarForm {
  star: 1 | 2 | 3;
  name: string;
  title: string;
  svgPath: string;
  attackRangePx: number;
  attackIntervalSec: number;
}

export interface WeaponDef {
  id: WeaponId;
  code: string;
  name: string;
  rarity: WeaponRarity;
  group: WeaponGroup;
  element: ElementType;
  baseAtk: number;
  attackSpeed: number;
  rangePx: number;
  critChance: number;
  critMult: number;
  ccSummary: string;
  aoeRadiusPx?: number;
  chainTargets?: number;
  starForms: [WeaponStarForm, WeaponStarForm, WeaponStarForm];
  passives: {
    lv5: string;
    lv10: string;
    lv15: string;
  };
  description: string;
}

export interface FusionRecipeDef {
  id: FusionId;
  code: string;
  name: string;
  ingredientA: WeaponId;
  ingredientB: WeaponId;
  requiredStars: 3;
  element: ElementType;
  baseAtk: number;
  attackSpeed: number;
  rangePx: number;
  ultimateName: string;
  ultimateDesc: string;
  svgPath: string;
}

export type MapType =
  | 'S_CURVE'
  | 'ZIGZAG'
  | 'TRIPLE_FORK'
  | 'SPIRAL'
  | 'DUAL_GATE'
  | 'SHIFTING_CONVEYOR';

export type SupportedLocale = 'vi' | 'en';

export interface I18nMessage {
  key: string;
  params?: Record<string, string | number>;
}

export interface PointWu {
  x: number;
  y: number;
}

export interface RectWu {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WavePathShift {
  triggerWave: number;
  announcementKey: string;
  lanes: PointWu[][];
}

export interface MapLayoutDef {
  chapterId: number;
  mapType: MapType;
  cornerRadiusWu: number;
  lanes: PointWu[][];
  spawnGates: PointWu[];
  potPos: PointWu;
  cannonPos: PointWu;
  playerBoardRect: RectWu;
  partnerMiniRect: RectWu;
  shiftEvents?: WavePathShift[];
}

export interface PathSample {
  s: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
}

export interface PathLut {
  samples: PathSample[];
  totalLengthWu: number;
}

export interface ViewportTransform {
  cssW: number;
  cssH: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface ChapterDef {
  id: number;
  name: string;
  subtitle: string;
  mapType: MapType;
  waves: number;
  bossName: string;
  bossSvg: string;
  bossHint: string;
  hazardDesc: string;
  recommendedLv: number;
  paletteBg: string;
  paletteTile: string;
  waypoints: Array<{ x: number; y: number }>;
}

export interface VoteCardDef {
  id: string;
  title: string;
  category: 'BUFF' | 'CURSE' | 'ECONOMY' | 'CHAOS';
  desc: string;
  atkMult?: number;
  speedMult?: number;
  goldBonus?: number;
  summonDiscountGold?: number;
  reactionDmgMult?: number;
  extraChainTargets?: number;
  doubleStarChance?: number;
}
