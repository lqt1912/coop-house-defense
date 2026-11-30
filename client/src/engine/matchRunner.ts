import {
  MOVE_BYPASS_GOLD,
  type GearItem,
  type MatchAction,
  type MatchMode,
  type MatchState,
  type ReactionDef,
  type ReactionEvent,
  type ShotEvent,
  type TargetPriority,
} from '@shared/protocol';
import { VOTE_CARD_MAP } from '@shared/data/chapters';
import {
  applyMatchAction,
  computeTowerDailyRewards,
  createInitialMatchState,
  stepSimulation,
} from '@shared/engine/simulation';
import {
  playBonk,
  playBossHorn,
  playButton,
  playEnemyPop,
  playFusion4Star,
  playHouseHit,
  playMerge,
  playReaction,
  playSendTower,
  playShootTick,
  playSummon,
  playVictory,
  playVoteReroll,
} from '../audio/sfx';
import { drawUnifiedBattleframe, updateVfx } from '../render/battleCanvas';
import {
  advanceQuestIf,
  appState,
  clearToast,
  computeDailyScore,
  coopClient,
  getPartnerSlotCenterNorm,
  getSlotCenterNorm,
  rollLootGear,
  showToast,
  vfx,
} from '../state/store';
import { getVnDayKey, saveCachedProfile, syncNow } from '../storage/localStore';
import { CRAFT_COLORS, ELEMENT_COLOR } from '../theme/palette';
import {
  addTrauma,
  clearHitStop,
  getSimTimeScale,
  resetJuice,
  spawnBurst,
  stepJuice,
  triggerHitStop,
} from '../vfx/juiceEngine';

export interface MatchRunnerUiHooks {
  render: () => void;
  renderModalOnly: () => void;
  renderBattlePanelOnly: () => void;
}

let rafId: number | null = null;
let lastFrameTimeMs = 0;
let accumSimMs = 0;
let renderCooldownUiTick = 0;
let uiHooks: MatchRunnerUiHooks = {
  render: () => {},
  renderModalOnly: () => {},
  renderBattlePanelOnly: () => {},
};

export function setMatchRunnerUiHooks(hooks: MatchRunnerUiHooks): void {
  uiHooks = hooks;
}

export function triggerLocalShake(): void {
  if (appState.boot?.saveData.settings.reduceMotion) return;
  const appEl = document.getElementById('app');
  if (!appEl) return;
  appEl.classList.remove('anim-shake');
  void appEl.offsetWidth;
  appEl.classList.add('anim-shake');
}

export function resetVfx(): void {
  vfx.projectiles = [];
  vfx.popups = [];
  vfx.rings = [];
  vfx.prevEnemyHp.clear();
  vfx.enemyAnim.clear();
  resetJuice();
}

export function applyActionSafe(state: MatchState, action: MatchAction) {
  if (!appState.boot) return { state, ok: false };
  return applyMatchAction(state, action, appState.boot.saveData);
}

export function stopBattleLoop(): void {
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
  clearHitStop();
}

export function exitMatchToLobby(): void {
  clearToast();
  playButton();
  stopBattleLoop();
  coopClient.disconnect();
  appState.match = null;
  appState.screen = 'lobby';
  appState.modal = null;
  appState.selectedBoardIdx = null;
  appState.selectedReinforceSlot = null;
  appState.towerLoopCountdownSec = null;
  uiHooks.render();
}

export function ensureFtueStep3Ready(): void {
  if (!appState.match || !appState.boot) return;
  if (!appState.match.board.some((c) => c?.kind === 'TOWER' && c.towerId === 'duck' && c.stars === 3)) {
    const nextBoard = [...appState.match.board];
    const slot = Math.max(0, nextBoard.findIndex((c) => c?.kind === 'TOWER' && c.towerId === 'duck'));
    nextBoard[slot] = { kind: 'TOWER', towerId: 'duck', stars: 3, level: 1, targetPriority: 'FIRST' };
    appState.match = { ...appState.match, board: nextBoard };
  }
  if (!appState.match.reinforcements[0].tower) {
    const giftRes = applyActionSafe(appState.match, {
      type: 'RECEIVE_REINFORCEMENT',
      slotIndex: 0,
      senderName: 'Gối Ôm',
      tower: { kind: 'TOWER', towerId: 'fan', stars: 3, level: 2, gifted: true, targetPriority: 'FIRST' },
    });
    if (giftRes.ok) {
      appState.match = giftRes.state;
      playSendTower();
      uiHooks.renderBattlePanelOnly();
    }
  }
}

