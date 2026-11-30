import { Howl } from 'howler';

export type BgmScene = 'lobby' | 'battle';

const SAMPLE_RATE = 22050;
const LOBBY_VOLUME = 0.34;
const BATTLE_VOLUME = 0.3;

let currentScene: BgmScene = 'lobby';
let bgmMutedState = false;
let bgmUnlocked = false;
let visibilityBound = false;

const blobUrls: Partial<Record<BgmScene, string>> = {};
const tracks: Partial<Record<BgmScene, Howl>> = {};

function writeWavBlobUrl(samples: Float32Array): string {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-0.98, Math.min(0.98, samples[i]));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function synthMarimbaNote(
  buf: Float32Array,
  startSec: number,
  durSec: number,
  freq: number,
  amp: number
): void {
  const startIdx = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
  const len = Math.floor(durSec * SAMPLE_RATE);
  for (let i = 0; i < len && startIdx + i < buf.length; i += 1) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.008);
    const decay = Math.exp(-t * 5.2);
    const tone =
      Math.sin(2 * Math.PI * freq * t) * 0.72 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.22 * Math.exp(-t * 9) +
      Math.sin(2 * Math.PI * freq * 3 * t) * 0.06 * Math.exp(-t * 14);
    buf[startIdx + i] += tone * attack * decay * amp;
  }
}

function synthBassNote(
  buf: Float32Array,
  startSec: number,
  durSec: number,
  freq: number,
  amp: number
): void {
  const startIdx = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
  const len = Math.floor(durSec * SAMPLE_RATE);
  for (let i = 0; i < len && startIdx + i < buf.length; i += 1) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.015);
    const release = Math.min(1, (durSec - t) / 0.04);
    const phase = (freq * t) % 1;
    const tri = 4 * Math.abs(phase - 0.5) - 1;
    const sine = Math.sin(2 * Math.PI * freq * t);
    buf[startIdx + i] += (tri * 0.45 + sine * 0.55) * attack * Math.max(0, release) * amp;
  }
}

function synthPadChord(
  buf: Float32Array,
  startSec: number,
  durSec: number,
  freqs: number[],
  amp: number
): void {
  const startIdx = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
  const len = Math.floor(durSec * SAMPLE_RATE);
  for (let i = 0; i < len && startIdx + i < buf.length; i += 1) {
    const t = i / SAMPLE_RATE;
    const env = Math.sin((Math.PI * i) / Math.max(1, len));
    let sum = 0;
    for (let c = 0; c < freqs.length; c += 1) {
      sum += Math.sin(2 * Math.PI * freqs[c] * t);
    }
    buf[startIdx + i] += (sum / freqs.length) * env * amp;
  }
}

function synthPercTick(
  buf: Float32Array,
  startSec: number,
  kind: 'wood' | 'shaker' | 'kick',
  amp: number
): void {
  const dur = kind === 'kick' ? 0.11 : 0.045;
  const startIdx = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
  const len = Math.floor(dur * SAMPLE_RATE);
  let seed = (startIdx * 1103515245 + 12345) >>> 0;
  for (let i = 0; i < len && startIdx + i < buf.length; i += 1) {
    const t = i / SAMPLE_RATE;
    if (kind === 'kick') {
      const f = 120 * Math.exp(-t * 24) + 46;
      buf[startIdx + i] += Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 22) * amp;
    } else if (kind === 'wood') {
      buf[startIdx + i] += Math.sin(2 * Math.PI * 840 * t) * Math.exp(-t * 68) * amp;
    } else {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const noise = (seed / 0xffffffff) * 2 - 1;
      buf[startIdx + i] += noise * Math.exp(-t * 85) * amp;
    }
  }
}

