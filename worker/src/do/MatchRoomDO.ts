import { DurableObject } from 'cloudflare:workers';
import * as v from 'valibot';
import {
  BOARD_TOTAL_SLOTS,
  REINFORCEMENT_COOLDOWN_MS,
  type MatchAction,
  type OccupiedCell,
  type WSRelayMessage,
} from '../../../shared/protocol';
import { MatchActionSchema } from '../../../shared/schemas/actionSchema';
import type { Env } from '../types';

const RECONNECT_WINDOW_MS = 120_000;
const MAX_ACTION_LOG = 60;
const ROOM_STATE_KEY = 'room';

const RELAYABLE_ACTION_TYPES = new Set<string>([
  'SEND_TOWER',
  'SEND_GOLD',
  'FUND_CANNON',
  'BONK',
  'VOTE_CARD',
  'REROLL_VOTE',
  'ULTIMATE',
  'PING',
  'RECEIVE_REINFORCEMENT',
  'SELL_TOWER',
  'CALL_WAVE_EARLY',
  'PARTNER_SHOOT',
  'SUMMON',
  'MERGE',
  'MOVE',
  'CLEAN_CLUTTER',
  'SET_PRIORITY',
]);

function isOccupiedTowerCell(value: unknown): value is OccupiedCell {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const obj = value as Partial<OccupiedCell>;
  return (
    obj.kind === 'TOWER' &&
    typeof obj.towerId === 'string' &&
    obj.towerId.length > 0 &&
    (obj.stars === 1 || obj.stars === 2 || obj.stars === 3 || obj.stars === 4) &&
    typeof obj.level === 'number' &&
    Number.isFinite(obj.level)
  );
}

interface RoomPeer {
  playerId: string;
  nickname: string;
  joinedAtMs: number;
}

interface DisconnectedPeer {
  playerId: string;
  nickname: string;
  disconnectedAtMs: number;
  reconnectDeadlineMs: number;
}

interface ActiveVote {
  votesByPlayer: Record<string, string>;
  updatedAtMs: number;
}

export interface MatchRoomState {
  roomCode: string;
  peers: Record<string, RoomPeer>;
  lastCooldownByPlayer: Record<string, number>;
  cannonProgress: number;
  activeVote: ActiveVote | null;
  disconnectedPeers: Record<string, DisconnectedPeer>;
  hasBotPartner: boolean;
  actionLog: WSRelayMessage[];
}

interface SocketAttachment {
  playerId: string;
  nickname: string;
}

function defaultRoomState(roomCode: string): MatchRoomState {
  return {
    roomCode,
    peers: {},
    lastCooldownByPlayer: {},
    cannonProgress: 0,
    activeVote: null,
    disconnectedPeers: {},
    hasBotPartner: false,
    actionLog: [],
  };
}

function safeSend(ws: WebSocket, payload: WSRelayMessage): void {
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Socket may already be closing.
  }
}