function handleMatchEnded(): void {
  if (!appState.match || !appState.boot) return;
  clearHitStop();
  const m = appState.match;
  const boot = appState.boot;
  let coins = 0;
  let gems = 0;
  let dust = 0;
  let tickets = 0;
  let ratePct: 100 | 25 | undefined;
  let newGear: GearItem | undefined;
  let dailyScore: number | undefined;
  let title = m.isVictory ? 'Chiến Thắng!' : 'Nồi Thịt Kho Vỡ Rồi!';

  for (const wId of boot.saveData.decks[boot.saveData.activeDeckIndex] || []) {
    const prog = boot.saveData.weapons[wId];
    if (prog?.unlocked) prog.masteryXp += m.isVictory ? 25 : 10;
  }

  if (m.mode === 'FTUE') {
    coins = 200;
    tickets = 1;
    boot.saveData.ftueCompleted = true;
    advanceQuestIf(1, 0);
    appState.ftueStep = 4;
    title = 'Hoàn Thành Tân Thủ 60s!';
  } else if (m.mode === 'TOWER') {
    const todayKey = getVnDayKey();
    if (boot.saveData.towerDayKey !== todayKey) {
      boot.saveData.towerDayKey = todayKey;
      boot.saveData.towerDailyCoinsEarned = 0;
      boot.saveData.towerDailyDustEarned = 0;
    }
    if (m.isVictory) {
      const isNewFloor = m.towerFloor >= boot.highestTowerFloor;
      const rw = computeTowerDailyRewards({
        floor: m.towerFloor,
        isNewFloor,
        earnedCoinsToday: boot.saveData.towerDailyCoinsEarned,
        earnedDustToday: boot.saveData.towerDailyDustEarned,
      });
      coins = rw.coins;
      dust = rw.dust;
      ratePct = rw.ratePct;
      if (isNewFloor) {
        boot.highestTowerFloor = m.towerFloor + 1;
        tickets = m.towerFloor % 5 === 0 ? 1 : 0;
        gems = m.towerFloor % 5 === 0 ? 5 : 0;
      } else {
        boot.saveData.towerDailyCoinsEarned += coins;
        boot.saveData.towerDailyDustEarned += dust;
      }
      title = `Thông Tầng ${m.towerFloor}!`;
    } else {
      coins = 35;
    }
  } else if (m.mode === 'DAILY') {
    const todayKey = getVnDayKey();
    dailyScore = computeDailyScore(m);
    const prevBest = boot.saveData.dailyDayKey === todayKey ? (boot.saveData.dailyBestScore ?? 0) : 0;
    boot.saveData.dailyDayKey = todayKey;
    boot.saveData.dailyBestScore = Math.max(prevBest, dailyScore);
    coins = 110 + m.wave * 22;
    dust = 10 + m.wave * 2;
    if (m.isVictory) {
      tickets = 1;
      gems = 10;
    }
    title = m.isVictory ? 'Hoàn Thành Thực Đơn Ngày!' : 'Tổng Kết Thực Đơn Ngày';
  } else {
    if (m.isVictory) {
      const prevHighest = boot.highestChapter;
      coins = 180 + m.chapterId * 45 + (m.mode === 'COOP' ? 80 : 0);
      dust = m.mode === 'COOP' ? 28 : 12;
      tickets = 1;
      if (m.chapterId === prevHighest) gems = 15;
      if (m.chapterId >= boot.highestChapter && m.chapterId < 8) boot.highestChapter = m.chapterId + 1;
      if (m.mode === 'COOP' || m.wave === m.maxWaves) {
        newGear = rollLootGear(m.mode, m.chapterId);
        boot.saveData.gear.push(newGear);
      }
      if (m.chapterId === 1) advanceQuestIf(3, 0);
      if (m.mode === 'COOP') advanceQuestIf(5, 0);
      title = m.mode === 'COOP' ? 'Cặp Đôi Hoàn Hảo!' : `Vượt Chương ${m.chapterId}!`;
    } else {
      coins = 40 + m.wave * 8;
      dust = 4;
    }
  }

  boot.coins += coins;
  boot.gems += gems;
  boot.dust += dust;
  boot.tickets += tickets;
  appState.resultRewards = { coins, gems, dust, tickets, newGear, title, ratePct, dailyScore };
  if (m.isVictory) playVictory();

  saveCachedProfile(boot, true).then(() => {
    syncNow(boot).then((res) => {
      if (res.ok && appState.boot && appState.boot.playerId === res.boot.playerId) {
        appState.boot.saveVersion = Math.max(appState.boot.saveVersion, res.boot.saveVersion);
        if (res.boot.saveVersion >= appState.boot.saveVersion) appState.boot.stateSig = res.boot.stateSig;
      }
    }).catch(() => {});
  });

  if (m.mode === 'FTUE' && m.isVictory) {
    appState.gachaResults = [];
    appState.modal = 'gacha';
    uiHooks.render();
    return;
  }

  appState.modal = 'result';
  uiHooks.render();

  if (m.mode === 'TOWER' && m.isVictory && boot.saveData.settings.loopTowerFloor) {
    appState.towerLoopCountdownSec = 3;
    const loopTick = window.setInterval(() => {
      if (appState.modal !== 'result' || appState.towerLoopCountdownSec === null) {
        window.clearInterval(loopTick);
        return;
      }
      appState.towerLoopCountdownSec -= 1;
      if (appState.towerLoopCountdownSec <= 0) {
        window.clearInterval(loopTick);
        startMatch({ mode: 'TOWER', towerFloor: boot.highestTowerFloor });
      } else {
        uiHooks.renderModalOnly();
      }
    }, 1000);
  }
}

