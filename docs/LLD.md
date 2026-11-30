# LOW-LEVEL DESIGN (LLD v2.2) — THỦ THÀNH GHÉP ĐỒ VÔ TRI
*(Đặc tả kỹ thuật chi tiết bám sát [HLD.md](./HLD.md) và [MASTER_PLAN.md](../MASTER_PLAN.md) • Bản v2.2 chuẩn hóa với `pixi.js v8`, `@tweenjs/tween.js`, `driver.js`, `@floating-ui/dom`, `zzfx`, `howler`, `hono`, `valibot`, `i18next`)*

> [!IMPORTANT]
> Tài liệu LLD v2.2 định nghĩa chi tiết tới từng interface, cấu trúc Scene Graph **PixiJS v8** trong không gian `360 × 480 WU`, vòng lặp **12 bước `stepSimulation`** với đạn thật `ProjectileEntity`, tích hợp **`driver.js` + `@floating-ui/dom` + `@tweenjs/tween.js`**, **`zzfx` + `howler`**, **`hono` + `valibot`**, kiến trúc **Đa Ngôn Ngữ (`vi` / `en`)** đồng bộ Co-op, và ma trận kiểm thử bắt buộc trước khi triển khai mã nguồn.

---

## 1. Cấu Trúc Thư Mục, Phụ Thuộc `MIT` & Luật Ranh Giới Module

### 1.1. Danh Sách Thư Viện Dự Kiến Trong `package.json` (`MIT License`)

```jsonc
{
  "dependencies": {
    "pixi.js": "^8.23.0",
    "@tweenjs/tween.js": "^25.0.0",
    "driver.js": "^1.14.0",
    "@floating-ui/dom": "^1.8.0",
    "zzfx": "^1.4.0",
    "howler": "^2.2.4",
    "hono": "^4.13.23",
    "valibot": "^1.5.0",
    "i18next": "^27.2.10"
  },
  "devDependencies": {
    "@types/howler": "^2.2.12"
  }
}
```

### 1.2. Cấu Trúc Thư Mục Mục Tiêu & Ràng Buộc Import

```text
coop-house-defense/
├── shared/                              # Thuần TS + Valibot + i18next — ZERO DOM, ZERO Cloudflare types
│   ├── constants.ts                     # WORLD_W=360, WORLD_H=480, ROAD_HALF_WIDTH=13, cooldowns
│   ├── i18n/                            # [MỚI] Isomorphic i18n (vi / en, mở rộng thêm locale không sửa code)
│   │   ├── index.ts                     # Khởi tạo i18next instance, t(), getLocale(), setLocale()
│   │   ├── types.ts                     # SupportedLocale = 'vi' | 'en', I18nMessage, CustomTypeOptions
│   │   └── locales/
│   │       ├── vi/                      # Nguồn chuẩn schema: ui.ts, catalog.ts, combat.ts, ftue.ts, errors.ts
│   │       └── en/                      # Dùng `satisfies typeof viNamespace` để tsc bắt lỗi thiếu key
│   ├── types/
│   │   ├── domain.ts                    # ElementType, WeaponDef, WeaponArchetypeKind, FusionRecipeDef
│   │   ├── match.ts                     # MatchState, ProjectileEntity, HazardEntity, CombatEvent
│   │   └── meta.ts                      # PlayerSaveData (settings.language), LeaderboardMode, DailyChallengeInfo
│   ├── schemas/                         # [MỚI] Valibot schemas dùng chung Client + Worker + DO
│   │   ├── saveSchema.ts                # SaveDataSchema (có settings.language), SyncRequestSchema
│   │   └── actionSchema.ts              # MatchActionSchema (WS + Engine action frame guard)
│   ├── data/
│   │   ├── weapons.ts                   # 24 vũ khí (72 dạng) + 10 công thức 4★ + 5 phản ứng (dùng ID/i18n key)
│   │   ├── maps.ts                      # 6 MapLayoutDef chuẩn hóa tọa độ 360x480 (0 đè bàn)
│   │   └── chapters.ts                  # 8 Chương, 6 Quái + Boss, Clutter, 28+ Thẻ Vote
│   └── engine/
│       ├── rng.ts                       # mulberry32, FNV-1a hash, Daily UTC+7 config (dailyThemeIndex)
│       ├── spline.ts                    # ViewportTransform, PathLut Bezier arc-length, world<->screen
│       ├── economy.ts                   # Flat linear damage, sell refund, bounty, pity 5/5, daily cap
│       ├── weapons.ts                   # 13 Combat Archetype handlers (wind-up -> spawn projectile/hazard)
│       ├── projectiles.ts               # Di chuyển & va chạm ProjectileEntity + Chain/Boomerang/Mortar
│       ├── hazards.ts                   # SLIP_TRAP, PAPER_TUNNEL, TEDDY_BLOCKER, RC_CAR, LEGO_MINI
│       ├── waves.ts                      # Spawn wave, breather check, buildWavePreview (số liệu), pickVoteOptions
│       ├── actions.ts                   # Pure state reducer (trả errorKey / lastEventMsg) + REROLL_VOTE
│       ├── step.ts                      # Fixed-step 12 pha tất định
│       └── simulation.ts                # Factory createInitialMatchState & barrel export
├── worker/src/                          # Cloudflare Worker + Hono + D1 + Durable Objects
│   ├── app.ts                           # Hono<{ Bindings: Env }> app, CORS, locale middleware, error logging
│   ├── index.ts, types.ts, auth.ts      # Entry export { default, MatchmakerDO, MatchRoomDO }
│   ├── validation/saveGuard.ts          # parse với Valibot schemas + UTC+7 day key + HMAC
│   ├── handlers/                        # authHandlers, syncHandler, actionHandlers, coupleHandler, leaderboardHandler
│   └── do/                              # MatchmakerDO, MatchRoomDO (WS Hibernation + Valibot + alarm GC)
├── client/src/                          # Vite SPA
│   ├── render/
│   │   ├── battleRenderer.ts            # Giao diện trừu tượng IBattleRenderer (kèm refreshLocalizedLabels)
│   │   ├── pixiBattleRenderer.ts        # Triển khai PixiJS v8 (Scene Graph 7 lớp + Federated Events)
│   │   └── tweenManager.ts              # @tweenjs/tween.js Group (windup, merge Back.Out, coin fly)
│   ├── vfx/                             # juiceEngine (Trauma Shake, Real-Time Hit-Stop, Particle Pool)
│   ├── ftue/                            # ftueController (driver.js + @floating-ui/dom + Hand Tween + i18n)
│   ├── input/                           # BattleInputFSM (Pixi Federated Drag, Two-Tap, Keyboard) + ARIA Proxy
│   ├── audio/                           # sfxZzfx.ts (zzfx bank + throttle) & bgmHowler.ts (Howler BGM)
│   └── network/, storage/, state/, views/, styles/
├── docs/                                # HLD.md & LLD.md
└── tests/                               # Engine geometry, projectile timing, i18n parity, Valibot/Hono/DO & headless UI QA
```

