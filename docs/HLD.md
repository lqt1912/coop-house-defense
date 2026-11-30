# HIGH-LEVEL DESIGN (HLD v2.2) — THỦ THÀNH GHÉP ĐỒ VÔ TRI
*(Dựa trên [MASTER_PLAN.md](../MASTER_PLAN.md) • Bản v2.2 tích hợp bộ thư viện `MIT License`, kiến trúc Đa Ngôn Ngữ `vi / en` đồng bộ Co-op, không gian đẳng hướng `360 × 480 WU`, đạn thật `ProjectileEntity` & FTUE neo tọa độ động)*

> [!IMPORTANT]
> Tài liệu này chỉ phục vụ thiết kế kiến trúc **HLD v2.2 trước khi sửa mã nguồn**. Trọng tâm của bản v2.2 là xử lý dứt điểm 3 lỗi thực chiến (*lệch tọa độ tổng thể, đạn chưa tới nơi quái đã nổ hiệu ứng và chết, hướng dẫn tân thủ trỏ lệch*) bằng các thư viện `MIT` chuẩn production kết hợp với lõi mô phỏng tất định `shared/`, đồng thời thiết kế sẵn **hệ thống Đa Ngôn Ngữ (`vi` / `en`, dễ mở rộng thêm ngôn ngữ khác)** mà không làm lệch đồng bộ giữa 2 người chơi Co-op.

---

## 1. Chẩn Đoán Gốc Rễ 3 Lỗi Thực Chiến Hiện Tại

Qua kiểm tra trực tiếp mã nguồn đang chạy trên bản live, 3 hiện tượng người chơi gặp phải xuất phát từ **3 đứt gãy kiến trúc**:

### 1.1. Lỗi 1: "Đạn chưa tới đã có hiệu ứng và quái chết rồi" (Hitscan Engine vs Cosmetic VFX Desync)
- **Nguyên nhân gốc ở Engine (`shared/engine/step.ts` L100–207):** Hiện tại `stepSimulation` giải quyết đòn đánh của trụ theo kiểu **tức thời (hitscan ở `t = 0ms`)**: ngay khoảnh khắc trụ hết hồi chiêu, engine trừ thẳng `enemy.hp`, gọi `applyElementalHit` kích hoạt phản ứng nguyên tố, rồi gọi `cleanupDefeatedEnemies` xóa quái khỏi mảng `state.enemies` trong **cùng một tick**. Không có thực thể `ProjectileEntity` tồn tại trong không gian mô phỏng.
- **Nguyên nhân gốc ở Client VFX (`client/src/engine/matchRunner.ts` L405–446):** Client chỉ nhận `ShotEvent` sau khi sát thương đã xảy ra xong xuôi, rồi mới tạo một viên đạn "trang trí" bay trong `185ms`. Đáng chú ý hơn, khi quái thường bị tiêu diệt, dòng lấy tọa độ nổ hạt `stepRes.state.enemies[0] ?? { x: 0.5, y: 0.3 }` lấy nhầm tọa độ của một con quái *khác* còn sống (hoặc tâm màn hình) do con quái vừa chết đã bị xóa khỏi `enemies` trước đó.
- **Nhân bản đạn giả (`client/src/render/battleCanvas.ts` L42–88):** Hàm `updateVfx` lại theo dõi `enemy.hp < prevHp - 1` để sinh thêm một viên đạn thứ hai xuất phát từ **trụ gần quái nhất (`d < nearestDist`)** thay vì trụ thực sự bắn. Kết quả là đạn bay sai trụ, hiệu ứng trúng đòn & cái chết diễn ra trước khi đạn bay tới nơi.

