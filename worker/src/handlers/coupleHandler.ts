import { verifySessionToken } from '../auth';
import {
  extractSessionToken,
  generateCoupleCode,
  jsonResponse,
  parseRequiredJsonBody,
} from '../http/response';
import type { Env, RelationshipRow } from '../types';
import { getVnDayKey, getVnDayStartMs } from '../validation/saveGuard';

interface PartnerSummary {
  playerId: string;
  nickname: string;
  highestChapter: number;
  highestTowerFloor: number;
}

async function fetchCouplePartner(
  env: Env,
  rel: RelationshipRow,
  playerId: string,
): Promise<PartnerSummary | null> {
  const partnerId = rel.user_a === playerId ? rel.user_b : rel.user_a;
  if (!partnerId) {
    return null;
  }
  const partner = await env.DB.prepare(
    'SELECT id, nickname, highest_chapter, highest_tower_floor FROM players WHERE id = ?',
  )
    .bind(partnerId)
    .first<{
      id: string;
      nickname: string;
      highest_chapter: number;
      highest_tower_floor: number;
    }>();
  if (!partner) {
    return null;
  }
  return {
    playerId: partner.id,
    nickname: partner.nickname,
    highestChapter: partner.highest_chapter,
    highestTowerFloor: partner.highest_tower_floor,
  };
}

function formatCouplePayload(
  rel: RelationshipRow,
  playerId: string,
  partner: PartnerSummary | null,
  nowMs: number,
  extra?: Record<string, unknown>,
): Record<string, unknown> {
  const todayKey = getVnDayKey(nowMs);
  const claimedToday =
    rel.daily_meal_bonus_at > 0 && getVnDayKey(rel.daily_meal_bonus_at) === todayKey;
  return {
    ok: true,
    coupleCode: rel.couple_code,
    role: rel.user_a === playerId ? 'A' : 'B',
    partner,
    familySkillTree: JSON.parse(rel.family_skill_tree || '{}'),
    dailyMealBonusAt: rel.daily_meal_bonus_at,
    dailyMealClaimedToday: claimedToday,
    ...(extra || {}),
  };
}

