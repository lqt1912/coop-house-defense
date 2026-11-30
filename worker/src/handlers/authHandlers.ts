import { createDefaultSaveData } from '../../../shared/protocol';
import {
  generateRecoveryCode,
  hashPin,
  issueSessionToken,
  verifyPin,
  verifySessionToken,
} from '../auth';
import {
  buildSessionCookie,
  extractSessionToken,
  jsonResponse,
  parseOptionalJsonBody,
  parseRequiredJsonBody,
} from '../http/response';
import type { Env, PlayerRow } from '../types';
import { buildBootResponse, sanitizeNickname } from '../validation/saveGuard';

export async function handleBoot(request: Request, env: Env): Promise<Response> {
  const parsed = await parseOptionalJsonBody(request);
  if (!parsed.ok) {
    return jsonResponse(request, { ok: false, error: 'Invalid JSON payload' }, 400);
  }
  const body = parsed.data;
  const token = extractSessionToken(request, body.token);
  const sessionPlayerId = token ? await verifySessionToken(token, env.STATE_SECRET) : null;

  let row: PlayerRow | null = null;
  if (sessionPlayerId) {
    row = await env.DB.prepare('SELECT * FROM players WHERE id = ?')
      .bind(sessionPlayerId)
      .first<PlayerRow>();
  }

  // Fallback resume for PIN-less guests whose mobile cookie was dropped/partitioned.
  if (!row && typeof body.playerId === 'string' && typeof body.recoveryCode === 'string') {
    const reqPlayerId = body.playerId.trim();
    const reqRecoveryCode = body.recoveryCode.trim().toUpperCase();
    if (reqPlayerId && /^VIT-[A-Z0-9]{4}-[A-Z0-9]{2}$/.test(reqRecoveryCode)) {
      row = await env.DB.prepare(
        'SELECT * FROM players WHERE id = ? AND recovery_code = ? AND pin_hash IS NULL',
      )
        .bind(reqPlayerId, reqRecoveryCode)
        .first<PlayerRow>();
    }
  }

  if (!row) {
    const nowMs = Date.now();
    const newId = crypto.randomUUID();
    const nickname = sanitizeNickname(body.nickname) || 'Bếp Trưởng';
    const saveData = createDefaultSaveData(nowMs);
    const saveJson = JSON.stringify(saveData);

    let inserted = false;
    let recoveryCode = generateRecoveryCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        await env.DB.prepare(
          `INSERT INTO players (
            id, nickname, recovery_code, pin_hash, google_sub,
            coins, gems, dust, tickets,
            highest_chapter, highest_tower_floor,
            save_json, save_version, updated_at
          ) VALUES (?, ?, ?, NULL, NULL, 500, 50, 0, 3, 1, 1, ?, 1, ?)`,
        )
          .bind(newId, nickname, recoveryCode, saveJson, nowMs)
          .run();
        inserted = true;
        break;
      } catch {
        recoveryCode = generateRecoveryCode();
      }
    }

    if (!inserted) {
      return jsonResponse(request, { ok: false, error: 'Failed to allocate guest account' }, 500);
    }

    row = {
      id: newId,
      nickname,
      recovery_code: recoveryCode,
      pin_hash: null,
      google_sub: null,
      coins: 500,
      gems: 50,
      dust: 0,
      tickets: 3,
      highest_chapter: 1,
      highest_tower_floor: 1,
      save_json: saveJson,
      save_version: 1,
      updated_at: nowMs,
    };
  }

  const bootPayload = await buildBootResponse(row, env.STATE_SECRET);
  const sessionToken = await issueSessionToken(row.id, env.STATE_SECRET);
  return jsonResponse(request, { ...bootPayload, sessionToken }, 200, {
    'Set-Cookie': buildSessionCookie(request, sessionToken),
  });
}

export async function handleSetPin(request: Request, env: Env): Promise<Response> {
  const parsed = await parseRequiredJsonBody(request);
  if (!parsed.ok) {
    return jsonResponse(request, { ok: false, error: 'Invalid JSON payload' }, 400);
  }
  const body = parsed.data;
  const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
  if (!/^\d{4}$/.test(pin)) {
    return jsonResponse(request, { ok: false, error: 'PIN must be exactly 4 digits' }, 400);
  }

  const token = extractSessionToken(request, body.token);
  const sessionPlayerId = token ? await verifySessionToken(token, env.STATE_SECRET) : null;
  const requestedPlayerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';

  if (sessionPlayerId && requestedPlayerId && sessionPlayerId !== requestedPlayerId) {
    return jsonResponse(request, { ok: false, error: 'Session player mismatch' }, 403);
  }

  const targetPlayerId = sessionPlayerId || requestedPlayerId;
  if (!targetPlayerId) {
    return jsonResponse(request, { ok: false, error: 'Missing session or playerId' }, 401);
  }

  const existing = await env.DB.prepare('SELECT id, pin_hash FROM players WHERE id = ?')
    .bind(targetPlayerId)
    .first<{ id: string; pin_hash: string | null }>();

  if (!existing) {
    return jsonResponse(request, { ok: false, error: 'Player not found' }, 404);
  }

  // Prevent overwriting an already-set PIN without an authenticated session.
  if (existing.pin_hash && !sessionPlayerId) {
    return jsonResponse(request, { ok: false, error: 'Session required to update existing PIN' }, 401);
  }

  const pinHash = await hashPin(pin, existing.id);
  const nowMs = Date.now();
  await env.DB.prepare('UPDATE players SET pin_hash = ?, updated_at = ? WHERE id = ?')
    .bind(pinHash, nowMs, existing.id)
    .run();

  return jsonResponse(request, {
    ok: true,
    playerId: existing.id,
    hasPin: true,
  });
}