### 1.2. Lỗi 2: "Nhìn tổng thể vẫn thấy lệch tọa độ" (Split DOM Overlay + Hệ `[0..1]` Bất Đẳng Hướng)
- **Tách đôi hệ tọa độ vẽ & tương tác:** Đường đi, cổng Spawn, Nồi Thịt Kho, quái, vòng tầm bắn và đạn vẽ trên `<canvas>` dùng hệ chuẩn hóa `[0..1] × [0..1]` co giãn độc lập theo chiều ngang (`w`) và dọc (`h`), trong khi bàn cờ `5×3` lại là thẻ HTML CSS (`client/src/styles/battle.css` L92–104: `left: 14%; right: 6%; top: 40%; bottom: 13%`) và Đại Bác Chung nằm cứng ở `left: 50%; top: 34%`.
- **4 hệ quả kéo theo:**
  1. *Biến dạng tầm bắn trên màn hình dọc:* Đường tròn tầm đánh `rangePx` tính bằng khoảng cách Euclid trên hệ vuông `[0..1]`, nhưng khi vẽ ra Canvas tỷ lệ `9:16` lại trở thành hình elip dẹt (`rangeNorm * w` vs `rangeNorm * h`).
  2. *Đè đường đi ở các chương sau:* Do bàn `5×3` khóa cứng vị trí `14%..94%` còn bàn đồng đội khóa cứng `y = 0.21`, các bản đồ trong `shared/data/chapters.ts` (L170–310) như Chương 2 (`ZIGZAG`), Chương 3 (`TRIPLE_FORK`), Chương 4 (`SPIRAL`, đường đi ở `x = 0.93` và `y = 0.20`), Chương 5 (`x = 0.93`), Chương 6 và Chương 8 đều bị bàn cờ hoặc khung đồng đội đè trực tiếp lên đường chạy của quái.
  3. *Lệch rung màn hình (Camera Shake):* `applyCameraTransform` chỉ rung 2 lớp `<canvas>`, còn 15 ô trụ HTML và nút Pháo đứng im tuyệt đối nên trụ bị trượt tách khỏi nền gạch khi rung.
  4. *Quái cắt góc khỏi mặt đường:* `battleCanvas.ts` (L183–199) vẽ đường bằng các đoạn thẳng gấp khúc `lineTo`, còn `shared/engine/pathing.ts` (L79–147) lại cho quái rẽ theo cung Bezier bo tròn (`cZoneStart = 0.055`), khiến quái ở góc cua lấn ra ngoài mép viền đường.

### 1.3. Lỗi 3: "Hướng dẫn tân thủ (FTUE) trỏ lệch" (Static Header Coach Không Neo Tọa Độ)
- Trong `client/src/views/battleView.ts` (L115–137) và `battle.css` (L267–283), lớp `.ftue-coach` chỉ đặt một icon bàn tay `18×18px` cố định trên thanh tiêu đề phía trên chứ **không hề neo (anchor)** lên nút `TRIỆU HỒI` (Bước 1), cặp ô cần kéo ghép (Bước 2), hoặc đường kéo từ `Viện Trợ 1` vào `Gà Hét 3★` (Bước 3).
- Đồng thời, logic gán `.ftue-spotlight-ring` gắn vòng sáng cho *tất cả* trụ trên bàn thay vì cặp nguồn/đích cụ thể của từng bước.

---

## 2. Bối Cảnh Hệ Thống & Bộ Thư Viện Chuẩn `MIT` Đã Chốt

### 2.1. Sơ Đồ Kiến Trúc Tổng Thể (Cloudflare Edge + PixiJS v8 + Shared i18n & Engine)

```mermaid
flowchart TB
  subgraph Client["Client PWA (Android Chrome / iOS Safari / Desktop)"]
    UI["Views & ARIA Slot Proxy (VI/EN Switch, Sanh, Tu Do, Tui Mu, BXH)"]
    Scene["PixiJS v8 Renderer (360x480 WU Scene Graph + ParticleContainer)"]
    Tweens["TweenJS Group (Windup 80ms, Recoil, Merge Pop, Coin Fly)"]
    FTUE["FTUE & Popover (driver.js Spotlight + floating-ui/dom + Hand Trail)"]
    Input["Unified Input (Pixi Federated Events + Two-Tap + Hotkeys)"]
    Local["IndexedDB Local-First + Checkpoint Sync"]
    WSClient["Coop WS Client (120s Reconnect + Bot Fallback)"]
    SFX["Audio Engine (zzfx SFX + howler BGM & iOS Unlock)"]
  end

  subgraph Shared["shared/ (Pure Deterministic TS + Valibot + i18next)"]
    I18n["i18next Engine (vi / en + TypeScript Strict Keys)"]
    Schemas["Valibot Shared Schemas (SaveData & MatchAction)"]
    Catalog["Catalog Data (24 Weapons, 10 Fusions, 6 Maps, 8 Chapters, 28 Cards)"]
    Spline["PathLut Bezier & Viewport Transform (360x480)"]
    Engine["Pure Simulation Core (I18nMessage Keys, Projectile, Hazard, Reaction)"]
    Economy["Flat Linear Damage Formula, Synergy, Gear Pity 5/5, Daily Menu"]
  end

  subgraph Edge["Cloudflare Workers Edge (Hono + DO + D1)"]
    API["Hono Router + Observability (Auth 2 Lop, HMAC State Signer, Sync)"]
    Cache["Cloudflare Cache API (BXH TTL 300s)"]
    MM["MatchmakerDO (Quick Match + 4-Char Code Room)"]
    Room["MatchRoomDO (WebSocket Hibernation, 120s Grace, alarm GC)"]
    D1["Cloudflare D1 SQLite (players, relationships, leaderboards)"]
  end

  UI --> I18n
  UI --> Local
  FTUE --> I18n
  FTUE --> UI
  FTUE --> Scene
  Scene --> I18n
  Scene --> Tweens
  Scene --> Spline
  Input --> Scene
  Input --> Engine
  Engine --> Catalog
  Engine --> Spline
  Engine --> Economy
  UI --> Schemas
  Local -->|"Boot 1 lan & Checkpoint Sync"| API
  UI -->|"Doc BXH 99% Cache Hit"| Cache
  Cache --> D1
  API --> I18n
  API --> Schemas
  API --> Economy
  API --> D1
  WSClient <-->|"Valibot Actions + actionLog (0 D1 I/O)"| Room
  UI --> MM
  MM --> Room
  Room -->|"Checkpoint Cuoi Tran Co-op"| D1
```

