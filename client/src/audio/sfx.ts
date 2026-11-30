type AudioCtxCtor = typeof AudioContext;

let audioCtx: AudioContext | null = null;
let mutedFlag = false;
let lastShootTickMs = 0;
let lastEnemyPopMs = 0;
let lastHouseHitMs = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (audioCtx) return audioCtx;
  const win = window as unknown as { AudioContext?: AudioCtxCtor; webkitAudioContext?: AudioCtxCtor };
  const Ctor = win.AudioContext || win.webkitAudioContext;
  if (!Ctor) return null;
  audioCtx = new Ctor();
  return audioCtx;
}

export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

export function setMuted(muted: boolean): void {
  mutedFlag = muted;
}

export function isMuted(): boolean {
  return mutedFlag;
}

function playTone(
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  wave: OscillatorType = 'triangle',
  gainPeak = 0.14,
  delaySec = 0,
): void {
  if (mutedFlag) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.015, durationSec * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

function playNoiseBurst(durationSec: number, gainPeak = 0.08, delaySec = 0): void {
  if (mutedFlag) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1400;
  const gain = ctx.createGain();
  const now = ctx.currentTime + delaySec;
  gain.gain.setValueAtTime(gainPeak, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
}

export function playButton(): void {
  playTone(520, 680, 0.06, 'sine', 0.08);
}

export function playSummon(): void {
  playTone(320, 560, 0.09, 'triangle', 0.12, 0);
  playTone(580, 760, 0.1, 'sine', 0.1, 0.06);
}

export function playMerge(stars: number): void {
  const base = 380 + Math.min(4, Math.max(1, stars)) * 90;
  playTone(base, base * 1.25, 0.1, 'triangle', 0.13, 0);
  playTone(base * 1.25, base * 1.6, 0.14, 'sine', 0.14, 0.07);
}

export function playFusion4Star(): void {
  const notes = [440, 554.37, 659.25, 880, 1174.66];
  notes.forEach((freq, idx) => {
    playTone(freq, freq * 1.05, 0.18, idx % 2 === 0 ? 'triangle' : 'sine', 0.15, idx * 0.065);
  });
  playNoiseBurst(0.24, 0.09, 0.08);
}

export function playSendTower(): void {
  playTone(280, 920, 0.2, 'sine', 0.13, 0);
  playTone(660, 880, 0.12, 'triangle', 0.1, 0.14);
}

export function playReaction(): void {
  playNoiseBurst(0.14, 0.1, 0);
  playTone(620, 320, 0.16, 'sawtooth', 0.09, 0.02);
  playTone(880, 1240, 0.12, 'sine', 0.1, 0.05);
}

export function playBonk(): void {
  playTone(220, 90, 0.12, 'square', 0.13, 0);
  playTone(480, 180, 0.1, 'triangle', 0.12, 0.05);
}

export function playVictory(): void {
  const fanfare = [523.25, 659.25, 783.99, 1046.5];
  fanfare.forEach((freq, idx) => {
    playTone(freq, freq, idx === fanfare.length - 1 ? 0.32 : 0.13, 'triangle', 0.15, idx * 0.11);
  });
}

export function playGachaTear(): void {
  playNoiseBurst(0.24, 0.12, 0);
  playTone(420, 960, 0.18, 'triangle', 0.12, 0.09);
  playTone(880, 1320, 0.22, 'sine', 0.14, 0.22);
}

export function playShootTick(isCrit = false): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastShootTickMs < 95) return;
  lastShootTickMs = now;
  if (isCrit) {
    playTone(740, 980, 0.055, 'triangle', 0.06);
  } else {
    playTone(460, 320, 0.045, 'sine', 0.04);
  }
}

export function playEnemyPop(isBoss = false): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!isBoss && now - lastEnemyPopMs < 70) return;
  lastEnemyPopMs = now;
  if (isBoss) {
    playNoiseBurst(0.22, 0.12, 0);
    playTone(240, 95, 0.24, 'sawtooth', 0.12, 0);
    playTone(520, 1040, 0.2, 'triangle', 0.12, 0.08);
  } else {
    playTone(340, 620, 0.065, 'triangle', 0.065, 0);
  }
}

export function playBossHorn(): void {
  playTone(150, 130, 0.28, 'sawtooth', 0.11, 0);
  playTone(196, 175, 0.32, 'sawtooth', 0.1, 0.16);
}

export function playHouseHit(): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastHouseHitMs < 160) return;
  lastHouseHitMs = now;
  playTone(180, 75, 0.14, 'square', 0.11, 0);
  playNoiseBurst(0.08, 0.06, 0);
}

export function playVoteReroll(): void {
  playTone(400, 640, 0.08, 'triangle', 0.1, 0);
  playTone(640, 880, 0.1, 'sine', 0.1, 0.07);
}

if (typeof window !== 'undefined') {
  const onceUnlock = (): void => {
    unlockAudio();
    window.removeEventListener('pointerdown', onceUnlock);
    window.removeEventListener('keydown', onceUnlock);
  };
  window.addEventListener('pointerdown', onceUnlock, { passive: true });
  window.addEventListener('keydown', onceUnlock, { passive: true });
}
