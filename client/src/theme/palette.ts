import { getElementLabel } from '@shared/i18n';
import type { ElementType } from '@shared/protocol';

export const CRAFT_COLORS = {
  chiliCrimson: '#BE123C',
  chiliDark: '#881337',
  ceramicNavy: '#1D4ED8',
  ceramicDeep: '#1E3A8A',
  tamarindGold: '#F59E0B',
  tamarindLight: '#FDE68A',
  pandanGreen: '#15803D',
  pandanBright: '#22C55E',
  terracotta: '#C2410C',
  brothOrange: '#EA580C',
  riverTeal: '#0D9488',
  riverTealBright: '#14B8A6',
  woodOutline: '#3B2010',
  creamSurface: '#FFF8EC',
} as const;

export const ELEMENT_COLOR: Record<ElementType, string> = {
  HEAT: '#EA580C',
  COLD: '#1D4ED8',
  WET: '#0D9488',
  SPICE: '#BE123C',
  SOUND: '#F59E0B',
  PHYS: '#78716C',
};

export const ELEMENT_LABEL: Record<ElementType, string> = {
  HEAT: 'Nhiệt',
  COLD: 'Băng',
  WET: 'Ướt',
  SPICE: 'Dính',
  SOUND: 'Âm/Điện',
  PHYS: 'Vật Lý',
};

export function elementLabel(el: ElementType): string {
  return getElementLabel(el);
}

export const RARITY_COLOR: Record<string, string> = {
  COMMON: '#CBD5E1',
  RARE: '#1D4ED8',
  EPIC: '#BE123C',
  LEGENDARY: '#F59E0B',
  MYTHIC: '#C2410C',
};

export const RARITY_TEXT_COLOR: Record<string, string> = {
  COMMON: '#3B2010',
  RARE: '#FFFFFF',
  EPIC: '#FFFFFF',
  LEGENDARY: '#3B2010',
  MYTHIC: '#FFFFFF',
};
