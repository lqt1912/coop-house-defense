import type { WeaponId } from './types/domain';

export const ALL_WEAPON_IDS: WeaponId[] = [
  'duck',
  'sandal',
  'fan',
  'duster',
  'boba',
  'cooker',
  'pan',
  'piggy',
  'vacuum',
  'speaker',
  'spray',
  'ac',
  'router',
  'induction',
  'microwave',
  'ledger',
  'rc_car',
  'teddy',
  'lego',
  'spinner',
  'soap',
  'shower',
  'toothbrush',
  'tp_roll',
];

export const DEFAULT_INITIAL_WEAPONS: WeaponId[] = [
  'duck',
  'sandal',
  'fan',
  'cooker',
  'boba',
  'soap',
];

export const BOARD_COLS = 5;
export const BOARD_ROWS = 3;
export const BOARD_TOTAL_SLOTS = BOARD_COLS * BOARD_ROWS;
export const MOVE_COOLDOWN_MS = 10_000;
export const MOVE_BYPASS_GOLD = 15;
export const REINFORCEMENT_COOLDOWN_MS = 25_000;
export const GIFTED_TEMP_BUFF_MS = 20_000;
export const GIFTED_TEMP_BUFF_MULT = 0.2;
export const GIFTED_PERM_BUFF_MULT = 0.08;
export const TOWER_DAILY_COIN_CAP = 20_000;
export const TOWER_DAILY_DUST_CAP = 600;
export const REROLL_VOTE_COST_GOLD = 25;
