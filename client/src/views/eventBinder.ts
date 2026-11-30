import { getWeaponText, t } from '@shared/i18n';
import type { LeaderboardMode, TargetPriority, WeaponId } from '@shared/protocol';
import { WEAPON_MAP } from '@shared/data/weapons';
import { upgradeGearWithPity } from '@shared/engine/simulation';
import {
  isBgmEnabled,
  isMuted,
  isSfxOnlyMuted,
  playBonk,
  playButton,
  playGachaTear,
  playMerge,
  playVictory,
  setBgmEnabled,
  setMuted,
  setSfxOnlyMuted,
  unlockAudio,
} from '../audio/sfx';
import {
  dispatchAction,
  exitMatchToLobby,
  handleCyclePriority,
  handleSummonClick,
  startMatch,
} from '../engine/matchRunner';
import type { createBattleInputController } from '../input/battleInput';
import { getActiveBattleRenderer } from '../render/battleRenderer';
import {
  WEAPON_UNLOCK_COST,
  advanceQuestIf,
  appState,
  applyLocaleChange,
  coopClient,
  getAfkStats,
  getCapyQuotes,
  persistLocal,
  showToast,
  type LobbyTab,
} from '../state/store';
import {
  coupleApi,
  fetchDailyApi,
  fetchLeaderboardApi,
  getVnDayKey,
  linkGoogleApi,
  pullGachaApi,
  recoverAccountApi,
  setPinApi,
  syncNow,
  upgradeGearApi,
} from '../storage/localStore';

type BattleInputController = ReturnType<typeof createBattleInputController>;

