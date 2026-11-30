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
  QUEST_STEPS,
  WEAPON_UNLOCK_COST,
  analyzeDeckSynergy,
  appState,
  escapeHtml,
  formatCompact,
  getAfkStats,
  type LobbyTab,
} from '../state/store';
import { getSyncStatus, getVnDayKey } from '../storage/localStore';
import {
  CRAFT_COLORS,
  ELEMENT_LABEL,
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
      <button id="btn-open-account" class="player-emblem-btn" title="Tài khoản (${escapeHtml(boot.recoveryCode)})">
        <span class="player-emblem-pill">
          <span style="width:18px;height:18px;display:inline-flex;flex-shrink:0;">${getSvgMarkup('/assets/weapons/weapon_duck_s1.svg', 'Vịt')}</span>
          <span class="tabular-nums">Lv.${playerLv}</span>
          <span style="width:8px;height:8px;border-radius:999px;background:${syncStatus === 'cloud_ok' ? '#22C55E' : '#F59E0B'};border:1.5px solid #3B2010;flex-shrink:0;"></span>
        </span>
      </button>
      <div class="currency-group">
        <span class="currency-chip" title="Xu">
          <span style="width:12px;height:12px;display:inline-flex;">${iconCoin()}</span>
          <span>${formatCompact(boot.coins)}</span>
        </span>
        <button id="btn-open-gems" class="resource-hit-btn" title="Đổi Ngọc">
          <span class="currency-chip">
            <span style="width:12px;height:12px;display:inline-flex;">${iconGem()}</span>
            <span>${formatCompact(boot.gems)}</span>
          </span>
        </button>
        <span class="currency-chip" title="Vé Túi Mù">
          <span style="width:12px;height:12px;display:inline-flex;">${iconTicket()}</span>
          <span>${boot.tickets}</span>
        </span>
        <button id="btn-toggle-mute" class="sound-round-btn" aria-label="Bật tắt âm thanh">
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
  const isChapterLocked = chapter.id > boot.highestChapter;
  const afk = getAfkStats(boot);
  const questIdx = Math.max(0, Math.min(QUEST_STEPS.length - 1, boot.saveData.questStep - 1));
  const questDoneAll = boot.saveData.questStep > QUEST_STEPS.length;
  const activeDeck = boot.saveData.decks[boot.saveData.activeDeckIndex] || boot.saveData.decks[0];
  const deckSynergy = analyzeDeckSynergy(activeDeck);
  const petReady = Date.now() - boot.saveData.petInteractAtMs >= 30_000;

  return `
    <div class="lobby-game-scene">
      <div class="lobby-scroll no-scrollbar">
        <section class="kitchen-room-stage" aria-label="Nhà Bếp Ấm Cúng">
          <div class="kitchen-wall-props" aria-hidden="true">
            <div class="wall-window"></div>
            <div class="wall-sign">NÓC NHÀ LÀ NHẤT</div>
            <div class="wall-calendar">
              <div class="wall-calendar-top">THÁNG 11</div>
              <div class="wall-calendar-num">30</div>
            </div>
          </div>

          <div class="kitchen-hud-top">
            <span class="pill" style="background:#FFFFFF;font-size:10px;padding:2px 8px;">
              <span style="width:12px;height:12px;display:inline-flex;">${iconHeart()}</span>
              <span>${boot.saveData.coupleCode ? `Đôi ${escapeHtml(boot.saveData.coupleCode)} (+25% AFK)` : escapeHtml(boot.recoveryCode)}</span>
            </span>
            <span class="pill" style="background:${CRAFT_COLORS.chiliCrimson};color:#FFFFFF;font-size:10px;padding:2px 8px;">
              ${boot.saveData.skins.length} Skin · +${boot.saveData.skins.length * 3}% Công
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
                    <div style="font-size:10px;font-weight:900;color:#78350F;line-height:1.1;">Lộ Trình Tân Thủ (Bấm làm ngay)</div>
                    <div style="font-size:12px;font-weight:900;color:#3B2010;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(QUEST_STEPS[questIdx].title)}</div>
                  </div>
                </div>
                <span class="pill" style="background:#15803D;color:#FFFFFF;flex-shrink:0;">+${QUEST_STEPS[questIdx].rewardCoins} Xu</span>
              </button>
            </div>
          `
              : ''
          }

          <div class="kitchen-actors-row">
            <button id="btn-pet-cat" class="kitchen-actor-btn" title="Vuốt Mèo Mướp">
              <span class="speech-bubble" style="background:${petReady ? '#15803D' : '#FFFFFF'};color:${petReady ? '#FFFFFF' : '#3B2010'};">
                ${petReady ? 'Vuốt +30 Xu' : 'Meo Ngủ'}
              </span>
              <div class="${appState.petAnimating ? 'anim-purr' : 'anim-float'}" style="width:82px;height:82px;">
                ${getSvgMarkup('/assets/enemies/boss_cat.svg', 'Mèo Mướp')}
              </div>
            </button>

            <div style="display:flex;flex-direction:column;align-items:center;padding-bottom:2px;">
              <span class="speech-bubble" style="background:#BE123C;color:#FFFFFF;">Nồi Thịt Kho</span>
              <div class="anim-float" style="width:74px;height:74px;">
                ${getSvgMarkup('/assets/props/prop_clay_pot.svg', 'Nồi Thịt Kho')}
              </div>
            </div>

            <button id="btn-pet-capy" class="kitchen-actor-btn" title="Gõ Capy Quýt">
              <span class="speech-bubble">Capy Quýt</span>
              <div style="width:74px;height:74px;">
                ${getSvgMarkup('/assets/enemies/boss_capy.svg', 'Capy Quýt')}
              </div>
            </button>
          </div>

          <div class="kitchen-wood-counter">
            <div class="stove-burner">
              <div class="stove-flame"></div>
              <span style="font-size:9px;font-weight:900;color:#FDE68A;">Bếp Lửa Ấm</span>
            </div>
            <button id="btn-claim-afk" class="btn-3d btn-gold afk-counter-btn" title="Thu Rương AFK">
              <span style="display:flex;align-items:center;gap:6px;min-width:0;">
                <span style="width:20px;height:20px;display:inline-flex;flex-shrink:0;">${iconBox()}</span>
                <span style="font-size:13px;font-weight:900;white-space:nowrap;">Rương AFK</span>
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
                <span class="font-game" style="font-size:12px;font-weight:800;color:#FFF8EC;white-space:nowrap;">Đội Hình 6 Ô (Bộ ${boot.saveData.activeDeckIndex + 1})</span>
                <span class="pill" style="background:${deckSynergy.reactions.length > 0 ? '#15803D' : '#4E2208'};color:#FFFFFF;border-color:#3B2010;font-size:10px;padding:1px 6px;">${deckSynergy.reactions.length} Phản Ứng</span>
              </div>
              <button id="btn-goto-deck" class="btn-3d btn-blue" style="min-height:44px;padding:4px 10px;font-size:11px;border-width:2.5px;">Đổi Bộ</button>
            </div>
            <div class="deck-mini-grid">
              ${activeDeck
                .map((wId) => {
                  const w = WEAPON_MAP[wId] ?? WEAPON_MAP.duck;
                  return `<div class="deck-mini-slot" title="${escapeHtml(w.name)}">${getSvgMarkup(w.starForms[0].svgPath, w.name)}</div>`;
                })
                .join('')}
            </div>
          </div>

          <div class="map-banner-strip">
            <button id="btn-chap-prev" class="btn-3d btn-gold" style="width:44px;padding:0;flex-shrink:0;" aria-label="Chương trước">
              <span style="width:20px;height:20px;display:block;">${iconChevronLeft()}</span>
            </button>
            <div style="display:flex;align-items:center;gap:8px;flex:1;min-width:0;">
              <div style="flex-shrink:0;">${renderMiniMapSvg(chapter)}</div>
              <div style="min-width:0;flex:1;">
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <span class="pill" style="background:#3B2010;color:#FDE68A;padding:1px 7px;">Ch.${chapter.id}/8</span>
                  ${
                    isChapterLocked
                      ? `<span class="pill" style="background:#BE123C;color:#FFFFFF;padding:1px 6px;font-size:10px;">Vượt Ch.${chapter.id - 1}</span>`
                      : ''
                  }
                </div>
                <div class="font-game chapter-title-wrap" style="font-size:14px;font-weight:800;line-height:1.15;">${escapeHtml(chapter.name)}</div>
                <div style="font-size:11px;font-weight:800;color:#78350F;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(chapter.bossName)} · ${chapter.waves} Wave</div>
              </div>
              <div style="width:36px;height:36px;border-radius:10px;border:2px solid #3B2010;background:#FFF8EC;padding:2px;flex-shrink:0;">
                ${getSvgMarkup(chapter.bossSvg, chapter.bossName)}
              </div>
            </div>
            <button id="btn-chap-next" class="btn-3d btn-gold" style="width:44px;padding:0;flex-shrink:0;" aria-label="Chương sau">
              <span style="width:20px;height:20px;display:block;">${iconChevronRight()}</span>
            </button>
          </div>

          <button id="btn-play-now" class="btn-3d btn-green hud-stroke" style="width:100%;min-height:52px;font-size:18px;" ${isChapterLocked ? 'disabled' : ''}>
            <span style="width:22px;height:22px;display:inline-flex;">${isChapterLocked ? iconLock() : iconSword()}</span>
            <span>${isChapterLocked ? `CHƯA MỞ CHƯƠNG ${chapter.id}` : `CHIẾN NGAY · CH.${chapter.id}`}</span>
          </button>

          <div class="lobby-quick-trio">
            <button id="btn-quick-coop" class="btn-3d btn-blue">
              <span style="width:15px;height:15px;display:inline-flex;flex-shrink:0;">${iconUsers()}</span>
              <span>Co-op</span>
            </button>
            <button id="btn-quick-tower" class="btn-3d btn-orange">
              <span style="width:15px;height:15px;display:inline-flex;flex-shrink:0;">${iconTower()}</span>
              <span>Tháp T${boot.highestTowerFloor}</span>
            </button>
            <button id="btn-play-daily" class="btn-3d btn-teal" title="${escapeHtml(appState.dailyChallenge.title)}">
              <span style="width:15px;height:15px;display:inline-flex;flex-shrink:0;">${iconTrophy()}</span>
              <span>Món Ngày</span>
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
          <span style="font-size:15px;font-weight:900;">Ghép Co-op 2 Người</span>
          <span class="pill" style="background:#15803D;color:#FFFFFF;">Co-op Online</span>
        </div>

        <button id="btn-coop-quick" class="btn-3d btn-green hud-stroke" style="width:100%;font-size:15px;">
          <span style="width:20px;height:20px;display:inline-block;">${iconUsers()}</span>
          <span>GHÉP NHANH CÔNG KHAI (CH.${appState.selectedChapterId})</span>
        </button>

        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
          <button id="btn-coop-create" class="btn-3d btn-blue" style="font-size:13px;">
            <span>TẠO MÃ PHÒNG</span>
          </button>
          <button id="btn-coop-bot" class="btn-3d btn-gold" style="font-size:13px;">
            <span>CHƠI VỚI BOT</span>
          </button>
        </div>

        <div style="display:flex;gap:6px;align-items:center;">
          <input id="input-room-code" class="is-upper" maxlength="4" placeholder="Mã phòng (VD: K84P)" value="${escapeHtml(appState.roomCodeInput)}" style="text-align:center;" />
          <button id="btn-coop-join" class="btn-3d btn-chili" style="white-space:nowrap;padding:0 14px;">VÀO PHÒNG</button>
        </div>
      </div>

      <div class="card" style="background:linear-gradient(180deg, #FFF8EC 0%, #FFE4E6 100%);display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="width:20px;height:20px;display:inline-block;">${iconHeart()}</span>
            <span style="font-size:14px;font-weight:900;">Ghép Đôi 2/2 (Nóc Nhà)</span>
          </div>
          <span class="pill" style="background:#BE123C;color:#FFFFFF;">+25% AFK</span>
        </div>
        ${
          boot.saveData.coupleCode
            ? `
          <div class="card-cream" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div>
              <div style="font-size:11px;font-weight:800;color:#78350F;">Mã Đôi: <strong>${escapeHtml(boot.saveData.coupleCode)}</strong></div>
              <div style="font-size:13px;font-weight:900;">Đã ghép với: ${escapeHtml(boot.saveData.partnerNickname || 'Bạn Cùng Nhà')}</div>
            </div>
            <button id="btn-couple-meal" class="btn-3d ${mealClaimedToday ? 'btn-cream' : 'btn-pink'} btn-compact" ${mealClaimedToday ? 'disabled' : ''}>
              ${mealClaimedToday ? 'Đã Nhận Hôm Nay' : 'Cơm Trưa +250 Xu'}
            </button>
          </div>
        `
            : `
          <div style="display:flex;gap:6px;align-items:center;">
            <input id="input-couple-code" class="is-upper" maxlength="6" placeholder="Mã đôi (trống = tạo mới)" value="${escapeHtml(appState.coupleCodeInput)}" />
            <button id="btn-couple-pair" class="btn-3d btn-pink" style="white-space:nowrap;">GHÉP ĐÔI</button>
          </div>
        `
        }
      </div>

      <div class="card-amber" style="display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="width:20px;height:20px;display:inline-block;">${iconTower()}</span>
            <span style="font-size:14px;font-weight:900;">Tháp Chung Cư Vô Tri</span>
          </div>
          <span class="pill">Tầng ${boot.highestTowerFloor} / 999+</span>
        </div>

        <div class="tabular-nums" style="font-size:11px;font-weight:800;color:#78350F;">
          Hôm nay đã cày lặp: ${formatCompact(boot.saveData.towerDailyCoinsEarned)}/${formatCompact(TOWER_DAILY_COIN_CAP)} Xu · ${boot.saveData.towerDailyDustEarned}/${TOWER_DAILY_DUST_CAP} Bụi
        </div>

        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;">
          <button id="btn-toggle-automerge" class="btn-3d ${settings.autoMergeTower ? 'btn-green' : 'btn-cream'} btn-compact" style="font-size:11px;">
            Tự ghép: ${settings.autoMergeTower ? 'BẬT' : 'TẮT'}
          </button>
          <button id="btn-toggle-autoloop" class="btn-3d ${settings.loopTowerFloor ? 'btn-blue' : 'btn-cream'} btn-compact" style="font-size:11px;">
            Tự lặp: ${settings.loopTowerFloor ? 'BẬT' : 'TẮT'}
          </button>
          <button id="btn-toggle-30fps" class="btn-3d ${settings.batterySaver30Fps ? 'btn-chili' : 'btn-cream'} btn-compact" style="font-size:11px;">
            Pin 30Hz: ${settings.batterySaver30Fps ? 'BẬT' : 'TẮT'}
          </button>
        </div>

        <button id="btn-enter-tower" class="btn-3d btn-orange hud-stroke" style="width:100%;font-size:16px;">
          LEO THÁP TẦNG ${boot.highestTowerFloor} NGAY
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

  return `
    <div class="card" style="padding:8px;display:flex;flex-direction:column;gap:6px;opacity:${prog.unlocked ? '1' : '0.82'};">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
        <span class="pill" style="background:${rarBg};color:${rarTxt};font-size:10px;padding:1px 6px;">${w.code} · ${ELEMENT_LABEL[w.element]}</span>
        <span style="font-size:11px;font-weight:900;">${prog.unlocked ? `Lv.${prog.level}` : 'Khóa'}</span>
      </div>

      <button data-weapon-detail="${w.id}" style="display:flex;align-items:center;gap:6px;text-align:left;width:100%;min-height:48px;padding:2px;border-radius:10px;">
        <div style="width:46px;height:46px;border-radius:12px;border:2px solid #3B2010;background:#FFF8EC;padding:3px;flex-shrink:0;">
          ${getSvgMarkup(w.starForms[0].svgPath, w.name)}
        </div>
        <div style="min-width:0;flex:1;">
          <div style="font-size:12px;font-weight:900;line-height:1.25;">${escapeHtml(w.name)}</div>
          <div style="font-size:10px;font-weight:800;color:#78350F;">ATK ${w.baseAtk} · ${w.attackSpeed.toFixed(2)}/s</div>
        </div>
      </button>

      ${
        prog.unlocked
          ? `
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;">
          <button data-upgrade-weapon="${w.id}" class="btn-3d btn-green btn-compact" style="font-size:10px;padding:2px 4px;" ${!canUpgrade ? 'disabled' : ''}>
            ${prog.level >= 15 ? 'MAX' : `Nâng ${upgCost} Xu`}
          </button>
          <button data-equip-weapon="${w.id}" class="btn-3d ${inDeck ? 'btn-cream' : 'btn-blue'} btn-compact" style="font-size:10px;padding:2px 4px;">
            ${appState.selectedDeckSlot !== null ? `Ô ${appState.selectedDeckSlot + 1}` : inDeck ? 'Đang Dùng' : 'Lắp Bộ'}
          </button>
        </div>
      `
          : `
        <button data-unlock-weapon="${w.id}" class="btn-3d btn-gold btn-compact" style="font-size:10px;" ${!canUnlock ? 'disabled' : ''}>
          <span style="width:12px;height:12px;display:inline-block;">${iconLock()}</span>
          <span>Mở ${unlockCost} Xu</span>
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

  return `
    <div class="main-scroll kitchen-floor no-scrollbar">
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
        <button id="btn-open-gacha" class="btn-3d btn-pink" style="font-size:13px;">
          <span style="width:18px;height:18px;display:inline-block;">${iconBox()}</span>
          <span>Xé Túi Mù (${boot.tickets} Vé)</span>
        </button>
        <button id="btn-open-encyclopedia" class="btn-3d btn-navy" style="font-size:13px;">
          <span style="width:18px;height:18px;display:inline-block;">${iconBook()}</span>
          <span>Bách Khoa (24+10)</span>
        </button>
      </div>

      <div class="card" style="padding:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:8px;flex-wrap:wrap;">
          <span style="font-size:13px;font-weight:900;">Bộ Bài 6 Ô Ra Trận</span>
          <div style="display:flex;gap:4px;">
            ${([0, 1, 2] as const)
              .map(
                (idx) =>
                  `<button class="btn-3d ${boot.saveData.activeDeckIndex === idx ? 'btn-gold' : 'btn-cream'}" data-preset="${idx}" style="padding:4px 10px;font-size:11px;">Bộ ${idx + 1}</button>`,
              )
              .join('')}
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;">
          ${deck
            .map((wId, idx) => {
              const w = WEAPON_MAP[wId] ?? WEAPON_MAP.duck;
              const isSelected = appState.selectedDeckSlot === idx;
              const promptPulse = appState.deckPromptActive && appState.selectedDeckSlot === null;
              return `
                <button data-deck-slot="${idx}" class="${promptPulse ? 'hint-green' : ''}" style="min-height:48px;aspect-ratio:1/1.08;border-radius:12px;border:3px solid ${isSelected ? '#1D4ED8' : '#3B2010'};background:${isSelected ? '#DBEAFE' : '#FFF8EC'};display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2px;">
                  <div style="width:28px;height:28px;">${getSvgMarkup(w.starForms[0].svgPath, w.name)}</div>
                  <span style="font-size:9px;font-weight:900;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(w.name.split(' ')[0])}</span>
                </button>
              `;
            })
            .join('')}
        </div>

        <div id="deck-synergy-bar" style="margin-top:8px;padding:6px 8px;border-radius:12px;background:#FFF8EC;border:2px solid #3B2010;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;">
          <span class="pill" style="background:${synergy.reactions.length > 0 ? '#15803D' : '#78716C'};color:#FFFFFF;">
            ${synergy.reactions.length}/5 Phản Ứng: ${synergy.reactions.length > 0 ? synergy.reactions.map((r) => r.name).join(', ') : 'Chưa kích'}
          </span>
          <span class="pill" style="background:${synergy.fusions.length > 0 ? '#BE123C' : '#FFF8EC'};color:${synergy.fusions.length > 0 ? '#FFFFFF' : '#3B2010'};">
            ${synergy.fusions.length} Công Thức 4★: ${synergy.fusions.length > 0 ? synergy.fusions.map((f) => f.name).join(', ') : '0'}
          </span>
        </div>

        ${
          appState.selectedDeckSlot !== null
            ? `<div style="margin-top:6px;font-size:11px;font-weight:900;color:#1D4ED8;">Đang chọn Ô ${appState.selectedDeckSlot + 1}, bấm "Lắp Bộ" ở vũ khí bên dưới!</div>`
            : appState.deckPromptActive
              ? `<div style="margin-top:6px;font-size:11px;font-weight:900;color:#15803D;">Chạm vào 1 trong 6 ô Bộ Bài phía trên trước khi lắp vũ khí mới!</div>`
              : ''
        }
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;">
        <span class="tabular-nums" style="font-size:14px;font-weight:900;">Kho Phụ Kiện (${gearList.length} món · ${boot.dust} Bụi)</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${gearList
          .map((gear) => {
            const pityCount = Math.min(5, gear.pityCounter);
            const gearDustCost = 10 + gear.level * 8;
            const canUpgrade = gear.level < 15 && boot.dust >= gearDustCost;
            const salvageDust = 20 + gear.level * 12;
            const equippedWeapon = WEAPON_MAP[gear.equippedTo ?? 'duck']?.name ?? 'Vịt Cao Su';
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
                        +${gear.atkBonusPct}% Công · +${gear.speedBonusPct}% Tốc · Gắn: ${escapeHtml(equippedWeapon)}
                      </div>
                    </div>
                  </div>
                  <div style="text-align:right;flex-shrink:0;">
                    <div style="font-size:10px;font-weight:900;">Bảo hiểm ${pityCount}/5</div>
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
                  <button data-gear-attach="${gear.id}" class="btn-3d btn-blue btn-compact" style="font-size:11px;">Đổi Gắn</button>
                  <button data-gear-upgrade="${gear.id}" class="btn-3d btn-chili btn-compact" style="font-size:11px;" ${!canUpgrade ? 'disabled' : ''}>
                    ${gear.level >= 15 ? 'MAX +15' : `Đập (${gearDustCost} Bụi)`}
                  </button>
                  <button data-gear-salvage="${gear.id}" class="btn-3d btn-red btn-compact" style="font-size:11px;" ${gearList.length <= 1 ? 'disabled' : ''}>
                    Tách +${salvageDust}
                  </button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
        <span style="font-size:14px;font-weight:900;">Kho 24 Vũ Khí (Chạm xem 1★, 2★, 3★)</span>
        <div style="display:flex;gap:4px;">
          <button id="btn-filter-all" class="btn-3d ${appState.arsenalFilter === 'ALL' ? 'btn-gold' : 'btn-cream'} btn-compact">Tất cả (24)</button>
          <button id="btn-filter-unlocked" class="btn-3d ${appState.arsenalFilter === 'UNLOCKED' ? 'btn-gold' : 'btn-cream'} btn-compact">Đã mở</button>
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
          <span style="font-size:15px;font-weight:900;">Bảng Vàng</span>
        </div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">
          <button id="btn-rank-tower" class="btn-3d ${appState.rankMode === 'tower' ? 'btn-gold' : 'btn-cream'} btn-compact">Top Tháp</button>
          <button id="btn-rank-coop" class="btn-3d ${appState.rankMode === 'coop' ? 'btn-gold' : 'btn-cream'} btn-compact">Top Co-op</button>
          <button id="btn-rank-daily" class="btn-3d ${appState.rankMode === 'daily' ? 'btn-gold' : 'btn-cream'} btn-compact">Top Ngày</button>
        </div>
      </div>

      ${
        appState.rankMode === 'daily'
          ? `
        <div class="card-cream" style="display:flex;flex-direction:column;gap:4px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span style="font-size:13px;font-weight:900;">${escapeHtml(daily.title)}</span>
            <span class="pill" style="background:#0D9488;color:#FFFFFF;">Mã #${daily.seed % 10000}</span>
          </div>
          <div style="font-size:11px;font-weight:800;color:#78350F;">
            Luật ngày: <strong>${escapeHtml(daily.modifierName)}</strong>. ${escapeHtml(daily.modifierDesc)}
          </div>
        </div>
      `
          : ''
      }

      ${
        appState.leaderboardOffline
          ? `<div class="pill" style="align-self:flex-start;background:#FDE68A;">Đang hiện bảng xếp hạng mẫu (chưa nối mạng)</div>`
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
                <div style="font-size:11px;font-weight:700;color:#78350F;">Cùng: ${escapeHtml(entry.partnerNickname)}</div>
              </div>
            </div>
            <span class="pill tabular-nums" style="background:#1E3A8A;color:#FFFFFF;font-size:12px;">
              ${appState.rankMode === 'tower' ? `Tầng ${entry.score}` : appState.rankMode === 'daily' ? `${formatCompact(entry.score)} đ` : `Ch.${entry.score}`}
            </span>
          </div>
        `,
          )
          .join('')}
      </div>

      <div class="card-amber" style="display:flex;align-items:center;justify-content:space-between;">
        <span style="font-size:13px;font-weight:900;">Thành tích của bạn (${escapeHtml(boot.nickname)})</span>
        <span class="pill tabular-nums" style="background:#3B2010;color:#FDE68A;">
          ${appState.rankMode === 'tower' ? `Tầng ${boot.highestTowerFloor}` : appState.rankMode === 'daily' ? `${formatCompact(userDailyBest)} đ` : `Chương ${boot.highestChapter}`}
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
        <span style="font-size:15px;font-weight:900;">Cài Đặt và Hiệu Năng</span>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:13px;font-weight:800;">Âm thanh hiệu ứng</span>
          <button id="btn-set-mute" class="btn-3d ${!s.sfxMuted ? 'btn-green' : 'btn-red'} btn-compact">${s.sfxMuted ? 'ĐANG TẮT' : 'ĐANG BẬT'}</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:13px;font-weight:800;">Tiết kiệm pin (30 khung/giây)</span>
          <button id="btn-set-fps" class="btn-3d ${s.batterySaver30Fps ? 'btn-chili' : 'btn-cream'} btn-compact">${s.batterySaver30Fps ? '30 FPS' : '60 FPS'}</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:13px;font-weight:800;">Tự ghép 1★ lên 2★ (Tháp)</span>
          <button id="btn-set-automerge" class="btn-3d ${s.autoMergeTower ? 'btn-green' : 'btn-cream'} btn-compact">${s.autoMergeTower ? 'BẬT' : 'TẮT'}</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:13px;font-weight:800;">Tự lặp tầng Tháp</span>
          <button id="btn-set-autoloop" class="btn-3d ${s.loopTowerFloor ? 'btn-blue' : 'btn-cream'} btn-compact">${s.loopTowerFloor ? 'BẬT' : 'TẮT'}</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:13px;font-weight:800;">Giảm Rung và Chớp</span>
          <button id="btn-set-reducemotion" class="btn-3d ${s.reduceMotion ? 'btn-teal' : 'btn-cream'} btn-compact">${s.reduceMotion ? 'BẬT' : 'TẮT'}</button>
        </div>
      </div>

      <div class="card" style="display:flex;flex-direction:column;gap:8px;">
        <span style="font-size:14px;font-weight:900;">Biệt Danh và Đồng Bộ Đám Mây</span>
        <div style="display:flex;gap:6px;">
          <input id="input-nickname" maxlength="24" value="${escapeHtml(boot.nickname)}" />
          <button id="btn-save-nick" class="btn-3d btn-gold" style="white-space:nowrap;">Lưu Tên</button>
        </div>
        <div style="font-size:11px;font-weight:800;color:#78350F;">
          Trạng thái: <strong>${syncStatus === 'cloud_ok' ? 'Đã đồng bộ đám mây' : 'Lưu trên máy (chưa nối mạng)'}</strong> · Bản lưu v.${boot.saveVersion}
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
          <button id="btn-manual-sync" class="btn-3d btn-green" style="font-size:12px;">
            <span style="width:16px;height:16px;display:inline-block;">${iconRefresh()}</span>
            <span>Đồng Bộ Ngay</span>
          </button>
          <button id="btn-set-ftue" class="btn-3d btn-cream" style="font-size:12px;">Chơi Lại Tân Thủ 60s</button>
        </div>
      </div>

      <div class="card-cream" style="display:flex;flex-direction:column;gap:6px;">
        <span style="font-size:14px;font-weight:900;">Phím Tắt PC Trong Trận</span>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 10px;font-size:11px;font-weight:800;color:#78350F;">
          <div><strong>Space</strong>: Triệu hồi</div>
          <div><strong>1 / 2</strong>: Chọn Viện Trợ</div>
          <div><strong>P</strong>: Đổi mục tiêu trụ</div>
          <div><strong>S</strong>: Bán trụ đang chọn</div>
          <div><strong>Q</strong>: Kích Siêu Chảo</div>
          <div><strong>E</strong>: Gọi đợt sớm (+15g)</div>
          <div><strong>Esc</strong>: Bỏ chọn / Thoát</div>
        </div>
      </div>
    </div>
  `;
}

export function renderBottomNav(): string {
  const tabs: Array<{ id: LobbyTab; label: string; icon: string }> = [
    { id: 'home', label: 'Vườn Nhà', icon: iconHome() },
    { id: 'coop', label: 'Ghép Co-op', icon: iconUsers() },
    { id: 'arsenal', label: 'Tủ Đồ', icon: iconShield() },
    { id: 'rank', label: 'Bảng Vàng', icon: iconTrophy() },
    { id: 'settings', label: 'Cài Đặt', icon: iconGear() },
  ];
  return `
    <nav class="bottom-nav" aria-label="Điều hướng chính">
      ${tabs
        .map(
          (t) => `
        <button class="nav-btn ${appState.lobbyTab === t.id ? 'is-active' : ''}" data-nav-tab="${t.id}">
          <span style="width:20px;height:20px;display:block;">${t.icon}</span>
          <span>${t.label}</span>
        </button>
      `,
        )
        .join('')}
    </nav>
  `;
}
