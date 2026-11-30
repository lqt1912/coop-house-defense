import {
  TOWER_DAILY_COIN_CAP,
  TOWER_DAILY_DUST_CAP,
  type BootResponse,
  type ChapterDef,
  type WeaponDef,
} from '@shared/protocol';
import { CHAPTER_MAP } from '@shared/data/chapters';
import { WEAPONS, WEAPON_MAP } from '@shared/data/weapons';
import {
  getChapterText,
  getElementLabel,
  getFusionText,
  getReactionText,
  getWeaponText,
  t,
} from '@shared/i18n';
import {
  getSvgMarkup,
  iconBook,
  iconBox,
  iconChevronLeft,
  iconChevronRight,
  iconCoin,
  iconGear,
  iconGem,
  iconHeart,
  iconHome,
  iconLock,
  iconRefresh,
  iconShield,
  iconSoundOff,
  iconSoundOn,
  iconSword,
  iconTicket,
  iconTower,
  iconTrophy,
  iconUsers,
} from '../assets/sprites';
import { isMuted } from '../audio/sfx';
import {
  WEAPON_UNLOCK_COST,
  analyzeDeckSynergy,
  appState,
  escapeHtml,
  formatCompact,
  getAfkStats,
  getQuestSteps,
  type LobbyTab,
} from '../state/store';
import { getSyncStatus, getVnDayKey } from '../storage/localStore';
import {
  CRAFT_COLORS,
  RARITY_COLOR,
  RARITY_TEXT_COLOR,
} from '../theme/palette';

export function renderHeader(): string {
  const boot = appState.boot!;
  const unlockedCount = Object.values(boot.saveData.weapons).filter((w) => w.unlocked).length;
  const playerLv = Math.max(1, boot.highestChapter * 2 + Math.floor(unlockedCount / 3));
  const syncStatus = getSyncStatus();

  return `
    <header class="top-header">
      <button id="btn-open-account" class="player-emblem-btn" title="${escapeHtml(t('ui:home.accountBtn'))} (${escapeHtml(boot.recoveryCode)})">
        <span class="player-emblem-pill">
          <span style="width:18px;height:18px;display:inline-flex;flex-shrink:0;">${getSvgMarkup('/assets/weapons/weapon_duck_s1.svg', getWeaponText('duck').name)}</span>
          <span class="tabular-nums">${t('ui:common.lv', { lv: playerLv })}</span>
          <span style="width:8px;height:8px;border-radius:999px;background:${syncStatus === 'cloud_ok' ? '#22C55E' : '#F59E0B'};border:1.5px solid #3B2010;flex-shrink:0;"></span>
        </span>
      </button>
      <div class="currency-group">
        <span class="currency-chip">
          <span style="width:12px;height:12px;display:inline-flex;">${iconCoin()}</span>
          <span>${formatCompact(boot.coins)}</span>
        </span>
        <button id="btn-open-gems" class="resource-hit-btn" aria-label="${escapeHtml(t('ui:modals.gemsTitle'))}">
          <span class="currency-chip">
            <span style="width:12px;height:12px;display:inline-flex;">${iconGem()}</span>
            <span>${formatCompact(boot.gems)}</span>
          </span>
        </button>
        <span class="currency-chip">
          <span style="width:12px;height:12px;display:inline-flex;">${iconTicket()}</span>
          <span>${boot.tickets}</span>
        </span>
        <button id="btn-toggle-lang" class="resource-hit-btn" aria-label="${escapeHtml(t('ui:settings.languageLabel'))}" title="VI / EN">
          <span class="currency-chip" style="background:#FFF8EC;color:#3B2010;padding:0 6px;">${appState.language.toUpperCase()}</span>
        </button>
        <button id="btn-toggle-mute" class="sound-round-btn" aria-label="${escapeHtml(t('ui:settings.sfxLabel'))}">
          <span style="width:18px;height:18px;display:block;">${isMuted() ? iconSoundOff() : iconSoundOn()}</span>
        </button>
      </div>
    </header>
  `;
}