/** Synthesizes seamless 8-bar cozy marimba/kalimba loop (~16s at 120 BPM). */
function buildLobbyTrackUrl(): string {
  const stepSec = 0.25; // 8th note at 120 BPM -> 64 steps = 16.0s seamless loop
  const totalSteps = 64;
  const totalSec = stepSec * totalSteps;
  const buf = new Float32Array(Math.floor(SAMPLE_RATE * totalSec));

  // Cmaj7 -> Am7 -> Fmaj7 -> G6 (repeated twice across 8 bars)
  const chords = [
    [60, 64, 67, 71],
    [57, 60, 64, 67],
    [53, 57, 60, 64],
    [55, 59, 62, 64],
    [60, 64, 67, 71],
    [57, 60, 64, 67],
    [53, 57, 60, 64],
    [55, 59, 62, 67],
  ];
  const bassRoots = [48, 45, 41, 43, 48, 45, 41, 43];
  const melody = [
    72, 0, 76, 79, 76, 0, 74, 72,
    69, 0, 72, 76, 74, 0, 72, 0,
    69, 72, 77, 0, 76, 74, 72, 0,
    74, 0, 79, 76, 74, 0, 71, 0,
    72, 0, 76, 79, 81, 0, 79, 76,
    72, 0, 76, 74, 72, 0, 69, 0,
    77, 0, 76, 72, 74, 0, 72, 69,
    67, 71, 74, 0, 79, 0, 74, 0,
  ];

  for (let bar = 0; bar < 8; bar += 1) {
    const barStart = bar * 8 * stepSec;
    synthPadChord(buf, barStart, 8 * stepSec, chords[bar].map(midiToHz), 0.1);
    synthBassNote(buf, barStart, 4 * stepSec, midiToHz(bassRoots[bar]), 0.22);
    synthBassNote(buf, barStart + 4 * stepSec, 4 * stepSec, midiToHz(bassRoots[bar] + 7), 0.16);
  }

  for (let s = 0; s < totalSteps; s += 1) {
    const t0 = s * stepSec;
    if (melody[s] > 0) {
      synthMarimbaNote(buf, t0, 0.42, midiToHz(melody[s]), 0.24);
    }
    if (s % 4 === 2) synthPercTick(buf, t0, 'wood', 0.08);
    if (s % 2 === 1) synthPercTick(buf, t0, 'shaker', 0.035);
  }

  return writeWavBlobUrl(buf);
}

/** Synthesizes seamless upbeat kitchen defense battle groove (~14s at 136 BPM). */
function buildBattleTrackUrl(): string {
  const stepSec = 60 / 136 / 2; // 16th/8th feel (~0.2206s * 64 steps = 14.12s seamless loop)
  const totalSteps = 64;
  const totalSec = stepSec * totalSteps;
  const buf = new Float32Array(Math.floor(SAMPLE_RATE * totalSec));

  const bassSeq = [48, 48, 55, 48, 45, 45, 52, 45, 41, 41, 48, 41, 43, 43, 55, 50];
  const lead = [
    72, 76, 79, 0, 76, 79, 84, 0,
    81, 79, 76, 0, 74, 72, 74, 0,
    77, 77, 81, 0, 79, 76, 72, 0,
    74, 79, 76, 74, 71, 74, 79, 0,
    72, 76, 79, 84, 83, 81, 79, 0,
    76, 79, 81, 0, 79, 76, 74, 0,
    77, 81, 84, 0, 81, 79, 77, 76,
    74, 76, 79, 83, 84, 0, 79, 0,
  ];

  for (let s = 0; s < totalSteps; s += 1) {
    const t0 = s * stepSec;
    if (s % 4 === 0) {
      const bMidi = bassSeq[Math.floor(s / 4) % bassSeq.length];
      synthBassNote(buf, t0, stepSec * 3.5, midiToHz(bMidi), 0.24);
      synthPercTick(buf, t0, 'kick', 0.22);
    } else if (s % 4 === 2) {
      synthPercTick(buf, t0, 'wood', 0.11);
    }
    if (s % 2 === 1) {
      synthPercTick(buf, t0, 'shaker', 0.045);
    }
    if (lead[s] > 0) {
      synthMarimbaNote(buf, t0, 0.34, midiToHz(lead[s]), 0.23);
    }
  }

  return writeWavBlobUrl(buf);
}