export function handleRemotePartnerAction(action: MatchAction, senderName: string): void {
  if (!appState.match || !appState.boot) return;
  if (appState.match.mode === 'FTUE' && action.type !== 'RECEIVE_REINFORCEMENT') return;

  if (action.type === 'PARTNER_SHOOT') {
    const target = appState.match.enemies.find((e) => e.hp > 0 && e.pathProgress >= 0);
    if (!target) return;
    const origin = getPartnerSlotCenterNorm(action.partnerSlot ?? 0);
    const el = action.element ?? 'SOUND';
    const dmg = action.damage ?? 22;
    appState.match = {
      ...appState.match,
      enemies: appState.match.enemies.map((e) => (e.id === target.id ? { ...e, hp: e.hp - dmg } : e)).filter((e) => e.hp > 0),
      totalDamageDealt: appState.match.totalDamageDealt + dmg,
    };
    vfx.projectiles.push({ x0: origin.x, y0: origin.y, x1: target.x, y1: target.y, ageMs: 0, durMs: 210, color: ELEMENT_COLOR[el], element: el, size: 5 });
    vfx.popups.push({ x: target.x, y: target.y - 0.09, text: `-${Math.round(dmg)}`, color: CRAFT_COLORS.chiliCrimson, ageMs: 0, durMs: 520 });
    return;
  }

  if (action.type === 'SEND_GOLD') {
    appState.match = { ...appState.match, gold: appState.match.gold + action.amount, lastEvent: `${senderName} gửi +${action.amount} Vàng!` };
    showToast(`${senderName} gửi +${action.amount} Vàng!`);
    uiHooks.renderBattlePanelOnly();
    return;
  }

  if (action.type === 'RECEIVE_REINFORCEMENT') {
    const res = applyActionSafe(appState.match, action);
    if (res.ok) {
      appState.match = res.state;
      playSendTower();
      if (appState.match.mode !== 'FTUE') showToast(`${senderName} bắn Viện Trợ (+20% Hưng Phấn)!`);
      uiHooks.renderBattlePanelOnly();
    }
    return;
  }

  if (action.type === 'FUND_CANNON') {
    const nextContrib = appState.match.cannonContribution + action.amount;
    if (nextContrib >= 50) {
      appState.match = { ...appState.match, gold: appState.match.gold + action.amount };
      const res = applyActionSafe(appState.match, action);
      if (res.ok) {
        appState.match = res.state;
        vfx.rings.push({ x: 0.5, y: 0.34, maxR: 0.25, color: CRAFT_COLORS.brothOrange, ageMs: 0, durMs: 500 });
      }
    } else {
      appState.match = { ...appState.match, cannonContribution: nextContrib };
    }
    uiHooks.renderBattlePanelOnly();
    return;
  }

  if (action.type === 'BONK') {
    triggerLocalShake();
    addTrauma(0.28);
    const res = applyActionSafe(appState.match, { type: 'BONK', senderName });
    if (res.ok) {
      appState.match = res.state;
      appState.lastBonkBannerUntilMs = appState.match.elapsedMs + 6000;
      playBonk();
      showToast(`${senderName} Nhắc Nhẹ! (+15% Siêu Chảo)`);
    }
    uiHooks.renderBattlePanelOnly();
  }
}