function renderMiniMapSvg(chapter: ChapterDef): string {
  const pts = chapter.waypoints.map((p) => `${Math.round(p.x * 48)},${Math.round(p.y * 40)}`).join(' ');
  return `
    <svg viewBox="0 0 48 40" width="48" height="40" aria-hidden="true">
      <rect x="0" y="0" width="48" height="40" rx="8" fill="${chapter.paletteBg}" stroke="#3B2010" stroke-width="2"/>
      <polyline points="${pts}" fill="none" stroke="#B45309" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${pts}" fill="none" stroke="#FDE68A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
}

export function renderLobbyHome(): string {
  const boot = appState.boot!;
  const chapter = CHAPTER_MAP[appState.selectedChapterId] ?? CHAPTER_MAP[1];
  const chText = getChapterText(chapter.id);
  const isChapterLocked = chapter.id > boot.highestChapter;
  const afk = getAfkStats(boot);
  const quests = getQuestSteps();
  const questIdx = Math.max(0, Math.min(quests.length - 1, boot.saveData.questStep - 1));
  const questDoneAll = boot.saveData.questStep > quests.length;
  const activeDeck = boot.saveData.decks[boot.saveData.activeDeckIndex] || boot.saveData.decks[0];
  const deckSynergy = analyzeDeckSynergy(activeDeck);
  const petReady = Date.now() - boot.saveData.petInteractAtMs >= 30_000;
  const [, calMonth, calDay] = getVnDayKey().split('-');

  return `
    <div class="lobby-game-scene">
      <div class="lobby-scroll no-scrollbar">
        <section class="kitchen-room-stage" aria-label="${escapeHtml(t('ui:tabs.home'))}">
          <div class="kitchen-wall-props" aria-hidden="true">
            <div class="wall-window"></div>
            <div class="wall-sign">${escapeHtml(t('ui:home.capySpeechDefault'))}</div>
            <div class="wall-calendar">
              <div class="wall-calendar-top">${escapeHtml(t('ui:home.calendarMonth', { month: Number(calMonth) || 11 }))}</div>
              <div class="wall-calendar-num">${escapeHtml(String(Number(calDay) || 30))}</div>
            </div>
          </div>

          <div class="kitchen-hud-top">
            <span class="pill" style="background:#FFFFFF;font-size:10px;padding:2px 8px;">
              <span style="width:12px;height:12px;display:inline-flex;">${iconHeart()}</span>
              <span>${boot.saveData.coupleCode ? `${escapeHtml(boot.saveData.coupleCode)} (+25%)` : escapeHtml(boot.recoveryCode)}</span>
            </span>
            <span class="pill" style="background:${CRAFT_COLORS.chiliCrimson};color:#FFFFFF;font-size:10px;padding:2px 8px;">
              ${escapeHtml(t('ui:home.skinStat', { count: boot.saveData.skins.length, pct: boot.saveData.skins.length * 3 }))}
            </span>
          </div>

          ${
            !questDoneAll
              ? `
            <div class="kitchen-ribbon-wrap">
              <button id="btn-quest-banner" class="btn-3d btn-gold" style="width:100%;justify-content:space-between;padding:5px 10px;">
                <div style="display:flex;align-items:center;gap:7px;min-width:0;text-align:left;">
                  <span style="width:26px;height:26px;border-radius:9px;background:#EA580C;border:2px solid #3B2010;padding:4px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${iconTrophy()}</span>
                  <div style="min-width:0;">
                    <div style="font-size:10px;font-weight:900;color:#78350F;line-height:1.1;">${escapeHtml(t('ui:home.questBanner'))}</div>
                    <div style="font-size:12px;font-weight:900;color:#3B2010;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(quests[questIdx].title)}</div>
                  </div>
                </div>
                <span class="pill" style="background:#15803D;color:#FFFFFF;flex-shrink:0;">+${t('ui:common.coins', { count: quests[questIdx].rewardCoins })}</span>
              </button>
            </div>
          `
              : ''
          }

          <div class="kitchen-actors-row">
            <button id="btn-pet-cat" class="kitchen-actor-btn" aria-label="${escapeHtml(t('ui:home.catPetBadge'))}">
              <span class="speech-bubble" style="background:${petReady ? '#15803D' : '#FFFFFF'};color:${petReady ? '#FFFFFF' : '#3B2010'};">
                ${escapeHtml(petReady ? t('ui:home.catPetBadge') : t('ui:home.catCoolBadge'))}
              </span>
              <div class="${appState.petAnimating ? 'anim-purr' : 'anim-float'}" style="width:82px;height:82px;">
                ${getSvgMarkup('/assets/enemies/boss_cat.svg', 'Cat')}
              </div>
            </button>

            <div style="display:flex;flex-direction:column;align-items:center;padding-bottom:2px;">
              <span class="speech-bubble" style="background:#BE123C;color:#FFFFFF;">${escapeHtml(t('ui:home.potBadge'))}</span>
              <div class="anim-float" style="width:74px;height:74px;">
                ${getSvgMarkup('/assets/props/prop_clay_pot.svg', t('ui:home.potBadge'))}
              </div>
            </div>

            <button id="btn-pet-capy" class="kitchen-actor-btn" aria-label="${escapeHtml(t('ui:home.capyName'))}">
              <span class="speech-bubble">${escapeHtml(t('ui:home.capyName'))}</span>
              <div style="width:74px;height:74px;">
                ${getSvgMarkup('/assets/enemies/boss_capy.svg', t('ui:home.capyName'))}
              </div>
            </button>
          </div>

          <div class="kitchen-wood-counter">
            <div class="stove-burner">
              <div class="stove-flame"></div>
              <span style="font-size:9px;font-weight:900;color:#FDE68A;">${escapeHtml(t('ui:home.warmStove'))}</span>
            </div>
            <button id="btn-claim-afk" class="btn-3d btn-gold afk-counter-btn">
              <span style="display:flex;align-items:center;gap:6px;min-width:0;">
                <span style="width:20px;height:20px;display:inline-flex;flex-shrink:0;">${iconBox()}</span>
                <span style="font-size:13px;font-weight:900;white-space:nowrap;">${escapeHtml(t('ui:home.afkChest'))}</span>
              </span>
              <span class="tabular-nums" style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;justify-content:flex-end;font-size:11px;font-weight:900;color:#3B2010;">
                <span style="display:inline-flex;align-items:center;gap:2px;"><span style="width:12px;height:12px;display:inline-flex;">${iconCoin()}</span>+${afk.coins}</span>
                <span style="display:inline-flex;align-items:center;gap:2px;"><span style="width:12px;height:12px;display:inline-flex;">${iconDust()}</span>+${afk.dust}</span>
                ${afk.bonusPct > 0 ? `<span class="pill" style="background:#15803D;color:#FFFFFF;padding:0 5px;font-size:9px;">+${afk.bonusPct}%</span>` : ''}
              </span>
            </button>
          </div>
        </section>

        <section class="lobby-dock-panel">
          <div class="wooden-deck-tray">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                <span class="font-game" style="font-size:12px;font-weight:800;color:#FFF8EC;white-space:nowrap;">${escapeHtml(t('ui:home.deckHeader', { index: boot.saveData.activeDeckIndex + 1 }))}</span>
                <span class="pill" style="background:${deckSynergy.reactions.length > 0 ? '#15803D' : '#4E2208'};color:#FFFFFF;border-color:#3B2010;font-size:10px;padding:1px 6px;">${escapeHtml(t('ui:home.deckReactions', { count: deckSynergy.reactions.length }))}</span>
              </div>
              <button id="btn-goto-deck" class="btn-3d btn-blue" style="min-height:44px;padding:4px 10px;font-size:11px;border-width:2.5px;">${escapeHtml(t('ui:home.editDeck'))}</button>
            </div>
            <div class="deck-mini-grid">
              ${activeDeck
                .map((wId) => {
                  const w = WEAPON_MAP[wId] ?? WEAPON_MAP.duck;
                  const wName = getWeaponText(w.id).name;
                  return `<div class="deck-mini-slot" title="${escapeHtml(wName)}">${getSvgMarkup(w.starForms[0].svgPath, wName)}</div>`;
                })
                .join('')}
            </div>
          </div>

          <div class="map-banner-strip">
            <button id="btn-chap-prev" class="btn-3d btn-gold" style="width:44px;padding:0;flex-shrink:0;" aria-label="Previous chapter">
              <span style="width:20px;height:20px;display:block;">${iconChevronLeft()}</span>
            </button>
            <div style="display:flex;align-items:center;gap:8px;flex:1;min-width:0;">
              <div style="flex-shrink:0;">${renderMiniMapSvg(chapter)}</div>
              <div style="min-width:0;flex:1;">
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <span class="pill" style="background:#3B2010;color:#FDE68A;padding:1px 7px;">${escapeHtml(t('ui:home.chapterBadge', { id: chapter.id }))}</span>
                  ${
                    isChapterLocked
                      ? `<span class="pill" style="background:#BE123C;color:#FFFFFF;padding:1px 6px;font-size:10px;">Ch.${chapter.id - 1}</span>`
                      : ''
                  }
                </div>
                <div class="font-game chapter-title-wrap" style="font-size:14px;font-weight:800;line-height:1.15;">${escapeHtml(chText.name)}</div>
                <div style="font-size:11px;font-weight:800;color:#78350F;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(t('ui:home.chapterSummary', { boss: chText.bossName, waves: chapter.waves }))}</div>
              </div>
              <div style="width:36px;height:36px;border-radius:10px;border:2px solid #3B2010;background:#FFF8EC;padding:2px;flex-shrink:0;">
                ${getSvgMarkup(chapter.bossSvg, chText.bossName)}
              </div>
            </div>
            <button id="btn-chap-next" class="btn-3d btn-gold" style="width:44px;padding:0;flex-shrink:0;" aria-label="Next chapter">
              <span style="width:20px;height:20px;display:block;">${iconChevronRight()}</span>
            </button>
          </div>

          <button id="btn-play-now" class="btn-3d btn-green hud-stroke" style="width:100%;min-height:52px;font-size:18px;" ${isChapterLocked ? 'disabled' : ''}>
            <span style="width:22px;height:22px;display:inline-flex;">${isChapterLocked ? iconLock() : iconSword()}</span>
            <span>${escapeHtml(t('ui:home.playCampaign', { id: chapter.id }))}</span>
          </button>

          <div class="lobby-quick-trio">
            <button id="btn-quick-coop" class="btn-3d btn-blue">
              <span style="width:15px;height:15px;display:inline-flex;flex-shrink:0;">${iconUsers()}</span>
              <span>${escapeHtml(t('ui:home.playCoop'))}</span>
            </button>
            <button id="btn-quick-tower" class="btn-3d btn-orange">
              <span style="width:15px;height:15px;display:inline-flex;flex-shrink:0;">${iconTower()}</span>
              <span>T${boot.highestTowerFloor}</span>
            </button>
            <button id="btn-play-daily" class="btn-3d btn-teal" title="${escapeHtml(appState.dailyChallenge.title)}">
              <span style="width:15px;height:15px;display:inline-flex;flex-shrink:0;">${iconTrophy()}</span>
              <span>${escapeHtml(t('ui:home.playDaily'))}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  `;
}

function iconDust(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2L14.8 8.2L21 9.2L16.2 13.7L17.4 20L12 16.8L6.6 20L7.8 13.7L3 9.2L9.2 8.2L12 2Z" fill="#BE123C" stroke="#3B2010"/></svg>`;
}