export async function handleRecover(request: Request, env: Env): Promise<Response> {
  const parsed = await parseRequiredJsonBody(request);
  if (!parsed.ok) {
    return jsonResponse(request, { ok: false, error: 'Invalid JSON payload' }, 400);
  }
  const body = parsed.data;
  const recoveryCode =
    typeof body.recoveryCode === 'string' ? body.recoveryCode.trim().toUpperCase() : '';
  const pin = typeof body.pin === 'string' ? body.pin.trim() : '';

  if (!recoveryCode || !/^\d{4}$/.test(pin)) {
    return jsonResponse(request, { ok: false, error: 'Invalid recoveryCode or PIN' }, 401);
  }

  const row = await env.DB.prepare('SELECT * FROM players WHERE recovery_code = ?')
    .bind(recoveryCode)
    .first<PlayerRow>();

  if (!row || !row.pin_hash) {
    return jsonResponse(request, { ok: false, error: 'Invalid recoveryCode or PIN' }, 401);
  }

  const pinOk = await verifyPin(pin, row.id, row.pin_hash);
  if (!pinOk) {
    return jsonResponse(request, { ok: false, error: 'Invalid recoveryCode or PIN' }, 401);
  }

  const bootPayload = await buildBootResponse(row, env.STATE_SECRET);
  const sessionToken = await issueSessionToken(row.id, env.STATE_SECRET);
  return jsonResponse(request, { ...bootPayload, sessionToken }, 200, {
    'Set-Cookie': buildSessionCookie(request, sessionToken),
  });
}

export async function handleGoogleAuth(request: Request, env: Env): Promise<Response> {
  const parsed = await parseRequiredJsonBody(request);
  if (!parsed.ok) {
    return jsonResponse(request, { ok: false, error: 'Invalid JSON payload' }, 400);
  }
  const body = parsed.data;
  const googleSub = typeof body.googleSub === 'string' ? body.googleSub.trim() : '';
  const emailNickname = sanitizeNickname(body.emailNickname);

  if (!googleSub || googleSub.length > 128) {
    return jsonResponse(request, { ok: false, error: 'Missing googleSub' }, 400);
  }

  const existingLinked = await env.DB.prepare('SELECT * FROM players WHERE google_sub = ?')
    .bind(googleSub)
    .first<PlayerRow>();

  if (existingLinked) {
    const bootPayload = await buildBootResponse(existingLinked, env.STATE_SECRET);
    const sessionToken = await issueSessionToken(existingLinked.id, env.STATE_SECRET);
    return jsonResponse(request, { ...bootPayload, sessionToken }, 200, {
      'Set-Cookie': buildSessionCookie(request, sessionToken),
    });
  }

  const token = extractSessionToken(request, body.token);
  const sessionPlayerId = token ? await verifySessionToken(token, env.STATE_SECRET) : null;
  const requestedPlayerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
  const targetPlayerId = sessionPlayerId || requestedPlayerId;

  if (!targetPlayerId) {
    return jsonResponse(request, { ok: false, error: 'Missing playerId or session' }, 400);
  }

  const currentPlayer = await env.DB.prepare('SELECT * FROM players WHERE id = ?')
    .bind(targetPlayerId)
    .first<PlayerRow>();

  if (!currentPlayer) {
    return jsonResponse(request, { ok: false, error: 'Player not found' }, 404);
  }

  if (currentPlayer.google_sub && currentPlayer.google_sub !== googleSub) {
    return jsonResponse(
      request,
      { ok: false, error: 'Account already linked to another Google identity' },
      409,
    );
  }

  const nextNickname =
    emailNickname && currentPlayer.nickname === 'Bếp Trưởng'
      ? emailNickname
      : currentPlayer.nickname;
  const nowMs = Date.now();

  await env.DB.prepare(
    'UPDATE players SET google_sub = ?, nickname = ?, updated_at = ? WHERE id = ?',
  )
    .bind(googleSub, nextNickname, nowMs, currentPlayer.id)
    .run();

  const updatedRow: PlayerRow = {
    ...currentPlayer,
    google_sub: googleSub,
    nickname: nextNickname,
    updated_at: nowMs,
  };

  const bootPayload = await buildBootResponse(updatedRow, env.STATE_SECRET);
  const sessionToken = await issueSessionToken(updatedRow.id, env.STATE_SECRET);
  return jsonResponse(request, { ...bootPayload, sessionToken }, 200, {
    'Set-Cookie': buildSessionCookie(request, sessionToken),
  });
}
