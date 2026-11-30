import {
  ALL_WEAPON_IDS,
  createDefaultSaveData,
  type BootResponse,
  type DailyChallengeInfo,
  type GearItem,
  type LeaderboardEntry,
  type LeaderboardMode,
  type PlayerSaveData,
  type SyncRequest,
} from '@shared/protocol';
import { computeDailyMenuConfig } from '@shared/engine/simulation';
import { getLocale } from '@shared/i18n';

export { computeDailyMenuConfig };

const DB_NAME = 'coop_house_defense_v1';
const STORE_NAME = 'profile';
const PROFILE_KEY = 'active_profile';
const LS_FALLBACK_KEY = 'coop_house_defense_v1_profile';

export interface CachedProfileRecord {
  boot: BootResponse;
  pendingSync: boolean;
  lastSavedAtMs: number;
}

export type SyncStatusKind = 'cloud_ok' | 'offline_local' | 'syncing' | 'pending';

export interface GachaResultItem {
  skinId: string;
  label: string;
  rarity: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
  isDuplicate: boolean;
  dustGain: number;
}

export interface GachaResponse {
  ok: boolean;
  offlineFallback?: boolean;
  boot: BootResponse;
  items: GachaResultItem[];
  message?: string;
}

export interface GearUpgradeResponse {
  ok: boolean;
  offlineFallback?: boolean;
  upgraded: boolean;
  pityTriggered: boolean;
  boot: BootResponse;
  gear: GearItem;
  message?: string;
}

export interface CoupleInfo {
  ok: boolean;
  offlineFallback?: boolean;
  coupleCode: string;
  partnerNickname: string | null;
  dailyMealClaimedToday: boolean;
  bonusPct: number;
  message?: string;
}

let currentRecord: CachedProfileRecord | null = null;
let currentSyncStatus: SyncStatusKind = 'offline_local';
let beaconInstalled = false;
let syncQueue: Promise<unknown> = Promise.resolve();
const latestCloudCheckpoint = new Map<string, { saveVersion: number; stateSig: string }>();

function recordCloudCheckpoint(boot: BootResponse | null | undefined): void {
  if (!boot || !boot.playerId || boot.playerId === 'local_guest_01' || boot.recoveryCode === 'VIT-LOCAL-01') {
    return;
  }
  if (!boot.stateSig || typeof boot.saveVersion !== 'number' || boot.saveVersion < 1) {
    return;
  }
  const prev = latestCloudCheckpoint.get(boot.playerId);
  if (!prev || boot.saveVersion > prev.saveVersion || (boot.saveVersion === prev.saveVersion && boot.stateSig !== prev.stateSig)) {
    latestCloudCheckpoint.set(boot.playerId, {
      saveVersion: boot.saveVersion,
      stateSig: boot.stateSig,
    });
  }
}

function normalizeBootVersion(boot: BootResponse): BootResponse {
  if (!boot.playerId || boot.playerId === 'local_guest_01' || boot.recoveryCode === 'VIT-LOCAL-01') {
    return boot;
  }
  const cp = latestCloudCheckpoint.get(boot.playerId);
  const rec =
    currentRecord && currentRecord.boot.playerId === boot.playerId ? currentRecord.boot : null;

  let bestVersion = boot.saveVersion;
  let bestSig = boot.stateSig;
  if (cp && cp.saveVersion > bestVersion) {
    bestVersion = cp.saveVersion;
    bestSig = cp.stateSig;
  }
  if (rec && rec.saveVersion > bestVersion) {
    bestVersion = rec.saveVersion;
    bestSig = rec.stateSig;
  }
  if (bestVersion !== boot.saveVersion || bestSig !== boot.stateSig) {
    return {
      ...boot,
      saveVersion: bestVersion,
      stateSig: bestSig,
    };
  }
  return boot;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLocalStorageFallback(): CachedProfileRecord | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedProfileRecord;
  } catch {
    return null;
  }
}

function writeLocalStorageFallback(record: CachedProfileRecord): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(record));
    }
  } catch {
    // Ignore storage quota errors in restricted browsing contexts.
  }
}

