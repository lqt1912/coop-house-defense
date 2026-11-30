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
import { playButton, setMuted } from './audio/sfx';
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
    root.innerHTML = `${renderBattleScreen()}<div id="modal-root">${renderModal()}</div>`;
    syncBattleBoardOverlay();
    const wrap = document.querySelector('.unified-arena-wrap') as HTMLElement | null;
    if (wrap) {
      const renderer = getActiveBattleRenderer();
      renderer.mount(wrap);
      renderer.renderFrame();
    }
  } else {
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
  }

  const { boot, online } = await bootAuth();
  appState.boot = boot as BootResponse;
  appState.online = online;
  initAppLocale(appState.boot);
  setMuted(boot.saveData.settings.sfxMuted);
  installVisibilityBeacon(() => appState.boot);

  const [lb, daily] = await Promise.all([
    fetchLeaderboardApi('tower', !online),
    fetchDailyApi(!online),
  ]);
  appState.leaderboard = lb.entries;
  appState.leaderboardOffline = lb.offlineFallback;
  appState.dailyChallenge = daily;

  if (!boot.saveData.ftueCompleted) {
    startMatch({ mode: 'FTUE', chapterId: 1 });
  } else {
    render();
  }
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