**Luật phụ thuộc bắt buộc:**
- `shared/` chỉ được import `valibot` và `i18next`; tuyệt đối không đụng `window`, `document`, `pixi.js`, hay `@cloudflare/workers-types`.
- `worker/` chỉ import `hono`, `valibot`, `i18next`, `shared/*`; tuyệt đối không kéo bất kỳ module nào của `client/`.
- `vite.config.ts` tách `pixi.js` thành `manualChunks` (`vendor-pixi`) để màn Sảnh tải tức thì.

---

## 2. Đặc Tả Toán Học Hệ Tọa Độ `360×480` & Đường Đi Bezier (`PathLut`)

### 2.1. Phép Chiếu Không Gian Ảo (`ViewportTransform`)
Kích thước không gian ảo chuẩn:
- `WORLD_W = 360` (`wu`)
- `WORLD_H = 480` (`wu`)
- `ROAD_HALF_WIDTH_WU = 13` (bề rộng lòng đường `26 wu`)

Với kích thước vùng `.unified-arena-wrap` là `(cssW, cssH)`, tính hệ số co đẳng hướng:

$$s = \min\left(\frac{\text{cssW}}{360}, \frac{\text{cssH}}{480}\right), \quad \text{ox} = \frac{\text{cssW} - 360 \cdot s}{2}, \quad \text{oy} = \frac{\text{cssH} - 480 \cdot s}{2}$$

Biến đổi World `->` Screen và Screen `->` World:

$$x_{\text{scr}} = \text{ox} + x_{\text{wu}} \cdot s, \quad y_{\text{scr}} = \text{oy} + y_{\text{wu}} \cdot s$$

$$x_{\text{wu}} = \frac{x_{\text{scr}} - \text{ox}}{s}, \quad y_{\text{wu}} = \frac{y_{\text{scr}} - \text{oy}}{s}$$

Trong PixiJS v8, `viewportRoot.position.set(ox, oy)` và `viewportRoot.scale.set(s)` lo trọn phép chiếu này tự động bằng GPU. Toàn bộ vòng tầm bắn (`Graphics.circle(cx, cy, rangeWu)`), va chạm đạn và hit-test bàn cờ đều dùng chung `wu` nên sai số giữa hình vẽ và logic là `0px`.

### 2.2. Schema `MapLayoutDef` & Tọa Độ Sạch Cho 6 Kiểu Bản Đồ (`0` Đè Bàn)

```ts
export interface PointWu {
  x: number; // [0..360]
  y: number; // [0..480]
}

export interface RectWu {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WavePathShift {
  triggerWave: number;
  announcementKey: string;         // i18n key thay cho chuỗi cứng
  lanes: PointWu[][];
}

export interface MapLayoutDef {
  mapType: MapType;
  cornerRadiusWu: number;          // mặc định 18 wu
  lanes: PointWu[][];
  spawnGates: PointWu[];
  potPos: PointWu;
  cannonPos: PointWu;
  playerBoardRect: RectWu;         // lưới 5x3 (15 ô), mỗi ô >= 52x66 wu
  partnerMiniRect: RectWu;         // bàn đồng đội mini (152x42 wu)
  shiftEvents?: WavePathShift[];
}
```

Bảng tọa độ chuẩn cho đủ 6 kiểu bản đồ (mép đường `±13 wu` cách bàn cờ `>= 15 wu`):

| MapType (Chương) | Đường Đi Chính (`lanes`, `wu`) | `playerBoardRect` (`5×3`) | `partnerMiniRect` & `cannonPos` | Khoảng An Toàn |
|---|---|---|---|---|
| **1. `S_CURVE`** (Ch.1, Ch.5 đảo X) | `[(24,36) -> (336,36) -> (336,162) -> (24,162) -> (24,452) -> (326,452)]` | `x: 52, y: 194, w: 264, h: 210` (`52.8×70 wu/ô`) | Mini `(104, 68, 152, 42)` · Pháo `(180, 162)` | Cách trên `19 wu`, trái `15 wu`, dưới `35 wu`. |
| **2. `ZIGZAG`** (Ch.2) | `[(24,36) -> (120,124) -> (240,42) -> (336,158) -> (24,168) -> (24,452) -> (326,452)]` | `x: 54, y: 202, w: 262, h: 204` | Mini `(104, 62, 152, 40)` · Pháo `(180, 163)` | Đường nằm trọn băng trên `y: 36..168`. |
| **3. `TRIPLE_FORK`** (Ch.3) | Nhánh A `(26,34)->(106,156)->(180,156)`; Nhánh B `(334,34)->(254,156)->(180,156)`; Trục `(180,156)->(26,176)->(26,452)->(326,452)` | `x: 56, y: 206, w: 260, h: 200` | Mini `(104, 44, 152, 40)` · Pháo `(180, 156)` | Mini lọt sạch giữa 2 nhánh rìa. |
| **4. `SPIRAL`** (Ch.4, Ch.8) | Vòng ngoài `[(22,30)->(338,30)->(338,454)->(22,454)->(22,162)->(296,162)->(296,98)->(180,118)]` (Nồi giữa) | `x: 50, y: 196, w: 260, h: 210` | Mini `(76, 60, 148, 38)` · Pháo `(296, 130)` | Vòng ngoài chạy sát biên `22..338`; khe trống `>= 15 wu`. |
| **5. `DUAL_GATE`** (Ch.6) | Cổng 1 `(26,34)->(180,156)`, Cổng 2 `(334,34)->(180,156)`, hợp trục `(26,176)->(26,452)->(326,452)` | `x: 56, y: 206, w: 260, h: 200` | Mini `(104, 34, 152, 40)` · Pháo `(180, 156)` | Hội tụ đúng trục Pháo, 0 giao cắt bàn. |
| **6. `SHIFTING_CONVEYOR`** (Ch.7) | Khởi đầu `S_CURVE`; Wave 6 & 12 kích hoạt `shiftEvents` đổi nhánh hành lang trên | `x: 54, y: 198, w: 260, h: 204` | Mini `(104, 62, 152, 40)` · Pháo `(180, 162)` | Nhánh biến đổi giữ ngoài `playerBoardRect`. |