export async function loadCachedProfile(): Promise<CachedProfileRecord | null> {
  if (currentRecord) {
    recordCloudCheckpoint(currentRecord.boot);
    return currentRecord;
  }
  const db = await openDb();
  if (!db) {
    currentRecord = readLocalStorageFallback();
    recordCloudCheckpoint(currentRecord?.boot);
    return currentRecord;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(PROFILE_KEY);
      req.onsuccess = () => {
        const val = (req.result as CachedProfileRecord | undefined) ?? readLocalStorageFallback();
        currentRecord = val ?? null;
        recordCloudCheckpoint(currentRecord?.boot);
        resolve(currentRecord);
      };
      req.onerror = () => {
        currentRecord = readLocalStorageFallback();
        recordCloudCheckpoint(currentRecord?.boot);
        resolve(currentRecord);
      };
    } catch {
      currentRecord = readLocalStorageFallback();
      recordCloudCheckpoint(currentRecord?.boot);
      resolve(currentRecord);
    }
  });
}

export async function saveCachedProfile(
  boot: BootResponse,
  pendingSync = true,
): Promise<CachedProfileRecord> {
  const safeBoot = normalizeBootVersion(boot);
  const record: CachedProfileRecord = {
    boot: safeBoot,
    pendingSync,
    lastSavedAtMs: Date.now(),
  };
  currentRecord = record;
  writeLocalStorageFallback(record);

  const db = await openDb();
  if (!db) return record;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record, PROFILE_KEY);
      req.onsuccess = () => resolve(record);
      req.onerror = () => resolve(record);
    } catch {
      resolve(record);
    }
  });
}

export function createOfflineGuestBoot(nickname = 'Bếp Trưởng'): BootResponse {
  const now = Date.now();
  return {
    playerId: 'local_guest_01',
    nickname,
    recoveryCode: 'VIT-LOCAL-01',
    hasPin: false,
    googleLinked: false,
    coins: 650,
    gems: 80,
    dust: 160,
    tickets: 5,
    highestChapter: 1,
    highestTowerFloor: 1,
    saveData: createDefaultSaveData(now),
    saveVersion: 1,
    stateSig: 'local-offline-sig',
    serverTimeMs: now,
  };
}

async function fetchJsonSafe<T>(url: string, init?: RequestInit): Promise<T | null> {
  const res = await fetchJsonWithStatus<T>(url, init);
  return res.data;
}