export function startBattleLoop(): void {
  stopBattleLoop();
  lastFrameTimeMs = performance.now();
  accumSimMs = 0;

  const tick = (now: number): void => {
    if (appState.screen !== 'battle' || !appState.match || !appState.boot) {
      rafId = null;
      return;
    }

    const reduceMotion = Boolean(appState.boot.saveData.settings.reduceMotion);
    const minFrameMs = appState.boot.saveData.settings.batterySaver30Fps ? 33 : 15;
    const rawDelta = now - lastFrameTimeMs;
    if (rawDelta < minFrameMs) {
      rafId = window.requestAnimationFrame(tick);
      return;
    }

    lastFrameTimeMs = now;
    const clampedDt = Math.min(80, Math.max(0, rawDelta));
    const timeScale = getSimTimeScale(reduceMotion);
    accumSimMs += clampedDt * appState.matchSpeed * timeScale;

    const fixedStep = 20;
    let stateChanged = false;
    while (accumSimMs >= fixedStep) {
      accumSimMs -= fixedStep;
      const beforeWave = appState.match.wave;
      const beforePendingVote = Boolean(appState.match.pendingVoteOptions);
      const beforeEnded = appState.match.isVictory || appState.match.isGameOver;
      const beforeDefeated = appState.match.enemiesDefeated;
      const beforeHouseHp = appState.match.houseHp;
      const beforeBossPositions = appState.match.enemies.filter((e) => e.isBoss).map((e) => ({ x: e.x, y: e.y }));

      const stepRes = stepSimulation(appState.match, fixedStep, appState.boot.saveData);
      appState.match = stepRes.state;
      stateChanged = true;

      const ext = stepRes as {
        shotEvents?: ShotEvent[];
        reactionEvents?: ReactionEvent[];
        defeatedCount?: number;
        bossDefeated?: boolean;
        houseHpLost?: number;
        bossSpawned?: boolean;
      };

      if (ext.shotEvents?.length) {
        for (const ev of ext.shotEvents) {
          playShootTick(ev.isCrit);
          const origin = ev.fromPartner
            ? getPartnerSlotCenterNorm(ev.fromSlotIndex % 4)
            : ev.towerId === 'cannon'
              ? { x: 0.5, y: 0.34 }
              : getSlotCenterNorm(ev.fromSlotIndex);
          vfx.projectiles.push({
            x0: origin.x,
            y0: origin.y,
            x1: ev.toX,
            y1: ev.toY,
            ageMs: 0,
            durMs: 185,
            color: ELEMENT_COLOR[ev.element] ?? '#F59E0B',
            element: ev.element,
            size: ev.isCrit ? 6.5 : 4.8,
          });
          if (ev.aoeRadiusNorm) {
            vfx.rings.push({
              x: ev.toX,
              y: ev.toY,
              maxR: ev.aoeRadiusNorm,
              color: ELEMENT_COLOR[ev.element] ?? '#EA580C',
              ageMs: 0,
              durMs: 260,
            });
          }
        }
      }

      const defeatedCount = Math.max(ext.defeatedCount ?? 0, stepRes.state.enemiesDefeated - beforeDefeated);
      const hasBossNow = stepRes.state.enemies.some((e) => e.isBoss);
      const bossDefeated = Boolean(ext.bossDefeated) || (beforeBossPositions.length > 0 && !hasBossNow && defeatedCount > 0);
      const bossSpawned = Boolean(ext.bossSpawned) || (beforeBossPositions.length === 0 && hasBossNow);
      const houseHpLost = Math.max(ext.houseHpLost ?? 0, beforeHouseHp - stepRes.state.houseHp);

      if (defeatedCount > 0) {
        playEnemyPop(bossDefeated);
        if (bossDefeated) {
          const bp = beforeBossPositions[0] ?? { x: 0.5, y: 0.35 };
          spawnBurst(bp.x, bp.y, CRAFT_COLORS.tamarindGold, 22, 0.32);
          addTrauma(0.5);
          triggerHitStop(75, 0.14);
        } else {
          const sample = stepRes.state.enemies[0] ?? { x: 0.5, y: 0.3 };
          spawnBurst(sample.x, sample.y, CRAFT_COLORS.brothOrange, 8, 0.22);
        }
      }
      if (bossSpawned) {
        playBossHorn();
        addTrauma(0.32);
      }
      if (houseHpLost > 0) {
        playHouseHit();
        addTrauma(0.4);
      }

      if (ext.reactionEvents?.length) {
        playReaction();
        addTrauma(0.24);
        for (const re of ext.reactionEvents) {
          vfx.rings.push({ x: re.x, y: re.y, maxR: 0.22, color: CRAFT_COLORS.chiliCrimson, ageMs: 0, durMs: 520, label: `${re.reaction.name}!` });
          spawnBurst(re.x, re.y, CRAFT_COLORS.chiliCrimson, 14, 0.28);
        }
        appState.lastReactionBanner = { text: `${ext.reactionEvents[0].reaction.name}!`, untilMs: appState.match.elapsedMs + 2200 };
      } else if (stepRes.reactions.length > 0) {
        playReaction();
        addTrauma(0.2);
        appState.lastReactionBanner = { text: `${stepRes.reactions[0].name}!`, untilMs: appState.match.elapsedMs + 2200 };
      }

      if (appState.match.mode === 'TOWER' && appState.boot.saveData.settings.autoMergeTower) {
        appState.autoMergeAccumMs += fixedStep;
        if (appState.autoMergeAccumMs >= 1600) {
          appState.autoMergeAccumMs = 0;
          const merged = applyActionSafe(appState.match, { type: 'AUTO_MERGE_TICK' });
          if (merged.ok) {
            appState.match = merged.state;
            playMerge(2);
          }
        }
      }

      if (appState.match.mode === 'FTUE' && appState.ftueStep === 3) ensureFtueStep3Ready();
      if (stepRes.state.wave !== beforeWave || (!beforePendingVote && Boolean(stepRes.state.pendingVoteOptions))) {
        uiHooks.renderBattlePanelOnly();
      }

      if (!beforeEnded && (appState.match.isVictory || appState.match.isGameOver)) {
        handleMatchEnded();
        break;
      }
    }

    updateVfx(clampedDt);
    const shake = stepJuice(clampedDt, reduceMotion);
    drawUnifiedBattleframe(shake);

    renderCooldownUiTick += clampedDt;
    if (stateChanged && renderCooldownUiTick >= 220) {
      renderCooldownUiTick = 0;
      updateBattleDomHud();
    }
    rafId = window.requestAnimationFrame(tick);
  };
  rafId = window.requestAnimationFrame(tick);
}

