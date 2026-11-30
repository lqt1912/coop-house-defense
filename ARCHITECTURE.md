# ARCHITECTURE — Thủ Thành Ghép Đồ Vô Tri (Kitchen Co-op Defense)

Kiến trúc production theo hướng mô-đun hóa đa tầng (`shared/` + `worker/` + `client/`), tách rạch ròi **hợp đồng dữ liệu bất biến**, **lõi mô phỏng xác định (deterministic isomorphic engine)**, **edge backend không lưu trạng thái (D1 + HMAC) & stateful WebSocket Hibernation (Durable Objects)**, và **client dựng hình hai lớp Canvas + Game Feel**.

---

## 1. Sơ đồ phân tầng & Ranh giới phụ thuộc

```text
  index.html
      │
      ▼
  client/src/main.ts ──▶ client/src/views/* (lobbyView, battleView, modalView, eventBinder)
      │                        │
      │                        ├──▶ client/src/render/{battleRenderer,pixiBattleRenderer,battleCanvas,tweenManager}.ts
      │                        ├──▶ client/src/ftue/ftueController.ts (driver.js + @floating-ui/dom)
      │                        ├──▶ client/src/input/battleInput.ts
      │                        ├──▶ client/src/audio/{sfx,sfxZzfx,bgmHowler}.ts
      │                        ├──▶ client/src/engine/matchRunner.ts
      │                        ├──▶ client/src/storage/localStore.ts (IndexedDB + HTTP sync)
      │                        └──▶ client/src/network/coopClient.ts (WebSocket)
      │                                        │
      ▼                                        ▼
  shared/protocol.ts ◀──────────────────▶ worker/src/{index,app}.ts (Hono Router + CORS)
  shared/constants.ts (360x480 WU)             ├──▶ worker/src/handlers/* (Auth, Sync, Gacha/Gear, Couple, Leaderboard/Daily)
  shared/types/{domain,match,meta}.ts          ├──▶ worker/src/validation/saveGuard.ts (Valibot + HMAC + Optimistic Lock)
  shared/data/{weapons,chapters,maps}.ts       └──▶ worker/src/do/{MatchmakerDO, MatchRoomDO}.ts (Valibot + WS Hibernation + alarm)
  shared/schemas/{saveSchema,actionSchema}.ts
  shared/i18n/{index,types,locales/vi/*,locales/en/*}.ts
  shared/engine/{simulation,spline,weapons,projectiles,hazards,rng,pathing,economy,waves,actions,step}.ts
```

**Nguyên tắc bất biến (Invariants):**
- `shared/` hoàn toàn thuần TypeScript, **không** phụ thuộc `DOM`, `window`, hay `@cloudflare/workers-types`; chạy giống hệt nhau trên cả Trình duyệt, Cloudflare Worker, và Node unit tests.
- Mọi tính toán kinh tế/lăn RNG quan trọng (tạo sóng quái, giá trị bán trụ `calculateSellRefund`, Thực Đơn Hôm Nay `computeDailyMenuConfig`, preview đợt quái `buildWavePreview`, xử lý `MatchAction`) đều dùng trực tiếp từ `shared/engine/simulation.ts` — không sao chép logic sang Client hay Worker.

---

## 2. Chi tiết các mô-đun

### 2.1. `shared/` — Hợp đồng & Lõi Mô Phỏng
- `shared/constants.ts`: Hằng số bàn cờ (`5x3`, 15 ô), hồi chiêu dời trụ (`10_000ms`, bỏ qua `15g`), hồi chiêu tiếp viện (`25_000ms`), phí đổi thẻ bầu chọn (`REROLL_VOTE_COST_GOLD = 25`), trần cày Tháp theo ngày.
- `shared/types/{domain,match,meta}.ts` & barrel `shared/protocol.ts`: Tách bạch kiểu Vũ khí/Phụ kiện/Chương (`domain`), Trạng thái & Hành động trận (`match`, gồm chế độ `'CAMPAIGN' | 'COOP' | 'TOWER' | 'FTUE' | 'DAILY'`, `WavePreviewInfo`, `DailyChallengeInfo`, `TargetPriority = 'FIRST' | 'STRONGEST' | 'LOWEST_HP'`), và Lưu trữ/BXH (`meta`, gồm `LeaderboardMode = 'tower' | 'coop' | 'daily'`, `dailyDayKey`, `dailyBestScore`, `reduceMotion`).
- `shared/data/{weapons,chapters}.ts`: Danh mục 24 vũ khí (72 dạng `1★–3★`), 10 công thức `4★`, 5 phản ứng nguyên tố, 8 chương (6 kiểu bản đồ), 28 thẻ chiến thuật.
- `shared/engine/`:
  - `rng.ts`: `mulberry32`, băm ID quái, `getVnDayKeyShared`, `computeDailyMenuConfig` (FNV-1a deterministic theo ngày UTC+7).
  - `pathing.ts`: Nội suy Bezier bo góc cho quái di chuyển tự nhiên (`interpolateWaypoints`, `getEnemyGaitAndCornerMult`).
  - `economy.ts`: Công thức sát thương phẳng (`calculateTowerDamage`), bán trụ `calculateSellRefund`, thưởng hạ quái tăng tiến theo đợt `getEnemyKillBounty`, `upgradeGearWithPity` (bảo hiểm `5/5`), trần Tháp ngày.
  - `waves.ts`: Sinh đợt quái theo seed (`spawnWaveEnemies`), sóng xả hơi (`isBreatherWave`), tóm tắt đợt kế (`buildWavePreview`), rút thẻ bầu chọn (`pickVoteOptions`).
  - `actions.ts`: State reducer thuần (`applyMatchAction`) xử lý Triệu hồi, Ghép `1★→4★`, Dời ô, Bán trụ, Đổi ưu tiên mục tiêu, Tiếp viện Co-op, Gọi sớm, `REROLL_VOTE` (1 lần/đợt bầu chọn).
  - `step.ts`: Vòng lặp cố định `stepSimulation`, tính phản ứng nguyên tố, kỹ năng Boss mỗi 6s, gom `StepResult` (`defeatedCount`, `bossSpawned`, `bossDefeated`, `houseHpLost`, đạn/hiệu ứng).
  - `simulation.ts`: Điểm vào khởi tạo trận (`createInitialMatchState` hỗ trợ `DAILY` 12 đợt + thẻ cố định) và re-export toàn bộ mô-đun con.

