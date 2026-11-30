import type { SupportedLocale } from '../types/domain';

export type { SupportedLocale };

export const FALLBACK_LOCALE: SupportedLocale = 'vi';

export type WidenLocaleStrings<T> = {
  readonly [K in keyof T]: T[K] extends string
    ? string
    : T[K] extends readonly string[]
      ? readonly string[]
      : T[K] extends Record<string, unknown>
        ? WidenLocaleStrings<T[K]>
        : T[K];
};

export interface WeaponStarText {
  name: string;
  title: string;
}

export interface WeaponTextEntry {
  name: string;
  ccSummary: string;
  description: string;
  starForms: [WeaponStarText, WeaponStarText, WeaponStarText];
  passives: {
    lv5: string;
    lv10: string;
    lv15: string;
  };
}

export interface FusionTextEntry {
  name: string;
  ultimateName: string;
  ultimateDesc: string;
}

export interface ReactionTextEntry {
  name: string;
  effectSummary: string;
}

export interface ChapterTextEntry {
  name: string;
  subtitle: string;
  bossName: string;
  bossHint: string;
  hazardDesc: string;
}

export interface EnemyTextEntry {
  name: string;
  traitSummary: string;
}

export interface VoteCardTextEntry {
  title: string;
  desc: string;
}

export interface CatalogLocaleSchema {
  weapons: Record<string, WeaponTextEntry>;
  fusions: Record<string, FusionTextEntry>;
  reactions: Record<string, ReactionTextEntry>;
  chapters: Record<string, ChapterTextEntry>;
  enemies: Record<string, EnemyTextEntry>;
  voteCards: Record<string, VoteCardTextEntry>;
  clutter: Record<string, string>;
  dailyThemes: string[];
  quests: string[];
  capyQuotes: string[];
  elements: Record<string, string>;
  rarities: Record<string, string>;
  gearSlots: Record<string, string>;
}