### 2.2. Danh Mục 9 Thư Viện `MIT License` Được Áp Dụng (Xác Thực Trực Tiếp Trên npm)

Tất cả thư viện dưới đây đều dùng giấy phép **`MIT`** (miễn phí hoàn toàn cho cả phi thương mại lẫn thương mại, không gắn ràng buộc bản quyền như GSAP), thay thế các phần tự viết tay dễ lệch:

| Thư viện & Phiên bản (`MIT`) | Tầng Sử Dụng | Phần Tự Viết Tay Được Thay Thế | Lợi Ích Trực Tiếp |
|---|---|---|---|
| `pixi.js@^8.23.0` | `client/src/render/` | Hai Canvas thủ công + phép quay rung riêng lẻ + hit-test thủ công | Scene Graph `Container` `360×480 WU` đồng nhất (đúng `MASTER_PLAN.md` §5.5), vẽ đường Bezier, `ParticleContainer` `60fps`, `eventMode = 'static'` khử sạch `0px` lệch bàn/đường/đạn và tự lùi về Canvas nếu thiếu WebGL. |
| `@tweenjs/tween.js@^25.0.0` | `client/src/vfx/` | Cộng trừ nội suy animation thủ công rời rạc theo từng biến | `Group` nội suy `Back.Out`, `Quadratic.Out` cho lấy đà `80ms`, giật lùi trụ, ghép sao nảy `115% -> 100%`, xu bay về HUD và quỹ đạo tay kéo FTUE. |
| `driver.js@^1.14.0` | `client/src/ftue/` | Thanh banner chữ `.ftue-coach` & vòng CSS không neo mục tiêu | Tự động khoét lỗ Spotlight SVG quanh nút/vùng đích, chặn bấm nhầm vùng tối, tự bám lại khi đổi kích thước màn hình (`320px -> 1280px`). |
| `@floating-ui/dom@^1.8.0` | `client/src/ftue/` & `views/` | Căn lề cứng `top/left` khiến tooltip hoặc card thông số bị tràn mép | `computePosition` + `flip`/`shift` giữ bong bóng hướng dẫn FTUE và Card Thông Số Trụ luôn nằm gọn trong khung `320×568`. |
| `zzfx@^1.4.0` | `client/src/audio/` | Chuỗi `OscillatorNode` viết tay dài dòng & âm sắc đơn điệu | Thư viện `<1 KB` tổng hợp âm thanh retro cực nhẹ (tiếng chít Vịt, bốp Dép, ting ghép sao, nổ Nồi Cơm, tù và Boss) không cần file MP3 rời. |
| `howler@^2.2.4` | `client/src/audio/` | Chưa có quản lý BGM theo bối cảnh & unlock iOS Safari chuẩn | Quản lý nhạc nền lặp theo 8 Chương, crossfade và tự mở khóa WebAudio ở cú chạm đầu tiên trên iOS Safari / Android Chrome. |
| `hono@^4.13.23` | `worker/src/` | Khối `if (pathname === ...)` và hàm CORS/JSON tự viết trong `worker/src/index.ts` | Router chuẩn Edge cho Cloudflare Workers cực gọn nhẹ, typed bindings (`Hono<{ Bindings: Env }>`), middleware CORS & `onError` có cấu trúc. |
| `valibot@^1.5.0` | `shared/schemas/` & `worker/` | Hàng loạt `typeof` và `isValidSaveDataShape` viết tay | Định nghĩa schema 1 chỗ trong `shared/` (~`1.5 KB` tree-shaken) để validate cả REST body, `PlayerSaveData` lẫn WebSocket `MatchAction` frames. |
| `i18next@^27.2.10` | `shared/i18n/`, `client/`, `worker/` | Chuỗi tiếng Việt gắn cứng rải rác trong Engine, Canvas, DOM và API | Thư viện i18n chuẩn không phụ thuộc DOM, hỗ trợ chia namespace (`ui`, `catalog`, `combat`, `ftue`, `errors`), số nhiều, nội suy biến, fallback `'vi'` và nạp thêm locale (`th`, `id`, `ja`, `ko`) sau này mà không sửa logic. |