### 2.3. Đường Cong Bezier Theo Độ Dài Cung (`PathLut`)
Cả `roadGraphics` trong `PixiBattleRenderer` lẫn di chuyển quái trong `stepSimulation` dùng chung một bảng tra `PathLut`:
1. Bo tròn từng đỉnh `P[i]` bằng cung Bezier bậc 2 `(A[i], P[i], B[i])` với bán kính `d = min(cornerRadiusWu, lenPrev * 0.42, lenNext * 0.42)`.
2. Lấy mẫu đều mỗi `2.5 wu` thành `samples: Array<{ s, x, y, tx, ty }>` có tổng độ dài `totalLengthWu`.
3. `PixiBattleRenderer` vẽ đường bằng chuỗi điểm `lut.samples` -> mép đường và đường chạy quái trùng khít `100%`.
4. `samplePathAtDistance(lut, distWu, enemyId, defId)` dùng binary search theo `distWu` và kẹp độ lệch ngang `|offset| <= 3.5 wu` (nằm sâu trong lòng đường `±13 wu`).

---

## 3. Đặc Tả Lõi Mô Phỏng Đạn Thật, Bẫy & Sự Kiện Chiến Đấu (`shared/engine/`)

### 3.1. Kiểu Thực Thể Chiến Đấu Trong `shared/types/match.ts`

```ts
export type ProjectileKind = 'HOMING' | 'MORTAR_AOE' | 'CHAIN' | 'PIERCE_PATH' | 'BOOMERANG';
export type HazardKind = 'SLIP_TRAP' | 'PAPER_TUNNEL' | 'TEDDY_BLOCKER' | 'RC_CAR' | 'LEGO_MINI';

export interface OccupiedCell {
  kind: 'TOWER';
  towerId: AnyTowerId;
  stars: 1 | 2 | 3 | 4;
  level: number;
  targetPriority: TargetPriority;
  gifted?: boolean;
  giftedBuffUntilMs?: number;
  giftedPermBuff?: boolean;
  lastMovedAtMs?: number;
  lockedUntilMs?: number;
  wetUntilMs?: number;
  cooldownRemainingMs: number;
  windupRemainingMs: number;     // 80ms lấy đà trước khi phóng đạn
  pendingTargetId?: string;
  beamTargetId?: string;
  beamRampMs?: number;
  shotsFiredCount: number;
}

export interface ProjectileEntity {
  id: string;
  kind: ProjectileKind;
  sourceSlot: number;            // -1 Đại Bác, 0..14 Bàn, 100+ Đồng Đội/Lego
  fromPartner?: boolean;
  towerId: AnyTowerId | 'cannon';
  element: ElementType;
  x: number;
  y: number;
  zArcWu: number;                // Độ cao parabol cho MORTAR_AOE
  startX: number;
  startY: number;
  targetEnemyId: string | null;
  targetX: number;
  targetY: number;
  pathDistWu?: number;
  laneIndex: number;
  speedWuPerSec: number;         // 260..420 wu/s
  hitRadiusWu: number;           // 11 wu
  damage: number;
  isCrit: boolean;
  aoeRadiusWu: number;
  chainRemaining: number;
  visitedEnemyIds: string[];
  ccPayload?: {
    stunMs?: number;
    slowPct?: number;
    slowMs?: number;
    knockbackWu?: number;
    freezeStack?: boolean;
    panicReverseMs?: number;
    armorBreakPct?: number;
    debtMark?: boolean;
  };
  spawnedAtMs: number;
  maxLifetimeMs: number;
}

export interface HazardEntity {
  id: string;
  kind: HazardKind;
  ownerSlot: number;
  laneIndex: number;
  pathDistWu: number;
  x: number;
  y: number;
  radiusWu: number;
  hp?: number;
  maxHp?: number;
  triggersRemaining: number;
  expiresAtMs: number;
  element: ElementType;
  damage: number;
}

export type CombatEvent =
  | { type: 'TOWER_WINDUP'; slotIndex: number; towerId: AnyTowerId }
  | { type: 'PROJECTILE_FIRED'; projectileId: string; slotIndex: number; fromX: number; fromY: number; element: ElementType }
  | { type: 'PROJECTILE_IMPACT'; x: number; y: number; enemyId: string; damage: number; isCrit: boolean; element: ElementType; aoeRadiusWu: number }
  | { type: 'BEAM_TICK'; fromX: number; fromY: number; toX: number; toY: number; element: ElementType; damage: number }
  | { type: 'REACTION_TRIGGERED'; reactionId: ReactionId; x: number; y: number }
  | { type: 'ENEMY_KILLED'; enemyId: string; x: number; y: number; bountyGold: number; isBoss: boolean }
  | { type: 'BOSS_TELEGRAPH'; enemyId: string; x: number; y: number; hintKey: string }
  | { type: 'BOSS_SKILL_CAST'; enemyId: string; skillKey: string }
  | { type: 'BOSS_SKILL_INTERRUPTED'; enemyId: string; x: number; y: number }
  | { type: 'HOUSE_HIT'; damage: number; remainingHp: number };
```