export function renderLobbyCoop(): string {
  const boot = appState.boot!;
  const settings = boot.saveData.settings;
  const mealClaimedToday = boot.saveData.lastCoupleMealDayKey === getVnDayKey();

  return `
    <div class="main-scroll kitchen-floor no-scrollbar">
      <div class="card" style="display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:15px;font-weight:900;">${escapeHtml(t('ui:coop.title'))}</span>
          <span class="pill" style="background:#15803D;color:#FFFFFF;">Online</span>
        </div>

        <button id="btn-coop-quick" class="btn-3d btn-green hud-stroke" style="width:100%;font-size:15px;">
          <span style="width:20px;height:20px;display:inline-block;">${iconUsers()}</span>
          <span>${escapeHtml(t('ui:coop.quickMatch'))} (CH.${appState.selectedChapterId})</span>
        </button>

        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
          <button id="btn-coop-create" class="btn-3d btn-blue" style="font-size:13px;">
            <span>${escapeHtml(t('ui:coop.createFriendRoom'))}</span>
          </button>
          <button id="btn-coop-bot" class="btn-3d btn-gold" style="font-size:13px;">
            <span>${escapeHtml(t('ui:coop.withBot'))}</span>
          </button>
        </div>

        <div style="display:flex;gap:6px;align-items:center;">
          <input id="input-room-code" class="is-upper" maxlength="4" placeholder="${escapeHtml(t('ui:coop.roomPlaceholder'))}" value="${escapeHtml(appState.roomCodeInput)}" style="text-align:center;" />
          <button id="btn-coop-join" class="btn-3d btn-chili" style="white-space:nowrap;padding:0 14px;">${escapeHtml(t('ui:coop.joinRoom'))}</button>
        </div>
      </div>

      <div class="card" style="background:linear-gradient(180deg, #FFF8EC 0%, #FFE4E6 100%);display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="width:20px;height:20px;display:inline-block;">${iconHeart()}</span>
            <span style="font-size:14px;font-weight:900;">${escapeHtml(t('ui:coop.coupleTitle'))}</span>
          </div>
          <span class="pill" style="background:#BE123C;color:#FFFFFF;">+25% AFK</span>
        </div>
        ${
          boot.saveData.coupleCode
            ? `
          <div class="card-cream" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div>
              <div style="font-size:12px;font-weight:900;">${escapeHtml(t('ui:coop.coupleLinked', { code: boot.saveData.coupleCode, partner: boot.saveData.partnerNickname || 'Player' }))}</div>
            </div>
            <button id="btn-couple-meal" class="btn-3d ${mealClaimedToday ? 'btn-cream' : 'btn-pink'} btn-compact" ${mealClaimedToday ? 'disabled' : ''}>
              ${escapeHtml(t('ui:coop.coupleMeal'))}
            </button>
          </div>
        `
            : `
          <div style="display:flex;gap:6px;align-items:center;">
            <input id="input-couple-code" class="is-upper" maxlength="6" placeholder="${escapeHtml(t('ui:coop.couplePlaceholder'))}" value="${escapeHtml(appState.coupleCodeInput)}" />
            <button id="btn-couple-pair" class="btn-3d btn-pink" style="white-space:nowrap;">${escapeHtml(t('ui:coop.coupleJoin'))}</button>
          </div>
        `
        }
      </div>

      <div class="card-amber" style="display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="width:20px;height:20px;display:inline-block;">${iconTower()}</span>
            <span style="font-size:14px;font-weight:900;">${escapeHtml(t('ui:arsenal.towerTitle'))}</span>
          </div>
          <span class="pill">${escapeHtml(t('ui:arsenal.towerFloorPill', { floor: boot.highestTowerFloor }))}</span>
        </div>

        <div class="tabular-nums" style="font-size:11px;font-weight:800;color:#78350F;">
          ${escapeHtml(t('ui:arsenal.towerCapLine', { coins: formatCompact(boot.saveData.towerDailyCoinsEarned), coinCap: formatCompact(TOWER_DAILY_COIN_CAP), dust: boot.saveData.towerDailyDustEarned, dustCap: TOWER_DAILY_DUST_CAP }))}
        </div>

        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;">
          <button id="btn-toggle-automerge" class="btn-3d ${settings.autoMergeTower ? 'btn-green' : 'btn-cream'} btn-compact" style="font-size:11px;">
            ${escapeHtml(t('ui:arsenal.autoMergeBtn', { state: settings.autoMergeTower ? t('ui:common.on') : t('ui:common.off') }))}
          </button>
          <button id="btn-toggle-autoloop" class="btn-3d ${settings.loopTowerFloor ? 'btn-blue' : 'btn-cream'} btn-compact" style="font-size:11px;">
            ${escapeHtml(t('ui:arsenal.autoLoopBtn', { state: settings.loopTowerFloor ? t('ui:common.on') : t('ui:common.off') }))}
          </button>
          <button id="btn-toggle-30fps" class="btn-3d ${settings.batterySaver30Fps ? 'btn-chili' : 'btn-cream'} btn-compact" style="font-size:11px;">
            ${escapeHtml(t('ui:arsenal.fpsBtn', { state: settings.batterySaver30Fps ? t('ui:common.on') : t('ui:common.off') }))}
          </button>
        </div>

        <button id="btn-enter-tower" class="btn-3d btn-orange hud-stroke" style="width:100%;font-size:16px;">
          ${escapeHtml(t('ui:arsenal.enterTower', { floor: boot.highestTowerFloor }))}
        </button>
      </div>
    </div>
  `;
}