> [!NOTE]
> **Ranh giới tất định trong `shared/engine/`:** Lõi mô phỏng trận (`stepSimulation`, bảng tra `PathLut`, va chạm khoảng cách `Math.hypot`, PRNG `mulberry32`) **chủ đích không dùng** thư viện vật lý ngoài (`matter-js`, `box2d`) để bảo đảm 2 điện thoại Android & iOS chạy chung `matchSeed` cho ra kết quả khớp tuyệt đối tới từng mili-giây mà không bao giờ lệch dấu phẩy động.

---

## 3. Ma Trận Quyết Định Kiến Trúc (Architecture Decision Records)

Với mỗi quyết định cốt lõi, đối chiếu tối thiểu 2 phương án trước khi chốt:

### ADR-01: Hệ Tọa Độ Chiến Trường & Renderer (`PixiJS v8` Scene Graph vs Hybrid Canvas)
- **Phương án A — Virtual World `360 × 480 WU` + `PixiJS v8` (`Application` & `IBattleRenderer`) *(CHỌN)*:** Mọi lớp (nền gạch, đường `PathLut`, Cổng, Nồi, Bàn Đồng Đội, Pháo Chung, 15 ô trụ, quái, đạn, hạt) đều nằm trong cùng `worldContainer` đẳng hướng (`scale = min(W/360, H/480)`). Camera shake chỉ tác động lên `cameraShakeContainer` bên trong `worldContainer` nên toàn sân rung đồng khối `0px` lệch. Có sẵn phương án giữ lớp `<button>` ARIA đồng bộ `worldToScreen()` và fallback `canvas` nếu môi trường không bật WebGL.
- **Phương án B — Giữ DOM `.board-grid-embedded` + Dual Canvas `[0..1]` vá cục bộ *(LOẠI)*:** Tỷ lệ trục X/Y vẫn méo trên màn dọc, không gắn được bản đồ *Xoắn Ốc* hay *Chữ S Ngược* linh hoạt theo chương, và không tận dụng được Federated Event System + `ParticleContainer` của PixiJS.
- **Đánh đổi:** Tách riêng `pixi.js` thành chunk riêng trong Vite để màn Sảnh mở ngay tức thì không phải đợi tải renderer chiến đấu.

### ADR-02: Mô Hình Chiến Đấu — Đạn Thật (`ProjectileEntity`) vs Hitscan
- **Phương án A — Thực thể `ProjectileEntity` & `HazardEntity` hạng nhất trong `shared/engine` *(CHỌN)*:** Trụ lấy đà `80ms` -> phóng đạn bay với vận tốc thật (`260–420 wu/s`) -> **chỉ khi va chạm (`t_hit`)** mới trừ máu, nổ phản ứng nguyên tố, nảy dây chuyền, tạo hạt tại `(impactX, impactY)` và xử lý quái chết. Hỗ trợ mượt đủ 13 lối đánh (*Dép boomerang*, *Nồi Cơm parabol*, *Bếp Từ beam*, *Xà Phòng bẫy trơn*, *Xe Điều Khiển chạy ngược đường*, *Gấu Bông chặn đường*).
- **Phương án B — Giữ Hitscan + Client tự giả lập hàng đợi hoãn cái chết *(LOẠI)*:** Dễ sinh quái "bóng ma" khiến trụ khác bắn bồi lãng phí và sai lệch giữa máy `60Hz` với máy tiết kiệm pin `30Hz`.

