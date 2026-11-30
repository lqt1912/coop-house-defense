import { computePosition, flip, offset, shift } from '@floating-ui/dom';
import { t } from '@shared/i18n';
import type { MatchState } from '@shared/protocol';
import { Easing, Group, Tween } from '@tweenjs/tween.js';
import { driver, type Driver } from 'driver.js';
import { iconHand } from '../assets/sprites';
import { appState } from '../state/store';

let activeDriver: Driver | null = null;
const ftueTweenGroup = new Group();
let ftueRafId: number | null = null;
let handPos = { x: 0, y: 0 };
let activeDragKey = '';

export interface ProgressiveDisclosureState {
  showCallEarly: boolean;
  showSecondaryDock: boolean;
  highlightTargetSelector: string | null;
}

export function getUnlockedBattleControls(m: MatchState): ProgressiveDisclosureState {
  if (m.mode !== 'FTUE') {
    return {
      showCallEarly: m.wave < m.maxWaves,
      showSecondaryDock: true,
      highlightTargetSelector: null,
    };
  }
  const step = appState.ftueStep;
  return {
    showCallEarly: false,
    showSecondaryDock: step >= 3,
    highlightTargetSelector:
      step === 1
        ? '#btn-dock-summon'
        : step === 2
          ? '[data-board-idx="0"]'
          : step === 3
            ? '[data-reinforce-slot="0"]'
            : null,
  };
}

function getOrCreateFloatingHand(): HTMLElement {
  let el = document.getElementById('ftue-floating-hand');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ftue-floating-hand';
    el.className = 'ftue-floating-hand';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = iconHand();
    document.body.appendChild(el);
  }
  return el;
}

function getOrCreateFloatingTip(): HTMLElement {
  let el = document.getElementById('ftue-floating-tip');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ftue-floating-tip';
    el.className = 'ftue-floating-tip';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  return el;
}

function stopHandLoop(): void {
  if (ftueRafId !== null) {
    window.cancelAnimationFrame(ftueRafId);
    ftueRafId = null;
  }
  ftueTweenGroup.removeAll();
  activeDragKey = '';
}

export function clearFtueGuidance(): void {
  stopHandLoop();
  if (activeDriver) {
    try {
      activeDriver.destroy();
    } catch {
      // Ignore cleanup errors if DOM nodes were replaced.
    }
    activeDriver = null;
  }
  document.getElementById('ftue-floating-hand')?.remove();
  document.getElementById('ftue-floating-tip')?.remove();
}

function applyHandCoords(x: number, y: number): void {
  const hand = document.getElementById('ftue-floating-hand');
  if (!hand) return;
  hand.style.left = `${Math.round(x)}px`;
  hand.style.top = `${Math.round(y)}px`;
}

export function syncFtueGuidance(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const m = appState.match;
  if (appState.screen !== 'battle' || !m || m.mode !== 'FTUE' || appState.modal) {
    clearFtueGuidance();
    return;
  }

  const step = appState.ftueStep;
  const reduceMotion = Boolean(appState.boot?.saveData.settings.reduceMotion);

  let fromSel = '#btn-dock-summon';
  let toSel: string | null = null;
  let tipText = t('ftue:step1', { count: appState.ftueSummons });

  if (step === 2) {
    fromSel = '[data-board-idx="0"]';
    toSel = '[data-board-idx="1"]';
    tipText = t('ftue:step2');
  } else if (step === 3) {
    fromSel = '[data-reinforce-slot="0"]';
    toSel = '.board-cell.star-3';
    tipText = t('ftue:step3');
  } else if (step >= 4) {
    clearFtueGuidance();
    return;
  }

  const fromEl = document.querySelector(fromSel) as HTMLElement | null;
  if (!fromEl) {
    clearFtueGuidance();
    return;
  }

  const fr = fromEl.getBoundingClientRect();
  if (fr.width <= 0 || fr.height <= 0) return;

  const toEl = toSel ? (document.querySelector(toSel) as HTMLElement | null) : null;
  const tr = toEl ? toEl.getBoundingClientRect() : null;

  // 1. Driver.js spotlight ring (non-blocking overlay)
  if (!activeDriver) {
    activeDriver = driver({
      animate: false,
      allowClose: false,
      allowPageInteraction: true,
      overlayClickBehavior: 'none',
      overlayOpacity: 0.22,
      stagePadding: 4,
      stageRadius: 12,
      showButtons: [],
      popoverClass: 'chd-ftue-popover-hidden',
    });
  }
  try {
    activeDriver.highlight({ element: fromEl });
  } catch {
    // Ignore detached node edge case.
  }

  // 2. Floating UI anchored tooltip pill
  const tipEl = getOrCreateFloatingTip();
  tipEl.textContent = tipText;
  void computePosition(fromEl, tipEl, {
    placement: step === 1 ? 'top' : 'bottom',
    middleware: [offset(8), flip(), shift({ padding: 8 })],
  }).then(({ x, y }) => {
    if (!document.body.contains(tipEl)) return;
    tipEl.style.left = `${Math.round(x)}px`;
    tipEl.style.top = `${Math.round(y)}px`;
  });

  // 3. Target-anchored pointing/dragging hand
  getOrCreateFloatingHand();
  const sx = fr.left + fr.width * 0.5;
  const sy = fr.top + fr.height * 0.5;
  const key = `${step}_${Math.round(sx)}_${Math.round(sy)}_${tr ? Math.round(tr.left) : 0}`;

  if (!tr || reduceMotion) {
    stopHandLoop();
    handPos = { x: sx, y: sy };
    applyHandCoords(sx, sy);
    return;
  }

  if (key === activeDragKey && ftueRafId !== null) {
    return;
  }

  stopHandLoop();
  activeDragKey = key;
  const ex = tr.left + tr.width * 0.5;
  const ey = tr.top + tr.height * 0.5;
  handPos = { x: sx, y: sy };
  applyHandCoords(sx, sy);

  const startCycle = (): void => {
    handPos.x = sx;
    handPos.y = sy;
    new Tween(handPos, ftueTweenGroup)
      .to({ x: ex, y: ey }, 900)
      .easing(Easing.Quadratic.InOut)
      .repeat(Infinity)
      .repeatDelay(240)
      .start();
  };
  startCycle();

  const loop = (now: number): void => {
    if (!document.getElementById('ftue-floating-hand') || activeDragKey !== key) {
      ftueRafId = null;
      return;
    }
    ftueTweenGroup.update(now);
    applyHandCoords(handPos.x, handPos.y);
    ftueRafId = window.requestAnimationFrame(loop);
  };
  ftueRafId = window.requestAnimationFrame(loop);
}