### 2.2. `worker/` — Cloudflare Workers, D1 & Durable Objects
- `wrangler.jsonc`: Bật `observability` (logs + invocation logs + traces) bên cạnh `DB` (D1), `MATCHMAKER`, `MATCH_ROOM`, và `ASSETS` (SPA static assets).
- `worker/src/index.ts`: Bộ điều hướng mỏng (`GET /api/health`, `GET /api/daily`, `POST /api/auth/*`, `POST /api/sync`, `POST /api/action/*`, `POST /api/couple`, `GET /api/leaderboard`, WebSocket `/api/coop/*`) kèm `logWorkerEvent` JSON có cấu trúc.
- `worker/src/validation/saveGuard.ts`: Kiểm tra kiểu & giới hạn hợp lý (`isValidSaveDataShape`), chống gian lận số âm/lạm phát, tính ngày UTC+7 (`getVnDayKey`, `getVnDayStartMs`), xác thực cookie/PIN/recovery.
- `worker/src/handlers/`:
  - `authHandlers.ts`: Cấp/khôi phục tài khoản 2 lớp (`recoveryCode` + PIN 4 số PBKDF2/HMAC) và liên kết Google.
  - `syncHandler.ts`: Kiểm tra `HMAC` `stateSig`, khóa lạc quan `save_version` (`409` khi xung đột), cập nhật BXH `'tower'`, `'coop'`, và `'daily'` (reset theo đầu ngày UTC+7).
  - `actionHandlers.ts`: Xé túi mù RNG & nâng cấp phụ kiện có pity phía server.
  - `coupleHandler.ts`: Mã cặp đôi & nhận cơm trưa mỗi ngày (`429` nếu nhận trùng ngày UTC+7).
  - `leaderboardHandler.ts`: BXH public (`tower`, `coop`, `daily` lọc trong ngày hiện tại) và `GET /api/daily`.
- `worker/src/do/MatchmakerDO.ts` & `MatchRoomDO.ts`:
  - Ghép cặp công khai, tạo phòng 4 ký tự, chuyển tiếp hành động `SEND_TOWER` -> `RECEIVE_REINFORCEMENT`, `FUND_CANNON`, `REROLL_VOTE` qua **WebSocket Hibernation API**.
  - `MatchRoomDO.alarm()`: Tự dọn trạng thái lưu trữ phòng sau khi quá cửa sổ kết nối lại (`120s + 5s`) khi không còn kết nối mở, tránh tồn đọng bộ nhớ.

### 2.3. `client/` — Mobile-First UI, Game Feel & Local-First Sync
- `index.html` & `client/src/styles/{base,lobby,battle}.css`: Shell HTML gọn, bảng màu thủ công bếp Việt (không biến CSS `--*`, không emoji Unicode, nút chạm tối thiểu `44px`, hỗ trợ `@media (prefers-reduced-motion: reduce)` và ẩn lịch tường ở màn siêu hẹp `<= 350px`).
- `client/src/vfx/juiceEngine.ts`: Rung màn hình theo trauma (`addTrauma`, `stepJuice`), Hit-Stop thời gian thực không phụ thuộc hệ số tua `2x` (`triggerHitStop`, `getSimTimeScale`), hệ thống hạt va chạm/hạ quái (`spawnBurst`, `renderParticles`).
- `client/src/audio/sfx.ts`: Bộ tổng hợp âm thanh Web Audio API không phụ thuộc file âm thanh ngoài, tự giới hạn tần suất (`playShootTick`, `playEnemyPop`, `playBossHorn`, `playHouseHit`, `playVoteReroll`, `playMerge`, `playFusion4Star`).
- `client/src/input/battleInput.ts`: Hỗ trợ đồng thời kéo-thả con trỏ (Pointer Events), **chạm 2 lần** (Two-Tap Ghép/Dời/Tiếp viện cho màn hình nhỏ một tay), và phím tắt PC (`Space`, `1`, `2`, `S`, `P`, `Q`, `E`, `Esc`).
- `client/src/render/battleCanvas.ts`: Hai Canvas xếp tầng (`#battle-canvas` cho bàn/đường đi/đơn vị, `#battle-fx-canvas` cho đạn/vòng phản ứng/chữ sát thương/hạt).
- `client/src/views/{lobbyView,battleView,modalView,eventBinder}.ts` + `client/src/engine/matchRunner.ts` + `client/src/state/store.ts` + `client/src/storage/localStore.ts`: Lưu tạm cục bộ ngay lập tức, tự đồng bộ D1 khi khôi phục mạng/đổi tab.

---

## 3. Lệnh kiểm thử & vận hành chuẩn

- Kiểu dữ liệu Client + Shared + Worker: `npm run typecheck`
- Bộ test Engine, Auth, D1 Optimistic Lock, Daily & Durable Objects: `npm test`
- Đóng gói sản phẩm Vite: `npm run build`
- Chạy cục bộ Worker + SPA: `npm run dev:worker` (hoặc Vite dev `npm run dev`)
- Xuất bản lên Cloudflare: `npm run cf:deploy`
