import { CHAPTER_MAP, VOTE_CARDS } from '../data/chapters';
import type { DailyChallengeInfo } from '../protocol';

const DAILY_DISH_TITLES: readonly string[] = [
  'Thực Đơn Hôm Nay: Nồi Cá Kho Tiêu',
  'Thực Đơn Hôm Nay: Lẩu Thái Nghi Ngút',
  'Thực Đơn Hôm Nay: Mâm Cơm Nhà Chiều Mưa',
  'Thực Đơn Hôm Nay: Thịt Kho Tàu Trứng Cút',
  'Thực Đơn Hôm Nay: Canh Chua Cá Lóc Đồng',
  'Thực Đơn Hôm Nay: Cơm Tấm Sườn Bì Chả',
  'Thực Đơn Hôm Nay: Bún Bò Huế Sáng Cuối Tuần',
  'Thực Đơn Hôm Nay: Chảo Gà Rang Gừng Nóng Hổi',
  'Thực Đơn Hôm Nay: Bún Đậu Mắm Tôm Giòn Rụm',
  'Thực Đơn Hôm Nay: Phở Bò Tái Nạm Khuya',
  'Thực Đơn Hôm Nay: Cơm Chiên Dưa Bò Bốc Khói',
  'Thực Đơn Hôm Nay: Nồi Lẩu Gà Lá É Ấm Bụng',
];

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
): DailyChallengeInfo {
  const dayKey =
    typeof dayKeyOrNowMs === 'number' ? getVnDayKeyShared(dayKeyOrNowMs) : dayKeyOrNowMs;
  const hash = hashEnemyId(dayKey);
  const seed = (hash ^ 0x5a17d231) >>> 0;
  const chapterId = (seed % 8) + 1;
  const chapter = CHAPTER_MAP[chapterId] ?? CHAPTER_MAP[1];
  const card = VOTE_CARDS[(seed >>> 4) % VOTE_CARDS.length] ?? VOTE_CARDS[0];
  const title =
    DAILY_DISH_TITLES[(seed >>> 8) % DAILY_DISH_TITLES.length] ?? DAILY_DISH_TITLES[0];

  return {
    dayKey,
    seed,
    chapterId: chapter.id,
    chapterName: chapter.name,
    title,
    modifierCardId: card.id,
    modifierName: card.title,
    modifierDesc: card.desc,
  };
}
