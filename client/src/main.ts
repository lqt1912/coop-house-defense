import './styles/base.css';
import './styles/lobby.css';
import './styles/battle.css';
import {
  ALL_WEAPON_IDS,
  MOVE_COOLDOWN_MS,
  REINFORCEMENT_COOLDOWN_MS,
  type BootResponse,
} from '@shared/protocol';
import { CHAPTERS } from '@shared/data/chapters';
import { FUSIONS, WEAPONS } from '@shared/data/weapons';
import { iconStar } from './assets/sprites';
import { playButton, setBgmEnabled, setMusicScene, setSfxOnlyMuted, unlockAudio } from './audio/sfx';
import {
  dispatchAction,
  handleCyclePriority,
  handleSummonClick,
  setMatchRunnerUiHooks,
  startMatch,
} from './engine/matchRunner';
import { createBattleInputController } from './input/battleInput';
import { syncFtueGuidance } from './ftue/ftueController';
import { getActiveBattleRenderer } from './render/battleRenderer';
import { appState, initAppLocale, renderToastOnly } from './state/store';
import {
  bootAuth,
  createOfflineGuestBoot,
  fetchDailyApi,
  fetchLeaderboardApi,
  installVisibilityBeacon,
} from './storage/localStore';
import { renderBattleScreen, syncBattleBoardOverlay } from './views/battleView';
import { bindAppEvents } from './views/eventBinder';
import {
  renderBottomNav,
  renderHeader,
  renderLobbyArsenal,
  renderLobbyCoop,
  renderLobbyHome,
  renderLobbyRank,
  renderLobbySettings,
} from './views/lobbyView';
import { renderModal } from './views/modalView';

function renderBattlePanelOnly(): void {
  if (appState.screen === 'battle') {
    render();
  }
}

function renderModalOnly(): void {
  const existing = document.getElementById('modal-root');
  if (!existing) {
    render();
    return;
  }
  existing.innerHTML = renderModal();
  bindAppEvents({ render, renderModalOnly, battleInput });
  syncFtueGuidance();
}

function render(): void {
  const root = document.getElementById('app');
  if (!root || !appState.boot) return;

  if (appState.screen === 'battle' && appState.match) {
    setMusicScene('battle');
    root.innerHTML = `${renderBattleScreen()}<div id="modal-root">${renderModal()}</div>`;
    syncBattleBoardOverlay();
    const wrap = document.querySelector('.unified-arena-wrap') as HTMLElement | null;
    if (wrap) {
      const renderer = getActiveBattleRenderer();
      renderer.mount(wrap);
      renderer.renderFrame();
    }
  } else {
    setMusicScene('lobby');
    const tabHtml =
      appState.lobbyTab === 'home'
        ? renderLobbyHome()
        : appState.lobbyTab === 'coop'
          ? renderLobbyCoop()
          : appState.lobbyTab === 'arsenal'
            ? renderLobbyArsenal()
            : appState.lobbyTab === 'rank'
              ? renderLobbyRank()
              : renderLobbySettings();

    root.innerHTML = `${renderHeader()}${tabHtml}${renderBottomNav()}<div id="modal-root">${renderModal()}</div>`;
  }

  renderToastOnly();
  bindAppEvents({ render, renderModalOnly, battleInput });
  syncFtueGuidance();
}

const battleInput = createBattleInputController({
  dispatchAction,
  render,
  renderBattlePanelOnly,
  onSummon: handleSummonClick,
  onCyclePriority: handleCyclePriority,
  onEscape: () => {
    if (appState.modal) {
      playButton();
      appState.modal = null;
      render();
    } else if (appState.selectedBoardIdx !== null || appState.selectedReinforceSlot !== null) {
      appState.selectedBoardIdx = null;
      appState.selectedReinforceSlot = null;
      renderBattlePanelOnly();
    } else if (appState.screen === 'battle' && appState.match && appState.match.mode !== 'FTUE') {
      playButton();
      appState.modal = 'confirm_exit';
      render();
    }
  },
});

setMatchRunnerUiHooks({ render, renderModalOnly, renderBattlePanelOnly });

let audioGestureBound = false;

function installGlobalAudioUnlock(): void {
  if (audioGestureBound || typeof window === 'undefined') return;
  audioGestureBound = true;
  const onGesture = () => {
    unlockAudio();
  };
  window.addEventListener('pointerdown', onGesture, { once: true, passive: true });
  window.addEventListener('touchstart', onGesture, { once: true, passive: true });
  window.addEventListener('keydown', onGesture, { once: true, passive: true });
}

function renderFatalFallback(): void {
  const root = document.getElementById('app');
  if (!root) return;
  root.innerHTML = `
    <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;background:#FFF8EC;color:#3B2010;">
      <div style="font-size:16px;font-weight:900;">Không thể tải gian bếp</div>
      <button type="button" onclick="window.location.reload()" class="btn-3d btn-gold" style="padding:10px 18px;">Tải Lại</button>
    </div>
  `;
}

async function initApp(): Promise<void> {
  if (typeof window !== 'undefined') {
    window.addEventListener('pointermove', battleInput.handleWindowPointerMove);
    window.addEventListener('pointerup', battleInput.handleWindowPointerUp);
    window.addEventListener('pointercancel', battleInput.handleWindowPointerUp);
    window.addEventListener('resize', () => {
      if (appState.screen === 'battle' && appState.match) {
        syncBattleBoardOverlay();
        getActiveBattleRenderer().renderFrame();
        syncFtueGuidance();
      }
    });
    battleInput.installKeyboardShortcuts();
    installGlobalAudioUnlock();
  }

  let boot: BootResponse;
  let online = false;
  try {
    const res = await bootAuth();
    boot = res.boot as BootResponse;
    online = res.online;
  } catch {
    boot = createOfflineGuestBoot();
    online = false;
  }

  appState.boot = boot;
  appState.online = online;
  initAppLocale(appState.boot);
  setSfxOnlyMuted(Boolean(boot.saveData.settings?.sfxMuted));
  setBgmEnabled(!boot.saveData.settings?.bgmMuted);
  installVisibilityBeacon(() => appState.boot);

  try {
    if (!boot.saveData.ftueCompleted) {
      startMatch({ mode: 'FTUE', chapterId: 1 });
    } else {
      render();
    }
  } catch {
    renderFatalFallback();
  }

  void Promise.all([
    fetchLeaderboardApi('tower', !online),
    fetchDailyApi(!online),
  ])
    .then(([lb, daily]) => {
      appState.leaderboard = lb.entries;
      appState.leaderboardOffline = lb.offlineFallback;
      appState.dailyChallenge = daily;
      if (appState.screen === 'lobby') {
        render();
      }
    })
    .catch(() => {
      // Non-critical background refresh.
    });
}

void initApp();

export {
  ALL_WEAPON_IDS,
  CHAPTERS,
  FUSIONS,
  MOVE_COOLDOWN_MS,
  REINFORCEMENT_COOLDOWN_MS,
  WEAPONS,
  iconStar,
};
