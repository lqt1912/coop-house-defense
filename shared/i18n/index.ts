import i18next, { type i18n as I18nInstance } from 'i18next';
import { enCatalog } from './locales/en/catalog';
import { enCombat } from './locales/en/combat';
import { enErrors } from './locales/en/errors';
import { enFtue } from './locales/en/ftue';
import { enUi } from './locales/en/ui';
import { viCatalog } from './locales/vi/catalog';
import { viCombat } from './locales/vi/combat';
import { viErrors } from './locales/vi/errors';
import { viFtue } from './locales/vi/ftue';
import { viUi } from './locales/vi/ui';
import {
  FALLBACK_LOCALE,
  type CatalogLocaleSchema,
  type ChapterTextEntry,
  type EnemyTextEntry,
  type FusionTextEntry,
  type ReactionTextEntry,
  type SupportedLocale,
  type VoteCardTextEntry,
  type WeaponTextEntry,
} from './types';
import type { I18nMessage } from '../types/domain';

export * from './types';

export const resources = {
  vi: {
    ui: viUi,
    combat: viCombat,
    ftue: viFtue,
    errors: viErrors,
    catalog: viCatalog,
  },
  en: {
    ui: enUi,
    combat: enCombat,
    ftue: enFtue,
    errors: enErrors,
    catalog: enCatalog,
  },
} as const;

let currentLocale: SupportedLocale = FALLBACK_LOCALE;
const i18n: I18nInstance = i18next.createInstance();

void i18n.init({
  lng: currentLocale,
  fallbackLng: FALLBACK_LOCALE,
  defaultNS: 'ui',
  ns: ['ui', 'combat', 'ftue', 'errors', 'catalog'],
  interpolation: { escapeValue: false },
  resources: resources as unknown as Record<string, Record<string, Record<string, unknown>>>,
});

export function normalizeLocale(raw: unknown): SupportedLocale {
  if (typeof raw === 'string' && raw.toLowerCase().startsWith('en')) {
    return 'en';
  }
  return 'vi';
}

export function getLocale(): SupportedLocale {
  return currentLocale;
}

export function setLocale(lang: SupportedLocale): SupportedLocale {
  currentLocale = normalizeLocale(lang);
  void i18n.changeLanguage(currentLocale);
  return currentLocale;
}

export function t(
  key: string,
  params?: Record<string, string | number>,
  locale?: SupportedLocale
): string {
  const res = i18n.t(key, {
    ...(params ?? {}),
    lng: locale ?? currentLocale,
  });
  return typeof res === 'string' ? res : String(res);
}

export function translateMsg(msg?: I18nMessage, locale?: SupportedLocale): string {
  if (!msg) return '';
  return t(msg.key, msg.params, locale);
}

export function getCatalog(locale: SupportedLocale = currentLocale): CatalogLocaleSchema {
  return locale === 'en' ? enCatalog : viCatalog;
}

export function getWeaponText(weaponId: string, locale: SupportedLocale = currentLocale): WeaponTextEntry {
  const cat = getCatalog(locale);
  return cat.weapons[weaponId] ?? viCatalog.weapons[weaponId] ?? viCatalog.weapons.duck;
}

export function getFusionText(fusionId: string, locale: SupportedLocale = currentLocale): FusionTextEntry {
  const cat = getCatalog(locale);
  return cat.fusions[fusionId] ?? viCatalog.fusions[fusionId] ?? viCatalog.fusions.storm_duck;
}

export function getReactionText(reactionId: string, locale: SupportedLocale = currentLocale): ReactionTextEntry {
  const cat = getCatalog(locale);
  return cat.reactions[reactionId] ?? viCatalog.reactions[reactionId] ?? viCatalog.reactions.SONIC_SPLASH;
}

export function getChapterText(chapterId: number, locale: SupportedLocale = currentLocale): ChapterTextEntry {
  const cat = getCatalog(locale);
  return cat.chapters[String(chapterId)] ?? viCatalog.chapters[String(chapterId)] ?? viCatalog.chapters['1'];
}

export function getEnemyText(defId: string, locale: SupportedLocale = currentLocale): EnemyTextEntry {
  const cat = getCatalog(locale);
  return cat.enemies[defId] ?? viCatalog.enemies[defId] ?? viCatalog.enemies.roach;
}

export function getVoteCardText(cardId: string, locale: SupportedLocale = currentLocale): VoteCardTextEntry {
  const cat = getCatalog(locale);
  return cat.voteCards[cardId] ?? viCatalog.voteCards[cardId] ?? { title: cardId, desc: '' };
}

export function getDailyThemeTitle(themeIndex: number, locale: SupportedLocale = currentLocale): string {
  const list = getCatalog(locale).dailyThemes;
  return list[Math.abs(themeIndex) % list.length] ?? list[0];
}

export function getQuestStepTitle(stepIndex0: number, locale: SupportedLocale = currentLocale): string {
  const list = getCatalog(locale).quests;
  return list[Math.max(0, Math.min(list.length - 1, stepIndex0))] ?? '';
}

export function getElementLabel(el: string, locale: SupportedLocale = currentLocale): string {
  return getCatalog(locale).elements[el] ?? el;
}

export function getRarityLabel(rarity: string, locale: SupportedLocale = currentLocale): string {
  return getCatalog(locale).rarities[rarity] ?? rarity;
}

export function getGearSlotLabel(slot: string, locale: SupportedLocale = currentLocale): string {
  return getCatalog(locale).gearSlots[slot] ?? slot;
}