async function fetchJsonWithStatus<T>(
  url: string,
  init?: RequestInit,
): Promise<{ status: number; data: T | null }> {
  try {
    const res = await fetch(url, {
      credentials: 'include',
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? ((await res.json()) as T) : null;
    if (!res.ok) return { status: res.status, data: null };
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

export function getSyncStatus(): SyncStatusKind {
  return currentSyncStatus;
}

export async function bootAuth(preferredNickname?: string): Promise<{
  boot: BootResponse;
  online: boolean;
}> {
  const cached = await loadCachedProfile();
  const payload = {
    nickname: preferredNickname || cached?.boot.nickname,
  };

  const remote = await fetchJsonSafe<BootResponse>('/api/auth/boot', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (remote && remote.playerId && remote.saveData) {
    recordCloudCheckpoint(remote);
    let chosen = remote;
    if (
      cached &&
      cached.boot.playerId === remote.playerId &&
      cached.boot.saveVersion > remote.saveVersion
    ) {
      chosen = cached.boot;
    }
    currentSyncStatus = 'cloud_ok';
    await saveCachedProfile(chosen, false);
    return { boot: chosen, online: true };
  }

  currentSyncStatus = 'offline_local';
  if (cached?.boot) {
    return { boot: cached.boot, online: false };
  }
  const fallback = createOfflineGuestBoot(preferredNickname || 'Bếp Trưởng');
  await saveCachedProfile(fallback, true);
  return { boot: fallback, online: false };
}

function buildSyncRequest(boot: BootResponse): SyncRequest {
  const active = normalizeBootVersion(boot);
  return {
    playerId: active.playerId,
    nickname: active.nickname,
    coins: Math.max(0, Math.floor(active.coins)),
    gems: Math.max(0, Math.floor(active.gems)),
    dust: Math.max(0, Math.floor(active.dust)),
    tickets: Math.max(0, Math.floor(active.tickets)),
    highestChapter: Math.max(1, Math.floor(active.highestChapter)),
    highestTowerFloor: Math.max(1, Math.floor(active.highestTowerFloor)),
    saveData: active.saveData,
    saveVersion: active.saveVersion,
    stateSig: active.stateSig,
  };
}

async function syncNowInner(boot: BootResponse): Promise<{ ok: boolean; boot: BootResponse }> {
  const effectiveBoot = normalizeBootVersion(boot);

  await saveCachedProfile(effectiveBoot, true);
  if (effectiveBoot.playerId === 'local_guest_01' || effectiveBoot.recoveryCode === 'VIT-LOCAL-01') {
    currentSyncStatus = 'offline_local';
    return { ok: false, boot: effectiveBoot };
  }

  currentSyncStatus = 'syncing';
  const req = buildSyncRequest(effectiveBoot);
  const res = await fetchJsonWithStatus<{
    ok?: boolean;
    saveVersion?: number;
    stateSig?: string;
  }>('/api/sync', {
    method: 'POST',
    body: JSON.stringify(req),
  });

  if (res.data?.ok && typeof res.data.saveVersion === 'number' && typeof res.data.stateSig === 'string') {
    const updated: BootResponse = {
      ...effectiveBoot,
      saveVersion: res.data.saveVersion,
      stateSig: res.data.stateSig,
      serverTimeMs: Date.now(),
    };
    recordCloudCheckpoint(updated);
    boot.saveVersion = updated.saveVersion;
    boot.stateSig = updated.stateSig;
    currentSyncStatus = 'cloud_ok';
    await saveCachedProfile(updated, false);
    return { ok: true, boot: updated };
  }

  // Handle 409 optimistic version conflict cleanly by pulling server state and merging higher local progression
  if (res.status === 409) {
    const fresh = await fetchJsonSafe<BootResponse>('/api/auth/boot', {
      method: 'POST',
      body: JSON.stringify({ nickname: effectiveBoot.nickname }),
    });
    if (fresh && fresh.playerId && fresh.saveData) {
      recordCloudCheckpoint(fresh);
      const merged: BootResponse = {
        ...fresh,
        coins: Math.max(fresh.coins, effectiveBoot.coins),
        gems: Math.max(fresh.gems, effectiveBoot.gems),
        dust: Math.max(fresh.dust, effectiveBoot.dust),
        tickets: Math.max(fresh.tickets, effectiveBoot.tickets),
        highestChapter: Math.max(fresh.highestChapter, effectiveBoot.highestChapter),
        highestTowerFloor: Math.max(fresh.highestTowerFloor, effectiveBoot.highestTowerFloor),
        saveData: {
          ...fresh.saveData,
          ftueCompleted: fresh.saveData.ftueCompleted || effectiveBoot.saveData.ftueCompleted,
          questStep: Math.max(fresh.saveData.questStep, effectiveBoot.saveData.questStep),
        },
      };
      boot.saveVersion = merged.saveVersion;
      boot.stateSig = merged.stateSig;
      currentSyncStatus = 'cloud_ok';
      await saveCachedProfile(merged, false);
      return { ok: true, boot: merged };
    }
  }

  currentSyncStatus = 'pending';
  return { ok: false, boot: effectiveBoot };
}

export function syncNow(boot: BootResponse): Promise<{ ok: boolean; boot: BootResponse }> {
  const task = syncQueue.then(
    () => syncNowInner(boot),
    () => syncNowInner(boot),
  );
  syncQueue = task.catch(() => {});
  return task;
}

export function installVisibilityBeacon(getCurrentBoot: () => BootResponse | null): void {
  if (beaconInstalled || typeof document === 'undefined') return;
  beaconInstalled = true;

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    const boot = getCurrentBoot();
    if (!boot) return;
    saveCachedProfile(boot, true).catch(() => {});

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.sendBeacon === 'function' &&
      boot.recoveryCode !== 'VIT-LOCAL-01'
    ) {
      const payload = JSON.stringify(buildSyncRequest(boot));
      navigator.sendBeacon('/api/sync', new Blob([payload], { type: 'application/json' }));
    }
  });
}

export async function setPinApi(
  boot: BootResponse,
  pin: string,
): Promise<{ ok: boolean; boot: BootResponse; message: string }> {
  const cleanPin = pin.trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    return { ok: false, boot, message: 'PIN phải gồm đúng 4 chữ số!' };
  }

  const remote = await fetchJsonSafe<{ ok?: boolean; hasPin?: boolean }>('/api/auth/pin', {
    method: 'POST',
    body: JSON.stringify({ playerId: boot.playerId, pin: cleanPin }),
  });

  if (remote?.ok) {
    const next = { ...boot, hasPin: true };
    await saveCachedProfile(next, false);
    return { ok: true, boot: next, message: 'Đã cài PIN bảo vệ 4 số lên đám mây!' };
  }

  const next = { ...boot, hasPin: true };
  await saveCachedProfile(next, true);
  return { ok: true, boot: next, message: 'Đã lưu PIN trên máy (chưa nối mạng).' };
}

export async function recoverAccountApi(
  recoveryCode: string,
  pin: string,
): Promise<{ ok: boolean; boot?: BootResponse; message: string }> {
  const remote = await fetchJsonSafe<BootResponse>('/api/auth/recover', {
    method: 'POST',
    body: JSON.stringify({
      recoveryCode: recoveryCode.trim().toUpperCase(),
      pin: pin.trim(),
    }),
  });

  if (remote && remote.playerId && remote.saveData) {
    recordCloudCheckpoint(remote);
    currentSyncStatus = 'cloud_ok';
    await saveCachedProfile(remote, false);
    return { ok: true, boot: remote, message: 'Đã khôi phục tài khoản thành công!' };
  }

  return {
    ok: false,
    message: 'Mã khôi phục / PIN chưa khớp hoặc server chưa kết nối.',
  };
}

export async function linkGoogleApi(
  boot: BootResponse,
  emailNickname = 'Bếp Trưởng Google',
): Promise<{ ok: boolean; boot: BootResponse; message: string }> {
  const remote = await fetchJsonSafe<BootResponse>('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({
      playerId: boot.playerId,
      googleSub: `google_${boot.playerId}`,
      emailNickname,
    }),
  });

  if (remote && remote.playerId && remote.saveData) {
    recordCloudCheckpoint(remote);
    currentSyncStatus = 'cloud_ok';
    await saveCachedProfile(remote, false);
    return { ok: true, boot: remote, message: 'Đã gắn Google 1 chạm vào đám mây!' };
  }

  const next = { ...boot, googleLinked: true };
  await saveCachedProfile(next, true);
  return {
    ok: true,
    boot: next,
    message: 'Đã liên kết Google trên máy (chưa nối mạng).',
  };
}

