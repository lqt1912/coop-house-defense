import { CHAPTER_MAP, VOTE_CARDS } from '../data/chapters';
import { getChapterText, getDailyThemeTitle, getLocale, getVoteCardText } from '../i18n';
import type { DailyChallengeInfo, SupportedLocale } from '../protocol';

/** Deterministic 32-bit PRNG (Mulberry32) yielding floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic 32-bit FNV-1a hash for enemy IDs and string keys. */
export function hashEnemyId(id: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Returns current YYYY-MM-DD key in UTC+7 (Vietnam time). */
export function getVnDayKeyShared(nowMs = Date.now()): string {
  return new Date(nowMs + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Computes deterministic Daily Challenge config for a given VN day key or epoch timestamp. */
export function computeDailyMenuConfig(
  dayKeyOrNowMs: string | number = getVnDayKeyShared(),
  locale: SupportedLocale = getLocale()
): DailyChallengeInfo {
  const dayKey =
    typeof dayKeyOrNowMs === 'number' ? getVnDayKeyShared(dayKeyOrNowMs) : dayKeyOrNowMs;
  const hash = hashEnemyId(dayKey);
  const seed = (hash ^ 0x5a17d231) >>> 0;
  const chapterId = (seed % 8) + 1;
  const chapter = CHAPTER_MAP[chapterId] ?? CHAPTER_MAP[1];
  const card = VOTE_CARDS[(seed >>> 4) % VOTE_CARDS.length] ?? VOTE_CARDS[0];
  const dailyThemeIndex = (seed >>> 8) % 12;

  const chText = getChapterText(chapter.id, locale);
  const cardText = getVoteCardText(card.id, locale);

  return {
    dayKey,
    seed,
    chapterId: chapter.id,
    chapterName: chText.name,
    title: getDailyThemeTitle(dailyThemeIndex, locale),
    modifierCardId: card.id,
    modifierName: cardText.title,
    modifierDesc: cardText.desc,
    dailyThemeIndex,
  };
}
