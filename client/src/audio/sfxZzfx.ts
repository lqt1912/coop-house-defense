export type ZzfxPresetKey =
  | 'button'
  | 'summon'
  | 'merge'
  | 'shoot'
  | 'crit'
  | 'pop'
  | 'bossPop'
  | 'reaction'
  | 'fusion'
  | 'bossHorn'
  | 'houseHit'
  | 'send'
  | 'bonk'
  | 'victory'
  | 'reroll'
  | 'gacha';

type ZzfxModule = typeof import('zzfx');

const PRESETS: Record<ZzfxPresetKey, Array<number | undefined>> = {
  button: [0.4, , 520, 0.01, 0.02, 0.04, 0, 1.2, 18],
  summon: [0.65, , 330, 0.02, 0.06, 0.14, 1, 1.1, 45],
  merge: [0.7, , 440, 0.02, 0.08, 0.18, 0, 1.25, 22],
  shoot: [0.22, 0.04, 490, 0.005, 0.01, 0.035, 1, 0.9, -42],
  crit: [0.35, 0.04, 720, 0.005, 0.02, 0.055, 1, 1.1, -60],
  pop: [0.35, 0.03, 380, 0.005, 0.02, 0.05, 4, 1.4, -55],
  bossPop: [0.85, , 180, 0.04, 0.14, 0.36, 4, 1.5, -18, 8],
  reaction: [0.6, , 560, 0.02, 0.08, 0.22, 2, 1.2, 28, , 180, 0.04],
  fusion: [0.85, , 410, 0.04, 0.16, 0.35, 1, 1.4, 32, , 220, 0.05],
  bossHorn: [0.75, , 135, 0.05, 0.18, 0.42, 2, 0.85, -8],
  houseHit: [0.65, , 210, 0.01, 0.05, 0.2, 3, 1.1, -35],
  send: [0.55, , 290, 0.02, 0.07, 0.18, 0, 1.1, 55],
  bonk: [0.7, , 260, 0.01, 0.04, 0.12, 3, 1.3, 40],
  victory: [0.75, , 523, 0.03, 0.12, 0.32, 0, 1.3, 12, , 130, 0.06],
  reroll: [0.45, , 460, 0.01, 0.04, 0.08, 4, 1.2, 20],
  gacha: [0.6, , 220, 0.03, 0.12, 0.24, 4, 1.3, 12],
};

let zzfxModPromise: Promise<ZzfxModule | null> | null = null;
let zzfxModCached: ZzfxModule | null = null;
let mutedState = false;
let sfxUnlocked = false;
const lastPlayedAt = new Map<string, number>();

function ensureZzfx(): Promise<ZzfxModule | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (zzfxModCached) return Promise.resolve(zzfxModCached);
  if (!zzfxModPromise) {
    zzfxModPromise = import('zzfx')
      .then((mod) => {
        zzfxModCached = mod;
        mod.ZZFX.volume = mutedState ? 0 : 0.28;
        return mod;
      })
      .catch(() => null);
  }
  return zzfxModPromise;
}

export function setZzfxMuted(muted: boolean): void {
  mutedState = muted;
  if (zzfxModCached) {
    zzfxModCached.ZZFX.volume = muted ? 0 : 0.28;
  }
}

export function isZzfxMuted(): boolean {
  return mutedState;
}

export function unlockZzfx(): void {
  sfxUnlocked = true;
  void ensureZzfx().then((mod) => {
    const ctx = mod?.ZZFX?.audioContext;
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  });
}

export function playZzfxPreset(
  key: ZzfxPresetKey,
  minCooldownMs = 0,
  pitchMult = 1
): void {
  if (mutedState || !sfxUnlocked || typeof window === 'undefined') return;
  const now = performance.now();
  if (minCooldownMs > 0) {
    const prev = lastPlayedAt.get(key) ?? 0;
    if (now - prev < minCooldownMs) return;
  }
  lastPlayedAt.set(key, now);

  void ensureZzfx().then((mod) => {
    if (!mod || mutedState) return;
    const ctx = mod.ZZFX?.audioContext;
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const base = PRESETS[key];
    if (!base) return;
    const params = [...base];
    if (typeof params[2] === 'number' && pitchMult !== 1) {
      params[2] = params[2] * pitchMult;
    }
    try {
      mod.zzfx(...params);
    } catch {
      // Ignore blocked AudioContext before first user gesture.
    }
  });
}
