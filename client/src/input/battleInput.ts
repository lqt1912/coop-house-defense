import { getMapLayout } from '@shared/data/maps';
import { screenToWorld } from '@shared/engine/simulation';
import { t } from '@shared/i18n';
import type { MatchAction } from '@shared/protocol';
import { playButton } from '../audio/sfx';
import {
  appState,
  canMergeCells,
  escapeHtml,
  getTowerDisplay,
  showToast,
} from '../state/store';
import { getSvgMarkup } from '../assets/sprites';

export interface BattleInputCallbacks {
  dispatchAction: (action: MatchAction) => boolean;
  render: () => void;
  renderBattlePanelOnly: () => void;
  onSummon: () => void;
  onCyclePriority: () => void;
  onEscape: () => void;
}

interface DragState {
  active: boolean;
  dragging: boolean;
  sourceIndex: number | null;
  sourceReinforceSlot: 0 | 1 | null;
  startX: number;
  startY: number;
  longPressTimer: number | null;
  hoverBoardIdx: number | null;
}

const dragState: DragState = {
  active: false,
  dragging: false,
  sourceIndex: null,
  sourceReinforceSlot: null,
  startX: 0,
  startY: 0,
  longPressTimer: null,
  hoverBoardIdx: null,
};

let keyboardInstalled = false;

export function clearDropHighlights(): void {
  document.querySelectorAll('[data-board-idx]').forEach((el) => {
    el.classList.remove('drop-merge', 'drop-fusion', 'drop-move');
  });
}

