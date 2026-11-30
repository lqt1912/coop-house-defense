import type { SyncRequest } from '../../../shared/protocol';
import { signState } from '../auth';
import { jsonResponse, parseRequiredJsonBody } from '../http/response';
import type { Env } from '../types';
import {
  getVnDayKey,
  getVnDayStartMs,
  isNonNegativeInt,
  isValidSaveDataShape,
  sanitizeNickname,
  verifyMutationAuth,
} from '../validation/saveGuard';

const UPSERT_LEADERBOARD_SQL = `
  INSERT INTO leaderboards (user_id, mode, score, nickname, partner_nickname, updated_at)
  VALUES (
    ?, ?, ?,
    COALESCE(NULLIF(?, ''), (SELECT nickname FROM players WHERE id = ?), 'Bếp Trưởng'),
    ?, ?
  )
  ON CONFLICT(user_id, mode) DO UPDATE SET
    score = MAX(leaderboards.score, excluded.score),
    nickname = excluded.nickname,
    partner_nickname = excluded.partner_nickname,
    updated_at = excluded.updated_at
  WHERE excluded.score > leaderboards.score
     OR excluded.nickname != leaderboards.nickname
     OR excluded.partner_nickname != leaderboards.partner_nickname
`;

const UPSERT_DAILY_LEADERBOARD_SQL = `
  INSERT INTO leaderboards (user_id, mode, score, nickname, partner_nickname, updated_at)
  VALUES (
    ?, ?, ?,
    COALESCE(NULLIF(?, ''), (SELECT nickname FROM players WHERE id = ?), 'Bếp Trưởng'),
    ?, ?
  )
  ON CONFLICT(user_id, mode) DO UPDATE SET
    score = excluded.score,
    nickname = excluded.nickname,
    partner_nickname = excluded.partner_nickname,
    updated_at = excluded.updated_at
  WHERE excluded.score > leaderboards.score OR leaderboards.updated_at < ?
`;

export async function handleSync(request: Request, env: Env): Promise<Response> {
  const parsed = await parseRequiredJsonBody(request);
  if (!parsed.ok) {
    return jsonResponse(request, { ok: false, error: 'Invalid JSON payload' }, 400);
  }
  const body = parsed.data as Partial<SyncRequest> & { token?: unknown };

  if (
    typeof body.playerId !== 'string' ||
    !body.playerId.trim() ||
    !isNonNegativeInt(body.coins) ||
    !isNonNegativeInt(body.gems) ||
    !isNonNegativeInt(body.dust) ||
    !isNonNegativeInt(body.tickets) ||
    typeof body.highestChapter !== 'number' ||
    !Number.isInteger(body.highestChapter) ||
    body.highestChapter < 1 ||
    typeof body.highestTowerFloor !== 'number' ||
    !Number.isInteger(body.highestTowerFloor) ||
    body.highestTowerFloor < 1 ||
    typeof body.saveVersion !== 'number' ||
    !Number.isInteger(body.saveVersion) ||
    body.saveVersion < 1 ||
    typeof body.stateSig !== 'string' ||
    !isValidSaveDataShape(body.saveData)
  ) {
    return jsonResponse(request, { ok: false, error: 'Invalid sync payload' }, 400);
  }

  const playerId = body.playerId.trim();
  const saveJson = JSON.stringify(body.saveData);
  const authResult = await verifyMutationAuth(
    request,
    playerId,
    saveJson,
    body.saveVersion,
    body.stateSig.trim(),
    body.token,
    env.STATE_SECRET,
  );
  if (!authResult.ok) {
    return jsonResponse(request, { ok: false, error: authResult.error }, authResult.status);
  }

  const dailyCoins = body.saveData.towerDailyCoinsEarned;
  if (
    body.coins > 10_000_000 ||
    body.gems > 1_000_000 ||
    body.dust > 500_000 ||
    body.tickets > 10_000 ||
    body.highestChapter > 8 ||
    body.highestTowerFloor > 2000 ||
    typeof dailyCoins !== 'number' ||
    !Number.isFinite(dailyCoins) ||
    dailyCoins < 0 ||
    dailyCoins > 50_000
  ) {
    return jsonResponse(request, { ok: false, error: 'Sync values exceed allowed bounds' }, 400);
  }

  const nextVersion = body.saveVersion + 1;
  const nowMs = Date.now();
  const result = await env.DB.prepare(
    'UPDATE players SET coins=?, gems=?, dust=?, tickets=?, highest_chapter=?, highest_tower_floor=?, save_json=?, save_version=?, updated_at=? WHERE id=? AND save_version=?',
  )
    .bind(
      body.coins,
      body.gems,
      body.dust,
      body.tickets,
      body.highestChapter,
      body.highestTowerFloor,
      saveJson,
      nextVersion,
      nowMs,
      playerId,
      body.saveVersion,
    )
    .run();

  if (result.meta.changes !== 1) {
    const existing = await env.DB.prepare('SELECT save_version FROM players WHERE id = ?')
      .bind(playerId)
      .first<{ save_version: number }>();
    if (!existing) {
      return jsonResponse(request, { ok: false, error: 'Player not found' }, 404);
    }
    return jsonResponse(
      request,
      {
        ok: false,
        error: 'Version conflict: save_version is stale',
        currentVersion: existing.save_version,
      },
      409,
    );
  }

  const nickname = sanitizeNickname(body.nickname);
  if (nickname) {
    await env.DB.prepare('UPDATE players SET nickname = ? WHERE id = ?')
      .bind(nickname, playerId)
      .run();
  }

  const lbNickname = nickname || 'Bếp Trưởng';
  const partnerNickname =
    sanitizeNickname(body.saveData.partnerNickname) || 'Gối Ôm';

  const leaderboardStmts = [];
  if (body.highestTowerFloor > 1) {
    leaderboardStmts.push(
      env.DB.prepare(UPSERT_LEADERBOARD_SQL).bind(
        playerId,
        'tower',
        body.highestTowerFloor,
        nickname ? lbNickname : '',
        playerId,
        partnerNickname,
        nowMs,
      ),
    );
  }
  if (body.highestChapter > 1) {
    leaderboardStmts.push(
      env.DB.prepare(UPSERT_LEADERBOARD_SQL).bind(
        playerId,
        'coop',
        body.highestChapter,
        nickname ? lbNickname : '',
        playerId,
        partnerNickname,
        nowMs,
      ),
    );
  }

  const todayKey = getVnDayKey(nowMs);
  if (
    typeof body.saveData.dailyBestScore === 'number' &&
    body.saveData.dailyBestScore > 0 &&
    body.saveData.dailyDayKey === todayKey
  ) {
    const dailyScore = Math.floor(body.saveData.dailyBestScore);
    if (dailyScore > 0) {
      leaderboardStmts.push(
        env.DB.prepare(UPSERT_DAILY_LEADERBOARD_SQL).bind(
          playerId,
          'daily',
          dailyScore,
          nickname ? lbNickname : '',
          playerId,
          partnerNickname,
          nowMs,
          getVnDayStartMs(nowMs),
        ),
      );
    }
  }

  if (leaderboardStmts.length > 0) {
    await env.DB.batch(leaderboardStmts);
  }

  const newStateSig = await signState(saveJson, nextVersion, env.STATE_SECRET);
  return jsonResponse(request, {
    ok: true,
    saveVersion: nextVersion,
    stateSig: newStateSig,
  });
}
