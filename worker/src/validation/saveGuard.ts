import { createDefaultSaveData, type BootResponse, type PlayerSaveData } from '../../../shared/protocol';
import { signState, verifySessionToken, verifyStateSig } from '../auth';
import { extractSessionToken } from '../http/response';
import type { PlayerRow } from '../types';

export const VN_UTC_OFFSET_MS = 7 * 3600 * 1000;
export const DAY_MS = 86_400_000;

export function getVnDayKey(nowMs: number): string {
  return new Date(nowMs + VN_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

export function getVnDayStartMs(nowMs: number): number {
  return Math.floor((nowMs + VN_UTC_OFFSET_MS) / DAY_MS) * DAY_MS - VN_UTC_OFFSET_MS;
}

export function sanitizeNickname(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, 24);
}

export function isNonNegativeInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidSaveDataShape(value: unknown): value is PlayerSaveData {
  if (!isPlainObject(value)) return false;
  if (
    !isPlainObject(value.weapons) ||
    !Array.isArray(value.decks) ||
    !Array.isArray(value.gear) ||
    !Array.isArray(value.skins) ||
    !isPlainObject(value.settings)
  ) {
    return false;
  }

  if (value.dailyDayKey !== undefined && typeof value.dailyDayKey !== 'string') {
    return false;
  }
  if (
    value.dailyBestScore !== undefined &&
    (typeof value.dailyBestScore !== 'number' ||
      !Number.isFinite(value.dailyBestScore) ||
      value.dailyBestScore < 0)
  ) {
    return false;
  }
  if (
    value.settings.reduceMotion !== undefined &&
    typeof value.settings.reduceMotion !== 'boolean'
  ) {
    return false;
  }

  return true;
}

export function parsePlayerSaveData(rawJson: string): PlayerSaveData {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (isValidSaveDataShape(parsed)) {
      return parsed;
    }
  } catch {
    // Fallback below if persisted JSON was ever corrupted.
  }
  return createDefaultSaveData();
}

export async function buildBootResponse(
  row: PlayerRow,
  secret: string,
): Promise<BootResponse> {
  const saveData = parsePlayerSaveData(row.save_json);
  const canonicalJson = JSON.stringify(saveData);
  const stateSig = await signState(canonicalJson, row.save_version, secret);

  return {
    playerId: row.id,
    nickname: row.nickname,
    recoveryCode: row.recovery_code,
    hasPin: Boolean(row.pin_hash),
    googleLinked: Boolean(row.google_sub),
    coins: row.coins,
    gems: row.gems,
    dust: row.dust,
    tickets: row.tickets,
    highestChapter: row.highest_chapter,
    highestTowerFloor: row.highest_tower_floor,
    saveData,
    saveVersion: row.save_version,
    stateSig,
    serverTimeMs: Date.now(),
  };
}

export async function verifyMutationAuth(
  request: Request,
  playerId: string,
  saveJson: string,
  saveVersion: number,
  stateSig: string,
  tokenField: unknown,
  secret: string,
): Promise<{ ok: true } | { ok: false; error: string; status: 403 }> {
  const token = extractSessionToken(request, tokenField);
  const sessionPlayerId = token ? await verifySessionToken(token, secret) : null;
  if (sessionPlayerId && sessionPlayerId !== playerId) {
    return { ok: false, error: 'Session player mismatch', status: 403 };
  }
  const sigValid = stateSig
    ? await verifyStateSig(saveJson, saveVersion, stateSig, secret)
    : false;
  const sessionAuthorized = sessionPlayerId === playerId;
  if (!sigValid && !sessionAuthorized) {
    return { ok: false, error: 'Invalid stateSig', status: 403 };
  }
  return { ok: true };
}
