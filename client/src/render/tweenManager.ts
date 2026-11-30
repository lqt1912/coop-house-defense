import { Easing, Group, Tween } from '@tweenjs/tween.js';

export const battleTweenGroup = new Group();

interface ScaleState {
  scale: number;
}

const slotBounceMap = new Map<number, ScaleState>();
const enemyRecoilMap = new Map<string, ScaleState>();

export function updateTweens(nowMs: number): void {
  battleTweenGroup.update(nowMs);
}

export function clearTweens(): void {
  battleTweenGroup.removeAll();
  slotBounceMap.clear();
  enemyRecoilMap.clear();
}

export function triggerSlotBounce(
  slotIdx: number,
  kind: 'summon' | 'merge' | 'windup',
  reduceMotion = false
): void {
  if (reduceMotion) return;
  const target: ScaleState = {
    scale: kind === 'merge' ? 1.28 : kind === 'summon' ? 1.2 : 1.12,
  };
  slotBounceMap.set(slotIdx, target);

  new Tween(target, battleTweenGroup)
    .to({ scale: 1 }, kind === 'merge' ? 280 : 180)
    .easing(Easing.Back.Out)
    .onComplete(() => {
      if (slotBounceMap.get(slotIdx) === target) {
        slotBounceMap.delete(slotIdx);
      }
    })
    .start();
}

export function getSlotBounceScale(slotIdx: number): number {
  return slotBounceMap.get(slotIdx)?.scale ?? 1;
}

export function triggerEnemyRecoil(enemyId: string, reduceMotion = false): void {
  if (reduceMotion) return;
  const target: ScaleState = { scale: 1.16 };
  enemyRecoilMap.set(enemyId, target);

  new Tween(target, battleTweenGroup)
    .to({ scale: 1 }, 140)
    .easing(Easing.Quadratic.Out)
    .onComplete(() => {
      if (enemyRecoilMap.get(enemyId) === target) {
        enemyRecoilMap.delete(enemyId);
      }
    })
    .start();
}

export function getEnemyRecoilScale(enemyId: string): number {
  return enemyRecoilMap.get(enemyId)?.scale ?? 1;
}