function getOrCreateTrack(scene: BgmScene): Howl | null {
  if (typeof window === 'undefined') return null;
  if (tracks[scene]) return tracks[scene]!;

  try {
    const url =
      blobUrls[scene] ??
      (scene === 'lobby' ? buildLobbyTrackUrl() : buildBattleTrackUrl());
    blobUrls[scene] = url;

    const howl = new Howl({
      src: [url],
      format: ['wav'],
      loop: true,
      volume: scene === 'lobby' ? LOBBY_VOLUME : BATTLE_VOLUME,
      html5: false,
    });
    tracks[scene] = howl;
    return howl;
  } catch {
    return null;
  }
}

function bindVisibilityHandlers(): void {
  if (visibilityBound || typeof document === 'undefined') return;
  visibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    const active = tracks[currentScene];
    if (!active) return;
    if (document.visibilityState === 'hidden') {
      if (active.playing()) active.pause();
    } else if (bgmUnlocked && !bgmMutedState && !active.playing()) {
      active.play();
    }
  });
}

function targetVolume(scene: BgmScene): number {
  return scene === 'lobby' ? LOBBY_VOLUME : BATTLE_VOLUME;
}

export function setBgmMuted(muted: boolean): void {
  bgmMutedState = muted;
  const active = tracks[currentScene];
  if (!active) {
    if (!muted && bgmUnlocked) {
      const created = getOrCreateTrack(currentScene);
      if (created && !created.playing()) {
        created.volume(targetVolume(currentScene));
        created.play();
      }
    }
    return;
  }
  active.mute(muted);
  if (muted) {
    if (active.playing()) active.pause();
  } else if (bgmUnlocked && !active.playing()) {
    active.volume(targetVolume(currentScene));
    active.play();
  }
}

export function isBgmMuted(): boolean {
  return bgmMutedState;
}

export function setBgmMode(scene: BgmScene): void {
  if (currentScene === scene) {
    if (bgmUnlocked && !bgmMutedState) {
      const cur = tracks[scene];
      if (cur && !cur.playing()) {
        cur.volume(targetVolume(scene));
        cur.play();
      }
    }
    return;
  }

  const prevScene = currentScene;
  currentScene = scene;

  const prevTrack = tracks[prevScene];
  if (prevTrack && prevTrack.playing()) {
    prevTrack.fade(prevTrack.volume(), 0, 260);
    window.setTimeout(() => {
      if (currentScene !== prevScene && prevTrack.playing()) {
        prevTrack.pause();
      }
    }, 280);
  }

  if (!bgmUnlocked || bgmMutedState) return;
  const nextTrack = getOrCreateTrack(scene);
  if (!nextTrack) return;
  nextTrack.mute(false);
  nextTrack.volume(0);
  if (!nextTrack.playing()) nextTrack.play();
  nextTrack.fade(0, targetVolume(scene), 320);
}

export function unlockBgm(): void {
  if (typeof window === 'undefined') return;
  bgmUnlocked = true;
  bindVisibilityHandlers();
  if (bgmMutedState) return;

  const active = getOrCreateTrack(currentScene);
  if (!active) return;
  active.mute(false);
  active.volume(targetVolume(currentScene));
  if (!active.playing()) {
    active.play();
  }
}

export function stopBgm(): void {
  for (const scene of ['lobby', 'battle'] as const) {
    const howl = tracks[scene];
    if (howl) {
      howl.stop();
      howl.unload();
      delete tracks[scene];
    }
    const url = blobUrls[scene];
    if (url && typeof URL !== 'undefined') {
      URL.revokeObjectURL(url);
      delete blobUrls[scene];
    }
  }
  bgmUnlocked = false;
}
