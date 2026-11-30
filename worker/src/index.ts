import { MatchmakerDO } from './do/MatchmakerDO';
import { MatchRoomDO } from './do/MatchRoomDO';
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

export { MatchmakerDO, MatchRoomDO };
export type { Env };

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

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === 'OPTIONS' && pathname.startsWith('/api/')) {
      return new Response(null, {
        status: 204,
        headers: getCorsHeaders(request),
      });
    }

    try {
      if (request.method === 'GET' && pathname === '/api/health') {
        return jsonResponse(request, {
          ok: true,
          service: 'coop-house-defense',
          ts: Date.now(),
        });
      }

      if (request.method === 'GET' && pathname === '/api/daily') {
        return await handleDailyMenu(request, env);
      }

      if (request.method === 'POST' && pathname === '/api/auth/boot') {
        return await handleBoot(request, env);
      }

      if (request.method === 'POST' && pathname === '/api/auth/pin') {
        return await handleSetPin(request, env);
      }

      if (request.method === 'POST' && pathname === '/api/auth/recover') {
        return await handleRecover(request, env);
      }

      if (request.method === 'POST' && pathname === '/api/auth/google') {
        return await handleGoogleAuth(request, env);
      }

      if (request.method === 'POST' && pathname === '/api/action/gacha') {
        return await handleGachaAction(request, env);
      }

      if (request.method === 'POST' && pathname === '/api/action/gear') {
        return await handleGearAction(request, env);
      }

      if (request.method === 'POST' && pathname === '/api/sync') {
        return await handleSync(request, env);
      }

      if (request.method === 'POST' && pathname === '/api/couple') {
        return await handleCouple(request, env);
      }

      if (request.method === 'GET' && pathname === '/api/leaderboard') {
        return await handleLeaderboard(request, env, ctx);
      }

      if (request.method === 'GET' && pathname === '/api/match/quick') {
        return await forwardMatchmaker(request, env, '/quick');
      }

      if (
        (request.method === 'POST' || request.method === 'GET') &&
        pathname === '/api/match/room'
      ) {
        return await forwardMatchmaker(request, env, '/room');
      }

      if (request.method === 'GET' && pathname === '/api/match/ws') {
        const roomCode = (url.searchParams.get('room') || '').trim().toUpperCase();
        if (!/^[A-Z0-9]{4}$/.test(roomCode)) {
          return jsonResponse(request, { ok: false, error: 'room must be a 4-char code' }, 400);
        }
        const stub = env.MATCH_ROOM.get(env.MATCH_ROOM.idFromName(roomCode));
        return await stub.fetch(request);
      }

      if (pathname.startsWith('/api/')) {
        return jsonResponse(request, { ok: false, error: 'Not found' }, 404);
      }

      return await env.ASSETS.fetch(request);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Internal server error';
      logWorkerEvent('error', 'worker_error', {
        method: request.method,
        path: pathname,
        error: message,
      });
      return jsonResponse(request, { ok: false, error: 'Internal server error' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