export function startMatch(opts: {
  mode: MatchMode;
  chapterId?: number;
  towerFloor?: number;
  roomCode?: string;
  forceBotOnly?: boolean;
}): void {
  if (!appState.boot) return;
  clearToast();
  playButton();
  stopBattleLoop();
  coopClient.disconnect();
  resetVfx();

  const isDaily = opts.mode === 'DAILY';
  const daily = appState.dailyChallenge;
  const chapterId = isDaily ? daily.chapterId : (opts.chapterId ?? appState.selectedChapterId);
  const floor = opts.towerFloor ?? appState.boot.highestTowerFloor;
  const seed = isDaily ? daily.seed : (Date.now() ^ (chapterId * 1337) ^ (floor * 97)) >>> 0;

  let match = createInitialMatchState({
    matchSeed: seed,
    chapterId,
    mode: opts.mode,
    towerFloor: floor,
  });

  if (isDaily) {
    const modCard = VOTE_CARD_MAP[daily.modifierCardId];
    match = {
      ...match,
      gold: match.gold + (modCard?.goldBonus ?? 0),
      activeVoteCards: [daily.modifierCardId],
      lastEvent: daily.title,
    };
  } else if (opts.mode === 'FTUE') {
    appState.ftueStep = 1;
    appState.ftueSummons = 0;
    match = { ...match, gold: 200, summonCost: 30 };
  }

  appState.match = match;
  appState.screen = 'battle';
  appState.modal = null;
  appState.selectedBoardIdx = null;
  appState.selectedReinforceSlot = null;
  appState.resultRewards = null;
  appState.towerLoopCountdownSec = null;
  appState.activeRoomCode = opts.mode === 'COOP' ? opts.roomCode ?? 'K84P' : null;

  if (opts.mode === 'COOP' || opts.mode === 'FTUE') {
    coopClient.setCallbacks({
      onStatusChange: (mode, snap) => {
        appState.coopMode = mode;
        appState.coopPartner = snap;
        if (appState.screen === 'battle') updateBattleDomHud();
      },
      onRemoteAction: handleRemotePartnerAction,
      onSystemMessage: (msg) => {
        if (appState.match?.mode !== 'FTUE') showToast(msg);
      },
    });
    coopClient.connect({
      roomCode: opts.roomCode || (opts.mode === 'FTUE' ? 'FTUE' : 'K84P'),
      playerId: appState.boot.playerId,
      nickname: appState.boot.nickname,
      forceBotOnly: opts.mode === 'FTUE' ? true : opts.forceBotOnly,
      allowBotAutoActions: opts.mode === 'COOP',
    });
  }

  uiHooks.render();
  startBattleLoop();
}