### ADR-03: Hướng Dẫn Tân Thủ (FTUE `driver.js` + `@floating-ui/dom` + `@tweenjs/tween.js`)
- **Phương án A — Kết hợp `driver.js` + `@floating-ui/dom` + Quỹ đạo kéo `@tweenjs/tween.js` *(CHỌN)*:** Bước 1 (`TRIỆU HỒI`) và Bước 4 (`Túi Mù`) dùng `driver.js` khoét lỗ Spotlight chính xác kèm `@floating-ui/dom` căn pill không tràn `320px`; Bước 2 & 3 dùng cặp tọa độ `worldToScreen(slotA)` -> `worldToScreen(slotB)` / `Viện Trợ 1 -> Gà Hét 3★` kết hợp `@tweenjs/tween.js` kéo ngón tay chỉ dẫn trực tiếp trên mặt sân. *(Lưu ý kỹ thuật: không import CSS gốc của `driver.js` có chứa `--driver-*` để giữ nguyên luật `0` biến CSS toàn dự án; viết style Kitchen Craft trực tiếp trong `battle.css`).*
- **Phương án B — Giữ banner chữ tĩnh ở header *(LOẠI)*:** Không chỉ ra được đích bấm/kéo trên bàn cờ.

### ADR-04 & ADR-05: Mạng Co-op & Lưu Trữ Dữ Liệu
- **Co-op Networking (`ADR-04`):** `MatchSeed` tất định + Action Relay trên `MatchRoomDO` (WebSocket Hibernation) với cửa sổ `120s` nối lại mạng (`actionLog` catch-up + **Bot Gối Ôm** giữ nhịp + `alarm()` dọn storage tự động).
- **Persistence & Security (`ADR-05`):** `IndexedDB` Local-First + `HMAC-SHA256` `stateSig` + Server RNG (Gacha/Gear Pity `5/5`) + Optimistic-Locked D1 (`save_version`) + Cache API Top-50 (`300s`).

### ADR-06: Edge Routing, Schema Validation & Âm Thanh (`Hono` + `Valibot` + `ZzFX`/`Howler`)
- **Phương án A — `Hono` + `Valibot` + `ZzFX`/`Howler` (`MIT`) *(CHỌN)*:** Rút gọn đáng kể code điều hướng/validate thủ công dễ sót nhánh trong `worker/src/`, chia sẻ 1 schema duy nhất giữa Client-Worker-DO, và cung cấp đủ cả hiệu ứng ngắn lẫn nhạc nền iOS-safe.
- **Phương án B — Giữ router `new URL()` + `typeof` check viết tay + `OscillatorNode` thô *(LOẠI)*:** Dài dòng, khó bảo trì khi thêm endpoint mới và âm thanh chiến đấu thiếu độ nảy.

### ADR-07: Kiến Trúc Đa Ngôn Ngữ (`vi` / `en`) & Đồng Bộ Co-op Xuyên Ngôn Ngữ
- **Phương án A — Isomorphic `i18next` (`MIT`) + Engine Phi Ngôn Ngữ (`I18nMessage { key, params }`) + Ràng Buộc Key Bằng TypeScript *(CHỌN)*:**
  - `MatchState`, `CombatEvent`, `WavePreviewInfo`, `DailyChallengeInfo` và bản tin WebSocket trên `MatchRoomDO` **chỉ lưu mã định danh / khóa dịch `I18nKey` + tham số**, tuyệt đối không lưu chuỗi hiển thị đã dịch sẵn.
  - Hai người chơi Co-op dùng 2 ngôn ngữ khác nhau (Người A chơi `vi`, Người B chơi `en`) vẫn vào cùng 1 phòng `K84P`, chạy cùng simulation không lệch hash và thấy thông báo tiếp viện/thưởng đúng ngôn ngữ máy mình.
  - Chuyển `VI <-> EN` ngay lập tức (kể cả giữa trận đấu) trong `< 16ms` mà không cần tải lại trang: cập nhật DOM views, `<html lang>`, FTUE, và làm mới chữ trên `PixiBattleRenderer` (*CỔNG* <-> *GATE*, *Bàn Đồng Đội* <-> *Partner Board*, gợi ý Boss 3s).
  - `computeDailyMenuConfig` băm `dayKey` (`YYYY-MM-DD`) nên bản `vi` và `en` chơi cùng 1 seed, cùng 1 chương, cùng 1 thẻ hiệu ứng và chung 1 BXH ngày.