interface WorkerGachaReward {
  kind: 'WEAPON_UNLOCK' | 'SKIN' | 'SKIN_DUPLICATE';
  id: string;
  isNew: boolean;
  pityBonusXp: number;
}

interface WorkerGachaResponse {
  ok: boolean;
  saveData: PlayerSaveData;
  saveVersion: number;
  stateSig: string;
  ticketsRemaining?: number;
  rewards: WorkerGachaReward[];
}

export async function pullGachaApi(boot: BootResponse, count: 1 | 5): Promise<GachaResponse> {
  if (boot.tickets < count) {
    return { ok: false, boot, items: [], message: `Cần ${count} Vé Túi Mù!` };
  }

  const activeBoot = normalizeBootVersion(boot);
  const remote =
    activeBoot.recoveryCode === 'VIT-LOCAL-01'
      ? null
      : await fetchJsonSafe<WorkerGachaResponse>('/api/action/gacha', {
          method: 'POST',
          body: JSON.stringify({
            playerId: activeBoot.playerId,
            ticketsToSpend: count,
            ticketsAvailable: activeBoot.tickets,
            saveData: activeBoot.saveData,
            saveVersion: activeBoot.saveVersion,
            stateSig: activeBoot.stateSig,
          }),
        });

  if (remote?.ok && remote.saveData) {
    const nextBoot: BootResponse = {
      ...activeBoot,
      tickets: remote.ticketsRemaining ?? Math.max(0, activeBoot.tickets - count),
      saveData: remote.saveData,
      saveVersion: remote.saveVersion,
      stateSig: remote.stateSig,
    };
    recordCloudCheckpoint(nextBoot);
    boot.saveVersion = nextBoot.saveVersion;
    boot.stateSig = nextBoot.stateSig;
    const items: GachaResultItem[] = (remote.rewards || []).map((r) => ({
      skinId: r.id,
      label: r.kind === 'WEAPON_UNLOCK' ? `Mở khóa vũ khí: ${r.id}` : r.id.replace(/_/g, ' '),
      rarity: r.kind === 'WEAPON_UNLOCK' ? 'LEGENDARY' : r.isNew ? 'EPIC' : 'COMMON',
      isDuplicate: !r.isNew,
      dustGain: r.pityBonusXp || 0,
    }));
    await saveCachedProfile(nextBoot, true);
    return { ok: true, boot: nextBoot, items };
  }

  // Deterministic/offline local blind box fallback
  const skinCatalog: Array<{ id: string; label: string; rarity: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY' }> = [
    { id: 'skin_duck_red_hat', label: 'Vịt Mũ Bảo Hiểm Đỏ', rarity: 'RARE' },
    { id: 'skin_sandal_gold', label: 'Dép Tổ Ong Mạ Vàng', rarity: 'EPIC' },
    { id: 'skin_pan_obsidian', label: 'Siêu Chảo Đầu Bếp', rarity: 'RARE' },
    { id: 'skin_boba_cheese', label: 'Trà Sữa Kem Cheese', rarity: 'EPIC' },
    { id: 'skin_piggy_jade', label: 'Heo Vàng Thần Tài', rarity: 'LEGENDARY' },
    { id: 'skin_fan_turbo', label: 'Quạt Công Nghiệp Hú Còi', rarity: 'COMMON' },
    { id: 'skin_cooker_chef', label: 'Nồi Cơm Nút Đỏ', rarity: 'RARE' },
    { id: 'skin_duster_phoenix', label: 'Chổi Lông Cầu Vồng', rarity: 'EPIC' },
  ];

  const nextSkins = [...boot.saveData.skins];
  const nextWeapons = { ...boot.saveData.weapons };
  let dustBonus = 0;
  const items: GachaResultItem[] = [];

  for (let i = 0; i < count; i++) {
    const pick =
      skinCatalog[(boot.saveVersion + i * 3 + Math.floor(Math.random() * skinCatalog.length)) % skinCatalog.length];
    const isDup = nextSkins.includes(pick.id);
    if (!isDup) {
      nextSkins.push(pick.id);
    } else {
      dustBonus += 25;
    }
    if (i === count - 1) {
      const locked = ALL_WEAPON_IDS.find((w) => !nextWeapons[w]?.unlocked);
      if (locked) {
        nextWeapons[locked] = { unlocked: true, level: 1, masteryXp: 0, prestigeCount: 0 };
      }
    }
    items.push({
      skinId: pick.id,
      label: pick.label,
      rarity: pick.rarity,
      isDuplicate: isDup,
      dustGain: isDup ? 25 : 0,
    });
  }

  const nextBoot: BootResponse = {
    ...activeBoot,
    tickets: activeBoot.tickets - count,
    dust: activeBoot.dust + dustBonus,
    saveVersion: activeBoot.recoveryCode === 'VIT-LOCAL-01' ? activeBoot.saveVersion + 1 : activeBoot.saveVersion,
    saveData: {
      ...activeBoot.saveData,
      skins: nextSkins,
      weapons: nextWeapons,
    },
  };
  await saveCachedProfile(nextBoot, true);
  return { ok: true, offlineFallback: true, boot: nextBoot, items };
}

