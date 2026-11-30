import {
  type AnyTowerId,
  type BootResponse,
  type DailyChallengeInfo,
  type ElementType,
  type FusionId,
  type FusionRecipeDef,
  type GearItem,
  type LeaderboardEntry,
  type LeaderboardMode,
  type MatchState,
  type OccupiedCell,
  type ReactionDef,
  type SupportedLocale,
  type ViewportTransform,
  type WeaponId,
  type WeaponRarity,
} from '@shared/protocol';
import {
  FUSIONS,
  FUSION_MAP,
  REACTIONS,
  WEAPON_MAP,
  findFusionRecipe,
} from '@shared/data/weapons';
import { WORLD_H, WORLD_W } from '@shared/constants';
import { getMapLayout } from '@shared/data/maps';
import {
  buildWavePreview,
  calculateSellRefund,
  computeViewportTransform,
  getSlotPosition,
} from '@shared/engine/simulation';
import {
  getCatalog,
  getFusionText,
  getLocale,
  getQuestStepTitle,
  getWeaponText,
  normalizeLocale,
  setLocale,
} from '@shared/i18n';

export { buildWavePreview, calculateSellRefund };
import { CoopClient, type CoopConnectionMode, type CoopPartnerSnapshot } from '../network/coopClient';
import { computeDailyMenuConfig, saveCachedProfile } from '../storage/localStore';

export type LobbyTab = 'home' | 'coop' | 'arsenal' | 'rank' | 'settings';

export type ModalKind =
  | null
  | 'account'
  | 'gems'
  | 'gacha'
  | 'encyclopedia'
  | 'weapon_detail'
  | 'inspect'
  | 'battle_buffs'
  | 'confirm_exit'
  | 'result';

export interface CanvasPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  ageMs: number;
  durMs: number;
}

export interface CanvasRing {
  x: number;
  y: number;
  maxR: number;
  color: string;
  ageMs: number;
  durMs: number;
  label?: string;
}

export interface CanvasBeam {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  ageMs: number;
  durMs: number;
}

export interface CanvasTelegraph {
  x: number;
  y: number;
  hintKey: string;
  ageMs: number;
  durMs: number;
}

export interface CanvasPartnerShot {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  ageMs: number;
  durMs: number;
  color: string;
  element: ElementType;
  size: number;
}

export interface AppState {
  boot: BootResponse | null;
  online: boolean;
  screen: 'lobby' | 'battle';
  lobbyTab: LobbyTab;
  selectedChapterId: number;
  selectedDeckSlot: number | null;
  deckPromptActive: boolean;
  detailWeaponId: WeaponId | null;
  weaponStarPreview: Record<string, 1 | 2 | 3>;
  arsenalFilter: 'ALL' | 'UNLOCKED';
  encyclopediaTab: 'WEAPONS' | 'FUSIONS' | 'REACTIONS';
  rankMode: LeaderboardMode;
  leaderboard: LeaderboardEntry[];
  leaderboardOffline: boolean;
  dailyChallenge: DailyChallengeInfo;
  modal: ModalKind;
  gachaResults: Array<{
    skinId: string;
    label: string;
    rarity: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
    isDuplicate: boolean;
    dustGain: number;
  }>;
  gachaAnimating: boolean;
  petAnimating: boolean;
  capyLastPetDay: string | null;
  toastText: string | null;
  toastTimer: number | null;
  roomCodeInput: string;
  coupleCodeInput: string;
  activeRoomCode: string | null;
  coopMode: CoopConnectionMode;
  coopPartner: CoopPartnerSnapshot;

  language: SupportedLocale;
  viewportTransform: ViewportTransform;

  // Battle runtime
  match: MatchState | null;
  matchSpeed: 1 | 2 | 3;
  selectedBoardIdx: number | null;
  selectedReinforceSlot: 0 | 1 | null;
  ftueStep: 1 | 2 | 3 | 4;
  ftueSummons: number;
  lastBonkBannerUntilMs: number;
  lastReactionBanner: { text: string; untilMs: number } | null;
  autoMergeAccumMs: number;
  towerLoopCountdownSec: number | null;
  resultRewards: {
    coins: number;
    gems: number;
    dust: number;
    tickets: number;
    newGear?: GearItem;
    title: string;
    ratePct?: 100 | 25;
    dailyScore?: number;
  } | null;
}

export const WEAPON_UNLOCK_COST: Record<WeaponRarity, number> = {
  COMMON: 300,
  RARE: 600,
  EPIC: 1200,
  LEGENDARY: 2400,
};

