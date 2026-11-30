import { Hono } from 'hono';
import { normalizeLocale } from '../../shared/i18n';
import type { SupportedLocale } from '../../shared/protocol';
import { handleGachaAction, handleGearAction } from './handlers/actionHandlers';
import {
  handleBoot,
  handleGoogleAuth,
  handleRecover,
  handleSetPin,
} from './handlers/authHandlers';
import { handleCouple } from './handlers/coupleHandler';
import { handleDailyMenu, handleLeaderboard } from './handlers/leaderboardHandler';
import { handleSync } from './handlers/syncHandler';
import { getCorsHeaders, jsonResponse, withCorsFromStub } from './http/response';
import { logWorkerEvent, type Env } from './types';

async function forwardMatchmaker(
  request: Request,
  env: Env,
  targetPath: string,
): Promise<Response> {
  const stub = env.MATCHMAKER.get(env.MATCHMAKER.idFromName('global'));
  const forwardUrl = new URL(request.url);
  forwardUrl.pathname = targetPath;
  const res = await stub.fetch(new Request(forwardUrl.toString(), request));
  return withCorsFromStub(request, res);
}

export function createWorkerApp() {
  const app = new Hono<{ Bindings: Env; Variables: { locale: SupportedLocale } }>();

  app.use('/api/*', async (c, next) => {
    if (c.req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: getCorsHeaders(c.req.raw),
      });
    }
    const rawLang =
      c.req.query('lang') ?? c.req.header('Accept-Language') ?? 'vi';
    c.set('locale', normalizeLocale(rawLang));
    await next();
    return undefined;
  });

  app.get('/api/health', (c) =>
    jsonResponse(c.req.raw, {
      ok: true,
      service: 'coop-house-defense',
      ts: Date.now(),
    }),
  );

  app.get('/api/daily', (c) => handleDailyMenu(c.req.raw, c.env));
  app.post('/api/auth/boot', (c) => handleBoot(c.req.raw, c.env));
  app.post('/api/auth/pin', (c) => handleSetPin(c.req.raw, c.env));
  app.post('/api/auth/recover', (c) => handleRecover(c.req.raw, c.env));
  app.post('/api/auth/google', (c) => handleGoogleAuth(c.req.raw, c.env));
  app.post('/api/action/gacha', (c) => handleGachaAction(c.req.raw, c.env));
  app.post('/api/action/gear', (c) => handleGearAction(c.req.raw, c.env));
  app.post('/api/sync', (c) => handleSync(c.req.raw, c.env));
  app.post('/api/couple', (c) => handleCouple(c.req.raw, c.env));
  app.get('/api/leaderboard', (c) => handleLeaderboard(c.req.raw, c.env, c.executionCtx));
  app.get('/api/match/quick', (c) => forwardMatchmaker(c.req.raw, c.env, '/quick'));
  app.on(['GET', 'POST'], '/api/match/room', (c) =>
    forwardMatchmaker(c.req.raw, c.env, '/room'),
  );

  app.get('/api/match/ws', (c) => {
    const roomCode = (c.req.query('room') || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(roomCode)) {
      return jsonResponse(
        c.req.raw,
        { ok: false, errorCode: 'INVALID_ROOM', error: 'room must be a 4-char code' },
        400,
      );
    }
    const stub = c.env.MATCH_ROOM.get(c.env.MATCH_ROOM.idFromName(roomCode));
    return stub.fetch(c.req.raw);
  });

  app.all('/api/*', (c) =>
    jsonResponse(c.req.raw, { ok: false, errorCode: 'NOT_FOUND', error: 'Not found' }, 404),
  );

  app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

  app.onError((error, c) => {
    const message = error instanceof Error ? error.message : 'Internal server error';
    logWorkerEvent('error', 'worker_error', {
      method: c.req.method,
      pathname: c.req.path,
      error: message,
    });
    return jsonResponse(
      c.req.raw,
      { ok: false, errorCode: 'INTERNAL_ERROR', error: 'Internal server error' },
      500,
    );
  });

  return app;
}
