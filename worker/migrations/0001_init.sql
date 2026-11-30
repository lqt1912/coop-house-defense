-- Cloudflare D1 Schema (3 Flat Tables per MASTER_PLAN Section 5.6)
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,
  recovery_code TEXT NOT NULL UNIQUE,
  pin_hash TEXT,
  google_sub TEXT UNIQUE,
  coins INTEGER NOT NULL DEFAULT 500,
  gems INTEGER NOT NULL DEFAULT 50,
  dust INTEGER NOT NULL DEFAULT 0,
  tickets INTEGER NOT NULL DEFAULT 3,
  highest_chapter INTEGER NOT NULL DEFAULT 1,
  highest_tower_floor INTEGER NOT NULL DEFAULT 1,
  save_json TEXT NOT NULL,
  save_version INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS relationships (
  couple_code TEXT PRIMARY KEY,
  user_a TEXT NOT NULL,
  user_b TEXT,
  family_skill_tree TEXT NOT NULL DEFAULT '{}',
  daily_meal_bonus_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS leaderboards (
  user_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  score INTEGER NOT NULL,
  nickname TEXT NOT NULL DEFAULT 'Bếp Trưởng',
  partner_nickname TEXT NOT NULL DEFAULT 'Gối Ôm',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, mode)
);

CREATE INDEX IF NOT EXISTS idx_lb_mode_score ON leaderboards(mode, score DESC);