export function createBattleInputController(cb: BattleInputCallbacks) {
  function onBoardTileTap(idx: number): void {
    const m = appState.match;
    if (!m) return;
    const cell = m.board[idx];

    if (cell?.kind === 'CLUTTER') {
      cb.dispatchAction({ type: 'CLEAN_CLUTTER', index: idx });
      return;
    }

    if (appState.selectedReinforceSlot !== null) {
      const rSlot = appState.selectedReinforceSlot;
      const rTower = m.reinforcements[rSlot]?.tower ?? null;
      if (
        rTower &&
        (cell === null || (cell.kind === 'TOWER' && canMergeCells(rTower, cell) !== null))
      ) {
        appState.selectedReinforceSlot = null;
        cb.dispatchAction({
          type: 'MERGE',
          fromIndex: 0,
          toIndex: idx,
          fromReinforcementSlot: rSlot,
        });
        return;
      }
      if (cell?.kind === 'TOWER') {
        appState.selectedReinforceSlot = null;
        appState.selectedBoardIdx = idx;
        playButton();
        cb.renderBattlePanelOnly();
        return;
      }
      appState.selectedReinforceSlot = null;
      cb.renderBattlePanelOnly();
      return;
    }

    if (appState.selectedBoardIdx === null) {
      if (cell?.kind === 'TOWER') {
        appState.selectedBoardIdx = idx;
        playButton();
        cb.renderBattlePanelOnly();
      }
      return;
    }

    if (appState.selectedBoardIdx === idx) {
      appState.selectedBoardIdx = null;
      cb.renderBattlePanelOnly();
      return;
    }

    const fromIdx = appState.selectedBoardIdx;
    const fromCell = m.board[fromIdx];
    if (fromCell?.kind === 'TOWER' && cell?.kind === 'TOWER') {
      const kind = canMergeCells(fromCell, cell);
      if (kind !== null) {
        appState.selectedBoardIdx = null;
        cb.dispatchAction({ type: 'MERGE', fromIndex: fromIdx, toIndex: idx });
        return;
      }
      appState.selectedBoardIdx = idx;
      playButton();
      cb.renderBattlePanelOnly();
      return;
    }

    if (fromCell?.kind === 'TOWER' && cell === null) {
      const onCd = m.elapsedMs < m.moveCooldownUntilMs;
      cb.dispatchAction({
        type: 'MOVE',
        fromIndex: fromIdx,
        toIndex: idx,
        payGoldOverride: onCd,
      });
      appState.selectedBoardIdx = null;
      cb.renderBattlePanelOnly();
      return;
    }

    appState.selectedBoardIdx = cell?.kind === 'TOWER' ? idx : null;
    cb.renderBattlePanelOnly();
  }

  function onReinforceTap(slotIdx: 0 | 1): void {
    if (!appState.match) return;
    const slot = appState.match.reinforcements[slotIdx];
    if (!slot.tower) {
      showToast(t('errors:REINFORCE_EMPTY'));
      return;
    }
    appState.selectedBoardIdx = null;
    appState.selectedReinforceSlot = appState.selectedReinforceSlot === slotIdx ? null : slotIdx;
    playButton();
    cb.renderBattlePanelOnly();
  }

  function handlePointerDown(
    e: PointerEvent,
    boardIdx: number | null,
    reinforceSlot: 0 | 1 | null,
  ): void {
    if (e.button !== undefined && e.button !== 0) return;
    if (!appState.match) return;

    if (boardIdx !== null) {
      const cell = appState.match.board[boardIdx];
      if (!cell || cell.kind === 'CLUTTER') return;
    } else if (reinforceSlot !== null) {
      const slot = appState.match.reinforcements[reinforceSlot];
      if (!slot.tower) return;
    } else {
      return;
    }

    e.preventDefault();
    if (dragState.longPressTimer !== null) window.clearTimeout(dragState.longPressTimer);

    dragState.active = true;
    dragState.dragging = false;
    dragState.sourceIndex = boardIdx;
    dragState.sourceReinforceSlot = reinforceSlot;
    dragState.startX = e.clientX;
    dragState.startY = e.clientY;
    dragState.hoverBoardIdx = null;

    if (boardIdx !== null && appState.match.mode !== 'FTUE') {
      dragState.longPressTimer = window.setTimeout(() => {
        if (dragState.active && !dragState.dragging) {
          dragState.active = false;
          appState.selectedBoardIdx = boardIdx;
          appState.modal = 'inspect';
          playButton();
          cb.render();
        }
      }, 350);
    }
  }

  function handleWindowPointerMove(e: PointerEvent): void {
    if (!dragState.active || !appState.match) return;
    const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
    if (!dragState.dragging) {
      if (dist < 6) return;
      if (dragState.longPressTimer !== null) {
        window.clearTimeout(dragState.longPressTimer);
        dragState.longPressTimer = null;
      }
      dragState.dragging = true;
    }

    let ghost = document.getElementById('drag-ghost');
    if (!ghost) {
      ghost = document.createElement('div');
      ghost.id = 'drag-ghost';
      ghost.className = 'drag-ghost';
      const unit =
        dragState.sourceReinforceSlot !== null
          ? appState.match.reinforcements[dragState.sourceReinforceSlot].tower
          : dragState.sourceIndex !== null
            ? appState.match.board[dragState.sourceIndex]
            : null;
      if (unit && unit.kind === 'TOWER') {
        const disp = getTowerDisplay(unit.towerId, unit.stars);
        ghost.innerHTML = `<div style="width:36px;height:36px;">${getSvgMarkup(disp.svgPath, escapeHtml(unit.towerId))}</div><span style="font-size:10px;font-weight:900;background:#3B2010;color:#FDE68A;padding:0 5px;border-radius:999px;">${unit.stars}★</span>`;
      }
      document.body.appendChild(ghost);
    }

    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;

    clearDropHighlights();
    dragState.hoverBoardIdx = null;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    let tileEl = hit?.closest('[data-board-idx]') as Element | null;
    if (!tileEl) {
      const wrap = document.querySelector('.unified-arena-wrap');
      if (wrap) {
        const wr = wrap.getBoundingClientRect();
        const wp = screenToWorld(appState.viewportTransform, e.clientX - wr.left, e.clientY - wr.top);
        const br = getMapLayout(appState.match.chapterId).playerBoardRect;
        if (wp.x >= br.x && wp.x <= br.x + br.w && wp.y >= br.y && wp.y <= br.y + br.h) {
          const col = Math.min(4, Math.max(0, Math.floor(((wp.x - br.x) / br.w) * 5)));
          const row = Math.min(2, Math.max(0, Math.floor(((wp.y - br.y) / br.h) * 3)));
          tileEl = document.querySelector(`[data-board-idx="${row * 5 + col}"]`);
        }
      }
    }
    if (!tileEl) return;

    const targetIdx = Number(tileEl.getAttribute('data-board-idx'));
    if (dragState.sourceReinforceSlot === null && targetIdx === dragState.sourceIndex) return;

    dragState.hoverBoardIdx = targetIdx;
    const sourceUnit =
      dragState.sourceReinforceSlot !== null
        ? appState.match.reinforcements[dragState.sourceReinforceSlot].tower
        : dragState.sourceIndex !== null
          ? appState.match.board[dragState.sourceIndex]
          : null;
    const targetCell = appState.match.board[targetIdx];

    if (sourceUnit?.kind === 'TOWER' && targetCell?.kind === 'TOWER') {
      const mergeKind = canMergeCells(sourceUnit, targetCell);
      if (mergeKind === 'FUSION') {
        tileEl.classList.add('drop-fusion');
        return;
      }
      if (mergeKind === 'STAR') {
        tileEl.classList.add('drop-merge');
        return;
      }
    }
    if (!targetCell || (dragState.sourceReinforceSlot === null && targetCell.kind === 'TOWER')) {
      tileEl.classList.add('drop-move');
    }
  }

  function handleWindowPointerUp(e: PointerEvent): void {
    if (dragState.longPressTimer !== null) {
      window.clearTimeout(dragState.longPressTimer);
      dragState.longPressTimer = null;
    }
    clearDropHighlights();
    const ghost = document.getElementById('drag-ghost');
    if (ghost) ghost.remove();

    if (!dragState.active) return;
    const { dragging, sourceIndex, sourceReinforceSlot, hoverBoardIdx } = dragState;
    dragState.active = false;
    dragState.dragging = false;
    dragState.sourceIndex = null;
    dragState.sourceReinforceSlot = null;
    dragState.hoverBoardIdx = null;

    if (e.type === 'pointercancel') return;

    if (!dragging) {
      if (sourceReinforceSlot !== null) {
        onReinforceTap(sourceReinforceSlot);
      } else if (sourceIndex !== null) {
        onBoardTileTap(sourceIndex);
      }
      return;
    }

    if (!appState.match || hoverBoardIdx === null) return;

    if (sourceReinforceSlot !== null) {
      cb.dispatchAction({
        type: 'MERGE',
        fromIndex: 0,
        toIndex: hoverBoardIdx,
        fromReinforcementSlot: sourceReinforceSlot,
      });
      return;
    }

    if (sourceIndex !== null && sourceIndex !== hoverBoardIdx) {
      const src = appState.match.board[sourceIndex];
      const dst = appState.match.board[hoverBoardIdx];
      if (src?.kind === 'TOWER' && dst?.kind === 'TOWER' && canMergeCells(src, dst)) {
        appState.selectedBoardIdx = null;
        cb.dispatchAction({ type: 'MERGE', fromIndex: sourceIndex, toIndex: hoverBoardIdx });
        return;
      }
      const onCd = appState.match.elapsedMs < appState.match.moveCooldownUntilMs;
      const ok = cb.dispatchAction({
        type: 'MOVE',
        fromIndex: sourceIndex,
        toIndex: hoverBoardIdx,
        payGoldOverride: onCd,
      });
      if (ok) appState.selectedBoardIdx = null;
    }
  }

  function installKeyboardShortcuts(): void {
    if (keyboardInstalled || typeof window === 'undefined') return;
    keyboardInstalled = true;

    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const activeTag = (document.activeElement?.tagName || '').toUpperCase();
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        cb.onEscape();
        return;
      }

      if (appState.screen !== 'battle' || !appState.match || appState.modal) return;
      if (appState.match.pendingVoteOptions && appState.match.pendingVoteOptions.length > 0) return;

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          cb.onSummon();
          break;
        case 'Digit1':
          e.preventDefault();
          onReinforceTap(0);
          break;
        case 'Digit2':
          e.preventDefault();
          onReinforceTap(1);
          break;
        case 'KeyS':
          if (appState.selectedBoardIdx !== null) {
            e.preventDefault();
            cb.dispatchAction({ type: 'SELL_TOWER', index: appState.selectedBoardIdx });
          }
          break;
        case 'KeyP':
          if (appState.selectedBoardIdx !== null) {
            e.preventDefault();
            cb.onCyclePriority();
          }
          break;
        case 'KeyQ':
          if (appState.match.sharedUltimateGauge >= 100) {
            e.preventDefault();
            cb.dispatchAction({ type: 'ULTIMATE' });
          }
          break;
        case 'KeyE':
          if (appState.match.wave < appState.match.maxWaves && appState.match.mode !== 'FTUE') {
            e.preventDefault();
            cb.dispatchAction({ type: 'CALL_WAVE_EARLY' });
          }
          break;
        default:
          break;
      }
    });
  }

  return {
    onBoardTileTap,
    onReinforceTap,
    handlePointerDown,
    handleWindowPointerMove,
    handleWindowPointerUp,
    installKeyboardShortcuts,
  };
}
