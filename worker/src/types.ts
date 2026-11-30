export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  MATCHMAKER: DurableObjectNamespace;
  MATCH_ROOM: DurableObjectNamespace;
  STATE_SECRET: string;
}

export interface PlayerRow {
  id: string;
  nickname: string;
  recovery_code: string;
  pin_hash: string | null;
  google_sub: string | null;
  coins: number;
  gems: number;
  dust: number;
  tickets: number;
  highest_chapter: number;
  highest_tower_floor: number;
  save_json: string;
  save_version: number;
  updated_at: number;
}

export interface RelationshipRow {
  couple_code: string;
  user_a: string;
  user_b: string | null;
  family_skill_tree: string;
  daily_meal_bonus_at: number;
}

export interface LeaderboardRow {
  user_id: string;
  nickname: string;
  partner_nickname: string;
  mode: string;
  score: number;
  updated_at: number;
}

export const SKIN_POOL: readonly string[] = [
  'skin_duck_classic',
  'skin_duck_red_hat',
  'skin_duck_cyber',
  'skin_sandal_gold',
  'skin_sandal_winged',
  'skin_fan_turbo',
  'skin_duster_phoenix',
  'skin_boba_matcha',
  'skin_boba_cheese',
  'skin_cooker_chef',
  'skin_cooker_galaxy',
  'skin_pan_obsidian',
  'skin_piggy_jade',
  'skin_vacuum_portal',
  'skin_speaker_neon',
  'skin_spray_dragon',
  'skin_ac_frost',
  'skin_router_rgb',
  'skin_induction_plasma',
  'skin_microwave_tesla',
  'skin_ledger_royal',
  'skin_rc_car_tank',
  'skin_teddy_crown',
  'skin_lego_mecha',
  'skin_spinner_flame',
  'skin_soap_rainbow',
  'skin_shower_firehose',
  'skin_toothbrush_sonic',
  'skin_tp_roll_pharaoh',
  'decor_red_calendar',
  'decor_grumpy_cat_frame',
  'decor_cozy_sofa',
];

/** Emit a structured JSON log line for Cloudflare Workers Observability. */
export function logWorkerEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta?: Record<string, unknown>,
): void {
  const payload = JSON.stringify({
    ts: Date.now(),
    level,
    event,
    ...(meta || {}),
  });
  if (level === 'error') {
    console.error(payload);
  } else if (level === 'warn') {
    console.warn(payload);
  } else {
    console.log(payload);
  }
}