### 3.2. Pipeline Cố Định 12 Bước Trong `stepSimulation`

```mermaid
sequenceDiagram
  autonumber
  participant Loop as "Client Ticker (dt <= 50ms)"
  participant Step as "stepSimulation(state, dtMs)"
  participant Proj as "Projectiles & Hazards"
  participant LUT as "PathLut + Enemies"

  Loop->>Step: "Advance simulation tick"
  Step->>Step: "1. Update elapsedMs & chapter hazards"
  Step->>Proj: "2. Tower cooldown -> 80ms windup -> spawn Projectile/Hazard (chua tru mau)"
  Proj->>Proj: "3. Advance projectiles along velocity / arc / PathLut"
  Proj->>LUT: "4. Impact check (hypot <= hitRadiusWu or mortar t >= 1)"
  LUT-->>Step: "Apply dmg, Crit, applyElementalHit, CC, Chain -> PROJECTILE_IMPACT"
  Step->>LUT: "5. Tick Hazards (Trap, Teddy, RC Car, Lego)"
  Step->>LUT: "6. Tick Burn DOT & expire statuses"
  Step->>LUT: "7. Move living enemies along PathLut -> HOUSE_HIT"
  Step->>LUT: "8. Boss FSM (Cooldown -> Telegraph 3s hintKey -> Cast or Stun Interrupted)"
  Step->>LUT: "9. Sweep hp <= 0 -> capture (x, y) BEFORE remove -> ENEMY_KILLED"
  Step->>Step: "10-12. Wave queue, breather bonus, Vote cards, Victory/GameOver"
  Step-->>Loop: "Return immutable StepResult { state, combatEvents }"
```

- **Chống hiệu ứng nổ trước đạn:** Ở Bước 2 chỉ tạo `ProjectileEntity` + `PROJECTILE_FIRED`. Chỉ tại Bước 4 khi `hypot(enemy.x - p.x, enemy.y - p.y) <= p.hitRadiusWu` (hoặc `t >= 1` với đạn cầu vồng) mới trừ HP, nổ phản ứng và tạo popup tại đúng `(p.x, p.y)`. Ở Bước 9 lấy tọa độ cuối `(enemy.x, enemy.y)` của chính quái bị hạ đưa vào `ENEMY_KILLED` rồi mới lọc khỏi `state.enemies`.

### 3.3. Ánh Xạ Đủ 13 Lối Đánh (24 Vũ Khí + 10 Trụ `4★`)
- **Đơn mục tiêu Chí mạng:** `sandal` (`BOOMERANG` `380 wu/s`, `Lv.10` ném đôi, `Lv.15` xuyên 2), `ledger` (`HOMING` gắn dấu `+18%/+28%` sát thương Boss).
- **Nảy dây chuyền:** `pan` & `microwave` (`CHAIN` nảy trong `75 wu`, phát `PROJECTILE_IMPACT` ở mỗi mục tiêu).
- **Tia liên tục:** `induction` & `shower` (`BEAM_TICK` mỗi `200ms`, tăng nhiệt tới `200%` hoặc gắn `WET` + đẩy lùi).
- **Pháo nổ parabol:** `cooker` & `blackhole_pot` (`MORTAR_AOE` vồng `zArcWu`, nổ tại đích khi `t >= 1`).
- **Hình nón / Quét gần:** `duster` & `toothbrush` (quét tức thì `120°–160°`, mài giáp `-3%/-4%` mỗi nhát).
- **Khống chế (CC):** `duck`, `fan`, `boba`, `ac` (đạn/sóng `290–330 wu/s` kèm `ccPayload` choáng/đẩy/chậm/tích băng).
- **Gom quái:** `vacuum` (kéo `distWu` trong `65 wu` mỗi `2.5s`, `Lv.15` hút carton khóa ô).
- **DOT đốt lửa:** `spray` (đạn lửa cộng dồn tối đa 3 lớp thiêu đốt, `Lv.10` `+50%` lên Gián Bay).
- **Bẫy & Vật cản:** `soap`, `tp_roll`, `teddy` (đặt `HazardEntity` lên điểm gần nhất trên `PathLut`).
- **Triệu hồi & Lăn xuyên:** `rc_car`, `lego`, `spinner`, `toy_train` (`RC_CAR` chạy ngược `distWu`; `PIERCE_PATH` lăn xuyên mọi quái trên đường).
- **Hỗ trợ & Kinh tế:** `piggy`, `speaker`, `router` (buff ô kề cạnh, rơi vàng, lãi `8%` cuối wave).

---

## 4. Đặc Tả Renderer `PixiJS v8`, `@tweenjs/tween.js`, FTUE, Âm Thanh & Đa Ngôn Ngữ (`i18n`)

### 4.1. `PixiBattleRenderer` (PixiJS v8) & `@tweenjs/tween.js`

```ts
// client/src/render/pixiBattleRenderer.ts
const app = new Application();
await app.init({
  resizeTo: arenaWrapEl,
  antialias: true,
  resolution: Math.min(2, window.devicePixelRatio || 1),
  autoDensity: true,
  backgroundAlpha: 0,
  preference: 'webgl', // tự động fallback Canvas2D trong môi trường thiếu WebGL
});
```

