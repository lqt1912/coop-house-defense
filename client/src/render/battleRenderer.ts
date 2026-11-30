import type { CombatEvent, ViewportTransform } from '@shared/protocol';
import type { JuiceFrameOutput } from '../vfx/juiceEngine';
import { PixiBattleRenderer } from './pixiBattleRenderer';

export interface IBattleRenderer {
  mount(hostEl: HTMLElement): void;
  renderFrame(shake?: JuiceFrameOutput): ViewportTransform | null;
  handleCombatEvents(events: CombatEvent[], elapsedMs: number): void;
  refreshLocalizedLabels(): void;
  destroy(): void;
}

let activeRenderer: IBattleRenderer | null = null;

export function getActiveBattleRenderer(): IBattleRenderer {
  if (!activeRenderer) {
    activeRenderer = new PixiBattleRenderer();
  }
  return activeRenderer;
}

export function destroyActiveBattleRenderer(): void {
  if (activeRenderer) {
    activeRenderer.destroy();
    activeRenderer = null;
  }
}
