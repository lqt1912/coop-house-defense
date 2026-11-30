import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../index';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const QUEUE_TTL_MS = 60_000;
const ROOM_TTL_MS = 2 * 60 * 60 * 1000;

interface QueueRow extends Record<string, SqlStorageValue> {
  player_id: string;
  chapter: number;
  room_code: string;
  created_at: number;
}

interface RoomRow extends Record<string, SqlStorageValue> {
  room_code: string;
  host_id: string;
  chapter: number;
  mode: string;
  created_at: number;
}

function generateCode4(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < bytes.length; i += 1) {
    code += ROOM_CODE_ALPHABET[bytes[i] & 31];
  }
  return code;
}

/** Coordinates quick matchmaking queue and 4-char friend room creation. */
export class MatchmakerDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS queue (
          player_id TEXT PRIMARY KEY,
          chapter INTEGER NOT NULL,
          room_code TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_queue_chapter_created ON queue(chapter, created_at);

        CREATE TABLE IF NOT EXISTS rooms (
          room_code TEXT PRIMARY KEY,
          host_id TEXT NOT NULL,
          chapter INTEGER NOT NULL,
          mode TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
      `);
    });
  }

  private allocateRoomCode(nowMs: number): string {
    this.ctx.storage.sql.exec('DELETE FROM rooms WHERE created_at < ?', nowMs - ROOM_TTL_MS);
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const candidate = generateCode4();
      const existing = this.ctx.storage.sql
        .exec<{ room_code: string }>('SELECT room_code FROM rooms WHERE room_code = ?', candidate)
        .toArray();
      if (existing.length === 0) {
        return candidate;
      }
    }
    return generateCode4();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const nowMs = Date.now();

    if (request.method === 'GET' && path === '/quick') {
      const playerId = (url.searchParams.get('playerId') || '').trim() || `guest_${crypto.randomUUID().slice(0, 8)}`;
      const chapterRaw = Number.parseInt(url.searchParams.get('chapter') || '1', 10);
      const chapter = Number.isFinite(chapterRaw) && chapterRaw >= 1 ? Math.min(99, chapterRaw) : 1;
      const soloOnly = url.searchParams.get('solo') === '1' || url.searchParams.get('bot') === '1';

      this.ctx.storage.sql.exec('DELETE FROM queue WHERE created_at < ?', nowMs - QUEUE_TTL_MS);

      if (!soloOnly) {
        const waiting = this.ctx.storage.sql
          .exec<QueueRow>(
            'SELECT player_id, chapter, room_code, created_at FROM queue WHERE chapter = ? AND player_id != ? ORDER BY created_at ASC LIMIT 1',
            chapter,
            playerId,
          )
          .toArray();

        if (waiting.length > 0) {
          const partner = waiting[0];
          this.ctx.storage.sql.exec('DELETE FROM queue WHERE player_id = ?', partner.player_id);
          return Response.json({
            ok: true,
            roomCode: partner.room_code,
            chapter,
            matched: true,
            hasBotPartner: false,
            partnerId: partner.player_id,
            role: 'GUEST',
          });
        }
      }

      const existingSelf = !soloOnly
        ? this.ctx.storage.sql
            .exec<QueueRow>(
              'SELECT player_id, chapter, room_code, created_at FROM queue WHERE player_id = ? AND chapter = ?',
              playerId,
              chapter,
            )
            .toArray()
        : [];

      const roomCode = existingSelf.length > 0 ? existingSelf[0].room_code : this.allocateRoomCode(nowMs);

      this.ctx.storage.sql.exec(
        'INSERT OR REPLACE INTO rooms (room_code, host_id, chapter, mode, created_at) VALUES (?, ?, ?, ?, ?)',
        roomCode,
        playerId,
        chapter,
        'COOP',
        nowMs,
      );

      if (!soloOnly) {
        this.ctx.storage.sql.exec(
          'INSERT OR REPLACE INTO queue (player_id, chapter, room_code, created_at) VALUES (?, ?, ?, ?)',
          playerId,
          chapter,
          roomCode,
          nowMs,
        );
      }

      return Response.json({
        ok: true,
        roomCode,
        chapter,
        matched: false,
        hasBotPartner: true,
        role: 'HOST',
      });
    }

    if (request.method === 'POST' && path === '/room') {
      let body: { playerId?: unknown; chapter?: unknown; mode?: unknown } = {};
      const contentType = request.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        try {
          const parsed = await request.json();
          if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
            body = parsed as { playerId?: unknown; chapter?: unknown; mode?: unknown };
          }
        } catch {
          return Response.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
        }
      }

      const hostId =
        typeof body.playerId === 'string' && body.playerId.trim()
          ? body.playerId.trim().slice(0, 64)
          : `guest_${crypto.randomUUID().slice(0, 8)}`;
      const chapterNum =
        typeof body.chapter === 'number' && Number.isInteger(body.chapter) && body.chapter >= 1
          ? Math.min(99, body.chapter)
          : 1;
      const mode =
        body.mode === 'CAMPAIGN' || body.mode === 'TOWER' || body.mode === 'COOP'
          ? body.mode
          : 'COOP';

      const roomCode = this.allocateRoomCode(nowMs);
      this.ctx.storage.sql.exec(
        'INSERT OR REPLACE INTO rooms (room_code, host_id, chapter, mode, created_at) VALUES (?, ?, ?, ?, ?)',
        roomCode,
        hostId,
        chapterNum,
        mode,
        nowMs,
      );

      return Response.json({
        ok: true,
        roomCode,
        chapter: chapterNum,
        mode,
        hasBotPartner: false,
        createdAt: nowMs,
      });
    }

    if (request.method === 'GET' && path === '/room') {
      const code = (url.searchParams.get('code') || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{4}$/.test(code)) {
        return Response.json({ ok: false, error: 'Invalid room code' }, { status: 400 });
      }
      const rows = this.ctx.storage.sql
        .exec<RoomRow>(
          'SELECT room_code, host_id, chapter, mode, created_at FROM rooms WHERE room_code = ?',
          code,
        )
        .toArray();
      if (rows.length === 0) {
        return Response.json({ ok: false, error: 'Room not found' }, { status: 404 });
      }
      const row = rows[0];
      return Response.json({
        ok: true,
        roomCode: row.room_code,
        hostId: row.host_id,
        chapter: row.chapter,
        mode: row.mode,
        createdAt: row.created_at,
      });
    }

    return Response.json({ ok: false, error: 'Not found' }, { status: 404 });
  }
}