function renderWeaponCard(w: WeaponDef, boot: BootResponse): string {
  const prog = boot.saveData.weapons[w.id] ?? { unlocked: false, level: 1, masteryXp: 0, prestigeCount: 0 };
  const upgCost = 60 + prog.level * 45;
  const unlockCost = WEAPON_UNLOCK_COST[w.rarity] ?? 600;
  const inDeck = (boot.saveData.decks[boot.saveData.activeDeckIndex] || []).includes(w.id);
  const canUpgrade = prog.unlocked && prog.level < 15 && boot.coins >= upgCost;
  const canUnlock = !prog.unlocked && boot.coins >= unlockCost;
  const rarBg = RARITY_COLOR[w.rarity] ?? '#CBD5E1';
  const rarTxt = RARITY_TEXT_COLOR[w.rarity] ?? '#3B2010';
  const wName = getWeaponText(w.id).name;

  return `
    <div class="card" style="padding:8px;display:flex;flex-direction:column;gap:6px;opacity:${prog.unlocked ? '1' : '0.82'};">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
        <span class="pill" style="background:${rarBg};color:${rarTxt};font-size:10px;padding:1px 6px;">${w.code} · ${escapeHtml(getElementLabel(w.element))}</span>
        <span style="font-size:11px;font-weight:900;">${prog.unlocked ? `Lv.${prog.level}` : '--'}</span>
      </div>

      <button data-weapon-detail="${w.id}" style="display:flex;align-items:center;gap:6px;text-align:left;width:100%;min-height:48px;padding:2px;border-radius:10px;">
        <div style="width:46px;height:46px;border-radius:12px;border:2px solid #3B2010;background:#FFF8EC;padding:3px;flex-shrink:0;">
          ${getSvgMarkup(w.starForms[0].svgPath, wName)}
        </div>
        <div style="min-width:0;flex:1;">
          <div style="font-size:12px;font-weight:900;line-height:1.25;">${escapeHtml(wName)}</div>
          <div style="font-size:10px;font-weight:800;color:#78350F;">ATK ${w.baseAtk} · ${w.attackSpeed.toFixed(2)}/s</div>
        </div>
      </button>

      ${
        prog.unlocked
          ? `
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;">
          <button data-upgrade-weapon="${w.id}" class="btn-3d btn-green btn-compact" style="font-size:10px;padding:2px 4px;" ${!canUpgrade ? 'disabled' : ''}>
            ${prog.level >= 15 ? 'MAX' : escapeHtml(t('ui:arsenal.upgradeCost', { cost: upgCost }))}
          </button>
          <button data-equip-weapon="${w.id}" class="btn-3d ${inDeck ? 'btn-cream' : 'btn-blue'} btn-compact" style="font-size:10px;padding:2px 4px;">
            ${appState.selectedDeckSlot !== null ? `#${appState.selectedDeckSlot + 1}` : inDeck ? escapeHtml(t('ui:arsenal.inDeck')) : escapeHtml(t('ui:arsenal.putInDeck'))}
          </button>
        </div>
      `
          : `
        <button data-unlock-weapon="${w.id}" class="btn-3d btn-gold btn-compact" style="font-size:10px;" ${!canUnlock ? 'disabled' : ''}>
          <span style="width:12px;height:12px;display:inline-block;">${iconLock()}</span>
          <span>${escapeHtml(t('ui:arsenal.unlockCost', { cost: unlockCost }))}</span>
        </button>
      `
      }
    </div>
  `;
}