export const QUEST_STEPS: Array<{ title: string; rewardCoins: number }> = [
  { title: '1/7 Hoàn thành 60s Tân Thủ', rewardCoins: 200 },
  { title: '2/7 Nâng 1 vũ khí lên Lv.2 trong Tủ Đồ', rewardCoins: 220 },
  { title: '3/7 Đánh thắng Chương 1 Phòng Bếp', rewardCoins: 260 },
  { title: '4/7 Cường hóa Phụ Kiện 1 lần', rewardCoins: 280 },
  { title: '5/7 Thử 1 trận Ghép Co-op hoặc Tháp Vô Tri', rewardCoins: 300 },
  { title: '6/7 Xé Túi Mù sưu tầm Skin mới', rewardCoins: 320 },
  { title: '7/7 Đạt 4 sao Đột Biến trong trận', rewardCoins: 500 },
];

export const CAPY_QUOTES = [
  'Capy Quýt: Bình tĩnh, chuyện gì khó đã có Nồi Thịt Kho lo!',
  'Capy Quýt: Quýt trên đầu rất thơm, đừng làm rơi nha!',
  'Capy Quýt: Ghép 3 sao Vịt + Quạt để gọi Bão Vịt 4 sao!',
];

export const coopClient = new CoopClient();

export const appState: AppState = {
  boot: null,
  online: false,
  screen: 'lobby',
  lobbyTab: 'home',
  selectedChapterId: 1,
  selectedDeckSlot: null,
  deckPromptActive: false,
  detailWeaponId: null,
  weaponStarPreview: {},
  arsenalFilter: 'ALL',
  encyclopediaTab: 'WEAPONS',
  rankMode: 'tower',
  leaderboard: [],
  leaderboardOffline: true,
  dailyChallenge: computeDailyMenuConfig(),
  modal: null,
  gachaResults: [],
  gachaAnimating: false,
  petAnimating: false,
  capyLastPetDay: null,
  toastText: null,
  toastTimer: null,
  roomCodeInput: '',
  coupleCodeInput: '',
  activeRoomCode: null,
  coopMode: 'BOT_GOI_OM',
  coopPartner: { ...coopClient.snapshot },

  language: getLocale(),
  viewportTransform: computeViewportTransform(WORLD_W, WORLD_H),
  match: null,
  matchSpeed: 1,
  selectedBoardIdx: null,
  selectedReinforceSlot: null,
  ftueStep: 1,
  ftueSummons: 0,
  lastBonkBannerUntilMs: 0,
  lastReactionBanner: null,
  autoMergeAccumMs: 0,
  towerLoopCountdownSec: null,
  resultRewards: null,
};

export const vfx = {
  partnerShots: [] as CanvasPartnerShot[],
  beams: [] as CanvasBeam[],
  telegraphs: [] as CanvasTelegraph[],
  popups: [] as CanvasPopup[],
  rings: [] as CanvasRing[],
  enemyAnim: new Map<
    string,
    { rx: number; ry: number; vx: number; vy: number; facingX: number; hitUntilMs: number }
  >(),
};

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.floor(n).toLocaleString('vi-VN');
}

export function clearToast(): void {
  if (appState.toastTimer !== null) {
    window.clearTimeout(appState.toastTimer);
    appState.toastTimer = null;
  }
  appState.toastText = null;
  const existing = document.getElementById('app-toast');
  if (existing) existing.remove();
}

export function renderToastOnly(): void {
  const existing = document.getElementById('app-toast');
  if (!appState.toastText) {
    if (existing) existing.remove();
    return;
  }
  const appEl = document.getElementById('app');
  if (!appEl) return;
  const cls = appState.screen === 'battle' ? 'toast-banner is-battle' : 'toast-banner';
  if (existing) {
    existing.className = cls;
    const inner = existing.querySelector('.toast-inner');
    if (inner) inner.textContent = appState.toastText;
    return;
  }
  const toast = document.createElement('div');
  toast.id = 'app-toast';
  toast.className = cls;
  toast.innerHTML = `<div class="toast-inner">${escapeHtml(appState.toastText)}</div>`;
  appEl.appendChild(toast);
}

export function showToast(text: string): void {
  appState.toastText = text;
  if (appState.toastTimer !== null) {
    window.clearTimeout(appState.toastTimer);
  }
  appState.toastTimer = window.setTimeout(() => {
    appState.toastText = null;
    appState.toastTimer = null;
    renderToastOnly();
  }, 2400);
  renderToastOnly();
}

const LANG_LS_KEY = 'chd_lang';

export function getQuestSteps(): Array<{ title: string; rewardCoins: number }> {
  return QUEST_STEPS.map((q, idx) => ({
    title: getQuestStepTitle(idx) || q.title,
    rewardCoins: q.rewardCoins,
  }));
}

