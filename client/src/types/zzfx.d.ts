declare module 'zzfx' {
  export function zzfx(...parameters: Array<number | undefined>): AudioBufferSourceNode | undefined;
  export const ZZFX: {
    volume: number;
    sampleRate: number;
    audioContext: AudioContext;
    play: (...parameters: Array<number | undefined>) => AudioBufferSourceNode | undefined;
    z: (...parameters: Array<number | undefined>) => AudioBufferSourceNode | undefined;
  };
}