export function renderLobbyArsenal(): string {
  const boot = appState.boot!;
  const deck = boot.saveData.decks[boot.saveData.activeDeckIndex] || boot.saveData.decks[0];
  const synergy = analyzeDeckSynergy(deck);
  const gearList = boot.saveData.gear;

  const listWeapons =
    appState.arsenalFilter === 'UNLOCKED'
      ? WEAPONS.filter((w) => boot.saveData.weapons[w.id]?.unlocked)
      : WEAPONS;

  const reactionNames = synergy.reactions.map((r) => getReactionText(r.id).name).join(', ');
  const fusionNames = synergy.fusions.map((f) => getFusionText(f.id).name).join(', ');

  return `
    <div class="main-scroll kitchen-floor no-scrollbar">
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
        <button id="btn-open-gacha" class="btn-3d btn-pink" style="font-size:13px;">
          <span style="width:18px;height:18px;display:inline-block;">${iconBox()}</span>
          <span>${escapeHtml(t('ui:arsenal.openGacha', { count: boot.tickets }))}</span>
        </button>
        <button id="btn-open-encyclopedia" class="btn-3d btn-navy" style="font-size:13px;">
          <span style="width:18px;height:18px;display:inline-block;">${iconBook()}</span>
          <span>${escapeHtml(t('ui:arsenal.openEncyclopedia'))}</span>
        </button>
      </div>

      <div class="card" style="padding:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:8px;flex-wrap:wrap;">
          <span style="font-size:13px;font-weight:900;">${escapeHtml(t('ui:arsenal.deckSection'))}</span>
          <div style="display:flex;gap:4px;">
            ${([0, 1, 2] as const)
              .map(
                (idx) =>
                  `<button class="btn-3d ${boot.saveData.activeDeckIndex === idx ? 'btn-gold' : 'btn-cream'}" data-preset="${idx}" style="padding:4px 10px;font-size:11px;">${escapeHtml(t('ui:arsenal.deckPreset', { index: idx + 1 }))}</button>`,
              )
              .join('')}
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;">
          ${deck
            .map((wId, idx) => {
              const w = WEAPON_MAP[wId] ?? WEAPON_MAP.duck;
              const wName = getWeaponText(w.id).name;
              const isSelected = appState.selectedDeckSlot === idx;
              const promptPulse = appState.deckPromptActive && appState.selectedDeckSlot === null;
              return `
                <button data-deck-slot="${idx}" class="${promptPulse ? 'hint-green' : ''}" style="min-height:48px;aspect-ratio:1/1.08;border-radius:12px;border:3px solid ${isSelected ? '#1D4ED8' : '#3B2010'};background:${isSelected ? '#DBEAFE' : '#FFF8EC'};display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2px;">
                  <div style="width:28px;height:28px;">${getSvgMarkup(w.starForms[0].svgPath, wName)}</div>
                  <span style="font-size:9px;font-weight:900;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(wName.split(' ')[0])}</span>
                </button>
              `;
            })
            .join('')}
        </div>

        <div id="deck-synergy-bar" style="margin-top:8px;padding:6px 8px;border-radius:12px;background:#FFF8EC;border:2px solid #3B2010;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;">
          <span class="pill" style="background:${synergy.reactions.length > 0 ? '#15803D' : '#78716C'};color:#FFFFFF;">
            ${escapeHtml(t('ui:arsenal.deckReactions', { count: synergy.reactions.length, names: reactionNames || '-' }))}
          </span>
          <span class="pill" style="background:${synergy.fusions.length > 0 ? '#BE123C' : '#FFF8EC'};color:${synergy.fusions.length > 0 ? '#FFFFFF' : '#3B2010'};">
            ${escapeHtml(t('ui:arsenal.deckFusions', { count: synergy.fusions.length, names: fusionNames || '0' }))}
          </span>
        </div>

        ${
          appState.selectedDeckSlot !== null
            ? `<div style="margin-top:6px;font-size:11px;font-weight:900;color:#1D4ED8;">${escapeHtml(t('ui:arsenal.deckSwapPrompt', { slot: appState.selectedDeckSlot + 1, deck: boot.saveData.activeDeckIndex + 1 }))}</div>`
            : appState.deckPromptActive
              ? `<div style="margin-top:6px;font-size:11px;font-weight:900;color:#15803D;">${escapeHtml(t('ui:arsenal.deckSwapPrompt', { slot: 1, deck: boot.saveData.activeDeckIndex + 1 }))}</div>`
              : ''
        }
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;">
        <span class="tabular-nums" style="font-size:14px;font-weight:900;">${escapeHtml(t('ui:arsenal.gearSection', { count: gearList.length, dust: boot.dust }))}</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${gearList
          .map((gear) => {
            const pityCount = Math.min(5, gear.pityCounter);
            const gearDustCost = 10 + gear.level * 8;
            const canUpgrade = gear.level < 15 && boot.dust >= gearDustCost;
            const salvageDust = 20 + gear.level * 12;
            const equippedWeapon = getWeaponText(gear.equippedTo ?? 'duck').name;
            const rarBg = RARITY_COLOR[gear.rarity] ?? '#CBD5E1';
            const rarTxt = RARITY_TEXT_COLOR[gear.rarity] ?? '#3B2010';
            return `
              <div class="card" style="background:linear-gradient(135deg, #FFF8EC 0%, #FFE4E6 100%);padding:10px;display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                    <div style="width:42px;height:42px;border-radius:12px;border:2px solid #3B2010;background:#FFFFFF;padding:4px;flex-shrink:0;">
                      ${getSvgMarkup('/assets/weapons/weapon_sandal_s3.svg', gear.name)}
                    </div>
                    <div style="min-width:0;">
                      <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                        <span style="font-size:13px;font-weight:900;">${escapeHtml(gear.name)}</span>
                        <span class="pill" style="background:${rarBg};color:${rarTxt};padding:1px 6px;font-size:10px;">+${gear.level}/15</span>
                      </div>
                      <div style="font-size:11px;font-weight:800;color:#78350F;">
                        +${gear.atkBonusPct}% ATK · +${gear.speedBonusPct}% SPD · ${escapeHtml(t('ui:arsenal.gearEquipped', { weapon: equippedWeapon }))}
                      </div>
                    </div>
                  </div>
                  <div style="text-align:right;flex-shrink:0;">
                    <div style="font-size:10px;font-weight:900;">${escapeHtml(t('ui:arsenal.gearPity', { pity: pityCount }))}</div>
                    <div style="display:flex;gap:2px;justify-content:flex-end;margin-top:2px;">
                      ${[0, 1, 2, 3, 4]
                        .map(
                          (i) =>
                            `<span style="width:9px;height:9px;border-radius:999px;border:2px solid #3B2010;background:${i < pityCount ? '#BE123C' : '#FFFFFF'};display:inline-block;"></span>`,
                        )
                        .join('')}
                    </div>
                  </div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1.3fr 1fr;gap:6px;">
                  <button data-gear-attach="${gear.id}" class="btn-3d btn-blue btn-compact" style="font-size:11px;">${escapeHtml(t('ui:arsenal.gearCycleEquip'))}</button>
                  <button data-gear-upgrade="${gear.id}" class="btn-3d btn-chili btn-compact" style="font-size:11px;" ${!canUpgrade ? 'disabled' : ''}>
                    ${gear.level >= 15 ? 'MAX +15' : escapeHtml(t('ui:arsenal.gearUpgrade', { cost: gearDustCost }))}
                  </button>
                  <button data-gear-salvage="${gear.id}" class="btn-3d btn-red btn-compact" style="font-size:11px;" ${gearList.length <= 1 ? 'disabled' : ''}>
                    ${escapeHtml(t('ui:arsenal.gearSalvage', { dust: salvageDust }))}
                  </button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
        <span style="font-size:14px;font-weight:900;">${escapeHtml(t('ui:arsenal.weaponsSection'))}</span>
        <div style="display:flex;gap:4px;">
          <button id="btn-filter-all" class="btn-3d ${appState.arsenalFilter === 'ALL' ? 'btn-gold' : 'btn-cream'} btn-compact">${escapeHtml(t('ui:arsenal.filterAll'))}</button>
          <button id="btn-filter-unlocked" class="btn-3d ${appState.arsenalFilter === 'UNLOCKED' ? 'btn-gold' : 'btn-cream'} btn-compact">${escapeHtml(t('ui:arsenal.filterUnlocked'))}</button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
        ${listWeapons.map((w) => renderWeaponCard(w, boot)).join('')}
      </div>
    </div>
  `;
}

export function renderLobbyRank(): string {
  const boot = appState.boot!;
  const daily = appState.dailyChallenge;
  const todayKey = getVnDayKey();
  const userDailyBest = boot.saveData.dailyDayKey === todayKey ? (boot.saveData.dailyBestScore ?? 0) : 0;

  return `
    <div class="main-scroll kitchen-floor no-scrollbar">
      <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:6px;">
          <span style="width:20px;height:20px;display:inline-block;">${iconTrophy()}</span>
          <span style="font-size:15px;font-weight:900;">${escapeHtml(t('ui:rank.title'))}</span>
        </div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">
          <button id="btn-rank-tower" class="btn-3d ${appState.rankMode === 'tower' ? 'btn-gold' : 'btn-cream'} btn-compact">${escapeHtml(t('ui:rank.modeTower'))}</button>
          <button id="btn-rank-coop" class="btn-3d ${appState.rankMode === 'coop' ? 'btn-gold' : 'btn-cream'} btn-compact">${escapeHtml(t('ui:rank.modeCoop'))}</button>
          <button id="btn-rank-daily" class="btn-3d ${appState.rankMode === 'daily' ? 'btn-gold' : 'btn-cream'} btn-compact">${escapeHtml(t('ui:rank.modeDaily'))}</button>
        </div>
      </div>

      ${
        appState.rankMode === 'daily'
          ? `
        <div class="card-cream" style="display:flex;flex-direction:column;gap:4px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span style="font-size:13px;font-weight:900;">${escapeHtml(daily.title)}</span>
            <span class="pill" style="background:#0D9488;color:#FFFFFF;">#${daily.seed % 10000}</span>
          </div>
          <div style="font-size:11px;font-weight:800;color:#78350F;">
            <strong>${escapeHtml(daily.modifierName)}</strong>. ${escapeHtml(daily.modifierDesc)}
          </div>
        </div>
      `
          : ''
      }

      ${
        appState.leaderboardOffline
          ? `<div class="pill" style="align-self:flex-start;background:#FDE68A;">${escapeHtml(t('ui:rank.offlineNote'))}</div>`
          : ''
      }

      <div style="display:flex;flex-direction:column;gap:8px;">
        ${appState.leaderboard
          .map(
            (entry, idx) => `
          <div class="card" style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <span class="pill" style="background:${idx === 0 ? '#F59E0B' : idx === 1 ? '#CBD5E1' : idx === 2 ? '#EA580C' : '#FFF8EC'};color:${idx === 2 ? '#FFFFFF' : '#3B2010'};font-size:12px;">#${idx + 1}</span>
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(entry.nickname)}</div>
                <div style="font-size:11px;font-weight:700;color:#78350F;">${escapeHtml(entry.partnerNickname)}</div>
              </div>
            </div>
            <span class="pill tabular-nums" style="background:#1E3A8A;color:#FFFFFF;font-size:12px;">
              ${appState.rankMode === 'tower' ? escapeHtml(t('ui:rank.scoreTower', { score: entry.score })) : appState.rankMode === 'daily' ? escapeHtml(t('ui:rank.scoreDaily', { score: formatCompact(entry.score) })) : escapeHtml(t('ui:rank.scoreCoop', { score: entry.score }))}
            </span>
          </div>
        `,
          )
          .join('')}
      </div>

      <div class="card-amber" style="display:flex;align-items:center;justify-content:space-between;">
        <span style="font-size:13px;font-weight:900;">${escapeHtml(boot.nickname)}</span>
        <span class="pill tabular-nums" style="background:#3B2010;color:#FDE68A;">
          ${appState.rankMode === 'tower' ? escapeHtml(t('ui:rank.scoreTower', { score: boot.highestTowerFloor })) : appState.rankMode === 'daily' ? escapeHtml(t('ui:rank.scoreDaily', { score: formatCompact(userDailyBest) })) : `Ch.${boot.highestChapter}`}
        </span>
      </div>
    </div>
  `;
}

export function renderLobbySettings(): string {
  const boot = appState.boot!;
  const s = boot.saveData.settings;
  const syncStatus = getSyncStatus();

  return `
    <div class="main-scroll kitchen-floor no-scrollbar">
      <div class="card" style="display:flex;flex-direction:column;gap:10px;">
        <span style="font-size:15px;font-weight:900;">${escapeHtml(t('ui:settings.perfTitle'))}</span>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:13px;font-weight:800;">${escapeHtml(t('ui:settings.languageLabel'))}</span>
          <button id="btn-set-lang" class="btn-3d btn-gold btn-compact">${appState.language === 'en' ? escapeHtml(t('ui:settings.langEn')) : escapeHtml(t('ui:settings.langVi'))}</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:13px;font-weight:800;">${escapeHtml(t('ui:settings.sfxLabel'))}</span>
          <button id="btn-set-mute" class="btn-3d ${!s.sfxMuted ? 'btn-green' : 'btn-red'} btn-compact">${s.sfxMuted ? escapeHtml(t('ui:settings.sfxOff')) : escapeHtml(t('ui:settings.sfxOn'))}</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:13px;font-weight:800;">${escapeHtml(t('ui:settings.bgmLabel'))}</span>
          <button id="btn-set-bgm" class="btn-3d ${!s.bgmMuted ? 'btn-green' : 'btn-red'} btn-compact">${s.bgmMuted ? escapeHtml(t('ui:settings.bgmOff')) : escapeHtml(t('ui:settings.bgmOn'))}</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:13px;font-weight:800;">${escapeHtml(t('ui:settings.fpsLabel'))}</span>
          <button id="btn-set-fps" class="btn-3d ${s.batterySaver30Fps ? 'btn-chili' : 'btn-cream'} btn-compact">${s.batterySaver30Fps ? t('ui:settings.fps30') : t('ui:settings.fps60')}</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:13px;font-weight:800;">${escapeHtml(t('ui:settings.autoMergeLabel'))}</span>
          <button id="btn-set-automerge" class="btn-3d ${s.autoMergeTower ? 'btn-green' : 'btn-cream'} btn-compact">${s.autoMergeTower ? t('ui:common.on') : t('ui:common.off')}</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:13px;font-weight:800;">${escapeHtml(t('ui:settings.autoLoopLabel'))}</span>
          <button id="btn-set-autoloop" class="btn-3d ${s.loopTowerFloor ? 'btn-blue' : 'btn-cream'} btn-compact">${s.loopTowerFloor ? t('ui:common.on') : t('ui:common.off')}</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:13px;font-weight:800;">${escapeHtml(t('ui:settings.reduceMotionLabel'))}</span>
          <button id="btn-set-reducemotion" class="btn-3d ${s.reduceMotion ? 'btn-teal' : 'btn-cream'} btn-compact">${s.reduceMotion ? t('ui:common.on') : t('ui:common.off')}</button>
        </div>
      </div>

      <div class="card" style="display:flex;flex-direction:column;gap:8px;">
        <span style="font-size:14px;font-weight:900;">${escapeHtml(t('ui:settings.accountCardTitle'))}</span>
        <div style="display:flex;gap:6px;">
          <input id="input-nickname" maxlength="24" placeholder="${escapeHtml(t('ui:settings.nicknamePlaceholder'))}" value="${escapeHtml(boot.nickname)}" />
          <button id="btn-save-nick" class="btn-3d btn-gold" style="white-space:nowrap;">${escapeHtml(t('ui:settings.saveNameBtn'))}</button>
        </div>
        <div style="font-size:11px;font-weight:800;color:#78350F;">
          <strong>${syncStatus === 'cloud_ok' ? escapeHtml(t('ui:common.synced')) : escapeHtml(t('ui:common.offlineMode'))}</strong> · v.${boot.saveVersion}
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
          <button id="btn-manual-sync" class="btn-3d btn-green" style="font-size:12px;">
            <span style="width:16px;height:16px;display:inline-block;">${iconRefresh()}</span>
            <span>${escapeHtml(t('ui:home.syncBtn'))}</span>
          </button>
          <button id="btn-set-ftue" class="btn-3d btn-cream" style="font-size:12px;">${escapeHtml(t('ui:settings.ftueReplayBtn'))}</button>
        </div>
      </div>

      <div class="card-cream" style="display:flex;flex-direction:column;gap:6px;">
        <span style="font-size:14px;font-weight:900;">PC Shortcuts</span>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 10px;font-size:11px;font-weight:800;color:#78350F;">
          <div><strong>Space</strong>: ${escapeHtml(t('combat:dockSummon'))}</div>
          <div><strong>1 / 2</strong>: ${escapeHtml(t('combat:reinforceSlotEmpty', { slot: '1/2' }))}</div>
          <div><strong>P</strong>: ${escapeHtml(t('combat:prioFirst'))}</div>
          <div><strong>S</strong>: ${escapeHtml(t('combat:sellBtn', { gold: '' }).trim())}</div>
          <div><strong>Q</strong>: ${escapeHtml(t('combat:panReady'))}</div>
          <div><strong>E</strong>: ${escapeHtml(t('combat:callEarly', { gold: 15 }))}</div>
          <div><strong>Esc</strong>: ${escapeHtml(t('combat:exitBtn'))}</div>
        </div>
      </div>
    </div>
  `;
}

export function renderBottomNav(): string {
  const tabs: Array<{ id: LobbyTab; label: string; icon: string }> = [
    { id: 'home', label: t('ui:tabs.home'), icon: iconHome() },
    { id: 'coop', label: t('ui:tabs.coop'), icon: iconUsers() },
    { id: 'arsenal', label: t('ui:tabs.arsenal'), icon: iconShield() },
    { id: 'rank', label: t('ui:tabs.rank'), icon: iconTrophy() },
    { id: 'settings', label: t('ui:tabs.settings'), icon: iconGear() },
  ];
  return `
    <nav class="bottom-nav" aria-label="Main navigation">
      ${tabs
        .map(
          (tab) => `
        <button class="nav-btn ${appState.lobbyTab === tab.id ? 'is-active' : ''}" data-nav-tab="${tab.id}">
          <span style="width:20px;height:20px;display:block;">${tab.icon}</span>
          <span>${escapeHtml(tab.label)}</span>
        </button>
      `,
        )
        .join('')}
    </nav>
  `;
}