export function dispatchAction(action: MatchAction): boolean {
  if (!appState.match || !appState.boot) return false;
  const prevBoard = appState.match.board;
  let enrichedAction = action;
  if (action.type === 'SEND_TOWER') {
    const c = appState.match.board[action.fromIndex];
    if (c?.kind === 'TOWER') enrichedAction = { ...action, tower: { ...c } };
  }

  const res = applyActionSafe(appState.match, enrichedAction);
  if (!res.ok) {
    showToast(res.error || 'Chưa thực hiện được!');
    return false;
  }

  appState.match = res.state;
  const isFtue = appState.match.mode === 'FTUE';
  if (appState.screen === 'battle' && appState.activeRoomCode && appState.match.mode === 'COOP') {
    coopClient.sendAction(enrichedAction);
  }

  if (action.type === 'SUMMON') {
    playSummon();
    if (isFtue && appState.ftueStep === 1) {
      appState.ftueSummons += 1;
      if (appState.ftueSummons >= 2) appState.ftueStep = 2;
    }
  } else if (action.type === 'MERGE') {
    const pos = getSlotCenterNorm(action.toIndex);
    if ('fusionCreated' in res && res.fusionCreated) {
      playFusion4Star();
      addTrauma(0.45);
      triggerHitStop(85, 0.12);
      spawnBurst(pos.x, pos.y, CRAFT_COLORS.chiliCrimson, 20, 0.3);
      if (!isFtue) showToast(`ĐỘT BIẾN 4★: ${res.fusionCreated.name}!`);
      advanceQuestIf(7, 0);
      vfx.rings.push({ x: pos.x, y: pos.y, maxR: 0.35, color: CRAFT_COLORS.chiliCrimson, ageMs: 0, durMs: 650 });
      if (isFtue && appState.ftueStep === 3) {
        appState.ftueStep = 4;
        appState.match = {
          ...appState.match,
          wave: appState.match.maxWaves,
          enemies: appState.match.enemies.slice(0, 2).map((e, idx) => ({
            ...e,
            hp: 35,
            maxHp: 35,
            pathProgress: Math.max(0.15, e.pathProgress),
            x: 0.35 + idx * 0.1,
            y: 0.46,
          })),
        };
      }
    } else {
      const targetCell = appState.match.board[action.toIndex];
      playMerge(targetCell?.kind === 'TOWER' ? targetCell.stars : 2);
      spawnBurst(pos.x, pos.y, CRAFT_COLORS.pandanBright, 8, 0.2);
      if (isFtue && appState.ftueStep === 2) {
        appState.ftueStep = 3;
        ensureFtueStep3Ready();
      }
    }
  } else if (action.type === 'SEND_TOWER') {
    playSendTower();
    if (!isFtue) showToast('Đã bắn Trụ vào Ô Viện Trợ đồng đội!');
  } else if (action.type === 'SELL_TOWER') {
    playButton();
    appState.selectedBoardIdx = null;
    showToast(res.state.lastEvent || 'Đã bán trụ!');
  } else if (action.type === 'CALL_WAVE_EARLY') {
    playButton();
    showToast(res.state.lastEvent || 'Đã gọi sớm đợt tiếp theo (+15g)!');
  } else if (action.type === 'BONK') {
    playBonk();
    triggerLocalShake();
    addTrauma(0.28);
    appState.lastBonkBannerUntilMs = appState.match.elapsedMs + 6000;
  } else if (action.type === 'FUND_CANNON') {
    playButton();
    if (appState.match.cannonContribution < 50 && res.state.lastEvent?.includes('khai hỏa')) {
      vfx.rings.push({ x: 0.5, y: 0.34, maxR: 0.28, color: CRAFT_COLORS.brothOrange, ageMs: 0, durMs: 520 });
      spawnBurst(0.5, 0.34, CRAFT_COLORS.brothOrange, 12, 0.25);
    }
  } else if (action.type === 'ULTIMATE') {
    playFusion4Star();
    addTrauma(0.4);
    triggerHitStop(75, 0.15);
    spawnBurst(0.5, 0.5, CRAFT_COLORS.tamarindGold, 20, 0.34);
    vfx.rings.push({ x: 0.5, y: 0.5, maxR: 0.45, color: CRAFT_COLORS.tamarindGold, ageMs: 0, durMs: 700 });
  } else if (action.type === 'REROLL_VOTE') {
    playVoteReroll();
    showToast('Đã đổi 3 thẻ chiến thuật mới!');
  } else {
    playButton();
    const cleanedIdx = prevBoard.findIndex((c, idx) => c?.kind === 'CLUTTER' && appState.match?.board[idx] === null);
    if (cleanedIdx >= 0) {
      const cp = getSlotCenterNorm(cleanedIdx);
      spawnBurst(cp.x, cp.y, CRAFT_COLORS.tamarindGold, 6, 0.18);
      if (!isFtue) showToast(res.state.lastEvent || 'Đã dọn ô trống!');
    }
  }

  if ('reactionTriggered' in res && res.reactionTriggered) {
    playReaction();
    appState.lastReactionBanner = {
      text: `${(res.reactionTriggered as ReactionDef).name}!`,
      untilMs: appState.match.elapsedMs + 2200,
    };
  }

  uiHooks.renderBattlePanelOnly();
  return true;
}