**Cây Scene Graph 7 Lớp Trong `app.stage`:**
1. `viewportRoot` (`position.set(ox, oy)`, `scale.set(s)`)
2. `cameraShakeRoot` (`pivot.set(180, 240)`, `position.set(180 + shakeWuX, 240 + shakeWuY)`, `rotation = shakeRad`)
   - `floorGraphics` (gạch nền theo chương)
   - `roadGraphics` (vẽ từ `lut.samples`: viền `#3B2010`, nền đường, vạch nét đứt, mũi tên, Cổng `t('combat:gateBadge')`, Nồi, vùng ẩm/tối)
   - `hazardContainer` (`SLIP_TRAP`, `PAPER_TUNNEL`, `TEDDY_BLOCKER`, vòng tầm bắn tròn `Graphics.circle`)
   - `boardContainer` (15 ô `5×3` + Đống bừa + Bàn Đồng Đội + Đại Bác Chung, gắn `eventMode = 'static'` + `hitArea = new Rectangle(...)` trực tiếp trong `360×480 WU`)
   - `actorContainer` (`sortableChildren = true`, `child.zIndex = child.y` cho toàn bộ Trụ + Quái + đường nối công thức `4★` + thanh HP/status/nhãn Boss `3s`)
   - `projectileContainer` (vẽ `MatchState.projectiles`: bóng đổ mặt đất ở `(p.x, p.y)`, sprite bay ở `(p.x, p.y - p.zArcWu)` xoay theo vector vận tốc; tia beam; **không bao giờ đoán đạn từ `prevEnemyHp`**)
   - `vfxOverlayContainer` (`ParticleContainer` pooled hạt va chạm & hạ quái, vòng phản ứng nguyên tố dịch từ `reactionId`, popup `-dmg` / `+gold` sinh đúng theo `CombatEvent`)

Khi người chơi chuyển `VI <-> EN` ngay trong trận, gọi `pixiRenderer.refreshLocalizedLabels()` để cập nhật ngay text trên `gateBadge`, `partnerBoardTitle`, `cannonLabel` và `bossHint` trong frame kế tiếp (`< 16ms`).

**Điều khiển Tween bằng `@tweenjs/tween.js` (`tweenManager.ts`):**
- Khởi tạo một `battleTweenGroup = new Group()` riêng, cập nhật trong `app.ticker`: `battleTweenGroup.update(performance.now())`.
- Dùng cho `TOWER_WINDUP` (`80ms` nén `scaleY: 0.86 -> 1.12`), `MERGE`/`FUSION` (`Easing.Back.Out`), đồng xu bay từ `ENEMY_KILLED (x, y)` lên góc thanh Vàng, và chớp trắng `60ms` khi `PROJECTILE_IMPACT`. Tự gọi `.end()` nếu bật *Giảm Rung và Chớp* hoặc `prefers-reduced-motion: reduce`.

### 4.2. Input Controller & Lớp ARIA Slot Proxy Đồng Bộ

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> PRESS_CANDIDATE: "Pixi pointerdown tren O Co Tru / Vien Tro"
  PRESS_CANDIDATE --> INSPECT_MODAL: "Giu >= 350ms"
  PRESS_CANDIDATE --> DRAGGING_GHOST: "Keo >= 6px (hien Ghost + drop-merge/move)"
  PRESS_CANDIDATE --> SELECTED_SOURCE: "Nha < 6px (Chon nguon cho Two-Tap)"
  DRAGGING_GHOST --> IDLE: "PointerUp tren o dich -> MERGE / MOVE"
  SELECTED_SOURCE --> IDLE: "Cham lai o cu / Sau khi MOVE xong"
  SELECTED_SOURCE --> IDLE: "Cham o dich -> Two-Tap MERGE / MOVE / REINFORCE"
  INSPECT_MODAL --> IDLE: "Dong popup"
```

Song song với Federated Events của PixiJS, giữ một `<div class="a11y-board-overlay">` trong suốt chứa 15 `<button data-board-idx="0..14">` đặt khớp `left/top/width/height` theo `renderer.worldToScreen(slotRect(i))` trên mỗi `ResizeObserver` — vừa đảm bảo bàn phím (`Tab`, `Space`, `1/2`, `S`, `P`, `Q`, `E`) và `aria-label` đa ngôn ngữ hoạt động chuẩn, vừa bảo đảm ngưỡng chạm `>= 44×44px` không lệch điểm ảnh nào với Canvas PixiJS.

### 4.3. `driver.js` + `@floating-ui/dom` FTUE & Mở Khóa Dần UI (`Progressive Disclosure`)

```mermaid
stateDiagram-v2
  [*] --> STEP1_SUMMON: "driver.highlight(#btn-dock-summon) + floating-ui pill"
  STEP1_SUMMON --> STEP2_MERGE2: "ftueSummons == 2 (2 x Vit 1 sao)"
  STEP2_MERGE2 --> STEP3_FUSE4: "Tween Hand (slotA -> slotB) ghep 2 sao + Bot gui Quat 3 sao"
  STEP3_FUSE4 --> STEP4_GIFT: "Tween Hand (Vien Tro 1 -> Ga Het 3 sao) ghep 4 sao Bao Vit"
  STEP4_GIFT --> [*]: "driver.highlight(#btn-ftue-open-pack) -> Xe Tui Mu -> Ve Sanh"
  STEP1_SUMMON --> [*]: "Bam #btn-skip-ftue (z-index: 95)"