export function getCapyQuotes(): string[] {
  const quotes = getCatalog().capyQuotes;
  return quotes.length > 0 ? [...quotes] : CAPY_QUOTES;
}

export function initAppLocale(boot: BootResponse): SupportedLocale {
  let picked: SupportedLocale = 'vi';
  if (typeof window !== 'undefined') {
    const urlLang = new URLSearchParams(window.location.search).get('lang');
    if (urlLang) {
      picked = normalizeLocale(urlLang);
    } else if (boot.saveData.settings.language) {
      picked = normalizeLocale(boot.saveData.settings.language);
    } else {
      try {
        const ls = localStorage.getItem(LANG_LS_KEY);
        if (ls) picked = normalizeLocale(ls);
      } catch {
        // Ignore blocked localStorage.
      }
    }
  } else if (boot.saveData.settings.language) {
    picked = normalizeLocale(boot.saveData.settings.language);
  }

  setLocale(picked);
  appState.language = picked;
  appState.dailyChallenge = computeDailyMenuConfig(undefined, picked);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = picked;
  }
  return picked;
}

export function applyLocaleChange(nextLang: SupportedLocale): SupportedLocale {
  const normalized = normalizeLocale(nextLang);
  setLocale(normalized);
  appState.language = normalized;
  appState.dailyChallenge = computeDailyMenuConfig(undefined, normalized);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = normalized;
  }
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(LANG_LS_KEY, normalized);
    } catch {
      // Ignore blocked localStorage.
    }
  }
  if (appState.boot) {
    appState.boot.saveData.settings.language = normalized;
    persistLocal(true);
  }
  return normalized;
}

export function getTowerDisplay(towerId: AnyTowerId, stars: 1 | 2 | 3 | 4): {
  name: string;
  svgPath: string;
  element: ElementType;
  baseAtk: number;
  attackSpeed: number;
  rangePx: number;
  critChance: number;
  critMult: number;
  ccSummary: string;
} {
  if (stars === 4 && FUSION_MAP[towerId as FusionId]) {
    const f = FUSION_MAP[towerId as FusionId];
    const fTxt = getFusionText(f.id);
    return {
      name: fTxt.name,
      svgPath: f.svgPath,
      element: f.element,
      baseAtk: f.baseAtk,
      attackSpeed: f.attackSpeed,
      rangePx: f.rangePx,
      critChance: 0.25,
      critMult: 2.2,
      ccSummary: fTxt.ultimateDesc,
    };
  }
  const w = WEAPON_MAP[towerId as WeaponId] ?? WEAPON_MAP.duck;
  const wTxt = getWeaponText(w.id);
  const starIdx = Math.min(2, Math.max(0, stars - 1));
  const form = w.starForms[starIdx];
  const formTxt = wTxt.starForms[starIdx] ?? form;
  return {
    name: formTxt.name,
    svgPath: form.svgPath,
    element: w.element,
    baseAtk: w.baseAtk,
    attackSpeed: w.attackSpeed,
    rangePx: form.attackRangePx,
    critChance: w.critChance,
    critMult: w.critMult,
    ccSummary: wTxt.ccSummary,
  };
}

export function canMergeCells(a: OccupiedCell | null, b: OccupiedCell | null): 'STAR' | 'FUSION' | null {
  if (!a || !b) return null;
  if (a.towerId === b.towerId && a.stars === b.stars && a.stars < 3) {
    return 'STAR';
  }
  if (a.stars === 3 && b.stars === 3 && a.towerId !== b.towerId) {
    const recipe = findFusionRecipe(a.towerId as WeaponId, b.towerId as WeaponId);
    if (recipe) return 'FUSION';
  }
  return null;
}

export function isCoopOrFtue(m: MatchState): boolean {
  return m.mode === 'COOP' || m.mode === 'FTUE';
}

export function analyzeDeckSynergy(deck: WeaponId[]): {
  reactions: ReactionDef[];
  fusions: FusionRecipeDef[];
} {
  const els = new Set<ElementType>();
  for (const id of deck) {
    const w = WEAPON_MAP[id];
    if (w) els.add(w.element);
  }
  const reactions = REACTIONS.filter((r) => els.has(r.trigger[0]) && els.has(r.trigger[1]));
  const deckSet = new Set<WeaponId>(deck);
  const fusions = FUSIONS.filter((f) => deckSet.has(f.ingredientA) && deckSet.has(f.ingredientB));
  return { reactions, fusions };
}