export function handleSummonClick(): void {
  if (!appState.match) return;
  if (appState.match.mode === 'FTUE') {
    if (appState.ftueStep !== 1) {
      showToast('Hãy làm theo hướng dẫn ở thanh trên!');
      return;
    }
    dispatchAction({ type: 'SUMMON', preferredWeaponId: 'duck' });
    return;
  }
  dispatchAction({ type: 'SUMMON' });
}

export function handleCyclePriority(): void {
  if (!appState.match || appState.selectedBoardIdx === null) return;
  const cell = appState.match.board[appState.selectedBoardIdx];
  if (!cell || cell.kind !== 'TOWER') return;
  const order: TargetPriority[] = ['FIRST', 'STRONGEST', 'LOWEST_HP'];
  const nextPrio = order[(order.indexOf(cell.targetPriority) + 1) % order.length];
  dispatchAction({ type: 'SET_PRIORITY', index: appState.selectedBoardIdx, priority: nextPrio });
}

export function updateBattleDomHud(): void {
  const m = appState.match;
  if (!m) return;
  const setText = (id: string, val: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setText('hud-hp', `${m.houseHp}/${m.maxHouseHp}`);
  setText('hud-gold', String(m.gold));
  setText('hud-wave', `${m.mode === 'TOWER' ? `T.${m.towerFloor}` : m.mode === 'DAILY' ? 'Ngày' : `Ch.${m.chapterId}`} · W${m.wave}/${m.maxWaves}`);
  const cdEl = document.getElementById('hud-move-cd');
  if (cdEl) {
    const onCd = m.elapsedMs < m.moveCooldownUntilMs;
    cdEl.textContent = onCd ? `Dời: ${Math.ceil((m.moveCooldownUntilMs - m.elapsedMs) / 1000)}s (${MOVE_BYPASS_GOLD}g)` : 'Dời: Sẵn';
    cdEl.style.color = onCd ? '#F59E0B' : '#22C55E';
  }
  setText('hud-cannon-label', `Pháo ${m.cannonContribution}/50g`);
  const ultEl = document.getElementById('hud-ult-pct');
  const ultBtn = document.getElementById('btn-fire-ultimate') as HTMLButtonElement | null;
  const ready = m.sharedUltimateGauge >= 100;
  if (ultEl) ultEl.textContent = ready ? 'SIÊU CHẢO!' : `Chảo ${Math.round(m.sharedUltimateGauge)}%`;
  if (ultBtn) ultBtn.disabled = !ready;
  setText('hud-partner', `${m.mode === 'COOP' && appState.activeRoomCode ? `Phòng ${appState.activeRoomCode} · ` : ''}${appState.coopPartner.name}`);
}