```

- **Bước 1 & Bước 4 (`driver.js` + `@floating-ui/dom`):**
  ```ts
  const ftueDriver = driver({
    showProgress: false,
    allowClose: false,
    overlayColor: '#1C1008',
    overlayOpacity: 0.62,
    stagePadding: 6,
    stageRadius: 14,
    popoverClass: 'kitchen-driver-popover',
  });
  // @floating-ui/dom computePosition(targetEl, popoverEl, {
  //   placement: 'top', middleware: [offset(10), flip(), shift({ padding: 8 })]
  // }) đảm bảo pill không tràn màn 320px ở cả 'vi' và 'en'.
  ```
- **Bước 2 & Bước 3 (Dual Spotlight + `@tweenjs/tween.js` Hand Trail):** Tạo lỗ SVG mask kép cho ô nguồn và ô đích dựa trên `renderer.worldToScreen(slotRect)` và `[data-reinforce-slot="0"].getBoundingClientRect()`, rồi chạy tween bàn tay `36×36px` trượt mượt từ tâm nguồn tới tâm đích lặp chu kỳ `1.1s`.
- **Cảnh báo CSS bắt buộc:** **Không** `import 'driver.js/dist/driver.css'` (chứa biến `--driver-*` và `:root`); định nghĩa `.driver-overlay`, `.driver-active-element`, `.kitchen-driver-popover` bằng màu Craft cố định trong `client/src/styles/battle.css`.
- **Cổng Mở Khóa Giao Diện (`getUnlockedFeatures` theo Master Plan §3.4):** `Ch.1-1` (Triệu Hồi + Ghép + Dọn Rác + mũi tên ô bừa khi `>= 8` ô) -> `Ch.1-2` (+ Pháo `25g` & Gửi Vàng `50g`) -> `Ch.1-3` (+ Gửi bạn & Nhắc!) -> thắng Ch.1 (+ Tủ Đồ, AFK, Phòng Bạn Bè, Ghép Nhanh, Thực Đơn Ngày) -> thắng Ch.2 (+ Tháp, Bộ Bài 6 Ô, Phụ Kiện RNG, BXH).

### 4.4. Âm Thanh (`zzfx` + `howler`)
- `sfxZzfx.ts`: Bảng `ZZFX_BANK` bất biến với cooldown `45–120ms` (`shoot`, `mortarLaunch`, `hitPop`, `critClang`, `reactionBoom`, `mergeChime`, `fusion4Fanfare`, `bossHorn`, `houseLeak`, `rerollShuffle`).
- `bgmHowler.ts`: Phát nhạc nền lặp theo Chương bằng `Howl` (bỏ qua êm nếu thiếu file audio tĩnh), tự unlock iOS Safari và đồng bộ tức thì với `Howler.mute(sfxMuted)`.

### 4.5. Đặc Tả Hệ Thống Đa Ngôn Ngữ (`shared/i18n/` — `vi` / `en` Mở Rộng Được)

#### A. Schema & Ép Kiểu Đủ Key Lúc Biên Dịch (`TypeScript Compile-Time Parity`)

```ts
// shared/i18n/types.ts
export type SupportedLocale = 'vi' | 'en';
export const FALLBACK_LOCALE: SupportedLocale = 'vi';