export function rollLootGear(mode: MatchState['mode'], chapterId: number): GearItem {
  const slots: Array<GearItem['slot']> = ['HANDLE', 'SPICE', 'CHARM'];
  const slotNames: Record<GearItem['slot'], string[]> = {
    HANDLE: ['Tay Cầm Chống Trượt', 'Quai Dép Thép', 'Cán Chổi Phượng Hoàng'],
    SPICE: ['Ớt Bột Vô Tri', 'Nước Mắm Cốt Nhĩ', 'Sa Tế Gian Bếp'],
    CHARM: ['Bùa Mèo May Mắn', 'Móc Khóa Vịt Vàng', 'Quả Quýt Capybara'],
  };
  const slot = slots[Math.floor(Math.random() * slots.length)];
  const rRoll = Math.random();
  const rarity: GearItem['rarity'] =
    mode === 'COOP' && rRoll < 0.25
      ? 'EPIC'
      : rRoll < 0.65 || mode === 'COOP'
        ? 'RARE'
        : 'COMMON';
  const baseAtk = rarity === 'EPIC' ? 14 : rarity === 'RARE' ? 10 : 6;
  const baseSpd = rarity === 'EPIC' ? 7 : rarity === 'RARE' ? 5 : 3;
  const names = slotNames[slot];
  const name = names[(chapterId + Math.floor(Math.random() * names.length)) % names.length];
  return {
    id: `gear_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
    name,
    slot,
    rarity,
    level: 1,
    pityCounter: 0,
    atkBonusPct: baseAtk,
    speedBonusPct: baseSpd,
    equippedTo: 'duck',
  };
}

export function getAfkStats(boot: BootResponse): { minutes: number; coins: number; dust: number; bonusPct: number } {
  const now = Date.now();
  const elapsedMs = Math.max(0, Math.min(12 * 3600 * 1000, now - boot.saveData.afkClaimedAtMs));
  const minutes = Math.floor(elapsedMs / 60_000);
  const coupleBonus = boot.saveData.coupleCode ? 0.25 : 0;
  const petBonus = now - boot.saveData.petInteractAtMs < 3600 * 1000 ? 0.15 : 0;
  const mult = 1 + coupleBonus + petBonus;
  const coins = Math.max(15, Math.floor((minutes * 4.5 + boot.highestChapter * 20) * mult));
  const dust = Math.max(2, Math.floor((minutes * 0.25 + boot.highestTowerFloor * 0.5) * mult));
  return {
    minutes,
    coins,
    dust,
    bonusPct: Math.round((coupleBonus + petBonus) * 100),
  };
}

export function computeDailyScore(m: MatchState): number {
  const wavePts = m.wave * 420;
  const hpPts = m.houseHp * 35;
  const killPts = m.enemiesDefeated * 18;
  const reactionPts = m.reactionsTriggered * 65;
  const dmgPts = Math.min(2500, Math.floor(m.totalDamageDealt / 30));
  const clearBonus = m.isVictory ? 1500 : 0;
  return Math.max(0, Math.round(wavePts + hpPts + killPts + reactionPts + dmgPts + clearBonus));
}

export function persistLocal(pendingSync = true): void {
  if (!appState.boot) return;
  saveCachedProfile(appState.boot, pendingSync).catch(() => {});
}

export function advanceQuestIf(stepExpected: number, bonusCoins = 0): void {
  if (!appState.boot) return;
  if (appState.boot.saveData.questStep === stepExpected) {
    appState.boot.saveData.questStep = Math.min(8, stepExpected + 1);
    appState.boot.coins += bonusCoins || QUEST_STEPS[stepExpected - 1]?.rewardCoins || 200;
    persistLocal(true);
  }
}

export function getSlotCenterWu(slotIdx: number, chapterId?: number): { x: number; y: number } {
  const chId = chapterId ?? appState.match?.chapterId ?? 1;
  return getSlotPosition(slotIdx, chId);
}

export function getPartnerSlotCenterWu(partnerSlot: number): { x: number; y: number } {
  const layout = getMapLayout(appState.match?.chapterId ?? 1);
  const mr = layout.partnerMiniRect;
  const miniCount = appState.coopPartner.miniTowers.length;
  const offsetWu = (partnerSlot - (miniCount - 1) / 2) * 32;
  return { x: mr.x + mr.w * 0.5 + offsetWu, y: mr.y + mr.h * 0.5 };
}

export function getSlotCenterNorm(slotIdx: number): { x: number; y: number } {
  const p = getSlotCenterWu(slotIdx);
  return { x: p.x / WORLD_W, y: p.y / WORLD_H };
}

export function getPartnerSlotCenterNorm(partnerSlot: number): { x: number; y: number } {
  const p = getPartnerSlotCenterWu(partnerSlot);
  return { x: p.x / WORLD_W, y: p.y / WORLD_H };
}
