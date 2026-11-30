import { isBgmMuted, setBgmMode, setBgmMuted, unlockBgm, type BgmScene } from './bgmHowler';
import {
  isZzfxMuted,
  playZzfxPreset,
  setZzfxMuted,
  unlockZzfx,
} from './sfxZzfx';

let sfxMutedFlag = false;
let bgmEnabledFlag = true;

export function unlockAudio(): void {
  unlockZzfx();
  unlockBgm();
}

export function setSfxOnlyMuted(muted: boolean): void {
  sfxMutedFlag = muted;
  setZzfxMuted(muted);
}

export function isSfxOnlyMuted(): boolean {
  return sfxMutedFlag || isZzfxMuted();
}

export function setBgmEnabled(enabled: boolean): void {
  bgmEnabledFlag = enabled;
  setBgmMuted(!enabled);
}

export function isBgmEnabled(): boolean {
  return bgmEnabledFlag && !isBgmMuted();
}

export function setMusicScene(scene: BgmScene): void {
  setBgmMode(scene);
}

export function setMuted(muted: boolean): void {
  sfxMutedFlag = muted;
  bgmEnabledFlag = !muted;
  setZzfxMuted(muted);
  setBgmMuted(muted);
}

export function isMuted(): boolean {
  return (sfxMutedFlag || isZzfxMuted()) && !isBgmEnabled();
}

export function playButton(): void {
  playZzfxPreset('button', 30);
}

export function playSummon(): void {
  playZzfxPreset('summon');
}

export function playMerge(stars: number): void {
  playZzfxPreset('merge', 0, 1 + Math.max(0, stars - 2) * 0.18);
}

export function playShootTick(isCrit = false): void {
  if (isCrit) {
    playZzfxPreset('crit', 45);
  } else {
    playZzfxPreset('shoot', 50);
  }
}

export function playEnemyPop(isBoss = false): void {
  if (isBoss) {
    playZzfxPreset('bossPop');
  } else {
    playZzfxPreset('pop', 75);
  }
}

export function playReaction(): void {
  playZzfxPreset('reaction', 90);
}

export function playFusion4Star(): void {
  playZzfxPreset('fusion');
}

export function playBossHorn(): void {
  playZzfxPreset('bossHorn');
}

export function playHouseHit(): void {
  playZzfxPreset('houseHit', 140);
}

export function playSendTower(): void {
  playZzfxPreset('send');
}

export function playBonk(): void {
  playZzfxPreset('bonk');
}

export function playVictory(): void {
  playZzfxPreset('victory');
}

export function playVoteReroll(): void {
  playZzfxPreset('reroll');
}

export function playGachaTear(): void {
  playZzfxPreset('gacha');
}
