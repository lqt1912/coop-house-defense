import {
  CHAPTER_MAP,
  ENEMY_ARCHETYPE_MAP,
  VOTE_CARDS,
} from '../data/chapters';
import type {
  ChapterDef,
  EnemyEntity,
  MatchState,
  VoteCardDef,
  WavePreviewInfo,
} from '../protocol';
import { mulberry32 } from './rng';

/** Resolves the ChapterDef for a match state, falling back to Chapter 1. */
export function getChapterForState(state: MatchState): ChapterDef {
  return CHAPTER_MAP[state.chapterId] ?? CHAPTER_MAP[1];
}

/** Returns true on breather waves (4, 8, 12) prior to the final wave. */
export function isBreatherWave(wave: number, maxWaves: number): boolean {
  return (wave === 4 || wave === 8 || wave === 12) && wave < maxWaves;
}

/** Deterministically generates staggered enemies and optional mid/final Boss for state.wave. */
export function spawnWaveEnemies(state: MatchState): EnemyEntity[] {
  const chapter = getChapterForState(state);
  const rng = mulberry32(state.matchSeed ^ (state.wave * 7919) ^ (state.chapterId * 101));
  const poolIds = ['roach', 'rat', 'flying_roach', 'carton'];
  const baseCount = 4 + Math.min(8, state.wave);
  const count = isBreatherWave(state.wave, state.maxWaves)
    ? Math.max(3, baseCount - 1)
    : baseCount;
  const chapterScale =
    1 +
    (chapter.id - 1) * 0.35 +
    (state.mode === 'TOWER' ? Math.max(0, state.towerFloor - 1) * 0.12 : 0);
  const waveScale = 1 + (state.wave - 1) * 0.28;
  const origin = chapter.waypoints[0] ?? { x: 0.1, y: 0.1 };
  const waveWarmup = state.wave === 1 ? 0.85 : state.wave === 2 ? 0.92 : 1.0;
  let cumulativeDelaySec = state.wave === 1 ? 0.85 : 0.35;
  const spawned: EnemyEntity[] = [];

  for (let i = 0; i < count; i += 1) {
    const pickIdx = Math.floor(rng() * Math.min(poolIds.length, 1 + Math.ceil(state.wave / 2)));
    const defId = poolIds[pickIdx] ?? 'roach';
    const arch = ENEMY_ARCHETYPE_MAP[defId] ?? ENEMY_ARCHETYPE_MAP.roach;
    const hp = Math.round(arch.baseHp * chapterScale * waveScale);
    const speedVariance = 0.93 + rng() * 0.14;
    const enemySpeed = Number((arch.speed * waveWarmup * speedVariance).toFixed(4));
    if (i > 0) {
      const squadGap = i % 3 === 0 ? 1.85 : 1.05;
      cumulativeDelaySec += squadGap + rng() * 0.65;
    }
    spawned.push({
      id: `w${state.wave}_e${i}`,
      defId: arch.id,
      name: arch.name,
      svgPath: arch.svgPath,
      hp,
      maxHp: hp,
      speed: enemySpeed,
      armor: arch.armor,
      isBoss: false,
      isFlying: Boolean(arch.isFlying),
      pathProgress: -(enemySpeed * cumulativeDelaySec),
      x: origin.x,
      y: origin.y,
      statuses: {},
      stunUntilMs: 0,
    });
  }

  const isBossWave = state.wave === state.maxWaves || (state.wave % 5 === 0 && state.wave > 0);
  if (isBossWave) {
    const bossArch =
      chapter.id >= 6 ? ENEMY_ARCHETYPE_MAP.boss_capy : ENEMY_ARCHETYPE_MAP.boss_cat;
    const isFinalBoss = state.wave === state.maxWaves;
    const bossHp = Math.round(
      bossArch.baseHp * chapterScale * (1 + state.wave * 0.16) * (isFinalBoss ? 1.25 : 0.75)
    );
    spawned.push({
      id: `w${state.wave}_boss`,
      defId: bossArch.id,
      name: isFinalBoss ? chapter.bossName : bossArch.name,
      svgPath: isFinalBoss ? chapter.bossSvg : bossArch.svgPath,
      hp: bossHp,
      maxHp: bossHp,
      speed: bossArch.speed,
      armor: bossArch.armor,
      isBoss: true,
      bossSkillCooldownMs: (state.elapsedMs || 0) + 6000,
      pathProgress: -(bossArch.speed * (cumulativeDelaySec + 1.6)),
      x: origin.x,
      y: origin.y,
      statuses: {},
      stunUntilMs: 0,
    });
  }

  return spawned;
}

/** Deterministically previews the upcoming wave composition and concise Vietnamese summary. */
export function buildWavePreview(state: MatchState): WavePreviewInfo {
  const nextWave = Math.min(state.maxWaves, state.wave + 1);
  const enemies = spawnWaveEnemies({ ...state, wave: nextWave });
  const totalCount = enemies.length;
  const flyingCount = enemies.filter((e) => Boolean(e.isFlying)).length;
  const armoredCount = enemies.filter((e) => e.armor > 0).length;
  const boss = enemies.find((e) => e.isBoss);
  const bossName = boss?.name;
  const isBreather = isBreatherWave(nextWave, state.maxWaves);

  let summary: string;
  if (bossName) {
    summary = `Đợt ${nextWave} (Boss): ${bossName} · ${totalCount} quái`;
  } else if (isBreather) {
    summary = `Đợt ${nextWave} (Nhịp thở): ${totalCount} quái (+15g)`;
  } else {
    const tags: string[] = [];
    if (flyingCount > 0) tags.push(`${flyingCount} Bay`);
    if (armoredCount > 0) tags.push(`${armoredCount} Giáp`);
    summary =
      tags.length > 0
        ? `Đợt ${nextWave}: ${totalCount} quái (${tags.join(' · ')})`
        : `Đợt ${nextWave}: ${totalCount} quái`;
  }

  return {
    wave: nextWave,
    totalCount,
    flyingCount,
    armoredCount,
    bossName,
    isBreather,
    summary,
  };
}

/** Deterministically picks 3 distinct vote cards, avoiding active and excluded IDs when possible. */
export function pickVoteOptions(
  state: MatchState,
  salt = 0,
  excludeIds?: Set<string>
): VoteCardDef[] {
  const rng = mulberry32(state.matchSeed ^ (state.wave * 997) ^ salt);
  const activeSet = new Set(state.activeVoteCards);
  const primaryPool = VOTE_CARDS.filter(
    (card) => !activeSet.has(card.id) && !excludeIds?.has(card.id)
  );
  const nonActiveFallback = VOTE_CARDS.filter(
    (card) => !activeSet.has(card.id) && excludeIds?.has(card.id)
  );
  const activeFallback = VOTE_CARDS.filter((card) => activeSet.has(card.id));

  const picked: VoteCardDef[] = [];
  const takeFrom = (pool: VoteCardDef[]) => {
    const remaining = [...pool];
    while (picked.length < 3 && remaining.length > 0) {
      const idx = Math.floor(rng() * remaining.length);
      const [card] = remaining.splice(idx, 1);
      picked.push({ ...card });
    }
  };

  takeFrom(primaryPool);
  if (picked.length < 3) takeFrom(nonActiveFallback);
  if (picked.length < 3) takeFrom(activeFallback);

  return picked;
}