export interface I18nMessage {
  key: string; // Thuộc union các TranslationKey đã khai báo trong CustomTypeOptions
  params?: Record<string, string | number>;
}
```

- Chia từ điển thành **5 namespace** để dễ quản lý và mở rộng:
  1. `ui`: Sảnh, Nút bấm, Tủ Đồ, Phụ kiện, BXH, Cài Đặt, Hộp thoại xác nhận.
  2. `catalog`: Tên & mô tả của 24 vũ khí (72 dạng `1★–3★`), 10 trụ `4★`, 5 phản ứng nguyên tố, 8 Chương, 6 Quái/Boss, 28 Thẻ Vote, Phụ kiện, Skin, 12 tiêu đề Thực Đơn Ngày.
  3. `combat`: HUD trận, bản tin `Bot Gối Ôm`, nhãn Boss `3s`, gợi ý ghép/bán, Danh hiệu cuối trận.
  4. `ftue`: 4 bước mở màn tương tác + Lộ trình Tân Thủ 7 bước.
  5. `errors`: Toàn bộ thông báo lỗi Engine/Action/Worker API trả về qua `errorCode` / `errorKey`.
- File `shared/i18n/locales/en/*.ts` dùng toán tử **`satisfies typeof viNamespace`**: nếu thêm bất kỳ key mới nào bên `vi` mà quên thêm bên `en` (hoặc gõ sai tên key), `npm run typecheck` sẽ báo lỗi ngay lập tức.

#### B. Lõi Mô Phỏng & Hợp Đồng Co-op Phi Ngôn Ngữ (`Locale-Neutral Core`)
- `ActionResult`, `MatchState.lastEventMsg`, `CombatEvent.BOSS_TELEGRAPH.hintKey`, `WavePreviewInfo`, và `DailyChallengeInfo` chỉ mang **khóa dịch (`I18nMessage`) / ID / chỉ số** (`chapterId`, `modifierCardId`, `dailyThemeIndex: 0..11`), không nhúng chuỗi văn bản cứng.
- Nhờ đó hai người chơi Co-op dùng `vi` và `en` trong cùng phòng `K84P` xử lý đúng cùng một logic, **0 bao giờ lệch hash mô phỏng** và hiển thị thông báo tiếp viện/thưởng đúng ngôn ngữ từng máy.
- `computeDailyMenuConfig(dayKey)` băm `dayKey` (`YYYY-MM-DD`) nên bản `vi` và `en` có `seed`, `chapterId`, `modifierCardId` giống hệt nhau.

#### C. Thứ Tự Nhận Diện, Lưu Trữ & Đổi Ngôn Ngữ Tức Thì (`Zero-Reload`)
- **Thứ tự ưu tiên khi khởi động (`resolveInitialLocale`):**
  `URL ?lang=vi|en` `->` `boot.saveData.settings.language` (`IndexedDB` / D1) `->` `localStorage.getItem('chd_lang')` `->` `navigator.language.startsWith('vi') ? 'vi' : 'en'`.
- **Hàm `setAppLocale(lang: SupportedLocale)`:**
  1. Gọi `await i18n.changeLanguage(lang)`.
  2. Cập nhật `document.documentElement.lang = lang` và `document.title = t('ui:appTitle')`.
  3. Lưu `localStorage.setItem('chd_lang', lang)` và gán `appState.boot.saveData.settings.language = lang` kèm `persistLocal(true)`.
  4. Nếu đang ở Sảnh/Modal -> render lại DOM tức thì; nếu đang trong Trận -> cập nhật DOM HUD, Popover FTUE và gọi `pixiRenderer.refreshLocalizedLabels()` mà **không** ngắt kết nối WebSocket hay làm gián đoạn nhịp trận.
- **Vị trí UI:** Nút bật gọn **`VI | EN`** (`>= 44×44px`) ngay thanh trên Sảnh chính + hàng chọn **Ngôn Ngữ / Language** trong tab **Cài Đặt / Settings**.

#### D. Quy Chuẩn Chuyển Ngữ Tự Nhiên (*Transcreation*) & Trần Ký Tự Cho Màn `320×568`

Áp dụng nguyên tắc `humanizer` + `impeccable clarify` cho cả hai ngôn ngữ (không dùng `—`/`→` trong văn xuôi, không dùng thuật ngữ kỹ thuật, giữ đúng chất hài hước gia đình và kiểm soát độ dài bản `en` không tràn nút `320px`):

| Vị trí UI / Catalog | Bản `vi` (Tự nhiên) | Bản `en` (Transcreated gọn cho mobile) | Trần ký tự (`320px`) |
|---|---|---|---|
| Tên game | Thủ Thành Ghép Đồ Vô Tri | Silly House Merge Defense | `<= 28` |
| Vũ khí `W01` (`1★` / `3★`) | Vịt Cao Su / Gà Hét Vỡ Loa | Rubber Duck / Megaphone Chicken | `<= 20` |
| Vũ khí `W02` (`1★` / `3★`) | Dép Lào / Dép Tổ Ong Mạ Vàng | Flip-Flop / Golden Slipper | `<= 24` |
| Trụ `4★` `storm_duck` | Bão Vịt Chít Chít | Squeaky Duck Typhoon | `<= 22` |
| Boss Ch.1 & Nhãn `3s` | Mèo Mướp 12 Cân · `Cần Vịt choáng!` | 12kg Tabby Cat · `Stun with Duck!` | Hint `<= 18` |
| Bot Co-op & Nút nhắc | Bot Gối Ôm · `Nhắc!` | Bolster Bot · `Nudge!` | Nút `<= 8` |
| 5 Tab Điều Hướng Dưới | `Vườn Nhà · Ghép Co-op · Tủ Đồ · Bảng Vàng · Cài Đặt` | `Home · Co-op · Armory · Ranks · Settings` | `<= 9 / tab` |
| Thanh Thao Tác Trụ (`320px`) | `? Xem · Đầu/Máu+/Máu- · Gửi bạn · Bán +17g · Chảo 15%` | `? Info · 1st/HP+/HP- · Gift · Sell +17g · Pan 15%` | `<= 10 / nút` |
| Nhãn Cổng & Nồi trên Canvas | `CỔNG` · `Nồi Thịt Kho` | `GATE` · `Pork Pot` | Badge `<= 10` |

---

## 5. Đặc Tả Backend Cloudflare (`Hono`), `Valibot` Schemas, D1 & Durable Objects

### 5.1. Lược Đồ Cơ Sở Dữ Liệu Cloudflare D1 (`0001_init.sql`)

```mermaid
erDiagram
  PLAYERS {
    TEXT id PK
    TEXT nickname
    TEXT recovery_code UK
    TEXT pin_hash
    TEXT google_sub UK
    INTEGER coins
    INTEGER gems
    INTEGER dust
    INTEGER tickets
    INTEGER highest_chapter
    INTEGER highest_tower_floor
    TEXT save_json
    INTEGER save_version
    INTEGER updated_at
  }
  RELATIONSHIPS {
    TEXT couple_code PK
    TEXT user_a
    TEXT user_b
    TEXT family_skill_tree
    INTEGER daily_meal_bonus_at
  }
  LEADERBOARDS {
    TEXT user_id
    TEXT mode
    INTEGER score
    TEXT partner_nickname
    INTEGER updated_at
  }
  PLAYERS ||--o{ LEADERBOARDS : "tracks tower/coop/daily"
  PLAYERS ||--o| RELATIONSHIPS : "links user_a / user_b"
```

### 5.2. Shared Schemas (`Valibot`), Đa Ngôn Ngữ API & Edge Router (`Hono`)

- **`shared/schemas/saveSchema.ts`:** Dùng chung cho `worker/src/validation/saveGuard.ts` và `client/src/storage/localStore.ts`, bổ sung `settings.language: v.optional(v.picklist(['vi', 'en']), 'vi')` tương thích ngược `100%` với các bản lưu D1 hiện có:
  ```ts
  import * as v from 'valibot';

  export const SettingsSchema = v.object({
    sfxMuted: v.boolean(),
    batterySaver30Fps: v.boolean(),
    autoMergeTower: v.boolean(),
    loopTowerFloor: v.boolean(),
    reduceMotion: v.optional(v.boolean(), false),
    language: v.optional(v.picklist(['vi', 'en']), 'vi'),
  });

  export const SyncRequestSchema = v.object({
    playerId: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
    coins: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(10_000_000)),
    gems: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(1_000_000)),
    dust: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(1_000_000)),
    tickets: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(100_000)),
    highestChapter: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(8)),
    highestTowerFloor: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(99_999)),
    saveVersion: v.pipe(v.number(), v.integer(), v.minValue(0)),
    stateSig: v.pipe(v.string(), v.minLength(16)),
    saveData: SaveDataSchema,
  });
  ```
- **`shared/schemas/actionSchema.ts`:** Dùng `v.variant('type', [...])` kiểm tra mọi WebSocket action gửi vào `MatchRoomDO` (`SUMMON`, `MERGE`, `MOVE`, `SELL_TOWER`, `SET_PRIORITY`, `SEND_TOWER`, `FUND_CANNON`, `VOTE_CARD`, `REROLL_VOTE`, `BONK`, `ULTIMATE`).
- **`worker/src/app.ts` (`Hono`):**
  - Middleware `cors()`, `resolveLocale(c.req)` (`?lang=` `->` `Accept-Language` `->` `'vi'`), và `app.onError` ghi log JSON có cấu trúc.
  - Mọi response lỗi từ API trả kèm **`errorCode`** cố định (`'COUPLE_MEAL_ALREADY_CLAIMED'`, `'INSUFFICIENT_TICKETS'`, `'STATE_VERSION_CONFLICT'`, `'INVALID_SIGNATURE'`, `'COUPLE_NOT_FOUND'`) cùng `message` dịch đúng locale để Client map 1:1 qua `errors` namespace.
  - Định tuyến: `/api/health`, `/api/daily`, `/api/auth/{boot,set-pin,recover,google}`, `/api/sync`, `/api/action/{gacha,gear}`, `/api/couple`, `/api/leaderboard` (`tower|coop|daily`, Cache API `TTL = 300s`), và WebSocket `/api/coop/*` tới `MatchmakerDO`/`MatchRoomDO`.

### 5.3. Luồng WebSocket Hibernation & Tự Dọn Bộ Nhớ DO (`MatchRoomDO`)

```mermaid
sequenceDiagram
  participant A as "May A (locale: vi)"
  participant DO as "MatchRoomDO (Hibernation)"
  participant B as "May B (locale: en) / Bot"

  A->>DO: "WS Connect ?room=K84P&playerId=A"
  B->>DO: "WS Connect ?room=K84P&playerId=B"
  A->>DO: "Valibot-valid { action: SEND_TOWER, seq: 12, tower }"
  DO->>DO: "Check 25s cooldown -> Transform -> RECEIVE_REINFORCEMENT + Push actionLog"
  DO-->>B: "Broadcast PLAYER_ACTION (locale-neutral eventKey + senderName)"
  Note over A,DO: "iOS Safari khoa man hinh -> webSocketClose()"
  DO->>DO: "reconnectDeadlineMs = now + 120s & storage.setAlarm(deadline + 5s)"
  DO-->>B: "PLAYER_DISCONNECTED (Tam bat Bot ho tro)"
  A->>DO: "WS Reconnect (<= 120s) + lastSeq=12"
  DO-->>A: "RECONNECT_STATE + actionLog[lastSeq..end]"
  Note over DO: "Het 120s va 0 socket -> alarm() delete('room')"
```

---

## 6. Ma Trận Kiểm Thử Tự Động & Tiêu Chí Nghiệm Thu

| Nhóm Kiểm Thử | Phương Pháp Thực Thi | Tiêu Chí Nghiệm Thu Định Lượng |
|---|---|---|
| **1. Hình học & Bản đồ (`shared/`)** | Unit test duyệt đủ `8` chương / `6` `MapLayoutDef` + `PathLut` | `0` giao cắt giữa đường (`±13 wu`) và `playerBoardRect` / `partnerMiniRect`; đường vẽ và đường chạy quái đọc cùng `PathLut` (lệch góc `0 wu`); tầm bắn là đường tròn đẳng hướng `wu`. |
| **2. Đạn thật & Thời điểm chết (`shared/`)** | Step-by-step tick test trên `ProjectileEntity` & `HazardEntity` | Tick phát `PROJECTILE_FIRED`: `enemy.hp === beforeHp` (`0` trừ máu sớm). Tick phát `PROJECTILE_IMPACT`: máu giảm, phản ứng nổ, `ENEMY_KILLED` ghi đúng `(x, y)` cuối của quái trước khi xóa (`sai số < 0.5 wu`). |
| **3. `Valibot`, `Hono`, Economy & DO/D1 (`worker/`)** | Suite `npm test` (Mock D1 + `Hono` fetch + `MatchmakerDO`/`MatchRoomDO`) | `Valibot` chặn `coins > 10_000_000` (`400`) và action sai schema; giữ đủ `HMAC 403`, `409` optimistic lock, pity `5/5`, trần Tháp `20K/600` (`25%`), `REROLL_VOTE`, `/api/daily`, `errorCode` API theo `?lang=vi|en`, `alarm()` xóa state hết hạn. |
| **4. Bundle Splitting & Static CSS Safety (`vite` + `impeccable`)** | `npm run typecheck`, `tsc -p worker/tsconfig.json`, `vite build`, `impeccable detect` | Worker `tsc` không kéo DOM types; Vite tách `pixi.js` khỏi chunk Sảnh; `0` biến CSS `--*` (kể cả khi dùng `driver.js` CSS tùy biến); `0` Unicode emoji; `impeccable detect` trả `[]`. |
| **5. Runtime PixiJS, Responsive & FTUE Alignment (`Chromium CDP`)** | Chạy `wrangler dev` tại `320×568`, `375×812`, `390×844`, `1280×720` | `maxOverflowPx === 0`; nút tương tác `>= 43.5px`; `0` lỗi WebGL/Canvas/Console/Page/HTTP; **tâm con trỏ tay FTUE lệch `<= 4px`** so với tâm `#btn-dock-summon` (Bước 1) và tâm cặp ô nguồn/đích (Bước 2–3); popover `@floating-ui/dom` nằm lọt trong `320×568`; duyệt trực quan ảnh chụp PNG. |
| **6. Đa Ngôn Ngữ (`vi` / `en`) Parity & Dual-Locale UI** | Unit test `shared/i18n/` + `verify_prod_ui.mjs` chạy vòng lặp trên cả `vi` và `en` | `100%` key parity & `{{placeholder}}` parity giữa `vi` và `en`; `0` `—`/`→` tells trong prose; 2 máy `vi` và `en` chạy cùng `matchSeed` cho ra state/hash giống hệt; đổi `VI <-> EN` tức thì cập nhật `<html lang>`, DOM, PixiJS labels, FTUE không reload, và `maxOverflowPx === 0` ở cả `vi` lẫn `en` tại `320×568`. |