export function bindAppEvents(deps: {
  render: () => void;
  renderModalOnly: () => void;
  battleInput: BattleInputController;
}): void {
  const { render, renderModalOnly, battleInput } = deps;
  const byId = (id: string): HTMLElement | null => document.getElementById(id);
  const on = (id: string, fn: () => void) => byId(id)?.addEventListener('click', fn);

  const toggleLanguage = (): void => {
    const nextLang = appState.language === 'vi' ? 'en' : 'vi';
    applyLocaleChange(nextLang);
    getActiveBattleRenderer().refreshLocalizedLabels();
    playButton();
    render();
    void fetchDailyApi(!appState.online).then((daily) => {
      appState.dailyChallenge = daily;
    });
  };

  on('btn-open-account', () => { playButton(); appState.modal = 'account'; render(); });
  on('btn-open-gems', () => { playButton(); appState.modal = 'gems'; render(); });
  on('btn-toggle-lang', toggleLanguage);
  on('btn-set-lang', toggleLanguage);
  on('btn-modal-toggle-lang', toggleLanguage);
  on('btn-toggle-mute', () => {
    if (!appState.boot) return;
    const next = !isMuted();
    setMuted(next);
    appState.boot.saveData.settings.sfxMuted = next;
    appState.boot.saveData.settings.bgmMuted = next;
    if (!next) unlockAudio();
    persistLocal(true);
    render();
  });

  document.querySelectorAll('[data-nav-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      const tab = el.getAttribute('data-nav-tab') as LobbyTab;
      playButton();
      appState.lobbyTab = tab;
      appState.deckPromptActive = false;
      if (tab === 'rank') {
        fetchLeaderboardApi(appState.rankMode, !appState.online).then((res) => {
          appState.leaderboard = res.entries;
          appState.leaderboardOffline = res.offlineFallback;
          render();
        });
      }
      render();
    });
  });

  on('btn-quest-banner', () => {
    if (!appState.boot) return;
    playButton();
    const step = appState.boot.saveData.questStep;
    if (step <= 1) startMatch({ mode: 'FTUE', chapterId: 1 });
    else if (step === 2 || step === 4) { appState.lobbyTab = 'arsenal'; render(); }
    else if (step === 3 || step >= 7) startMatch({ mode: 'CAMPAIGN', chapterId: 1 });
    else if (step === 5) { appState.lobbyTab = 'coop'; render(); }
    else if (step === 6) { appState.gachaResults = []; appState.modal = 'gacha'; render(); }
  });

  on('btn-pet-cat', () => {
    if (!appState.boot) return;
    const now = Date.now();
    if (now - appState.boot.saveData.petInteractAtMs < 30_000) {
      showToast('Mèo đang ngủ lim dim, quay lại sau 30s!');
      return;
    }
    appState.boot.saveData.petInteractAtMs = now;
    appState.boot.coins += 30;
    appState.petAnimating = true;
    playBonk();
    persistLocal(true);
    showToast('Meo meo! +30 Xu và +15% tốc nấu Rương AFK!');
    render();
    window.setTimeout(() => { appState.petAnimating = false; }, 900);
  });

  on('btn-pet-capy', () => {
    if (!appState.boot) return;
    const todayKey = getVnDayKey();
    playBonk();
    if (appState.capyLastPetDay !== todayKey) {
      appState.capyLastPetDay = todayKey;
      appState.boot.coins += 10;
      persistLocal(true);
      showToast('Capy Quýt gật gù tặng bạn +10 Xu may mắn!');
      render();
    } else {
      const quotes = getCapyQuotes();
      showToast(quotes[Math.floor(Math.random() * quotes.length)]);
    }
  });

  on('btn-claim-afk', () => {
    if (!appState.boot) return;
    const afk = getAfkStats(appState.boot);
    appState.boot.coins += afk.coins;
    appState.boot.dust += afk.dust;
    appState.boot.saveData.afkClaimedAtMs = Date.now();
    playVictory();
    persistLocal(true);
    showToast(t('ui:home.afkClaimedToast', { coins: afk.coins, dust: afk.dust }));
    render();
  });

  on('btn-goto-deck', () => { playButton(); appState.lobbyTab = 'arsenal'; render(); });
  on('btn-chap-prev', () => { playButton(); appState.selectedChapterId = appState.selectedChapterId <= 1 ? 8 : appState.selectedChapterId - 1; render(); });
  on('btn-chap-next', () => { playButton(); appState.selectedChapterId = appState.selectedChapterId >= 8 ? 1 : appState.selectedChapterId + 1; render(); });
  on('btn-play-now', () => {
    if (!appState.boot) return;
    if (appState.selectedChapterId > appState.boot.highestChapter) {
      showToast(`Hãy vượt Chương ${appState.selectedChapterId - 1} để mở!`);
      return;
    }
    startMatch({ mode: 'CAMPAIGN', chapterId: appState.selectedChapterId });
  });
  on('btn-quick-coop', () => { playButton(); appState.lobbyTab = 'coop'; render(); });
  on('btn-quick-tower', () => { if (appState.boot) startMatch({ mode: 'TOWER', towerFloor: appState.boot.highestTowerFloor }); });
  on('btn-play-daily', () => { startMatch({ mode: 'DAILY', chapterId: appState.dailyChallenge.chapterId }); });

  on('btn-coop-quick', () => {
    if (!appState.boot) return;
    void coopClient.requestQuickMatch(appState.boot.playerId, appState.boot.nickname, appState.selectedChapterId).then((code) => {
      showToast(`Vào phòng Ghép Nhanh: ${code}`);
      startMatch({ mode: 'COOP', chapterId: appState.selectedChapterId, roomCode: code });
    });
  });
  on('btn-coop-create', () => {
    if (!appState.boot) return;
    void coopClient.createOrJoinRoom(appState.boot.playerId, appState.boot.nickname, undefined, appState.selectedChapterId).then((code) => {
      showToast(`Mã phòng của bạn: ${code}`);
      startMatch({ mode: 'COOP', chapterId: appState.selectedChapterId, roomCode: code });
    });
  });
  on('btn-coop-bot', () => startMatch({ mode: 'COOP', chapterId: appState.selectedChapterId, roomCode: 'BOT1', forceBotOnly: true }));

  const roomInput = byId('input-room-code') as HTMLInputElement | null;
  roomInput?.addEventListener('input', () => { appState.roomCodeInput = roomInput.value.toUpperCase(); });
  on('btn-coop-join', () => {
    if (!appState.boot) return;
    const raw = (roomInput?.value || appState.roomCodeInput).trim().toUpperCase();
    if (raw.length < 3) { showToast('Nhập mã phòng 4 ký tự!'); return; }
    void coopClient.createOrJoinRoom(appState.boot.playerId, appState.boot.nickname, raw, appState.selectedChapterId).then((code) => {
      startMatch({ mode: 'COOP', chapterId: appState.selectedChapterId, roomCode: code });
    });
  });

  const coupleInput = byId('input-couple-code') as HTMLInputElement | null;
  coupleInput?.addEventListener('input', () => { appState.coupleCodeInput = coupleInput.value.toUpperCase(); });
  on('btn-couple-pair', () => {
    if (!appState.boot) return;
    const code = (coupleInput?.value || appState.coupleCodeInput).trim().toUpperCase();
    void coupleApi(code ? 'join' : 'create', appState.boot, code || undefined).then((res) => {
      appState.boot = res.boot;
      playVictory();
      showToast(res.info.message || `Mã Đôi: ${res.info.coupleCode}`);
      render();
    });
  });
  on('btn-couple-meal', () => {
    if (!appState.boot) return;
    void coupleApi('claim_meal', appState.boot).then((res) => {
      appState.boot = res.boot;
      if (res.info.ok) playVictory();
      showToast(res.info.message || 'Đã nhận Cơm Trưa Đôi +250 Xu!');
      render();
    });
  });

  const toggleSetting = (key: 'autoMergeTower' | 'loopTowerFloor' | 'batterySaver30Fps' | 'reduceMotion') => {
    if (!appState.boot) return;
    appState.boot.saveData.settings[key] = !appState.boot.saveData.settings[key];
    persistLocal(true);
    playButton();
    render();
  };
  on('btn-toggle-automerge', () => toggleSetting('autoMergeTower'));
  on('btn-toggle-autoloop', () => toggleSetting('loopTowerFloor'));
  on('btn-toggle-30fps', () => toggleSetting('batterySaver30Fps'));
  on('btn-enter-tower', () => { if (appState.boot) startMatch({ mode: 'TOWER', towerFloor: appState.boot.highestTowerFloor }); });

  on('btn-open-gacha', () => { playButton(); appState.gachaResults = []; appState.modal = 'gacha'; render(); });
  on('btn-open-encyclopedia', () => { playButton(); appState.modal = 'encyclopedia'; render(); });

  document.querySelectorAll('[data-preset]').forEach((el) => el.addEventListener('click', () => {
    if (!appState.boot) return;
    appState.boot.saveData.activeDeckIndex = Number(el.getAttribute('data-preset')) as 0 | 1 | 2;
    appState.selectedDeckSlot = null;
    appState.deckPromptActive = false;
    playButton();
    persistLocal(true);
    render();
  }));
  document.querySelectorAll('[data-deck-slot]').forEach((el) => el.addEventListener('click', () => {
    const slot = Number(el.getAttribute('data-deck-slot'));
    appState.selectedDeckSlot = appState.selectedDeckSlot === slot ? null : slot;
    appState.deckPromptActive = false;
    playButton();
    render();
  }));

  document.querySelectorAll('[data-gear-attach]').forEach((el) => el.addEventListener('click', () => {
    if (!appState.boot) return;
    const gear = appState.boot.saveData.gear.find((g) => g.id === (el.getAttribute('data-gear-attach') || ''));
    if (!gear) return;
    const deck = appState.boot.saveData.decks[appState.boot.saveData.activeDeckIndex] || ['duck'];
    const nextWeapon = deck[(deck.indexOf(gear.equippedTo ?? 'duck') + 1) % deck.length] ?? 'duck';
    gear.equippedTo = nextWeapon;
    playButton();
    persistLocal(true);
    showToast(`Đã gắn ${gear.name} cho ${WEAPON_MAP[nextWeapon].name}!`);
    render();
  }));

  document.querySelectorAll('[data-gear-upgrade]').forEach((el) => el.addEventListener('click', () => {
    if (!appState.boot) return;
    const gId = el.getAttribute('data-gear-upgrade') || '';
    void upgradeGearApi(appState.boot, gId, (item, dust) => {
      const outcome = upgradeGearWithPity(item, dust);
      return { upgraded: outcome.upgraded, pityTriggered: outcome.pityTriggered, gear: outcome.item, dustRemaining: outcome.remainingDust };
    }).then((res) => {
      if (!res.ok) { showToast(res.message || 'Không đủ Bụi!'); return; }
      appState.boot = res.boot;
      if (res.upgraded) {
        playVictory();
        advanceQuestIf(4, 0);
        showToast(res.pityTriggered ? `BẢO HIỂM 5/5 NỔ! Lên +${res.gear.level}!` : `Đập thành công lên +${res.gear.level}!`);
      } else {
        playBonk();
        showToast(`Trượt nhẹ! Tích Bảo Hiểm ${res.gear.pityCounter}/5.`);
      }
      render();
    });
  }));

  document.querySelectorAll('[data-gear-salvage]').forEach((el) => el.addEventListener('click', () => {
    if (!appState.boot || appState.boot.saveData.gear.length <= 1) return;
    const idx = appState.boot.saveData.gear.findIndex((g) => g.id === (el.getAttribute('data-gear-salvage') || ''));
    if (idx < 0) return;
    const [removed] = appState.boot.saveData.gear.splice(idx, 1);
    const gain = 20 + removed.level * 12;
    appState.boot.dust += gain;
    playButton();
    persistLocal(true);
    showToast(`Đã tách ${removed.name}, nhận +${gain} Bụi!`);
    render();
  }));

  on('btn-filter-all', () => { appState.arsenalFilter = 'ALL'; playButton(); render(); });
  on('btn-filter-unlocked', () => { appState.arsenalFilter = 'UNLOCKED'; playButton(); render(); });

  document.querySelectorAll('[data-weapon-detail]').forEach((el) => el.addEventListener('click', () => {
    appState.detailWeaponId = el.getAttribute('data-weapon-detail') as WeaponId;
    appState.modal = 'weapon_detail';
    playButton();
    render();
  }));
  document.querySelectorAll('[data-upgrade-weapon]').forEach((el) => el.addEventListener('click', () => {
    if (!appState.boot) return;
    const id = el.getAttribute('data-upgrade-weapon') as WeaponId;
    const prog = appState.boot.saveData.weapons[id];
    if (!prog?.unlocked || prog.level >= 15) return;
    const cost = 60 + prog.level * 45;
    if (appState.boot.coins < cost) { showToast(`Cần ${cost} Xu để nâng cấp!`); return; }
    appState.boot.coins -= cost;
    prog.level += 1;
    playMerge(2);
    if (prog.level >= 2) advanceQuestIf(2, 0);
    persistLocal(true);
    showToast(`+${getWeaponText(id).name} Lv.${prog.level}!`);
    render();
  }));
  document.querySelectorAll('[data-equip-weapon]').forEach((el) => el.addEventListener('click', () => {
    if (!appState.boot) return;
    if (appState.selectedDeckSlot === null) {
      appState.deckPromptActive = true;
      playButton();
      showToast(t('ui:arsenal.deckSwapPrompt', { slot: 1, deck: appState.boot.saveData.activeDeckIndex + 1 }));
      render();
      return;
    }
    const id = el.getAttribute('data-equip-weapon') as WeaponId;
    const deckIdx = appState.boot.saveData.activeDeckIndex;
    const deck = [...appState.boot.saveData.decks[deckIdx]];
    const slot = appState.selectedDeckSlot;
    const existingSlot = deck.indexOf(id);
    if (existingSlot >= 0) [deck[slot], deck[existingSlot]] = [id, deck[slot]];
    else deck[slot] = id;
    appState.boot.saveData.decks[deckIdx] = deck;
    appState.selectedDeckSlot = null;
    appState.deckPromptActive = false;
    playButton();
    persistLocal(true);
    showToast(`${getWeaponText(id).name} -> #${slot + 1}`);
    render();
  }));
  document.querySelectorAll('[data-unlock-weapon]').forEach((el) => el.addEventListener('click', () => {
    if (!appState.boot) return;
    const id = el.getAttribute('data-unlock-weapon') as WeaponId;
    const w = WEAPON_MAP[id];
    const cost = WEAPON_UNLOCK_COST[w.rarity] ?? 600;
    if (appState.boot.coins < cost) { showToast(t('errors:NOT_ENOUGH_GOLD', { need: cost })); return; }
    appState.boot.coins -= cost;
    appState.boot.saveData.weapons[id] = { unlocked: true, level: 1, masteryXp: 0, prestigeCount: 0 };
    playVictory();
    persistLocal(true);
    showToast(getWeaponText(id).name);
    render();
  }));

  const switchRank = (mode: LeaderboardMode) => {
    appState.rankMode = mode;
    playButton();
    fetchLeaderboardApi(mode, !appState.online).then((r) => {
      appState.leaderboard = r.entries;
      appState.leaderboardOffline = r.offlineFallback;
      render();
    });
  };
  on('btn-rank-tower', () => switchRank('tower'));
  on('btn-rank-coop', () => switchRank('coop'));
  on('btn-rank-daily', () => switchRank('daily'));

  on('btn-set-mute', () => {
    if (!appState.boot) return;
    const next = !isSfxOnlyMuted();
    setSfxOnlyMuted(next);
    appState.boot.saveData.settings.sfxMuted = next;
    if (!next) unlockAudio();
    persistLocal(true);
    render();
  });
  on('btn-set-bgm', () => {
    if (!appState.boot) return;
    const nextMuted = isBgmEnabled();
    setBgmEnabled(!nextMuted);
    appState.boot.saveData.settings.bgmMuted = nextMuted;
    if (!nextMuted) unlockAudio();
    persistLocal(true);
    render();
  });
  on('btn-set-fps', () => toggleSetting('batterySaver30Fps'));
  on('btn-set-automerge', () => toggleSetting('autoMergeTower'));
  on('btn-set-autoloop', () => toggleSetting('loopTowerFloor'));
  on('btn-set-reducemotion', () => toggleSetting('reduceMotion'));
  on('btn-save-nick', () => {
    if (!appState.boot) return;
    const clean = ((byId('input-nickname') as HTMLInputElement | null)?.value || '').trim().slice(0, 24);
    if (!clean) { showToast('Tên không được để trống!'); return; }
    appState.boot.nickname = clean;
    persistLocal(true);
    playButton();
    showToast(`Đã đổi tên thành ${clean}!`);
    render();
  });
  on('btn-manual-sync', () => {
    if (!appState.boot) return;
    void syncNow(appState.boot).then((res) => {
      appState.boot = res.boot;
      playButton();
      showToast(res.ok ? 'Đã đồng bộ đám mây thành công!' : 'Đã lưu trên máy (chưa nối mạng).');
      render();
    });
  });
  on('btn-set-ftue', () => startMatch({ mode: 'FTUE', chapterId: 1 }));

  on('btn-exit-battle', () => {
    if (!appState.match || appState.match.mode === 'FTUE') { exitMatchToLobby(); return; }
    playButton();
    appState.modal = 'confirm_exit';
    render();
  });
  on('btn-cycle-speed', () => {
    appState.matchSpeed = appState.matchSpeed === 1 ? 2 : appState.matchSpeed === 2 ? 3 : 1;
    playButton();
    render();
  });
  on('btn-call-wave-early', () => dispatchAction({ type: 'CALL_WAVE_EARLY' }));
  on('btn-battle-buffs', () => {
    playButton();
    appState.modal = 'battle_buffs';
    renderModalOnly();
  });
  on('btn-skip-ftue', () => {
    if (appState.boot) { appState.boot.saveData.ftueCompleted = true; advanceQuestIf(1, 0); persistLocal(true); }
    exitMatchToLobby();
  });
  on('btn-dock-summon', handleSummonClick);
  on('btn-dock-gold', () => dispatchAction({ type: 'SEND_GOLD', amount: 50 }));
  on('btn-dock-cannon', () => dispatchAction({ type: 'FUND_CANNON', amount: 25 }));
  on('btn-dock-cannon-solo', () => dispatchAction({ type: 'FUND_CANNON', amount: 25 }));
  on('btn-dock-clean', () => {
    if (!appState.match) return;
    const idx = appState.match.board.findIndex((c) => c?.kind === 'CLUTTER');
    if (idx < 0) { showToast('Đã dọn sạch toàn bộ 15 ô!'); return; }
    dispatchAction({ type: 'CLEAN_CLUTTER', index: idx });
  });
  on('btn-dock-bonk', () => dispatchAction({ type: 'BONK', senderName: appState.boot?.nickname }));
  on('btn-fire-ultimate', () => dispatchAction({ type: 'ULTIMATE' }));
  on('btn-inspect-selected', () => { playButton(); appState.modal = 'inspect'; render(); });
  on('btn-cycle-priority', handleCyclePriority);
  on('btn-send-selected', () => {
    if (appState.selectedBoardIdx === null) return;
    const idx = appState.selectedBoardIdx;
    appState.selectedBoardIdx = null;
    dispatchAction({ type: 'SEND_TOWER', fromIndex: idx });
  });
  on('btn-sell-selected', () => { if (appState.selectedBoardIdx !== null) dispatchAction({ type: 'SELL_TOWER', index: appState.selectedBoardIdx }); });

  document.querySelectorAll('[data-board-idx]').forEach((el) => {
    const idx = Number(el.getAttribute('data-board-idx'));
    el.addEventListener('pointerdown', (e) => battleInput.handlePointerDown(e as PointerEvent, idx, null));
    el.addEventListener('click', () => {
      const cell = appState.match?.board[idx];
      if (!cell || cell.kind === 'CLUTTER') battleInput.onBoardTileTap(idx);
    });
  });
  document.querySelectorAll('[data-reinforce-slot]').forEach((el) => {
    const slot = Number(el.getAttribute('data-reinforce-slot')) as 0 | 1;
    el.addEventListener('pointerdown', (e) => battleInput.handlePointerDown(e as PointerEvent, null, slot));
  });
  document.querySelectorAll('[data-vote-card]').forEach((el) => el.addEventListener('click', () => {
    dispatchAction({ type: 'VOTE_CARD', cardId: el.getAttribute('data-vote-card') || '' });
  }));
  on('btn-reroll-vote', () => dispatchAction({ type: 'REROLL_VOTE' }));

  on('btn-close-modal', () => {
    playButton();
    if (appState.match?.mode === 'FTUE' && appState.match?.isVictory) { exitMatchToLobby(); return; }
    appState.modal = null;
    render();
  });
  on('btn-confirm-exit-yes', exitMatchToLobby);
  on('btn-gem-to-ticket', () => {
    if (!appState.boot || appState.boot.gems < 20) return;
    appState.boot.gems -= 20;
    appState.boot.tickets += 1;
    playVictory();
    persistLocal(true);
    showToast('Đã đổi 20 Ngọc lấy 1 Vé Túi Mù!');
    render();
  });
  on('btn-gem-to-dust', () => {
    if (!appState.boot || appState.boot.gems < 10) return;
    appState.boot.gems -= 10;
    appState.boot.dust += 150;
    playVictory();
    persistLocal(true);
    showToast('Đã đổi 10 Ngọc lấy 150 Bụi Gia Dụng!');
    render();
  });
  document.querySelectorAll('[data-detail-star]').forEach((el) => el.addEventListener('click', () => {
    if (!appState.detailWeaponId) return;
    appState.weaponStarPreview[appState.detailWeaponId] = Number(el.getAttribute('data-detail-star')) as 1 | 2 | 3;
    playButton();
    renderModalOnly();
  }));
  on('btn-attach-gear-here', () => {
    if (!appState.boot || !appState.detailWeaponId) return;
    const gear = appState.boot.saveData.gear[0];
    if (!gear) return;
    gear.equippedTo = appState.detailWeaponId;
    playButton();
    persistLocal(true);
    showToast(`Đã gắn ${gear.name} cho ${WEAPON_MAP[appState.detailWeaponId].name}!`);
    render();
  });
  on('btn-copy-recovery', () => {
    if (!appState.boot) return;
    navigator.clipboard?.writeText(appState.boot.recoveryCode).catch(() => {});
    playButton();
    showToast(`Đã chép mã ${appState.boot.recoveryCode}!`);
  });
  on('btn-set-pin', () => {
    if (!appState.boot) return;
    void setPinApi(appState.boot, (byId('input-set-pin') as HTMLInputElement | null)?.value || '').then((res) => {
      appState.boot = res.boot;
      playButton();
      showToast(res.message);
      render();
    });
  });
  on('btn-recover-acct', () => {
    const code = (byId('input-rec-code') as HTMLInputElement | null)?.value || '';
    const pin = (byId('input-rec-pin') as HTMLInputElement | null)?.value || '';
    void recoverAccountApi(code, pin).then((res) => {
      if (res.ok && res.boot) { appState.boot = res.boot; appState.modal = null; playVictory(); }
      showToast(res.message);
      render();
    });
  });
  on('btn-link-google', () => {
    if (!appState.boot) return;
    void linkGoogleApi(appState.boot).then((res) => { appState.boot = res.boot; playVictory(); showToast(res.message); render(); });
  });
  on('btn-modal-sync', () => {
    if (!appState.boot) return;
    void syncNow(appState.boot).then((res) => { appState.boot = res.boot; playButton(); showToast(res.ok ? 'Đã đồng bộ đám mây!' : 'Đã lưu trên máy.'); render(); });
  });

  const handlePull = async (count: 1 | 5): Promise<void> => {
    if (!appState.boot) return;
    appState.gachaAnimating = true;
    playGachaTear();
    const res = await pullGachaApi(appState.boot, count);
    if (!res.ok) { appState.gachaAnimating = false; showToast(res.message || 'Thiếu vé Túi Mù!'); return; }
    appState.boot = res.boot;
    appState.gachaResults = res.items;
    advanceQuestIf(6, 0);
    renderModalOnly();
    window.setTimeout(() => { appState.gachaAnimating = false; render(); }, 550);
  };
  on('btn-pull-1', () => void handlePull(1));
  on('btn-pull-5', () => void handlePull(5));
  on('btn-ftue-done', exitMatchToLobby);
  document.querySelectorAll('[data-ency-tab]').forEach((el) => el.addEventListener('click', () => {
    appState.encyclopediaTab = el.getAttribute('data-ency-tab') as 'WEAPONS' | 'FUSIONS' | 'REACTIONS';
    playButton();
    renderModalOnly();
  }));
  document.querySelectorAll('[data-prio]').forEach((el) => el.addEventListener('click', () => {
    if (appState.selectedBoardIdx === null) return;
    dispatchAction({ type: 'SET_PRIORITY', index: appState.selectedBoardIdx, priority: el.getAttribute('data-prio') as TargetPriority });
    renderModalOnly();
  }));
  on('btn-modal-sell', () => {
    if (appState.selectedBoardIdx === null) return;
    appState.modal = null;
    dispatchAction({ type: 'SELL_TOWER', index: appState.selectedBoardIdx });
  });
  on('btn-result-lobby', exitMatchToLobby);
  on('btn-result-replay', () => {
    if (!appState.match || !appState.boot) return;
    const m = appState.match;
    startMatch({ mode: m.mode, chapterId: m.chapterId, towerFloor: appState.boot.highestTowerFloor, roomCode: appState.activeRoomCode || undefined });
  });
}
