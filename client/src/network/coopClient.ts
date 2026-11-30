import { getLocale, resources, t, translateMsg } from '@shared/i18n';
import type { ElementType, MatchAction, OccupiedCell, WSRelayMessage, WeaponId } from '@shared/protocol';

export type CoopConnectionMode = 'ONLINE_WS' | 'BOT_GOI_OM' | 'CONNECTING';

export interface CoopPartnerSnapshot {
  name: string;
  gold: number;
  isBot: boolean;
  connected: boolean;
  roomCode: string;
  lastBonkReply: string | null;
  miniTowers: Array<{ weaponId: WeaponId; stars: 1 | 2 | 3 }>;
}

export interface CoopClientCallbacks {
  onStatusChange?: (mode: CoopConnectionMode, snapshot: CoopPartnerSnapshot) => void;
  onRemoteAction?: (action: MatchAction, senderName: string, isBot: boolean) => void;
  onSystemMessage?: (text: string) => void;
}

const BOT_POOL: WeaponId[] = ['duck', 'fan', 'sandal', 'boba', 'cooker', 'pan'];
const BOT_ELEMENTS: Record<WeaponId, ElementType> = {
  duck: 'SOUND',
  sandal: 'PHYS',
  fan: 'SOUND',
  duster: 'PHYS',
  boba: 'SPICE',
  cooker: 'HEAT',
  pan: 'PHYS',
  piggy: 'PHYS',
  vacuum: 'PHYS',
  speaker: 'SOUND',
  spray: 'HEAT',
  ac: 'COLD',
  router: 'SOUND',
  induction: 'HEAT',
  microwave: 'SOUND',
  ledger: 'PHYS',
  rc_car: 'PHYS',
  teddy: 'PHYS',
  lego: 'PHYS',
  spinner: 'PHYS',
  soap: 'SPICE',
  shower: 'WET',
  toothbrush: 'WET',
  tp_roll: 'SPICE',
};

const BOT_REPLIES = [
  'Gối Ôm: Á! Đang tỉnh ngủ bắn phụ nè!',
  'Gối Ôm: Đừng gõ nữa, đang dồn tiền Đại Bác!',
  'Gối Ôm: Chuẩn bị nhận Vịt/Quạt tiếp viện nha!',
  'Gối Ôm: Nóc nhà chỉ đạo quá chuẩn!',
];

export class CoopClient {
  private ws: WebSocket | null = null;
  private botTimerId: number | null = null;
  private botShootTimerId: number | null = null;
  private mode: CoopConnectionMode = 'BOT_GOI_OM';
  private callbacks: CoopClientCallbacks = {};
  private playerId = 'local_guest_01';
  private nickname = 'Bếp Trưởng';
  private roomCode = 'BOT1';
  private intentionalClose = false;
  private botTickCounter = 0;
  private botShootCounter = 0;
  private allowBotShoot = true;

  public snapshot: CoopPartnerSnapshot = {
    name: 'Bot Gối Ôm',
    gold: 260,
    isBot: true,
    connected: true,
    roomCode: 'BOT1',
    lastBonkReply: null,
    miniTowers: [
      { weaponId: 'fan', stars: 2 },
      { weaponId: 'duck', stars: 1 },
      { weaponId: 'boba', stars: 2 },
      { weaponId: 'cooker', stars: 1 },
    ],
  };

  public setCallbacks(callbacks: CoopClientCallbacks): void {
    this.callbacks = callbacks;
  }

  public async requestQuickMatch(playerId: string, _nickname: string, chapterId: number): Promise<string> {
    try {
      const res = await fetch(
        `/api/match/quick?playerId=${encodeURIComponent(playerId)}&chapter=${chapterId}`,
        { credentials: 'include' },
      );
      if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
        const data = (await res.json()) as { roomCode?: string };
        if (data.roomCode) return data.roomCode;
      }
    } catch {
      // Fallback to offline room code
    }
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  public async createOrJoinRoom(
    playerId: string,
    _nickname: string,
    requestedCode?: string,
    chapterId = 1,
  ): Promise<string> {
    const clean = (requestedCode || '').trim().toUpperCase();
    if (clean.length === 4 && /^[A-Z0-9]{4}$/.test(clean)) {
      try {
        const res = await fetch(`/api/match/room?code=${encodeURIComponent(clean)}`, {
          credentials: 'include',
        });
        if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
          const data = (await res.json()) as { roomCode?: string };
          if (data.roomCode) return data.roomCode;
        }
      } catch {
        // Offline fallback returns requested 4-char code
      }
      return clean;
    }