/** Durable Object room using WebSocket Hibernation for 2-player Co-op relay and 120s reconnect. */
export class MatchRoomDO extends DurableObject<Env> {
  private readonly decoder = new TextDecoder();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
  }

  private async loadState(fallbackRoomCode = 'ROOM'): Promise<MatchRoomState> {
    const stored = await this.ctx.storage.get<MatchRoomState>(ROOM_STATE_KEY);
    if (stored) {
      return stored;
    }
    return defaultRoomState(fallbackRoomCode);
  }

  private async saveState(state: MatchRoomState): Promise<void> {
    if (state.actionLog.length > MAX_ACTION_LOG) {
      state.actionLog = state.actionLog.slice(-MAX_ACTION_LOG);
    }
    await this.ctx.storage.put(ROOM_STATE_KEY, state);
  }

  private pruneExpiredDisconnects(state: MatchRoomState, nowMs: number): void {
    for (const [peerId, info] of Object.entries(state.disconnectedPeers)) {
      if (nowMs > info.reconnectDeadlineMs) {
        delete state.disconnectedPeers[peerId];
      }
    }
  }

  private getPeerIdentity(ws: WebSocket): SocketAttachment {
    const tags = this.ctx.getTags(ws);
    if (tags.length >= 2 && tags[0]) {
      return { playerId: tags[0], nickname: tags[1] || 'Bếp Trưởng' };
    }
    const attachment = ws.deserializeAttachment() as Partial<SocketAttachment> | null;
    if (attachment && typeof attachment.playerId === 'string' && attachment.playerId) {
      return {
        playerId: attachment.playerId,
        nickname: typeof attachment.nickname === 'string' && attachment.nickname ? attachment.nickname : 'Bếp Trưởng',
      };
    }
    return { playerId: 'unknown', nickname: 'Bếp Trưởng' };
  }

  private getActivePeerNames(state: MatchRoomState): string[] {
    return Object.values(state.peers).map((p) => p.nickname);
  }

  private broadcast(
    payload: WSRelayMessage,
    excludeSocket?: WebSocket,
  ): void {
    const serialized = JSON.stringify(payload);
    for (const socket of this.ctx.getWebSockets()) {
      if (excludeSocket && socket === excludeSocket) {
        continue;
      }
      try {
        socket.send(serialized);
      } catch {
        // Ignore closed socket; webSocketClose cleans it up.
      }
    }
  }

  private buildBotReply(
    state: MatchRoomState,
    action: MatchAction,
    nowMs: number,
  ): WSRelayMessage | null {
    const peerNames = this.getActivePeerNames(state);
    const base = {
      kind: 'BOT_EVENT' as const,
      roomCode: state.roomCode,
      senderId: 'bot_goi_om',
      senderName: 'Gối Ôm',
      peers: peerNames,
      hasBotPartner: true,
      ts: nowMs,
    };

    switch (action.type) {
      case 'PING':
        return {
          ...base,
          action: { type: 'PING', senderName: 'Gối Ôm' },
          message: 'Gối Ôm đã sẵn sàng giữ cửa!',
        };
      case 'BONK':
        return {
          ...base,
          action: { type: 'BONK', senderName: 'Gối Ôm' },
          message: 'Ối! Đang tăng tốc dọn quái đây!',
        };
      case 'SEND_TOWER':
        return {
          ...base,
          action: { type: 'SEND_GOLD', amount: 35 },
          message: 'Đã nhận trụ tiếp viện! Gửi lại 35 vàng!',
        };
      case 'SEND_GOLD': {
        const giftTower: OccupiedCell = {
          kind: 'TOWER',
          towerId: 'fan',
          stars: 2,
          level: 3,
          gifted: true,
          targetPriority: 'FIRST',
        };
        return {
          ...base,
          action: {
            type: 'RECEIVE_REINFORCEMENT',
            slotIndex: 0,
            tower: giftTower,
            senderName: 'Gối Ôm',
          },
          message: 'Cảm ơn vàng! Gửi Quạt 2 sao tiếp viện!',
        };
      }
      case 'FUND_CANNON':
        state.cannonProgress += 25;
        return {
          ...base,
          action: { type: 'FUND_CANNON', amount: 25 },
          message: 'Gối Ôm góp thêm 25 vàng vào Đại Bác Chung!',
        };
      case 'VOTE_CARD':
        return {
          ...base,
          action: { type: 'VOTE_CARD', cardId: action.cardId },
          message: 'Gối Ôm đồng ý chọn thẻ nâng cấp này!',
        };
      case 'ULTIMATE':
        return {
          ...base,
          action: { type: 'ULTIMATE' },
          message: 'Kích hoạt Siêu Chảo Chống Dính cùng bạn!',
        };
      case 'CALL_WAVE_EARLY':
        return {
          ...base,
          action: {
            type: 'PARTNER_SHOOT',
            partnerSlot: 0,
            towerId: 'duck',
            stars: 2,
            damage: 45,
            element: 'SOUND',
          },
          message: 'Gối Ôm sẵn sàng bắn hỗ trợ gọi quái sớm!',
        };
      default:
        return null;
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const roomParam = (url.searchParams.get('room') || 'ROOM').trim().toUpperCase();

    if (request.method === 'GET' && url.pathname.endsWith('/state')) {
      const state = await this.loadState(roomParam);
      this.pruneExpiredDisconnects(state, Date.now());
      return Response.json({
        ok: true,
        roomCode: state.roomCode,
        peers: Object.values(state.peers),
        cannonProgress: state.cannonProgress,
        activeVote: state.activeVote,
        hasBotPartner: state.hasBotPartner,
        disconnectedCount: Object.keys(state.disconnectedPeers).length,
      });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return Response.json(
        { ok: false, error: 'Expected WebSocket upgrade request' },
        { status: 426 },
      );
    }

    const nowMs = Date.now();
    const state = await this.loadState(roomParam);
    if (!state.roomCode || state.roomCode === 'ROOM') {
      state.roomCode = roomParam;
    }
    this.pruneExpiredDisconnects(state, nowMs);

    const playerId = (url.searchParams.get('playerId') || '').trim().slice(0, 64) || `p_${crypto.randomUUID().slice(0, 8)}`;
    const nickname = (url.searchParams.get('nickname') || '').trim().slice(0, 32) || 'Bếp Trưởng';
    const botParam = url.searchParams.get('bot');

    const activeHumanIds = Object.keys(state.peers);
    const disconnectedIds = Object.keys(state.disconnectedPeers);
    const reservedCount = new Set([...activeHumanIds, ...disconnectedIds]).size;

    const isKnownActive = Boolean(state.peers[playerId]);
    const isReconnecting = Boolean(state.disconnectedPeers[playerId]);

    if (!isKnownActive && !isReconnecting && reservedCount >= 2) {
      return Response.json(
        { ok: false, error: 'Room is full (max 2 players)' },
        { status: 409 },
      );
    }

    // Close duplicate sockets for the same playerId cleanly before attaching the new one.
    for (const existingSocket of this.ctx.getWebSockets(playerId)) {
      try {
        existingSocket.close(1000, 'Replaced by new connection');
      } catch {
        // Ignore already-closed socket.
      }
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.ctx.acceptWebSocket(server, [playerId, nickname]);
    server.serializeAttachment({ playerId, nickname } satisfies SocketAttachment);

    const disconnectedEntry = state.disconnectedPeers[playerId];
    const reconnectedWithinGrace =
      Boolean(disconnectedEntry) && nowMs <= disconnectedEntry.reconnectDeadlineMs;
    if (disconnectedEntry) {
      delete state.disconnectedPeers[playerId];
    }

    state.peers[playerId] = {
      playerId,
      nickname,
      joinedAtMs: nowMs,
    };

    const peerCount = Object.keys(state.peers).length;
    if (peerCount >= 2) {
      state.hasBotPartner = false;
    } else if (botParam === '0' || botParam === 'false') {
      state.hasBotPartner = false;
    } else if (botParam === '1' || botParam === 'true' || !isKnownActive) {
      state.hasBotPartner = true;
    }

    await this.saveState(state);

    const peerNames = this.getActivePeerNames(state);
    const roomStateMsg: WSRelayMessage = {
      kind: 'ROOM_STATE',
      roomCode: state.roomCode,
      senderId: 'server',
      senderName: 'Server',
      peers: peerNames,
      hasBotPartner: state.hasBotPartner,
      message: `Room ${state.roomCode} ready`,
      ts: nowMs,
    };

    // Broadcast updated ROOM_STATE to all sockets including newly joined peer.
    this.broadcast(roomStateMsg);

    if (reconnectedWithinGrace && disconnectedEntry) {
      const reconnectedMsg: WSRelayMessage = {
        kind: 'PLAYER_RECONNECTED',
        roomCode: state.roomCode,
        senderId: playerId,
        senderName: nickname,
        peers: peerNames,
        hasBotPartner: state.hasBotPartner,
        message: `${nickname} reconnected`,
        ts: nowMs,
      };
      this.broadcast(reconnectedMsg, server);

      // Replay missed relay actions during the disconnect window.
      for (const entry of state.actionLog) {
        if (entry.ts >= disconnectedEntry.disconnectedAtMs && entry.senderId !== playerId) {
          safeSend(server, entry);
        }
      }
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const nowMs = Date.now();
    const { playerId, nickname } = this.getPeerIdentity(ws);
    const state = await this.loadState();
    this.pruneExpiredDisconnects(state, nowMs);

    let rawText: string;
    if (typeof message === 'string') {
      rawText = message;
    } else {
      rawText = this.decoder.decode(message);
    }

    if (rawText.length > 16_384) {
      safeSend(ws, {
        kind: 'ERROR',
        roomCode: state.roomCode,
        senderId: 'server',
        senderName: 'Server',
        message: 'Payload too large',
        ts: nowMs,
      });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      safeSend(ws, {
        kind: 'ERROR',
        roomCode: state.roomCode,
        senderId: 'server',
        senderName: 'Server',
        message: 'Malformed JSON payload',
        ts: nowMs,
      });
      return;
    }

    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      safeSend(ws, {
        kind: 'ERROR',
        roomCode: state.roomCode,
        senderId: 'server',
        senderName: 'Server',
        message: 'Expected JSON object',
        ts: nowMs,
      });
      return;
    }

    const envelope = parsed as { action?: unknown; type?: unknown; senderName?: unknown };
    const senderDisplayName =
      typeof envelope.senderName === 'string' && envelope.senderName.trim()
        ? envelope.senderName.trim().slice(0, 32)
        : nickname || 'Đồng đội';
    const candidate =
      typeof envelope.action === 'object' && envelope.action !== null && !Array.isArray(envelope.action)
        ? envelope.action
        : parsed;

    const validated = v.safeParse(MatchActionSchema, candidate);
    if (!validated.success) {
      safeSend(ws, {
        kind: 'ERROR',
        roomCode: state.roomCode,
        senderId: 'server',
        senderName: 'Server',
        eventKey: 'errors:ACTION_UNAVAILABLE',
        message: 'Invalid or unsupported action payload',
        ts: nowMs,
      });
      return;
    }

    const action = validated.output as MatchAction;
    if (!RELAYABLE_ACTION_TYPES.has(action.type)) {
      safeSend(ws, {
        kind: 'ERROR',
        roomCode: state.roomCode,
        senderId: 'server',
        senderName: 'Server',
        eventKey: 'errors:ACTION_UNAVAILABLE',
        message: 'Unsupported action type',
        ts: nowMs,
      });
      return;
    }

    let relayAction: MatchAction = action;

    if (action.type === 'SELL_TOWER') {
      const idx = (action as { index?: unknown }).index;
      if (
        typeof idx !== 'number' ||
        !Number.isInteger(idx) ||
        idx < 0 ||
        idx >= BOARD_TOTAL_SLOTS
      ) {
        safeSend(ws, {
          kind: 'ERROR',
          roomCode: state.roomCode,
          senderId: 'server',
          senderName: 'Server',
          message: 'Invalid SELL_TOWER index',
          ts: nowMs,
        });
        return;
      }
    }

    if (action.type === 'SEND_TOWER') {
      const fromIdx = (action as { fromIndex?: unknown }).fromIndex;
      if (
        typeof fromIdx !== 'number' ||
        !Number.isInteger(fromIdx) ||
        fromIdx < 0 ||
        fromIdx >= BOARD_TOTAL_SLOTS
      ) {
        safeSend(ws, {
          kind: 'ERROR',
          roomCode: state.roomCode,
          senderId: 'server',
          senderName: 'Server',
          message: 'Invalid SEND_TOWER fromIndex',
          ts: nowMs,
        });
        return;
      }

      const rawTower = (action as { tower?: unknown }).tower;
      if (rawTower !== undefined && !isOccupiedTowerCell(rawTower)) {
        safeSend(ws, {
          kind: 'ERROR',
          roomCode: state.roomCode,
          senderId: 'server',
          senderName: 'Server',
          message: 'Invalid SEND_TOWER tower payload',
          ts: nowMs,
        });
        return;
      }

      const lastSentAt = state.lastCooldownByPlayer[playerId] ?? 0;
      const elapsedMs = nowMs - lastSentAt;
      if (lastSentAt > 0 && elapsedMs < REINFORCEMENT_COOLDOWN_MS) {
        const remainingSec = Math.ceil((REINFORCEMENT_COOLDOWN_MS - elapsedMs) / 1000);
        safeSend(ws, {
          kind: 'ERROR',
          roomCode: state.roomCode,
          senderId: 'server',
          senderName: 'Server',
          message: `SEND_TOWER cooldown active (${remainingSec}s remaining)`,
          ts: nowMs,
        });
        return;
      }
      state.lastCooldownByPlayer[playerId] = nowMs;

      if (rawTower && isOccupiedTowerCell(rawTower)) {
        relayAction = {
          type: 'RECEIVE_REINFORCEMENT',
          tower: rawTower,
          senderName: senderDisplayName || 'Đồng đội',
        };
      }
    }

    if (action.type === 'SEND_GOLD' || action.type === 'FUND_CANNON') {
      const amount = (action as { amount?: unknown }).amount;
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 10_000) {
        safeSend(ws, {
          kind: 'ERROR',
          roomCode: state.roomCode,
          senderId: 'server',
          senderName: 'Server',
          message: `Invalid ${action.type} amount`,
          ts: nowMs,
        });
        return;
      }
      if (action.type === 'FUND_CANNON') {
        state.cannonProgress += Math.floor(amount);
      }
    }

    if (action.type === 'VOTE_CARD') {
      const cardId = (action as { cardId?: unknown }).cardId;
      if (typeof cardId !== 'string' || !cardId.trim()) {
        safeSend(ws, {
          kind: 'ERROR',
          roomCode: state.roomCode,
          senderId: 'server',
          senderName: 'Server',
          message: 'Invalid VOTE_CARD cardId',
          ts: nowMs,
        });
        return;
      }
      if (!state.activeVote) {
        state.activeVote = { votesByPlayer: {}, updatedAtMs: nowMs };
      }
      state.activeVote.votesByPlayer[playerId] = cardId.trim();
      state.activeVote.updatedAtMs = nowMs;
    }

    const validatedAction = action as MatchAction;
    const peerNames = this.getActivePeerNames(state);
    const relayMsg: WSRelayMessage = {
      kind: 'PLAYER_ACTION',
      roomCode: state.roomCode,
      senderId: playerId,
      senderName: senderDisplayName,
      action: relayAction,
      peers: peerNames,
      hasBotPartner: state.hasBotPartner,
      ts: nowMs,
    };

    state.actionLog.push(relayMsg);
    this.broadcast(relayMsg, ws);

    if (state.hasBotPartner && Object.keys(state.peers).length === 1) {
      const botReply = this.buildBotReply(state, validatedAction, Date.now());
      if (botReply) {
        state.actionLog.push(botReply);
        safeSend(ws, botReply);
      }
    }

    await this.saveState(state);
  }

  private async handleDisconnect(ws: WebSocket): Promise<void> {
    const nowMs = Date.now();
    const { playerId, nickname } = this.getPeerIdentity(ws);
    if (!playerId || playerId === 'unknown') {
      return;
    }

    // Check if another active socket still belongs to this player (rapid reconnect case).
    const remainingForPlayer = this.ctx.getWebSockets(playerId).filter((s) => s !== ws);
    if (remainingForPlayer.length > 0) {
      return;
    }

    const state = await this.loadState();
    this.pruneExpiredDisconnects(state, nowMs);

    if (state.peers[playerId]) {
      delete state.peers[playerId];
      state.disconnectedPeers[playerId] = {
        playerId,
        nickname,
        disconnectedAtMs: nowMs,
        reconnectDeadlineMs: nowMs + RECONNECT_WINDOW_MS,
      };
      if (typeof this.ctx.storage.setAlarm === 'function') {
        await this.ctx.storage.setAlarm(nowMs + RECONNECT_WINDOW_MS + 5_000);
      }
    }

    await this.saveState(state);

    const peerNames = this.getActivePeerNames(state);
    this.broadcast({
      kind: 'PLAYER_DISCONNECTED',
      roomCode: state.roomCode,
      senderId: playerId,
      senderName: nickname,
      peers: peerNames,
      hasBotPartner: state.hasBotPartner,
      message: `${nickname} disconnected (120s reconnect window)`,
      ts: nowMs,
    });
  }

  async webSocketClose(
    ws: WebSocket,
    _code: number,
    _reason: string,
    _wasClean: boolean,
  ): Promise<void> {
    await this.handleDisconnect(ws);
  }

  async webSocketError(ws: WebSocket, _error: unknown): Promise<void> {
    await this.handleDisconnect(ws);
  }

  async alarm(): Promise<void> {
    const state = await this.loadState();
    const nowMs = Date.now();
    this.pruneExpiredDisconnects(state, nowMs);

    const activeSockets = this.ctx.getWebSockets();
    const remainingDisconnected = Object.values(state.disconnectedPeers);
    if (activeSockets.length === 0 && remainingDisconnected.length === 0) {
      if (typeof this.ctx.storage.delete === 'function') {
        await this.ctx.storage.delete(ROOM_STATE_KEY);
      }
      return;
    }

    await this.saveState(state);
    if (remainingDisconnected.length > 0 && typeof this.ctx.storage.setAlarm === 'function') {
      const earliestDeadline = Math.min(
        ...remainingDisconnected.map((peer) => peer.reconnectDeadlineMs),
      );
      await this.ctx.storage.setAlarm(Math.max(nowMs + 1_000, earliestDeadline + 5_000));
    }
  }
}
