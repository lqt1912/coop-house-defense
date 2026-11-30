import { Howl, Howler } from 'howler';

let ambientHowl: Howl | null = null;
let bgmStarted = false;

/** Generates a gentle 2-second procedural WAV chime pad as a tiny data URL for Howler. */
function buildWarmKitchenLoopDataUri(): string {
  const sampleRate = 8000;
  const seconds = 2;
  const numSamples = sampleRate * seconds;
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
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  // Soft warm C-major pentatonic background shimmer (very quiet)
  const notes = [261.63, 329.63, 392.0, 523.25];
  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const note = notes[Math.floor((t * 2) % notes.length)];
    const localT = (t * 2) % 1;
    const env = Math.sin(Math.PI * localT) * 0.035;
    const sample = Math.sin(2 * Math.PI * note * t) * env;
    view.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), true);
  }

  const bytes = new Uint8Array(buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(bin)}`;
}

export function setBgmMuted(muted: boolean): void {
  Howler.mute(muted);
}

export function unlockBgm(): void {
  if (typeof window === 'undefined' || bgmStarted) return;
  bgmStarted = true;
  try {
    ambientHowl = new Howl({
      src: [buildWarmKitchenLoopDataUri()],
      loop: true,
      volume: 0.16,
      html5: false,
    });
    ambientHowl.play();
  } catch {
    // Graceful fallback if audio device unavailable in headless browser.
  }
}

export function stopBgm(): void {
  if (ambientHowl) {
    ambientHowl.stop();
    ambientHowl.unload();
    ambientHowl = null;
  }
  bgmStarted = false;
}