interface WorkerGearResponse {
  ok: boolean;
  saveData: PlayerSaveData;
  saveVersion: number;
  dustAvailable: number;
  upgraded: boolean;
  pityTriggered: boolean;
  gear: GearItem;
  stateSig: string;
}

export async function upgradeGearApi(
  boot: BootResponse,
  gearId: string,
  localFallbackUpgrade: (
    gear: GearItem,
    dust: number,
  ) => {
    upgraded: boolean;
    pityTriggered: boolean;
    gear: GearItem;
    dustRemaining: number;
  },
): Promise<GearUpgradeResponse> {
  const currentGear = boot.saveData.gear.find((g) => g.id === gearId) ?? boot.saveData.gear[0];
  if (!currentGear) {
    return {
      ok: false,
      upgraded: false,
      pityTriggered: false,
      boot,
      gear: {
        id: 'none',
        name: 'Không có phụ kiện',
        slot: 'HANDLE',
        rarity: 'COMMON',
        level: 1,
        pityCounter: 0,
        atkBonusPct: 0,
        speedBonusPct: 0,
      },
      message: 'Không tìm thấy phụ kiện!',
    };
  }

  const activeBoot = normalizeBootVersion(boot);
  const remote =
    activeBoot.recoveryCode === 'VIT-LOCAL-01'
      ? null
      : await fetchJsonSafe<WorkerGearResponse>('/api/action/gear', {
          method: 'POST',
          body: JSON.stringify({
            playerId: activeBoot.playerId,
            gearId: currentGear.id,
            dustAvailable: activeBoot.dust,
            saveData: activeBoot.saveData,
            saveVersion: activeBoot.saveVersion,
            stateSig: activeBoot.stateSig,
          }),
        });

  if (remote?.ok && remote.saveData) {
    const nextBoot: BootResponse = {
      ...activeBoot,
      dust: remote.dustAvailable,
      saveData: remote.saveData,
      saveVersion: remote.saveVersion,
      stateSig: remote.stateSig,
    };
    recordCloudCheckpoint(nextBoot);
    boot.saveVersion = nextBoot.saveVersion;
    boot.stateSig = nextBoot.stateSig;
    await saveCachedProfile(nextBoot, true);
    return {
      ok: true,
      upgraded: remote.upgraded,
      pityTriggered: remote.pityTriggered,
      boot: nextBoot,
      gear: remote.gear,
    };
  }

  const res = localFallbackUpgrade(currentGear, activeBoot.dust);
  const nextGearList = activeBoot.saveData.gear.map((g) => (g.id === res.gear.id ? res.gear : g));
  const nextBoot: BootResponse = {
    ...activeBoot,
    dust: res.dustRemaining,
    saveVersion: activeBoot.recoveryCode === 'VIT-LOCAL-01' ? activeBoot.saveVersion + 1 : activeBoot.saveVersion,
    saveData: {
      ...activeBoot.saveData,
      gear: nextGearList,
    },
  };
  await saveCachedProfile(nextBoot, true);
  return {
    ok: true,
    offlineFallback: true,
    upgraded: res.upgraded,
    pityTriggered: res.pityTriggered,
    boot: nextBoot,
    gear: res.gear,
  };
}