    try {
      const res = await fetch('/api/match/room', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId, chapter: chapterId, mode: 'COOP' }),
      });
      if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
        const data = (await res.json()) as { roomCode?: string };
        if (data.roomCode) return data.roomCode;
      }
    } catch {
      // Fallback to local 4-char code
    }
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  public connect(opts: {
    roomCode: string;
    playerId: string;
    nickname: string;
    forceBotOnly?: boolean;
    allowBotAutoActions?: boolean;
  }): void {
    this.disconnect();
    this.intentionalClose = false;
    this.allowBotShoot = opts.allowBotAutoActions ?? true;
    const normalizedRoom = opts.roomCode.trim().toUpperCase().slice(0, 4).padEnd(4, '1');
    this.roomCode = normalizedRoom;
    this.playerId = opts.playerId;
    this.nickname = opts.nickname;

    this.snapshot = {
      name: opts.forceBotOnly ? t('combat:botName') : '...',
      gold: 260,
      isBot: Boolean(opts.forceBotOnly),
      connected: Boolean(opts.forceBotOnly),
      roomCode: normalizedRoom,
      lastBonkReply: null,
      miniTowers: [
        { weaponId: 'fan', stars: 2 },
        { weaponId: 'duck', stars: 1 },
        { weaponId: 'boba', stars: 2 },
        { weaponId: 'cooker', stars: 1 },
      ],
    };

    if (opts.forceBotOnly || typeof WebSocket === 'undefined') {
      this.activateBotFallback();
      return;
    }

    this.mode = 'CONNECTING';
    this.emitStatus();

    const proto = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = typeof window !== 'undefined' ? window.location.host : '127.0.0.1:8787';
    const wsUrl = `${proto}//${host}/api/match/ws?room=${encodeURIComponent(this.roomCode)}&playerId=${encodeURIComponent(this.playerId)}&nickname=${encodeURIComponent(this.nickname)}`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      const botGraceTimer = window.setTimeout(() => {
        if (this.mode === 'CONNECTING') {
          this.activateBotFallback();
        }
      }, 2200);

      ws.onopen = () => {
        window.clearTimeout(botGraceTimer);
        this.mode = 'ONLINE_WS';
        this.snapshot.connected = true;
        this.snapshot.isBot = false;
        this.snapshot.name = this.roomCode;
        this.stopBotLoop();
        this.emitStatus();
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as WSRelayMessage;
          const resolvedText = msg.eventKey
            ? translateMsg({ key: msg.eventKey, params: msg.eventParams })
            : msg.message;
          if (msg.kind === 'ROOM_STATE') {
            if (msg.hasBotPartner) {
              this.snapshot.name = `${t('combat:botName')} (Online)`;
              this.snapshot.isBot = true;
              this.startBotLoop();
            } else if (msg.peers && msg.peers.length > 1) {
              const peerName = msg.peers.find((p) => p !== this.nickname) || 'Partner';
              this.snapshot.name = peerName;
              this.snapshot.isBot = false;
              this.stopBotLoop();
            }
            this.emitStatus();
          } else if (msg.kind === 'PLAYER_ACTION' || msg.kind === 'BOT_EVENT') {
            if (msg.senderId !== this.playerId && msg.action) {
              if (msg.action.type === 'SEND_TOWER' && msg.action.tower) {
                this.callbacks.onRemoteAction?.(
                  {
                    type: 'RECEIVE_REINFORCEMENT',
                    tower: msg.action.tower,
                    senderName: msg.senderName || this.snapshot.name,
                  },
                  msg.senderName || this.snapshot.name,
                  msg.kind === 'BOT_EVENT',
                );
              } else {
                this.callbacks.onRemoteAction?.(
                  msg.action,
                  msg.senderName || this.snapshot.name,
                  msg.kind === 'BOT_EVENT',
                );
              }
            }
            if (resolvedText) {
              this.callbacks.onSystemMessage?.(resolvedText);
            }
          } else if (msg.kind === 'PLAYER_DISCONNECTED' && resolvedText) {
            this.callbacks.onSystemMessage?.(resolvedText);
            this.activateBotFallback();
          } else if (msg.kind === 'ERROR' && resolvedText) {
            this.callbacks.onSystemMessage?.(resolvedText);
          }
        } catch {
          // Ignore malformed relay packets
        }
      };

      ws.onerror = () => {
        window.clearTimeout(botGraceTimer);
        if (!this.intentionalClose) {
          this.activateBotFallback();
        }
      };

      ws.onclose = () => {
        window.clearTimeout(botGraceTimer);
        this.ws = null;
        if (!this.intentionalClose && this.mode === 'ONLINE_WS') {
          this.activateBotFallback();
        }
      };
    } catch {
      this.activateBotFallback();
    }
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.stopBotLoop();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
  }

  public sendAction(action: MatchAction): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const payload: WSRelayMessage = {
        kind: 'PLAYER_ACTION',
        roomCode: this.roomCode,
        senderId: this.playerId,
        senderName: this.nickname,
        action,
        ts: Date.now(),
      };
      this.ws.send(JSON.stringify(payload));
    }

    if (this.snapshot.isBot) {
      if (action.type === 'BONK') {
        const barks = resources[getLocale()].combat.botBarks ?? BOT_REPLIES;
        const reply = barks[this.botTickCounter % barks.length];
        this.botTickCounter += 1;
        this.snapshot.lastBonkReply = reply;
        this.callbacks.onSystemMessage?.(reply);
        this.emitStatus();
      } else if (action.type === 'SEND_GOLD') {
        this.snapshot.gold += action.amount;
        // Immediately upgrade a Bot tower & fire an accelerated reinforcement gift!
        const upgradable = this.snapshot.miniTowers.find((mt) => mt.stars < 3);
        if (upgradable) {
          upgradable.stars = (upgradable.stars + 1) as 1 | 2 | 3;
        }
        this.triggerBotGiftNow(upgradable?.weaponId ?? 'fan', upgradable?.stars ?? 2);
        this.emitStatus();
      } else if (action.type === 'SEND_TOWER' && action.tower) {
        this.callbacks.onSystemMessage?.(t('combat:sentTowerToast'));
      }
    }
  }

  public triggerBotGiftNow(preferredWeaponId?: WeaponId, stars: 1 | 2 | 3 = 2): void {
    const pick = preferredWeaponId || BOT_POOL[this.botTickCounter % BOT_POOL.length];
    const tower: OccupiedCell = {
      kind: 'TOWER',
      towerId: pick,
      stars,
      level: 2,
      gifted: true,
      targetPriority: 'FIRST',
    };
    this.callbacks.onRemoteAction?.(
      {
        type: 'RECEIVE_REINFORCEMENT',
        tower,
        senderName: this.snapshot.name,
      },
      this.snapshot.name,
      true,
    );
  }

  private activateBotFallback(): void {
    this.mode = 'BOT_GOI_OM';
    this.snapshot.isBot = true;
    this.snapshot.connected = true;
    this.snapshot.name = t('combat:botName');
    this.emitStatus();
    if (this.allowBotShoot) {
      this.startBotLoop();
    }
  }

  private startBotLoop(): void {
    this.stopBotLoop();
    if (typeof window === 'undefined' || !this.allowBotShoot) return;

    this.botShootTimerId = window.setInterval(() => {
      const slot = this.botShootCounter % this.snapshot.miniTowers.length;
      this.botShootCounter += 1;
      const t = this.snapshot.miniTowers[slot];
      if (!t) return;
      this.callbacks.onRemoteAction?.(
        {
          type: 'PARTNER_SHOOT',
          partnerSlot: slot,
          towerId: t.weaponId,
          stars: t.stars,
          damage: 18 * t.stars,
          element: BOT_ELEMENTS[t.weaponId] ?? 'PHYS',
        },
        this.snapshot.name,
        true,
      );
    }, 1200);

    this.botTimerId = window.setInterval(() => {
      this.botTickCounter += 1;
      this.snapshot.gold += 35;

      const slot = this.botTickCounter % this.snapshot.miniTowers.length;
      const cur = this.snapshot.miniTowers[slot];
      if (cur && cur.stars < 3 && this.botTickCounter % 2 === 0) {
        cur.stars = (cur.stars + 1) as 1 | 2 | 3;
      }

      const cycle = this.botTickCounter % 3;
      if (cycle === 0) {
        const weapon = BOT_POOL[(this.botTickCounter >> 1) % BOT_POOL.length];
        const stars: 1 | 2 | 3 = this.botTickCounter >= 6 ? 3 : 2;
        this.triggerBotGiftNow(weapon, stars);
      } else if (cycle === 1 && this.snapshot.gold >= 50) {
        this.snapshot.gold -= 50;
        this.callbacks.onRemoteAction?.({ type: 'FUND_CANNON', amount: 50 }, this.snapshot.name, true);
      } else if (cycle === 2 && this.snapshot.gold >= 60) {
        this.snapshot.gold -= 50;
        this.callbacks.onRemoteAction?.({ type: 'SEND_GOLD', amount: 50 }, this.snapshot.name, true);
      }

      this.emitStatus();
    }, 8500);
  }

  private stopBotLoop(): void {
    if (this.botTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.botTimerId);
      this.botTimerId = null;
    }
    if (this.botShootTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.botShootTimerId);
      this.botShootTimerId = null;
    }
  }

  private emitStatus(): void {
    this.callbacks.onStatusChange?.(this.mode, { ...this.snapshot });
  }
}