- **Phương án B — Gắn cứng chuỗi dịch vào `MatchState` hoặc tách đôi file catalog theo ngôn ngữ *(LOẠI)*:** Gây lệch trạng thái Co-op khi hai máy khác ngôn ngữ, đổi ngôn ngữ giữa trận bị kẹt chữ cũ, và dễ lệch thông số cân bằng giữa bản `vi` và bản `en`.
- **Đánh đổi & Chuẩn Biên Dịch Sáng Tạo (*Transcreation*):** Nội dung `en` được chuyển ngữ tự nhiên giữ nguyên chất hài hước gia đình (không dịch máy từng chữ, không dùng `—`/`→`, không thuật ngữ dev), đồng thời áp đặt trần độ dài ký tự cho từng nút (`<= 10` ký tự ở thanh thao tác trận) để không bao giờ tràn ngang trên màn hình `320×568`.

---

## 4. Tổng Quan Các Phân Hệ Gameplay, Meta & Trải Nghiệm Đa Ngôn Ngữ

1. **5 Chế Độ Chơi:** FTUE 60s (4 bước + mở khóa UI dần từ *1-1* -> *Ch.2*), Chiến Dịch (*8 Chương × 3 Ải + Ác Mộng*, hiểm họa môi trường & chiêu Boss mỗi `6s`), Co-op Công Khai (*Ghép Nhanh*, *Phòng 4 ký tự*, *Bot Gối Ôm*; *Gánh* vs *Đồng Cân*; 2 Ô Tiếp Viện `25s`), Tháp Chung Cư Vô Tri (*Tầng 1–999+*, Auto-Repeat, Auto-Merge `1★→2★`, `30Hz`, trần ngày `20.000 Xu / 600 Bụi` giảm còn `25%`), và Thực Đơn Hôm Nay (`DAILY` 12 đợt seed UTC+7).
2. **Chiến Trường `5×3` (`9 → 15` ô) & Thẻ Bầu Chọn:** Dọn 6 ô bừa (`50g→120g`), dời chỗ hồi chiêu `10s` (`15g` bỏ qua), ghép `1★→4★` miễn phí (drag hoặc chạm 2 lần), bán hoàn `55%` (tối thiểu `15g`), 28+ Thẻ Bầu Chọn + Đổi Bài `25g`, tóm tắt đợt kế & nhịp sóng xả hơi.
3. **24 Vũ Khí (13 Lối Đánh) + 10 Trụ `4★` + 5 Phản Ứng Nguyên Tố + Meta Phẳng (~3.0x trần):**

$$\text{FinalDmg} = \text{BaseATK} \times \text{StarMult} \times (1 + \text{MetaLvBonus} + \text{MasteryBonus} + \text{GearBonus}) \times \text{InMatchBuffs} \times (1 + 0.03 \times \text{SkinCount})$$

   Kèm Bộ Bài 6 Ô (3 Preset) + Phân Tích Synergy, Phụ kiện RNG + Bảo hiểm `5/5`, Túi Mù 60+ Skin/Decor, Mèo/Capybara AFK + Cặp Đôi (`+25%` & Cơm Trưa mỗi ngày), Tài Khoản 2 Lớp (`VIT-XXXX-XX` + PIN 4 số / Google).
4. **Đa Ngôn Ngữ (`vi` / `en`) & Chuyển Đổi 1 Chạm:** Tự động nhận diện ưu tiên `?lang=` -> `saveData.settings.language` (đồng bộ đám mây qua D1) -> `localStorage['chd_lang']` -> `navigator.language`; cung cấp nút đổi nhanh `VI | EN` ngay trên thanh tiêu đề Sảnh lẫn trong tab Cài Đặt (`Settings`), cập nhật `<html lang>`, `aria-label` và nhãn Canvas ngay tức thì.

---

## 5. Phi Chức Năng, Quan Sát & Mở Rộng Quy Mô (Tùy Chọn)