export async function handleCouple(request: Request, env: Env): Promise<Response> {
  const parsed = await parseRequiredJsonBody(request);
  if (!parsed.ok) {
    return jsonResponse(request, { ok: false, error: 'Invalid JSON payload' }, 400);
  }
  const body = parsed.data;
  const token = extractSessionToken(request, body.token);
  const sessionPlayerId = token ? await verifySessionToken(token, env.STATE_SECRET) : null;
  const requestedPlayerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
  const playerId = sessionPlayerId || requestedPlayerId;

  if (!playerId) {
    return jsonResponse(request, { ok: false, error: 'Missing playerId or session' }, 401);
  }

  const player = await env.DB.prepare(
    'SELECT id, nickname, highest_chapter, highest_tower_floor FROM players WHERE id = ?',
  )
    .bind(playerId)
    .first<{
      id: string;
      nickname: string;
      highest_chapter: number;
      highest_tower_floor: number;
    }>();

  if (!player) {
    return jsonResponse(request, { ok: false, error: 'Player not found' }, 404);
  }

  const nowMs = Date.now();
  const coupleCodeInput =
    typeof body.coupleCode === 'string' ? body.coupleCode.trim().toUpperCase() : '';
  const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : '';

  if (action === 'status') {
    const existing = await env.DB.prepare(
      'SELECT * FROM relationships WHERE user_a = ? OR user_b = ? LIMIT 1',
    )
      .bind(player.id, player.id)
      .first<RelationshipRow>();

    if (!existing) {
      return jsonResponse(request, {
        ok: true,
        coupleCode: '',
        role: null,
        partner: null,
        familySkillTree: {},
        dailyMealBonusAt: 0,
        dailyMealClaimedToday: false,
      });
    }
    const partner = await fetchCouplePartner(env, existing, player.id);
    return jsonResponse(request, formatCouplePayload(existing, player.id, partner, nowMs));
  }

  if (action === 'claim_meal') {
    const rel = coupleCodeInput
      ? await env.DB.prepare(
          'SELECT * FROM relationships WHERE couple_code = ? AND (user_a = ? OR user_b = ?) LIMIT 1',
        )
          .bind(coupleCodeInput, player.id, player.id)
          .first<RelationshipRow>()
      : await env.DB.prepare(
          'SELECT * FROM relationships WHERE user_a = ? OR user_b = ? LIMIT 1',
        )
          .bind(player.id, player.id)
          .first<RelationshipRow>();

    if (!rel) {
      return jsonResponse(
        request,
        { ok: false, error: 'Chưa ghép đôi để nhận Cơm Trưa!' },
        404,
      );
    }

    const vnDayStartMs = getVnDayStartMs(nowMs);
    const todayKey = getVnDayKey(nowMs);
    if (
      rel.daily_meal_bonus_at > 0 &&
      (rel.daily_meal_bonus_at >= vnDayStartMs || getVnDayKey(rel.daily_meal_bonus_at) === todayKey)
    ) {
      return jsonResponse(
        request,
        { ok: false, error: 'Hôm nay đã nhận Cơm Trưa rồi!' },
        429,
      );
    }

    const claimRes = await env.DB.prepare(
      'UPDATE relationships SET daily_meal_bonus_at = ? WHERE couple_code = ? AND daily_meal_bonus_at < ?',
    )
      .bind(nowMs, rel.couple_code, vnDayStartMs)
      .run();

    if (claimRes.meta.changes !== 1) {
      return jsonResponse(
        request,
        { ok: false, error: 'Hôm nay đã nhận Cơm Trưa rồi!' },
        429,
      );
    }

    await env.DB.prepare('UPDATE players SET coins = coins + 250, updated_at = ? WHERE id = ?')
      .bind(nowMs, player.id)
      .run();

    rel.daily_meal_bonus_at = nowMs;
    const partner = await fetchCouplePartner(env, rel, player.id);
    return jsonResponse(
      request,
      formatCouplePayload(rel, player.id, partner, nowMs, {
        mealBonusCoins: 250,
        lastCoupleMealDayKey: todayKey,
      }),
    );
  }

  if (!coupleCodeInput || action === 'create') {
    const existing = await env.DB.prepare(
      'SELECT * FROM relationships WHERE user_a = ? OR user_b = ? LIMIT 1',
    )
      .bind(player.id, player.id)
      .first<RelationshipRow>();

    if (existing) {
      const partner = await fetchCouplePartner(env, existing, player.id);
      return jsonResponse(request, formatCouplePayload(existing, player.id, partner, nowMs));
    }

    let coupleCode = generateCoupleCode();
    let created = false;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        await env.DB.prepare(
          'INSERT INTO relationships (couple_code, user_a, user_b, family_skill_tree, daily_meal_bonus_at) VALUES (?, ?, NULL, ?, 0)',
        )
          .bind(coupleCode, player.id, '{}')
          .run();
        created = true;
        break;
      } catch {
        coupleCode = generateCoupleCode();
      }
    }

    if (!created) {
      return jsonResponse(request, { ok: false, error: 'Failed to create couple code' }, 500);
    }

    return jsonResponse(request, {
      ok: true,
      coupleCode,
      role: 'A',
      partner: null,
      familySkillTree: {},
      dailyMealBonusAt: 0,
      dailyMealClaimedToday: false,
    });
  }

  const rel = await env.DB.prepare('SELECT * FROM relationships WHERE couple_code = ?')
    .bind(coupleCodeInput)
    .first<RelationshipRow>();

  if (!rel) {
    return jsonResponse(request, { ok: false, error: 'Couple code not found' }, 404);
  }

  if (rel.user_a !== player.id && rel.user_b !== player.id) {
    if (rel.user_b !== null) {
      return jsonResponse(request, { ok: false, error: 'Couple code already paired' }, 409);
    }
    const joinRes = await env.DB.prepare(
      'UPDATE relationships SET user_b = ? WHERE couple_code = ? AND user_b IS NULL',
    )
      .bind(player.id, coupleCodeInput)
      .run();

    if (joinRes.meta.changes !== 1) {
      return jsonResponse(request, { ok: false, error: 'Couple code already paired' }, 409);
    }
    rel.user_b = player.id;
  }

  const partner = await fetchCouplePartner(env, rel, player.id);
  return jsonResponse(request, formatCouplePayload(rel, player.id, partner, nowMs));
}
