import { computeDailyMenuConfig } from '../../../shared/engine/simulation';
import { normalizeLocale } from '../../../shared/i18n';
import type { LeaderboardEntry, LeaderboardMode } from '../../../shared/protocol';
import { getCorsHeaders, jsonResponse } from '../http/response';
import type { Env, LeaderboardRow } from '../types';
import { getVnDayKey, getVnDayStartMs } from '../validation/saveGuard';

const LEADERBOARD_TTL_SEC = 300;

export async function handleDailyMenu(request: Request, _env: Env): Promise<Response> {
  const nowMs = Date.now();
  const url = new URL(request.url);
  const langParam = url.searchParams.get('lang') ?? request.headers.get('Accept-Language') ?? 'vi';
  const locale = normalizeLocale(langParam);
  return jsonResponse(request, {
    ok: true,
    lang: locale,
    daily: computeDailyMenuConfig(getVnDayKey(nowMs), locale),
    serverTimeMs: nowMs,
  });
}

export async function handleLeaderboard(
  request: Request,
  env: Env,
  ctx: Pick<ExecutionContext, 'waitUntil'>,
): Promise<Response> {
  const url = new URL(request.url);
  const modeParam = (url.searchParams.get('mode') || 'tower').trim().toLowerCase();
  if (modeParam !== 'tower' && modeParam !== 'coop' && modeParam !== 'daily') {
    return jsonResponse(
      request,
      { ok: false, error: 'mode must be tower, coop, or daily' },
      400,
    );
  }
  const mode: LeaderboardMode = modeParam;
  const nowMs = Date.now();

  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheSuffix = mode === 'daily' ? `&day=${getVnDayKey(nowMs)}` : '';
  const cacheKey = new Request(
    `${url.origin}/api/leaderboard?mode=${mode}${cacheSuffix}`,
    { method: 'GET' },
  );

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const headers = new Headers(cached.headers);
      for (const [k, v] of Object.entries(getCorsHeaders(request))) {
        headers.set(k, v);
      }
      headers.set('X-Cache-Status', 'HIT');
      return new Response(cached.body, { status: cached.status, headers });
    }
  }

  const rowsResult =
    mode === 'daily'
      ? await env.DB.prepare(
          'SELECT user_id, nickname, partner_nickname, mode, score, updated_at FROM leaderboards WHERE mode = ? AND updated_at >= ? ORDER BY score DESC LIMIT 50',
        )
          .bind('daily', getVnDayStartMs(nowMs))
          .all<LeaderboardRow>()
      : await env.DB.prepare(
          'SELECT user_id, nickname, partner_nickname, mode, score, updated_at FROM leaderboards WHERE mode = ? ORDER BY score DESC LIMIT 50',
        )
          .bind(mode)
          .all<LeaderboardRow>();

  const entries: LeaderboardEntry[] = (rowsResult.results || []).map((row) => ({
    userId: row.user_id,
    nickname: row.nickname,
    partnerNickname: row.partner_nickname,
    mode,
    score: row.score,
    updatedAt: row.updated_at,
  }));

  const payload = {
    ok: true,
    mode,
    entries,
    cachedAt: nowMs,
  };

  const cacheableResponse = new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${LEADERBOARD_TTL_SEC}`,
    },
  });

  if (cache) {
    ctx.waitUntil(cache.put(cacheKey, cacheableResponse.clone()));
  }

  const responseHeaders = new Headers(cacheableResponse.headers);
  for (const [k, v] of Object.entries(getCorsHeaders(request))) {
    responseHeaders.set(k, v);
  }
  responseHeaders.set('X-Cache-Status', 'MISS');

  return new Response(cacheableResponse.body, {
    status: 200,
    headers: responseHeaders,
  });
}