- **Hiệu Năng & Mỹ Thuật:** Mục tiêu `60fps` (`<= 16.6ms/frame`) bằng `PathLut` tính sẵn + `PixiJS v8 ParticleContainer` (`<= 150 sprites / 300 particles`), hỗ trợ chế độ Tiết Kiệm Pin `30fps`. Giữ nguyên Style Bible 16 màu viền `#3B2010`, không dùng biến CSS `--*` và không dùng Unicode emoji; bộ font `Baloo 2` + `Nunito` hỗ trợ đầy đủ cả dấu tiếng Việt lẫn Latin tiếng Anh.
- **Trợ Năng:** Vùng chạm `>= 44×44px` từ `320px` đến Desktop ở cả `vi` và `en`; `@media (prefers-reduced-motion: reduce)` + cài đặt *Giảm Rung và Chớp* tự bỏ qua tween/shake tức thì; nút proxy ARIA cho 15 ô bàn cờ.
- **Quan Sát & Mở Rộng (Tùy Chọn):** Workers `observability` (logs/traces có cấu trúc) đủ dùng tới `10.000–15.000 DAU` Free Tier; khi vượt `100K` lượt ghi D1/ngày có thể bật Workers Paid (`\$5/tháng`) và **Cloudflare Queues** ghi BXH theo lô. Khi cần mở rộng sang `th`, `id`, `ja`, `ko`, chỉ cần thêm thư mục locale mới dưới `shared/i18n/locales/` (hoặc nạp bất đồng bộ qua `i18next`) mà không phải sửa engine hay Worker API.

---

## 6. Lộ Trình Tái Cấu Trúc & Kiểm Chứng Từng Bước

0. **Pha R0 — Tích Hợp Bộ Thư Viện `MIT` & Chunking:** Cài đặt `pixi.js`, `@tweenjs/tween.js`, `driver.js`, `@floating-ui/dom`, `zzfx`, `howler` (`+ @types/howler`), `hono`, `valibot`, `i18next`; cấu hình `manualChunks` trong Vite để tách `pixi.js` khỏi bundle màn Sảnh và giữ Worker bundle sạch khỏi thư viện DOM.
1. **Pha R1 — Nền Tảng `360×480 WU`, `PathLut`, `Valibot` & `shared/i18n/` (`vi` / `en`):** Chuẩn hóa `shared/data/maps.ts` cho 6 kiểu bản đồ (0 đè bàn), `shared/engine/spline.ts`, `shared/schemas/{saveSchema,actionSchema}.ts` (có `settings.language`), và tách toàn bộ chuỗi văn bản trong Engine/Catalog/API sang `I18nMessage` keys với `vi` & `en` đồng bộ key tại lúc `tsc`.
2. **Pha R2 — Mô Phỏng Đạn Thật & 13 Lối Đánh:** Thêm `ProjectileEntity`, `HazardEntity`, `CombatEvent`, `80ms` lấy đà và xử lý va chạm/nổ/chết đúng thời điểm đạn chạm trong `shared/engine/`.
3. **Pha R3 — `PixiBattleRenderer`, `@tweenjs/tween.js` & `ZzFX`/`Howler`:** Dựng toàn bộ chiến trường trong `360×480 WU` bằng PixiJS v8 (kèm `refreshLocalizedLabels()`), xóa code đoán đạn giả từ `prevEnemyHp`, đồng bộ lớp ARIA slot proxy.
4. **Pha R4 — `Hono` Worker + FTUE (`driver.js` & `@floating-ui/dom`) + Nút Đổi `VI | EN` & Mở Khóa Từng Bước:** Chuyển router Worker sang `Hono` + `Valibot` (hỗ trợ `?lang=` / `Accept-Language` + `errorCode`), dựng FTUE Spotlight & bàn tay kéo theo tọa độ thực, gắn nút chuyển `VI | EN` ở Sảnh & Cài Đặt, áp bộ lọc Progressive Disclosure (`1-1 -> Ch.2`).
5. **Pha R5 — Kiểm Chứng Toàn Diện (`vi` + `en`):** Unit test hình học 6 map, timing đạn chạm mới chết, **100% key parity & simulation hash parity giữa `vi` và `en`**, và headless Playwright/CDP (`320×568 -> 1280×720`) chạy qua **cả 2 ngôn ngữ `vi` và `en`** đo sai số tay FTUE `<= 4px`, `maxOverflowPx === 0`, `0` CSS var `--*`, `0` console/page/WebGL error.

---
*Vui lòng rà soát HLD v2.2 cùng [LLD.md](./LLD.md) trước khi xác nhận triển khai mã nguồn.*