interface WorkerCoupleResponse {
  ok: boolean;
  coupleCode: string;
  partner: {
    playerId: string;
    nickname: string;
    highestChapter: number;
    highestTowerFloor: number;
  } | null;
  dailyMealBonusAt: number;
}

export function getVnDayKey(nowMs = Date.now()): string {
  return new Date(nowMs + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

export async function coupleApi(
  action: 'status' | 'create' | 'join' | 'claim_meal',
  boot: BootResponse,
  coupleCodeInput?: string,
): Promise<{ info: CoupleInfo; boot: BootResponse }> {
  const todayKey = getVnDayKey();

  if (action === 'claim_meal') {
    if (!boot.saveData.coupleCode) {
      return {
        info: {
          ok: false,
          coupleCode: '',
          partnerNickname: null,
          dailyMealClaimedToday: false,
          bonusPct: 0,
          message: 'Hãy ghép đôi trước khi nhận Cơm Trưa!',
        },
        boot,
      };
    }
    if (boot.saveData.lastCoupleMealDayKey === todayKey) {
      return {
        info: {
          ok: false,
          coupleCode: boot.saveData.coupleCode,
          partnerNickname: boot.saveData.partnerNickname || null,
          dailyMealClaimedToday: true,
          bonusPct: 25,
          message: 'Hôm nay đã nhận Cơm Trưa +250 Xu rồi! Quay lại ngày mai nhé.',
        },
        boot,
      };
    }
  }

  if (boot.recoveryCode !== 'VIT-LOCAL-01') {
    const remote = await fetchJsonSafe<WorkerCoupleResponse>('/api/couple', {
      method: 'POST',
      body: JSON.stringify({
        playerId: boot.playerId,
        action: action === 'create' ? 'create' : action === 'claim_meal' ? 'claim_meal' : undefined,
        coupleCode: coupleCodeInput?.trim().toUpperCase() || boot.saveData.coupleCode,
        dayKey: todayKey,
      }),
    });

    if (remote?.ok && action !== 'claim_meal') {
      const nextBoot: BootResponse = {
        ...boot,
        saveData: {
          ...boot.saveData,
          coupleCode: remote.coupleCode || boot.saveData.coupleCode,
          partnerNickname: remote.partner?.nickname || boot.saveData.partnerNickname,
        },
      };
      await saveCachedProfile(nextBoot, false);
      return {
        info: {
          ok: true,
          coupleCode: remote.coupleCode,
          partnerNickname: remote.partner?.nickname || null,
          dailyMealClaimedToday: boot.saveData.lastCoupleMealDayKey === todayKey,
          bonusPct: remote.coupleCode ? 25 : 0,
        },
        boot: nextBoot,
      };
    }
  }

  let code = boot.saveData.coupleCode || '';
  let partner = boot.saveData.partnerNickname || '';
  let coins = boot.coins;
  let lastMealKey = boot.saveData.lastCoupleMealDayKey;
  let claimed = lastMealKey === todayKey;

  if (action === 'create' && !code) {
    code = `CP${String(((boot.saveVersion * 37 + 19) % 90) + 10)}`;
    partner = 'Bạn Cùng Nhà';
  } else if (action === 'join' && coupleCodeInput) {
    code = coupleCodeInput.trim().toUpperCase();
    partner = 'Nóc Nhà Cute';
  } else if (action === 'claim_meal' && code && !claimed) {
    coins += 250;
    lastMealKey = todayKey;
    claimed = true;
  }

  const nextBoot: BootResponse = {
    ...boot,
    coins,
    saveData: {
      ...boot.saveData,
      coupleCode: code || undefined,
      partnerNickname: partner || undefined,
      lastCoupleMealDayKey: lastMealKey,
    },
  };
  await saveCachedProfile(nextBoot, true);
  return {
    info: {
      ok: true,
      offlineFallback: boot.recoveryCode === 'VIT-LOCAL-01',
      coupleCode: code,
      partnerNickname: partner || null,
      dailyMealClaimedToday: claimed,
      bonusPct: code ? 25 : 0,
      message:
        action === 'claim_meal'
          ? 'Đã nhận Cơm Trưa Đôi +250 Xu!'
          : code
            ? 'Ghép đôi thành công (+25% AFK & Cơm Trưa mỗi ngày)!'
            : 'Chưa ghép đôi.',
    },
    boot: nextBoot,
  };
}

const FALLBACK_LEADERBOARD_TOWER: LeaderboardEntry[] = [
  { userId: 'seed_1', nickname: 'Bếp Trưởng Tí', partnerNickname: 'Nóc Nhà Mỡ', mode: 'tower', score: 312, updatedAt: Date.now() },
  { userId: 'seed_2', nickname: 'MinhAnh_99', partnerNickname: 'Gấu Béo', mode: 'tower', score: 268, updatedAt: Date.now() },
  { userId: 'seed_3', nickname: 'Thánh Dép Lào', partnerNickname: 'Gối Ôm', mode: 'tower', score: 224, updatedAt: Date.now() },
  { userId: 'seed_4', nickname: 'Trà Sữa Full', partnerNickname: 'Vịt Cao Su', mode: 'tower', score: 175, updatedAt: Date.now() },
  { userId: 'seed_5', nickname: 'Cơm Cháy Giòn', partnerNickname: 'Gối Ôm', mode: 'tower', score: 120, updatedAt: Date.now() },
];

const FALLBACK_LEADERBOARD_COOP: LeaderboardEntry[] = [
  { userId: 'coop_1', nickname: 'Nóc Nhà Cầm Chảo', partnerNickname: 'Chồng Ngoan', mode: 'coop', score: 94, updatedAt: Date.now() },
  { userId: 'coop_2', nickname: 'Cặp Đôi Vô Tri', partnerNickname: 'Mèo Mướp', mode: 'coop', score: 82, updatedAt: Date.now() },
  { userId: 'coop_3', nickname: 'Phòng Trọ 404', partnerNickname: 'Router 6G', mode: 'coop', score: 71, updatedAt: Date.now() },
  { userId: 'coop_4', nickname: 'Shipper 47 Đơn', partnerNickname: 'Capybara', mode: 'coop', score: 56, updatedAt: Date.now() },
];

const FALLBACK_LEADERBOARD_DAILY: LeaderboardEntry[] = [
  { userId: 'daily_1', nickname: 'Bếp Trưởng Chảo Lửa', partnerNickname: 'Thực Đơn Ngày', mode: 'daily', score: 6840, updatedAt: Date.now() },
  { userId: 'daily_2', nickname: 'Vịt Cao Su 4★', partnerNickname: 'Thực Đơn Ngày', mode: 'daily', score: 5920, updatedAt: Date.now() },
  { userId: 'daily_3', nickname: 'Trà Sữa Full Topping', partnerNickname: 'Thực Đơn Ngày', mode: 'daily', score: 4850, updatedAt: Date.now() },
  { userId: 'daily_4', nickname: 'Nồi Cơm Nút Đỏ', partnerNickname: 'Thực Đơn Ngày', mode: 'daily', score: 3910, updatedAt: Date.now() },
];

export async function fetchDailyApi(offlineOnly = false): Promise<DailyChallengeInfo> {
  const lang = getLocale();
  const fallback = computeDailyMenuConfig(undefined, lang);
  if (offlineOnly) return fallback;
  const remote = await fetchJsonSafe<DailyChallengeInfo | { daily?: DailyChallengeInfo }>(
    `/api/daily?lang=${encodeURIComponent(lang)}`,
  );
  if (remote && 'dayKey' in remote && remote.dayKey) {
    return remote;
  }
  if (remote && 'daily' in remote && remote.daily?.dayKey) {
    return remote.daily;
  }
  return fallback;
}

export async function fetchLeaderboardApi(
  mode: LeaderboardMode,
  offlineOnly = false,
): Promise<{ entries: LeaderboardEntry[]; offlineFallback: boolean }> {
  const remote = offlineOnly
    ? null
    : await fetchJsonSafe<{ entries?: LeaderboardEntry[] } | LeaderboardEntry[]>(
        `/api/leaderboard?mode=${mode}`,
      );
  if (Array.isArray(remote) && remote.length > 0) {
    return { entries: remote, offlineFallback: false };
  }
  if (remote && !Array.isArray(remote) && Array.isArray(remote.entries) && remote.entries.length > 0) {
    return { entries: remote.entries, offlineFallback: false };
  }
  const fallback =
    mode === 'tower'
      ? FALLBACK_LEADERBOARD_TOWER
      : mode === 'daily'
        ? FALLBACK_LEADERBOARD_DAILY
        : FALLBACK_LEADERBOARD_COOP;
  return {
    entries: fallback,
    offlineFallback: true,
  };
}
