# MASTER PLAN — THỦ THÀNH GHÉP ĐỒ VÔ TRI
*(Co-op Merge Tower Defense • Public Multiplayer • Mobile Portrait PWA cho Android & iOS)*

> [!IMPORTANT]
> Đây là **tài liệu thiết kế & kế hoạch kỹ thuật tổng thể** (chưa khởi tạo mã nguồn trong workspace). Toàn bộ thiết kế đã cập nhật theo bản UI/Gameplay & Cân Bằng đã chốt: **bàn cờ 5×3 mở dần từ 9→15 ô**, **dời trụ có hồi chiêu (ghép miễn phí)**, **2 Ô Tiếp Viện chống ping-pong Co-op**, **8 bối cảnh + 6 kiểu bản đồ**, **24 vũ khí tiến hóa 3 cấp hình dạng (`1★→2★→3★`) + 10 Trụ Huyền Thoại `4★`**, **5 phản ứng nguyên tố**, **công thức sát thương phẳng chống nổ số**, **tách thưởng Auto vs Co-op**, **animation 60fps (PixiJS)**, **Style Bible**, và **Full Cloudflare Stack (`Pages + Workers + Durable Objects WebSocket Hibernation + D1 Local-First`)**.
>
> *Lưu ý phạm vi:* đây là **bản tầm nhìn đầy đủ**. Bản chơi được đầu tiên vẫn đi theo lộ trình Mốc 1 (mục 6) — làm ít nội dung nhưng chơi mượt trước, nội dung mở rộng thêm dần.

---

## 1. Tổng Quan & Định Hướng Sản Phẩm

- **Nền tảng mục tiêu:** Web App / PWA màn hình dọc (`9:16` điện thoại Android Chrome & iPhone Safari; `3:4` iPad dọc), 0 cần App Store, hỗ trợ `touch-action: none` và `safe-area-inset` cho tai thỏ iOS.
- **Bàn cờ mỗi người: 5×3 = 15 ô — Mở Dần `9 → 15` ô** (2 người tối đa 30 ô):
  - **Chiến Trường 1 Bàn Thống Nhất (Unified Single-Board S-Curve Arena):** Bàn `5×3` tương tác của bạn nằm **trực tiếp bên trong vòng dưới của đường chữ S** (không nhân bản icon thừa), quái ra từ **Cổng Spawn (có mũi tên `>>>` chỉ hướng)** → chạy quanh **Bàn Đồng Đội bắn thật** → qua **Đại Bác Chung bấm trực tiếp ở eo giữa** → chạy ôm quanh **chính Bàn `5×3` của bạn** (đạn bay đúng từ từng ô trụ ra đường đi) → tới **Nồi Thịt Kho (gắn thanh máu `20/20`)**.
  - **Áp lực không gian & Chống kẹt bàn:** Mỗi bàn mở sẵn **9 ô** đầu trận + **6 ô bừa bộn** gắn chữ **`Mở ô · 50g→120g`**. Kéo ghép miễn phí (có viền xanh phát sáng tự nhiên bất cứ khi nào có cặp ghép được), dời chỗ hồi chiêu **10 giây (`15g` dời ngay)**, chạm trụ mở thanh công cụ nổi **`[? Chi tiết] · [Gửi bạn] · [Bán +60% Vàng]`** chống soft-lock.
  - **Viện Trợ Đồng Đội (`Viện Trợ 1 / 2`):** Kéo thẳng xuống **ô trống bất kỳ** trên bàn hoặc ghép cặp `3★ → 4★` (nhận `+20%` Hưng Phấn 20s + `+8%` gắn kết).
  - **Kích thước chuẩn màn hình dọc:** Trên màn 390px, mỗi ô ~60×54px (trên ngưỡng chạm 44pt). iPad dọc (480px+) tự giãn to hơn, giữ nguyên số ô.
- **Wave Preview & Nhịp Độ:** Dưới thanh máu hiện **Wave sắp tới** (VD: `Đợt sau: Gián Bay - Né cận chiến`) và nút **Gọi sớm (+15g)**.
- **4 Chế Độ Chơi Chính (Tách Biệt Rõ Solo vs Co-op):**
  1. **Chiến Dịch "Nhật Ký Giữ Nhà" (8 Chương / 24 Ải + Ác Mộng):** Đánh Solo sạch (không tự nhét Bot bơm đồ) với Hiểm họa môi trường & Chiêu kích hoạt Boss sau mỗi 6s.
  2. **Co-op Công Khai (Public Multiplayer / Bot Gối Ôm):** *Ghép Nhanh*, *Phòng Bạn Bè* (`K84P`), hoặc *Chơi với Bot* (Bot bắn đạn thật và nâng cấp khi nhận Vàng). Người chơi gửi trụ `SEND_TOWER` đầy đủ sang `Viện Trợ 1/2` của nhau, hỗ trợ **Chế độ Gánh** & **Chế độ Đồng Cân**.
  3. **Tháp Chung Cư Vô Tri (Tầng 1 → 999+ — Cày 8h/Ngày):** Không giới hạn thể lực; có **Tự Lặp Tầng (Auto-Repeat)**, **Auto-Merge `1★→2★`**, tốc độ **1x/2x/3x**, và chế độ **Tiết Kiệm Pin (30fps)**.
  4. **Endless Xuyên Đêm & Bảng Xếp Hạng Public:** Đua Top Wave Co-op & Top Tầng Tháp toàn server.

---

## 2. Kho Vũ Khí Đầy Đủ — 24 Vũ Khí (72 Hình Dạng `1★→3★`) + 10 Trụ `4★`

### 2.0. Ma Trận Đa Dạng Lối Đánh (để 24 vũ khí không bị "na ná nhau")
Mỗi vũ khí phải có **1 lối đánh chính khác biệt** về cả gameplay lẫn hình ảnh đạn. Không có 2 vũ khí trùng cùng lúc *lối đánh + nguyên tố + hệ*.

| Lối đánh | Cách hoạt động | Vũ khí đại diện |
|---|---|---|
| Đơn mục tiêu chí mạng | Bắn 1 phát đau, ưu tiên Boss | Dép Lào, Sổ Nợ |
| Nảy / dây chuyền | Đạn nảy qua nhiều quái | Chảo Chống Dính, Lò Vi Sóng |
| Tia liên tục (beam) | Giữ tia càng lâu càng đau | Bếp Từ, Vòi Sen |
| Nổ diện rộng (AOE) | Ném bom nổ vùng | Nồi Cơm Điện |
| Hình nón / quét | Đánh gần, góc rộng | Chổi Lông Gà |
| Khống chế (choáng/chậm/đẩy/băng) | Giữ chân quái | Vịt, Quạt, Trà Sữa, Máy Lạnh |
| Gom quái | Hút quái về 1 điểm | Máy Hút Bụi |
| Sát thương theo thời gian (DOT) | Đốt / ăn mòn | Bình Xịt Muỗi, Bàn Chải Điện |
| Bẫy trên đường | Đặt bẫy lên đường đi | Xà Phòng, Cuộn Giấy Vệ Sinh |
| Triệu hồi | Thả lính phụ chạy trên đường | Xe Điều Khiển, Robot Lego |
| Chặn đường / khiêu khích | Đặt vật cản hút đòn | Gấu Bông |
| Xuyên thấu lăn theo đường | Đạn lăn dọc đường đâm xuyên | Con Quay |
| Hỗ trợ / buff / kinh tế | Tăng sức trụ bên cạnh, ra vàng | Heo Đất, Loa Kẹo Kéo, Router |

### 2.0b. Phản Ứng Nguyên Tố (tạo combo khi 2 vũ khí đứng chung)
Một số vũ khí gắn **trạng thái nguyên tố** lên quái. Trạng thái thứ 2 chạm vào sẽ nổ phản ứng — khuyến khích 2 người phối hợp bàn cờ:

| Trạng thái 1 | + Trạng thái 2 | Phản ứng | Hiệu ứng |
|---|---|---|---|
| **Ướt** (Vòi Sen, Mưa Nồm) | **Điện** (Lò Vi Sóng, Router) | *Giật Điện Lan* | Sét lan sang quái ướt xung quanh, `x2` sát thương điện |
| **Ướt** | **Băng** (Máy Lạnh) | *Đóng Băng Tức Thì* | Đóng băng ngay, không cần tích đòn |
| **Cháy** (Bình Xịt, Bếp Từ) | **Băng** | *Hơi Nước* | Nổ hơi nước làm mù quái (đi lạc hướng `0.8s`) |
| **Cháy** | **Dính** (Trà Sữa, Xà Phòng) | *Caramen Hóa* | Quái bị trói chặt `1.2s` + mất giáp |
| **Dính** | **Gió** (Quạt) | *Lốc Trân Châu* | Cuốn quái dính thành 1 cục rồi hất lùi |

### 2.1. Hệ thống Bộ Bài 6 Ô (Loadout Deck), Synergy Analyzer & Bộ Khởi Đầu Đủ Nguyên Tố
Vì kho có tới **24 vũ khí**, nếu cho quay random tất cả trong 1 trận sẽ bị loãng, cực khó ghép lên `3★/4★`. Do đó mỗi người chơi lắp sẵn **Bộ Bài 6 Vũ Khí** trước trận (lưu được **3 Preset**: *Bộ Gánh Boss*, *Bộ Khống Chế Support*, *Bộ Treo Tháp Nhanh*).
- **Bộ Bài Khởi Đầu chuẩn phản ứng (`DEFAULT_INITIAL_WEAPONS`):** `duck` (*Âm*), `sandal` (*Vật Lý*), `fan` (*Âm*), `cooker` (*Nhiệt*), `boba` (*Cay*), `soap` (*Ướt*) — đảm bảo tân thủ kích được ngay **Caramen Hóa, Giật Điện Lan, Lốc Trân Châu** từ Chương 1.
- **Bảng Kiểm Tra Synergy trong Tủ Đồ:** Khi lắp Bộ 6 Ô, UI tính và hiện tức thì bộ bài đang mở được **bao nhiêu / 5 Phản Ứng Nguyên Tố** và **bao nhiêu công thức `4★`**. Mở khóa vũ khí trong `Tủ Đồ` phân tầng theo phẩm chất (`300 / 600 / 1.200 / 2.400 Xu`).
- **Tác dụng thực của Nội Tại, Skin & Mastery:** Mốc `Lv.5 / Lv.10 / Lv.15` kích hoạt nội tại thật trong `simulation.ts`; mỗi Skin cộng thật **`+3%` ATK** vào công thức sát thương; thắng trận cộng **`Mastery XP`** cho vũ khí trong bộ; thắng Co-op / Boss rớt **Phụ Kiện RNG mới** có thể gắn tự do hoặc **Tách lấy Bụi**; vượt Chương / mốc Tháp mới thưởng **Ngọc (`gems`)**.

> [!NOTE]
> **Gọn cơ chế — Bỏ bảng Synergy 2/4 thụ động:** Để người chơi không bị ngợp nhớ quá nhiều mốc buff ẩn, game **không dùng hệ thống đếm mốc Synergy thụ động**; sức mạnh phối hợp tập trung hoàn toàn vào **5 Phản Ứng Nguyên Tố trực quan trên đường đi** và **10 Công Thức Ghép `4★`**. 6 nhóm (*Vô Tri CC, Phụ Huynh Crit, Gia Dụng AOE, Tiện Ích KT, Đồ Chơi, Phòng Tắm*) chỉ dùng để phân loại chủ đề trong Kho Trụ.

---

### 2.2. Bảng Đầy Đủ 24 Vũ Khí (Hình Dạng Tiến Hóa & Thông Số Base Lv.1 `1★`)

> [!NOTE]
> Mỗi vũ khí đều có **3 hình dạng vẽ riêng biệt** khi lên sao (`1★` → `2★` → `3★`): thay đổi rõ rệt phụ kiện, biểu cảm, trang bị và hiệu ứng đạn bắn — không phải chỉ phóng to cùng 1 hình.

#### Nhóm Phẩm Chất Thường (Mở từ đầu — Dễ nâng cấp, xương sống đội hình)
| # | Vũ Khí & Hệ | Tiến Hóa Hình Dạng `1★` → `2★` → `3★` | Thông Số Base (`1★ Lv.1`) | Nội Tại Mở Khóa (`Lv.5 / Lv.10 / Lv.15`) |
|---|---|---|---|---|
| 1 | **Vịt Cao Su** *(Vô Tri CC)* | `1★` Vịt Cao Su Mắt Lác → `2★` Vịt Đội Mũ Bảo Hiểm → `3★` **Gà Hét Vỡ Loa** (mỏ há to + vòng âm đỏ) | `ATK: 18` • `SPD: 0.65/s` • `RNG: 2.6` • `Crit: 5%` • Choáng `0.55s` | `Lv.5` +0.2s choáng • `Lv.10` `3★` hét trúng tối đa 4 mục tiêu • `Lv.15` Đánh trúng mục tiêu đang choáng nổ thêm `80%` ATK |
| 2 | **Dép Lào** *(Phụ Huynh Crit)* | `1★` Dép Lào Xanh Trắng → `2★` Dép Đế Mòn Gắn Đinh → `3★` **Dép Tổ Ong Mạ Vàng** (có cánh thiên thần) | `ATK: 38` • `SPD: 1.10/s` • `RNG: 3.0` • `Crit: 22%` • Đạn xoay nảy | `Lv.5` Crit DMG `180%→215%` • `Lv.10` `20%` ném 2 dép cùng lúc • `Lv.15` Dép `3★` xuyên thẳng 2 mục tiêu |
| 3 | **Quạt Máy Cũ** *(Vô Tri CC)* | `1★` Quạt Cóc Cọt Kẹt → `2★` Quạt Lồng Xanh Quay Mạnh → `3★` **Quạt Công Nghiệp Hú Còi** (3 cánh thép + lốc xanh) | `ATK: 20` • `SPD: 0.72/s` • `RNG: 2.8` • `Crit: 5%` • Đẩy lùi `0.25` ô | `Lv.5` Thổi khô ô ướt nhanh gấp đôi • `Lv.10` Luồng gió cắt lan `2` quái • `Lv.15` Đẩy lùi trúng tường choáng `0.4s` |
| 4 | **Chổi Lông Gà** *(Phụ Huynh Crit)* | `1★` Chổi Lông Ngắn → `2★` Chổi Cán Tre Dây Đỏ → `3★` **Chổi Phụ Huynh Bốc Hỏa** (lông 7 màu + lông mày quạu) | `ATK: 26` • `SPD: 1.05/s` • `RNG: 2.2` • `Crit: 18%` • Quét hình nón `120°` | `Lv.5` Tăng góc quét `160°` • `Lv.10` Chí mạng gây Hoảng Loạn chạy ngược `0.5s` • `Lv.15` Giảm `10%` tốc đánh cộng thêm khi gần Boss |

#### Nhóm Phẩm Chất Hiếm (Mở từ Chương 1–2 & Tháp Tầng 10)
| # | Vũ Khí & Hệ | Tiến Hóa Hình Dạng `1★` → `2★` → `3★` | Thông Số Base (`1★ Lv.1`) | Nội Tại Mở Khóa (`Lv.5 / Lv.10 / Lv.15`) |
|---|---|---|---|---|
| 5 | **Trà Sữa Trân Châu** *(Vô Tri CC)* | `1★` Ly Nhỏ Ít Đá → `2★` Ly Kem Cheese + Ống Hút Sọc → `3★` **Xô Trà Sữa Full Topping XXL** | `ATK: 19` • `SPD: 0.90/s` • `RNG: 3.2` • `Crit: 8%` • Làm chậm `45%` trong `1.6s` | `Lv.5` Làm chậm lên `60%` • `Lv.10` Trân châu vương vãi tạo vũng dính đường `2s` • `Lv.15` Quái dính chậm giảm `15%` giáp |
| 6 | **Nồi Cơm Điện** *(Gia Dụng AOE)* | `1★` Nồi Nắp Rời → `2★` Nồi Điện Tử Phì Hơi → `3★` **Nồi Quên Bật Nút Đỏ Rực** (nắp bật rung lắc + khói trắng) | `ATK: 64` • `SPD: 0.48/s` • `RNG: 3.4` • `Crit: 10%` • Bom AOE bán kính `1.2` ô | `Lv.5` Phá `25%` giáp quái • `Lv.10` Cứ 4 phát rơi 1 cục Cơm Cháy nổ kép • `Lv.15` Bán kính nổ `+35%` |
| 7 | **Chảo Chống Dính** *(Phụ Huynh Crit)* | `1★` Chảo Nhỏ Móp Đít → `2★` Chảo Đá Hoa Cương → `3★` **Siêu Chảo Bất Bại** (hào quang vàng rực) | `ATK: 34` • `SPD: 0.95/s` • `RNG: 2.5` • `Crit: 20%` • Phản nảy `2` mục tiêu | `Lv.5` Nảy thêm `+1` mục tiêu • `Lv.10` Chặn bóng thoại Boss Bà Cô • `Lv.15` Mỗi cú nảy tăng `+15%` sát thương |
| 8 | **Heo Đất Tiết Kiệm** *(Tiện Ích KT)* | `1★` Heo Nhựa Sứt Tai → `2★` Heo Sứ Đeo Chuông → `3★` **Heo Vàng Thần Tài Rung Rinh** (ôm đồng xu lớn) | `ATK: 14` • `SPD: 0.80/s` • `RNG: 2.4` • `Crit: 5%` • Đánh quái rơi `+3g` | `Lv.5` Rơi `+5g` • `Lv.10` Cuối mỗi wave sinh lãi `+8%` vàng đang giữ (tối đa `80g`) • `Lv.15` `15%` tỉ lệ tự nâng sao khi ghép cạnh nó |

#### Nhóm Phẩm Chất Sử Thi (Mở từ Chương 2–4 & Tháp Tầng 25)
| # | Vũ Khí & Hệ | Tiến Hóa Hình Dạng `1★` → `2★` → `3★` | Thông Số Base (`1★ Lv.1`) | Nội Tại Mở Khóa (`Lv.5 / Lv.10 / Lv.15`) |
|---|---|---|---|---|
| 9 | **Máy Hút Bụi** *(Gia Dụng AOE)* | `1★` Máy Cầm Tay Mini → `2★` Robot Tròn Mắt Cyan → `3★` **Hố Đen Di Động** (xoáy tím đen ở đầu) | `ATK: 22` • `SPD: 0.85/s` • `RNG: 3.0` • `Crit: 8%` • Hút gom quái về tâm mỗi `2.5s` | `Lv.5` Phạm vi gom `+30%` • `Lv.10` Quái bị gom nhận thêm `20%` sát thương AOE • `Lv.15` Hút sạch hộp carton của Boss Shipper |
| 10 | **Loa Kẹo Kéo** *(Tiện Ích Buff)* | `1★` Loa Bluetooth Mini → `2★` Loa Kéo 2 Mic → `3★` **Dàn Kẹo Kéo 2000W Đèn LED** | `ATK: 16` • `SPD: 0.75/s` • `RNG: 3.2` • `Crit: 5%` • Sóng âm làm quái lắc lư (`-25%` tốc) | `Lv.5` Buff `+12%` tốc đánh cho trụ ô kề bên • `Lv.10` `10%` làm quái đi ngược `0.7s` • `Lv.15` Hát át hoàn toàn aura giảm tốc Boss |
| 11 | **Bình Xịt Muỗi** *(Tiện Ích DOT)* | `1★` Bình Xịt Cầm Tay → `2★` Bình Khò Gas Xanh → `3★` **Súng Phun Lửa Gian Bếp** (bình kép đeo lưng) | `ATK: 21` • `SPD: 1.25/s` • `RNG: 2.6` • `Crit: 10%` • Thiêu đốt `18` DMG/s trong `3s` | `Lv.5` Thiêu đốt cộng dồn `3` lớp • `Lv.10` Chuyên trị đàn Gián Bay (`+50%` DMG) • `Lv.15` Quái chết khi cháy nổ lan lửa |
| 12 | **Máy Lạnh 16 Độ** *(Vô Tri CC)* | `1★` Quạt Hơi Nước → `2★` Cục Lạnh Treo Tường → `3★` **Bão Tuyết Âm Độ** (phóng băng tinh thể) | `ATK: 24` • `SPD: 0.68/s` • `RNG: 3.1` • `Crit: 10%` • Tích `4` đòn đóng băng `1.2s` | `Lv.5` Chỉ cần `3` đòn để đóng băng • `Lv.10` Quái đóng băng vỡ giáp `-30%` • `Lv.15` Phát nổ mảnh băng gây sát thương lan |

#### Nhóm Phẩm Chất Huyền Thoại (Mở từ Chương 4–5 & Tháp Tầng 50)
| # | Vũ Khí & Hệ | Tiến Hóa Hình Dạng `1★` → `2★` → `3★` | Thông Số Base (`1★ Lv.1`) | Nội Tại Mở Khóa (`Lv.5 / Lv.10 / Lv.15`) |
|---|---|---|---|---|
| 13 | **Router Wi-Fi** *(Tiện Ích Buff)* | `1★` Cục Phát 1 Râu → `2★` Router 4 Râu Nháy Đèn → `3★` **Trạm Phát 6G Đứt Cáp** (tia sóng cầu vồng) | `ATK: 15` • `SPD: 1.00/s` • `RNG: 3.5` • `Crit: 10%` • Buff `+15%` SPD cho trụ kết nối | `Lv.5` Gây hiệu ứng "Ping 999ms" khiến quái giật lùi ngẫu nhiên • `Lv.10` Giảm hồi chiêu bắn trụ/nhắc nhẹ `20%` • `Lv.15` Kết nối chéo sang trụ của đồng đội! |
| 14 | **Bếp Từ Xuyên Tâm** *(Gia Dụng AOE)* | `1★` Bếp Cồn Mini → `2★` Bếp Đơn Mặt Kính → `3★` **Bếp Hồng Ngoại Laser** (tia nhiệt đỏ xuyên hàng) | `ATK: 46` • `SPD: 0.85/s` • `RNG: 4.0` • `Crit: 15%` • Tia nhiệt xuyên dọc toàn đường | `Lv.5` Tia giữ càng lâu nóng càng đau (tới `200%`) • `Lv.10` Phá khiên Bát Đĩa • `Lv.15` Bắn chéo xuyên qua cả 2 khúc đường chữ S |
| 15 | **Lò Vi Sóng Sấm Sét** *(Gia Dụng AOE)* | `1★` Lò Cũ Cửa Kính → `2★` Lò Xoay Đĩa Phát Tia → `3★` **Lò Hạt Nhân Bỏ Quên Muỗng Inox** | `ATK: 42` • `SPD: 0.90/s` • `RNG: 3.6` • `Crit: 18%` • Sét giật nảy `3` quái | `Lv.5` Nảy `5` mục tiêu • `Lv.10` Cứ 6s phóng hồ quang tê liệt `0.5s` • `Lv.15` Sát thương sét bỏ qua `40%` giáp |
| 16 | **Sổ Nợ / Sổ Hộ Khẩu** *(Phụ Huynh Crit)* | `1★` Cuốn Sổ Tay Nhàu → `2★` Sổ Đỏ Cài Bút → `3★` **Sổ Hộ Khẩu Quyền Lực** (đóng dấu đỏ rực + hào quang) | `ATK: 52` • `SPD: 0.78/s` • `RNG: 3.8` • `Crit: 28%` • Đóng dấu "Ghi Nợ" lên Boss (`+18%` DMG nhận) | `Lv.5` Dấu Ghi Nợ tăng lên `+28%` • `Lv.10` Hạ Boss thưởng thêm `+1` Vé Túi Mù (tối đa 2/trận) • `Lv.15` Đòn chí mạng gây Sát Thương Chuẩn theo `%` HP tối đa |

#### Nhóm Mở Rộng — Hội Đồ Chơi & Hội Phòng Tắm (Mở từ Chương 4–7 & Tháp Tầng 35–80)
| # | Vũ Khí, Phẩm Chất & Hệ | Tiến Hóa Hình Dạng `1★` → `2★` → `3★` | Thông Số Base (`1★ Lv.1`) | Nội Tại Mở Khóa (`Lv.5 / Lv.10 / Lv.15`) |
|---|---|---|---|---|
| 17 | **Xe Điều Khiển** *(Hiếm • Đồ Chơi)* | `1★` Xe Nhựa Sứt Bánh → `2★` Xe Đua Có Cánh Gió → `3★` **Xe Tăng Đồ Chơi Bắn Pháo Bông** | `ATK: 30` • `SPD: 0.40/s` (thả xe) • `RNG: cả đường` • `Crit: 10%` • Thả xe chạy **ngược chiều** đường đâm quái rồi nổ | `Lv.5` Thả 2 xe/lượt • `Lv.10` Xe nổ gây choáng `0.4s` • `Lv.15` Xe `3★` bắn pháo bông trên đường đi |
| 18 | **Gấu Bông** *(Sử Thi • Đồ Chơi)* | `1★` Gấu Bông Sờn Tai → `2★` Gấu Đeo Nơ To → `3★` **Gấu Khổng Lồ Mắt Nút Áo Phát Sáng** | `ATK: 12` • `SPD: 0.30/s` • `RNG: 2.8` • `Crit: 0%` • Thả **vật cản** lên đường, quái phải đánh vỡ mới đi tiếp (khiêu khích) | `Lv.5` Vật cản `+40%` máu • `Lv.10` Bị đánh phản `30%` sát thương • `Lv.15` Gấu vỡ tung bông làm chậm `50%` |
| 19 | **Robot Lego** *(Sử Thi • Đồ Chơi)* | `1★` Robot 4 Khối → `2★` Robot Có Súng Nước → `3★` **Mecha Lego Lắp Ghép Hoàn Chỉnh** | `ATK: 24` • `SPD: 0.85/s` • `RNG: 3.0` • `Crit: 8%` • Cứ 5 phát rơi 1 **mini-trụ Lego** tạm thời lên ô trống (8s) | `Lv.5` Mini-trụ tồn tại 12s • `Lv.10` Mini-trụ kế thừa `50%` chỉ số • `Lv.15` Tối đa 2 mini-trụ cùng lúc |
| 20 | **Con Quay** *(Hiếm • Đồ Chơi)* | `1★` Con Quay Gỗ → `2★` Con Quay Kim Loại Phát Tia → `3★` **Con Quay Chiến Thần Lửa** | `ATK: 28` • `SPD: 0.60/s` • `RNG: lăn dọc đường` • `Crit: 12%` • Lăn **xuyên** dọc đường, trúng mọi quái trên đường lăn | `Lv.5` Lăn xa `+30%` • `Lv.10` Mỗi quái xuyên qua `+8%` sát thương • `Lv.15` `3★` để lại vệt lửa (gắn Cháy) |
| 21 | **Xà Phòng Trơn** *(Thường • Phòng Tắm)* | `1★` Cục Xà Phòng Mòn → `2★` Xà Phòng Thơm Sủi Bọt → `3★` **Bồn Bọt Xà Phòng Cầu Vồng** | `ATK: 10` • `SPD: 0.50/s` • `RNG: 3.0` • `Crit: 5%` • Đặt **bẫy trơn**: quái giẫm trượt ngã choáng `0.7s` (gắn Dính) | `Lv.5` Bẫy tồn tại 3 lượt giẫm • `Lv.10` Quái ngã trượt lùi `0.2` ô • `Lv.15` Bong bóng nổ gây Ướt diện rộng |
| 22 | **Vòi Sen** *(Hiếm • Phòng Tắm)* | `1★` Vòi Sen Rỉ Nước → `2★` Vòi Sen Tăng Áp → `3★` **Vòi Rồng Cứu Hỏa Gian Tắm** | `ATK: 14/tick` • `SPD: tia liên tục` • `RNG: 3.2` • `Crit: 5%` • Tia nước đẩy nhẹ + gắn **Ướt** | `Lv.5` Đẩy lùi mạnh hơn `+50%` • `Lv.10` Dập tắt aura Boss trong 2s • `Lv.15` Tia tách làm 2 nhánh |
| 23 | **Bàn Chải Điện** *(Sử Thi • Phòng Tắm)* | `1★` Bàn Chải Đánh Răng → `2★` Bàn Chải Điện Rung → `3★` **Máy Khoan Bàn Chải Siêu Âm** | `ATK: 9 x5 đòn` • `SPD: 1.40/s` • `RNG: 2.4` • `Crit: 10%` • Đánh liên hoàn **mài giáp** (`-3%` giáp/đòn, cộng dồn 10) | `Lv.5` Mài `-4%`/đòn • `Lv.10` Đòn thứ 5 gắn Điện • `Lv.15` Giáp về 0 thì quái nhận `+35%` sát thương |
| 24 | **Cuộn Giấy Vệ Sinh** *(Huyền Thoại • Phòng Tắm)* | `1★` Cuộn Giấy Lẻ → `2★` Lốc 4 Cuộn → `3★` **Kim Tự Tháp Giấy Hoàng Gia** | `ATK: 20` • `SPD: 0.55/s` • `RNG: 3.6` • `Crit: 8%` • Quăng dải giấy **trói** quái đầu đàn `1.0s` | `Lv.5` Trói 2 quái • `Lv.10` Quái bị trói nhận `+25%` sát thương • `Lv.15` `3★` quấn cả đoạn đường thành "đường hầm giấy" làm chậm `40%` |

---

### 2.3. Bảng 10 Trụ Huyền Thoại `4★` (Ghép Đột Biến — Kể cả ghép từ đồ Đồng Đội gửi sang!)

Ghép **2 trụ `3★` khác loại** theo công thức dưới đây tạo ra **Trụ `4★` Đột Biến** (nếu ghép từ trụ đang nằm trong **Ô Tiếp Viện** do đồng đội bắn sang, Trụ `4★` giữ thêm `+8%` gắn kết vĩnh viễn và kích hoạt `20s` Hưng Phấn `+20%`):

| # | Trụ Huyền Thoại `4★` | Công Thức Ghép (`3★ + 3★`) | Hình Dạng Riêng `4★` | Kỹ Năng Tối Thượng |
|---|---|---|---|---|
| 1 | **Bão Vịt Chít Chít** | `Gà Hét 3★` + `Quạt Công Nghiệp 3★` | Lốc xoáy xanh-vàng có chú vịt đội vương miện lướt ván trên đỉnh | Liên tục phóng sét + sóng âm choáng dây chuyền 4 mục tiêu & thổi lùi |
| 2 | **Lỗ Đen Thịt Kho** | `Hố Đen 3★` + `Nồi Cơm 3★` | Cổng không gian tím xoáy trộn thịt kho & cơm cháy phát nổ | Hút gom cả khúc đường giữa về 1 điểm rồi kích nổ bom `650%` ATK AOE |
| 3 | **Combo Phụ Huynh Tối Thượng** | `Dép Tổ Ong 3★` + `Chổi Bốc Hỏa 3★` | Cây chổi vàng rực gắn đôi dép tổ ong xoay như cánh quạt lửa | Phóng bão Dép & Chổi xuyên toàn bản đồ, Crit DMG `320%` |
| 4 | **Đêm Nhạc Trà Sữa** | `Trà Sữa XXL 3★` + `Loa Kẹo Kéo 3★` | Sân khấu đèn LED khổng lồ đặt ly trà sữa nhảy disco | Làm chậm `75%` diện rộng, ép quái đứng nhảy `1.5s` & buff `+35%` SPD cho cả 2 bàn |
| 5 | **Đóng Băng Ping 999ms** | `Máy Lạnh 3★` + `Router 6G 3★` | Đám mây tuyết gắn cột sóng Wi-Fi đỏ rực tia băng | Đóng băng toàn bộ quái trong tầm + dịch chuyển ngược quái đầu đàn về Cổng |
| 6 | **Lò Phản Ứng Gian Bếp** | `Bếp Từ Laser 3★` + `Lò Vi Sóng 3★` | Lò phản ứng hợp nhất phát tia plasma & hồ quang | Bắn chùm tia xuyên chữ S kết hợp sét nảy `6` mục tiêu, đốt cháy giáp Boss |
| 7 | **Đoàn Tàu Đồ Chơi Vô Cực** | `Xe Tăng Đồ Chơi 3★` + `Mecha Lego 3★` | Đoàn tàu lego 5 toa có ống khói pháo bông | Liên tục thả đoàn tàu chạy ngược toàn bộ đường đi, mỗi toa đâm nổ `220%` ATK |
| 8 | **Bồn Tắm Sấm Sét** | `Vòi Rồng 3★` + `Lò Hạt Nhân 3★` | Bồn tắm sứ có mây điện tích tụ phía trên | Phun mưa gắn Ướt toàn sân rồi giáng sét — kích hoạt *Giật Điện Lan* trên mọi quái |
| 9 | **Gấu Bông Bất Tử** | `Gấu Khổng Lồ 3★` + `Siêu Chảo 3★` | Gấu khổng lồ đội chảo làm mũ, cầm chảo làm khiên | Vật cản không thể phá trong `4s`, phản `100%` sát thương nhận vào |
| 10 | **Lốc Giấy Hoàng Gia** | `Kim Tự Tháp Giấy 3★` + `Quạt Công Nghiệp 3★` | Cơn lốc giấy trắng xoáy quanh cuộn giấy vàng | Cuốn trói cả đàn quái trong vùng `2s`, quái bị trói nhận `+40%` sát thương |

> [!NOTE]
> Một trụ `3★` có thể nằm trong nhiều công thức (VD: Quạt Công Nghiệp vào được cả *Bão Vịt* lẫn *Lốc Giấy*). Người chơi phải chọn hướng ghép — tạo quyết định chiến thuật thay vì công thức cố định.

---

## 3. Hệ Thống Thông Số, Công Thức Cân Bằng & Cách Xem Chi Tiết

### 3.1. Bộ 9 Thông Số Chính Thức của Mỗi Vũ Khí
1. **`ATK` (Sát thương cơ bản):** Sát thương mỗi phát bắn ở `1★ Lv.1`.
2. **`SPD` (Tốc độ đánh / giây):** Số đòn mỗi giây (tăng bởi cấp sao, Loa, Router, Nhắc Nhẹ).
3. **`RNG` (Tầm bắn theo đơn vị ô):** Độ phủ trên đường chữ S (`2.2` cận chiến rộng → `4.0` toàn bản đồ).
4. **`CRIT%` & `CRIT DMG`:** Tỉ lệ chí mạng (`5%–28%`) và hệ số nhân chí mạng (`180%–320%`).
5. **`AOE / Targets`:** Đơn mục tiêu, hình nón, nảy dây chuyền, hoặc bán kính nổ.
6. **`CC` (Khống chế):** Choáng (`s`), Làm chậm (`%`), Đẩy lùi (`ô`), Đóng băng, Đi ngược.
7. **`Target Priority`:** Gần Nồi nhất *(mặc định)* / Máu cao nhất *(Boss)* / Nhanh nhất — người chơi chuyển nhanh được trong popup thông số.
8. **`Passives`:** Nội tại mở tại `Lv.5`, `Lv.10`, `Lv.15`.
9. **`Ô Tiếp Viện & Hưng Phấn Đồng Đội`:** Mỗi bàn có tối đa **2 Ô Tiếp Viện** (giữ tối đa 2 trụ nhận từ đồng đội, hồi chiêu gửi **25 giây** để chống bắn qua lại ping-pong). Trụ bắn sang giữ nguyên cấp Meta & Phụ Kiện người gửi, nhận **`+20%` Hưng Phấn trong 20 giây đầu** để cứu nguy gấp, kèm **`+8%` gắn kết** vĩnh viễn.

### 3.2. Công Thức Tính Sát Thương & Tăng Tiến Sao (Chống Nổ Số Học)
- **Hệ số Sao (Khuyến khích mạnh việc ghép sao):**
  - `1★`: `1.0x` ATK · `1.00x` SPD
  - `2★`: `2.3x` ATK · `1.12x` SPD *(mạnh hơn 2 trụ 1★ đứng riêng ~29%!)*
  - `3★`: `5.4x` ATK · `1.28x` SPD + tiến hóa hình dạng/kỹ năng mới
  - `4★`: `14.0x` ATK · `1.45x` SPD + kỹ năng tối thượng
- **Công thức Sát Thương Phẳng (Cộng Gộp Meta thay vì Nhân Chồng 7 Lớp):**
  $$\text{FinalDmg} = \text{BaseATK} \times \text{StarMult} \times (1 + \text{MetaLvBonus} + \text{MasteryBonus} + \text{GearBonus}) \times \text{InMatchBuffs}$$
  - *Nhóm Meta cộng tuyến tính (giảm dần ở cấp cao):* `MetaLvBonus = 0.06 × (Lv - 1)` (tối đa `+84%` ở Lv.15), `MasteryBonus` (tối đa `+35%`), `GearBonus` (tối đa `+80%`). Tổng trần sức mạnh cày cuốc khoảng **3.0x** người mới — đủ gánh rõ rệt mà Boss vẫn cân bằng được.
  - *Nhóm Buff trong trận (`InMatchBuffs`):* thẻ Vote, phản ứng nguyên tố, Nhắc Nhẹ (`+15%` SPD), và Hưng Phấn Ô Tiếp Viện (`+20%` trong 20s / `+8%` vĩnh viễn).

### 3.3. Quy Tắc Hiển Thị UI Chuẩn (Giàu Thông Số Nhưng Không Rối Mắt)
- **Trong trận đấu:** Ô trụ **chỉ hiện** hình Sprite tiến hóa theo sao + huy hiệu Sao (`1★..4★`) + dấu `+20%` (nếu nhận từ đồng đội). Tuyệt đối không in chữ thông số lên mặt bàn cờ.
- **Chạm Giữ (Long-Press 350ms) hoặc bấm `?` trên ô đang chọn:** Bật **Card Thông Số Nhỏ Gọn** hiện đầy đủ 9 chỉ số thực chiến hiện tại (`DPS thực`, `SPD`, `CRIT`, `Tầm`, `Loại CC`), công thức `4★` liên quan, và nút đổi `Target Priority`.
- **Trong `Kho Trụ`:** Mỗi vũ khí có thanh chuyển nhanh **`Xem 1★ | 2★ | 3★`** để người chơi ngắm trực tiếp 3 hình dạng tiến hóa cùng bảng thông số so sánh.

### 3.4. Hệ Thống Dẫn Dắt Người Chơi Mới (FTUE & Mở Khóa Từng Bước)
Để người chơi lần đầu mở game hiểu luật ngay trong **60 giây đầu mà không phải đọc hướng dẫn dài**, áp dụng phương án **Action-First Tutorial + Mở Khóa Dần Giao Diện** (thay vì bật các trang chữ giới thiệu tĩnh dễ bị bấm bỏ qua):

#### Lớp 1 — Trận Mở Màn Tương Tác 60 Giây (Chạy thẳng ngay lần đầu vào game)
Dùng kịch bản seed cố định (deterministic), vùng nền tối **Spotlight** chỉ sáng đúng nút/ô cần bấm + con trỏ tay nhấp nháy + nhãn tối đa **8 chữ/bước**:
1. **Bước 1 (0–12s — Triệu Hồi):** Màn hình chỉ hiện duy nhất nút **`TRIỆU HỒI`**. Người chơi chạm 2 lần → ra chắc chắn `2 × Vịt Cao Su 1★`.
2. **Bước 2 (12–25s — Kéo Ghép Sao):** Con trỏ vẽ đường kéo `Vịt 1★` đè lên `Vịt 1★` → tiến hóa thành **`2★ Vịt Mũ Bảo Hiểm`**, làm choáng gọn đợt Gián Hiphop đầu tiên.
3. **Bước 3 (25–45s — Tiếp Viện Đồng Đội & Ghép `4★`):** Bot đồng đội (lúc này giới thiệu như người bạn cùng nhà) bắn sang **Ô Tiếp Viện** một `Quạt Công Nghiệp 3★` kèm tặng sẵn `Gà Hét 3★`. Con trỏ chỉ dẫn kéo ghép 2 trụ `3★` → bùng nổ **`4★ Bão Vịt Chít Chít`** dọn sạch Boss mini Mèo Mướp 12 Cân.
4. **Bước 4 (45–60s — Quà Tân Thủ):** Nổ pháo hoa mừng thắng trận, tặng 1 lần **Xé Túi Mù** miễn phí (ra chắc chắn Skin *Vịt Mũ Đỏ*) rồi mới đưa về **Sảnh chính gọn gàng** *(có nút `Bỏ qua` ở góc phải cho người chơi kỳ cựu)*.

#### Lớp 2 — Mở Khóa Giao Diện Từng Bước (Progressive UI Disclosure)
Khi mới xong 60s đầu, **ẩn toàn bộ nút/tab chưa cần thiết** để Sảnh và Trong Trận siêu thoáng, rồi mở dần đúng lúc người chơi cần:

| Mốc Tiến Trình | Giao Diện & Tính Năng Được Mở Khóa + Chú Thích 1 Dòng |
|---|---|
| **Lần đầu vào Sảnh** | Chỉ hiện **1 nút `CHƠI ẢI 1-1`** (nhấp nháy nhẹ) + **Banner "Lộ Trình Tân Thủ"** 7 bước. Ẩn BXH, Tháp, Đồ RNG. |
| **Trong Ải 1-1** | Mở **Triệu Hồi + Ghép Sao + Dọn Ô Bừa Bộn**. Hiện mũi tên chỉ `Dọn 1 ô bừa (50g)` khi bàn chạm `8/9` ô. |
| **Trong Ải 1-2** | Mở nút **`Đại Bác Chung`** & **`Gửi Vàng`** với tooltip 5 chữ: *"Cùng góp đạn bắn Boss!"*. |
| **Ải 1-3 (Boss Ch.1)** | Mở nút **`Bắn Trụ Tiếp Viện`** & **`Nhắc Nhẹ!`**, kèm cảnh báo Boss 3 giây trước chiêu (*"Cần Vịt choáng!"*). |
| **Thắng Chương 1** | Mở **`Kho Trụ`** (hướng dẫn nâng `Vịt Lv.2`), **`Rương AFK`**, **`Phòng Bạn Bè (Mã 4 ký tự)`** & **`Ghép Nhanh`**. |
| **Thắng Chương 2** | Mở **`Tháp Chung Cư Vô Tri (8h/ngày)`**, **`Bộ Bài 6 Ô`**, **`Phụ Kiện RNG`** & **`BXH Công Khai`**. |

#### Lớp 3 — Gợi Ý Thông Minh Theo Ngữ Cảnh (Smart Hints — Tự tắt khi thành thạo)
- **Gợi Ý Ghép Khi Kẹt Bàn:** Nếu người chơi giữ `8/9` ô trở lên quá `4 giây` mà không thao tác, cặp trụ có thể ghép tự động **phát xung viền xanh lá nhẹ** trong 2s.
- **Dây Nối Công Thức `4★`:** Khi trên bàn cùng lúc có 2 trụ `3★` hợp công thức (VD: `Gà Hét 3★` & `Quạt 3★`), vẽ **dây tia tím đứt nét** nối nhẹ giữa 2 ô để người chơi tự nhận ra công thức ẩn.
- **Báo Khắc Chế Boss (3 chữ):** Trước khi Boss tung chiêu đặc biệt `3s`, hiện nhãn ngắn ngay trên đầu Boss (VD: *"Cần Vịt choáng!"*, *"Cần Quạt sấy!"*).
- **Lộ Trình Tân Thủ (7 Bước trên Sảnh):** Thẻ nhỏ góc trên Sảnh luôn chỉ **đúng 1 việc tiếp theo nên làm** (VD: `1/7 Thắng Ải 1-1 → +200 Xu`, `2/7 Nâng Vịt lên Lv.2`, `3/7 Thử 1 trận Co-op Phòng Bạn Bè...`), hoàn thành đủ 7 bước thưởng **1 Trụ Hiếm Trà Sữa** và tự ẩn vĩnh viễn.

---

## 4. Quái Vật, 8 Bối Cảnh, 6 Kiểu Bản Đồ & Vòng Lặp Cày 8 Tiếng/Ngày

### 4.1. 8 Chương / 8 Bối Cảnh (mỗi chương 3 ải, đổi hẳn nền, bản đồ, quái và hiểm họa môi trường)
| Chương | Bối Cảnh & Bảng Màu Chủ Đạo | Kiểu Bản Đồ | Hiểm Họa Môi Trường | Quái Đặc Trưng | Boss & Cơ Chế Bắt Buộc Phối Hợp |
|---|---|---|---|---|---|
| **Ch.1** | **Phòng Bếp** — gạch kem, gỗ nâu ấm | Map 1: Chữ S | Không (chương làm quen) | Gián Hiphop (nhanh), Chuột Ba Lỗ (lẻn), Gián Bay (né cận chiến) | **Mèo Mướp 12 Cân:** Lăn ra ăn vạ gọi mèo con → cần Vịt/Gà Hét choáng ngắt chiêu |
| **Ch.2** | **Phòng Khách Đêm Flash Sale** — sàn gỗ, đèn TV xanh tím | Map 2: Zíc-zắc W | Hộp carton rơi khóa ô bàn cờ | Đơn Hàng 1K (tách làm 2 khi chết), Shipper Xe Tải (giáp cao) | **Trùm Shipper 47 Đơn:** Ném carton khóa 2 ô 8s → Máy Hút Bụi hút hoặc đồng đội bắn trụ cứu |
| **Ch.3** | **Sân Thượng Mùa Nồm** — xi măng xám, cây xanh, trời mây | Map 3: Ngã Ba Chia Đôi | Mưa Nồm làm **Ướt** ô (khóa đặt trụ tới khi Quạt sấy) & gắn Ướt lên quái | Mây Nồm, Cháu Đòi Điện Thoại | **Bà Cô Hỏi "Lương Nhiêu?":** Bóng thoại che màn hình + khóa tốc đánh → Chảo/Loa phá chiêu |
| **Ch.4** | **Phòng Tắm** — gạch men xanh ngọc, bọt trắng | Map 4: Xoắn Ốc Vào Tâm (Nồi ở giữa) | Sàn trơn: quái lâu lâu **tăng tốc trượt** | Vịt Cao Su Đột Biến, Bọt Xà Phòng Nhân Bản, Tóc Rụng Tắc Cống (giáp) | **Cống Thoát Nước Tắc:** Hút ngược trụ gần cống (vô hiệu 5s) → cần Bàn Chải Điện/Vòi Sen thông cống |
| **Ch.5** | **Phòng Ngủ Lúc 0h** — tím đêm, đèn ngủ vàng | Map 1 biến thể: Chữ S Ngược | Đèn tắt luân phiên làm tối 1 nửa map (trụ giảm tầm) | Bát Đĩa Giáp Sắt, Ly Trà Sữa Béo (hồi máu đồng bọn) | **Cây Cân Điện Tử +3.0 KG:** Aura "Tụt Mood" làm trụ ngủ gật → phải bấm Nhắc Nhẹ / Đại Bác |
| **Ch.6** | **Chợ Tết** — đỏ, vàng, câu đối, đèn lồng | Map 5: 2 Cổng Spawn | Pháo hoa rơi ngẫu nhiên (nổ cả quái lẫn **vô hiệu** trụ 2s) | Mâm Ngũ Quả Lăn, Lì Xì Bay (rơi vàng khi chết), Họ Hàng Đi Chúc Tết | **Ông Đồ Cho Chữ "Nợ":** Viết bùa dán khóa trụ → đồng đội phải bắn Sổ Nợ/Cuộn Giấy gỡ bùa |
| **Ch.7** | **Hẻm Nhà Mùa Mưa Ngập** — xanh rêu, nước đục, đèn đường cam | Map 6: Đường Biến Đổi | Nước dâng **đổi lối đi** giữa trận, khúc ngập làm chậm quái nhưng gắn Ướt | Chuột Bơi, Dép Trôi Sông, Xe Máy Chết Máy (giáp, đứng khựng) | **Xe Rác Trôi Dạt:** Thả rác chắn đường liên tục → cần Máy Hút Bụi + Con Quay xuyên dọn đường |
| **Ch.8** | **Vũ Trụ Vô Tri** — tím than, sao, hành tinh hoạt hình | Map 4 + 5: Xoắn ốc 2 cổng | Trọng lực đảo chiều: định kỳ quái **đi ngược chiều** | Cóc Tía Cầm Chảo (tự thiết kế), Capybara Quýt (kháng đẩy lùi) | **Siêu Capybara Thờ Ơ & Gián Vàng:** Miễn nhiễm hoảng loạn, máu siêu trâu, đổi tốc theo nhịp wave |

### 4.2. 6 Kiểu Bản Đồ (đều vừa khít màn dọc + 2 bàn 5×3)
| Map | Hình dạng đường | Điểm thú vị về chiến thuật |
|---|---|---|
| **Map 1 — Chữ S** | Ôm 3 mặt bàn đồng đội → trục giữa → ôm bàn của bạn | Chuẩn, dễ hiểu, mọi trụ đều có việc làm |
| **Map 2 — Zíc-zắc W** | Đường xuyên qua **giữa 2 bàn 2 lần** | Trụ hàng giữa của cả 2 người bắn được nhau → thưởng việc phối hợp |
| **Map 3 — Ngã Ba Chia Đôi** | Quái tách 2 nhánh, mỗi nhánh ôm 1 bàn, hợp lại ở trục giữa trước khi vào Nồi | Mỗi người tự giữ nhánh của mình; lọt nhánh nào là lộ rõ ai yếu → đồng đội gửi trụ cứu |
| **Map 4 — Xoắn Ốc Vào Tâm** | Đường cuộn tròn vào Nồi đặt **giữa màn hình**, 2 bàn trên/dưới | Trụ tầm ngắn đặt sát tâm cực mạnh; quái lọt vòng ngoài vẫn còn cơ hội chặn |
| **Map 5 — 2 Cổng Spawn** | Quái ra từ trên-trái & dưới-phải, hội tụ ở Đại Bác giữa | Đại Bác Chung trở thành điểm then chốt; phải chia trụ cho 2 hướng |
| **Map 6 — Đường Biến Đổi** | Giữa trận cửa/cống/nước đổi lối, mở thêm đoạn đường mới | Không có đội hình "đặt 1 lần dùng mãi" — phải dời trụ (kéo-thả) theo tình huống |

*Kỹ thuật:* mỗi bản đồ là 1 file dữ liệu (`maps.json`: danh sách điểm đường đi, vị trí cổng/Nồi/Đại Bác, vị trí 2 bàn cờ, các sự kiện đổi lối theo wave) — thêm map mới không cần sửa code engine.

### 4.3. Hệ Thống Thẻ Nâng Cấp Giữa Trận (Roguelike Mini — 25+ Thẻ)
Sau mỗi 5 wave trong Chiến Dịch & Endless, 2 người cùng vote **1 trong 3 Thẻ** trong 8 giây (VD: *Giảm 20% giá Triệu hồi*, *Trụ bắn sang đồng đội lên +35%*, *Mỗi wave nhận 1 Vé Túi Mù*, *Đòn Chí mạng làm chậm 20%*, *Tăng 40% sát thương Đại Bác Chung*) → mỗi trận đánh lại một ải đều ra build mới.

### 4.4. Vòng Lặp Cày 8 Tiếng/Ngày & Tách Nguồn Thưởng (Auto Solo vs Co-op Chủ Động)
1. **Tháp Chung Cư Vô Tri (Tầng 1 → 999+ — Cày Nguyên Liệu Cơ Bản):** Mỗi tầng 5–8 wave (~2 phút). Bật **Tự Lặp Tầng (Auto-Repeat)** + **Auto-Merge `1★→2★`** + **Tiết Kiệm Pin 30fps** để treo cày nguyên liệu liên tục khi làm việc/xem phim.
   - **Tách nguồn thưởng để giữ động lực Co-op:** Treo Tháp Solo & Rương AFK chỉ rơi **Xu Gia Dụng, Mảnh Trụ Thường & Bụi Đập Đồ** (đủ để cày chuẩn bị sức mạnh). Còn **Phụ Kiện Hiếm/Cầu Vồng, Mảnh Công Thức `4★` và Vé Túi Mù Đặc Biệt** chỉ rơi khi **đánh Co-op chủ động** (Chiến Dịch Co-op, Endless Co-op, Boss lần đầu) — tránh cảnh người chơi chỉ cắm auto một mình.
   - **Giới hạn phần thưởng theo ngày (chống vỡ kinh tế):** Leo tầng **mới** luôn nhận 100% thưởng. Cày lại tầng cũ (Auto-Repeat) nhận 100% thưởng cho tới mốc trần ngày (VD: `20.000 Xu`, `600 Bụi`), sau đó giảm còn `25%` (không về 0 để người cày lâu vẫn có động lực). Trần reset `00:00` giờ VN, tính và kiểm tra **phía server**.
2. **Phụ Kiện Vô Tri có dòng RNG & Đập Cường Hóa (`+1 → +15`):**
   - 5 phẩm chất (*Trắng → Xanh → Tím → Vàng → Cầu Vồng Vô Tri*), mỗi món có 2–4 dòng ngẫu nhiên (`+Tỉ lệ ném đôi`, `+Xuyên giáp`, `+Thời gian choáng`, `+Vàng/quái`, `+Tỉ lệ 2★ khi quay`).
   - Đồ không dùng từ Co-op tách thành **Bụi Gia Dụng**, kết hợp với Bụi farm từ Tháp Auto-Repeat để đập cường hóa (có thanh **Bảo Hiểm Xịt 5/5** chắc chắn lên cấp ở lần thứ 6).
3. **Thành Thạo Trụ (`Mastery Lv.1–100`) & Chuyển Sinh "Mở Chi Nhánh":**
   - Dùng trụ càng nhiều, trụ tự tăng Mastery (+chỉ số vĩnh viễn cộng vào nhóm Meta tuyến tính).
   - Đạt mốc Tháp cao (Tầng 50, 120, 250...) mở **Chi Nhánh Mới** để mở khóa **Ô gắn Phụ Kiện thứ 2 và thứ 3** cho từng vũ khí.
4. **Xé Túi Mù (60+ Skin & Decor) + Nuôi Mèo AFK:**
   - Vé Túi Mù cày miễn phí từ **Co-op Boss / Nhiệm vụ cặp đôi** và phần thưởng mốc tầng mới (Phòng AFK `12h–18h` UTC server-side tích Xu & Mảnh; vuốt Mèo tăng tốc nấu và có thưởng điểm danh cặp đôi `+25%`).
   - Sưu tầm Skin trùng tự nâng sao Bộ Sưu Tập; Decor phòng bếp (*Lịch Lốc Đỏ, Tranh Mèo Quạu, Sofa Ngủ Quên*) cộng buff thật vào trận.
5. **Tương Tác Co-op Gánh & Trêu Đồng Đội:**
   - Bắn Trụ vào **2 Ô Tiếp Viện** (hồi chiêu 25s, `+20%` Hưng Phấn 20s + `+8%` gắn kết), Gửi Vàng, Góp Đại Bác Chung, Nhắc Nhẹ (`+15%` SPD + rung nhẹ màn hình đối phương), **Chiêu Cuối Chung** (2 người bấm đồng bộ trong 2s → *Siêu Chảo Chống Dính* quét toàn đường), và **Danh Hiệu Khịa Cuối Trận** (*Nóc Nhà Gánh Còng Lưng*, *Đại Gia Nuôi Team*, *Chúa Tể Nhân Phẩm Đen*).

---

## 5. Kiến Trúc Kỹ Thuật, Asset & Cloudflare Stack

### 5.1. So Sánh & Chốt Phương Án Kỹ Thuật
- **PA1 — Full Cloudflare Stack Free (`Cloudflare Pages + Workers + Durable Objects WebSocket Hibernation + D1 SQLite`) + React + PixiJS *(CHỌN)***:
  - Chạy trọn bộ Web, Co-op Realtime và Database trên **1 tài khoản Cloudflare Free (`$0/tháng`, băng thông Pages Unlimited)**, không mất phí treo máy 24/7.
  - Phòng Co-op (`MatchRoomDO`) bật **WebSocket Hibernation + Deterministic `matchSeed`**: hai máy chạy mô phỏng xác định `60fps` trên cùng seed, DO chỉ tiếp nhận & phát lại sự kiện thao tác (`Triệu hồi`, `Ghép sao`, `Dọn ô`, `Bắn trụ`, `Gửi vàng`, `Đại bác`, `Nhắc nhẹ`) rồi tự ngủ giữ kết nối giữa các lượt bấm → Android và iOS không bao giờ lệch trạng thái mà vẫn cực nhẹ quota Free Tier.
- **PA2 — Node.js + Socket.IO (Server 20Hz) + PostgreSQL Cloud:**
  - Mô phỏng tập trung trên RAM server quen thuộc nhưng bắt buộc thuê container chạy liên tục (`$3–$5/tháng`, Render Free bị sleep làm đứt trận) → **để làm phương án dự phòng nếu sau này rời Cloudflare**.
- **PA3 — P2P WebRTC / Host trên 1 điện thoại:**
  - Nếu điện thoại làm Host bị khóa màn hình iOS Safari hoặc có cuộc gọi đến, trận đấu đứng ngay lập tức; khó chạy BXH & chống cheat công khai → **loại**.

### 5.2. Sơ Đồ Kiến Trúc Hệ Thống

```mermaid
flowchart LR
  subgraph Clients["Client PWA (Android Chrome / iOS Safari / iPad)"]
    UI["React UI + IndexedDB Local-First"]
    Canvas["PixiJS WebGL Renderer (60fps, Deterministic matchSeed)"]
    Audio["Web Audio API SFX (iOS Unlock)"]
  end

  subgraph Edge["Cloudflare Workers (REST + Edge Cache)"]
    API["Worker API (Auth 2 Lop, HMAC State Signer, Gacha, Sync)"]
    Cache["Cache API (Top-50 BXH TTL 5 phut)"]
    MM["MatchmakerDO (Ghep nhanh + Ma phong K84P)"]
    Room["MatchRoomDO (WebSocket Hibernation + Action Relay)"]
  end

  subgraph Data["Shared Data & Cloudflare D1"]
    JSON["shared/data/*.json (24 Weapons, 8 Chapters, 6 Maps, Enemies)"]
    D1["Cloudflare D1 SQLite (players, relationships, leaderboards)"]
  end

  UI -->|"Load 1 lan / Sync Checkpoint"| API
  UI -->|"Xem BXH (99% Hit Cache)"| Cache
  Cache --> D1
  Canvas <-->|"WebSocket Actions (0 D1 I/O)"| Room
  UI --> MM
  MM --> Room
  Room --> JSON
  Canvas --> JSON
  API --> D1
  Room -->|"Checkpoint End Co-op"| D1
```

### 5.3. Cấu Trúc Thư Mục Monorepo
```text
coop-house-defense/
├── wrangler.jsonc            # Cấu hình Cloudflare Workers, Durable Objects & D1 bindings
├── shared/                   # Dùng chung tuyệt đối cho Worker & Client (0 lệch logic)
│   ├── data/
│   │   ├── weapons.json      # 24 vũ khí, 72 hình tiến hóa, base stats, passives, nguyên tố, 10 công thức 4★
│   │   ├── chapters.json     # 8 chương (24 ải), bối cảnh, hiểm họa, wave & boss scripts
│   │   ├── maps.json         # 6 kiểu bản đồ: điểm đường đi, cổng, Nồi, Đại Bác, vị trí 2 bàn 5×3, sự kiện đổi lối
│   │   ├── enemies.json      # Quái & trait (bay, giáp, phân thân, kháng đẩy lùi)
│   │   └── cards.json        # 25+ thẻ vote giữa trận & 60+ skin/decor
│   ├── engine/               # Deterministic simulation (PRNG seed, pathing, combat, damage formula, merge)
│   └── protocol.ts           # Kiểu dữ liệu WebSocket & REST DTO
├── worker/                   # Cloudflare Workers + Durable Objects + D1 Migrations
│   ├── migrations/
│   │   └── 0001_init.sql     # Tạo 3 bảng D1 phẳng (players, relationships, leaderboards)
│   └── src/
│       ├── index.ts          # REST API (Guest/PIN/Google Auth, HMAC state verifier, Sync, BXH Cache API)
│       ├── auth/             # Sinh recovery_code (VIT-8492-K9), JWT Cookie, HMAC-SHA256 State Token
│       └── do/               # MatchmakerDO (Ghép nhanh/K84P) & MatchRoomDO (WebSocket Hibernation, 120s grace)
└── client/                   # React + Vite + Tailwind + PWA Manifest (deploy Cloudflare Pages)
    ├── src/
    │   ├── assets/           # Texture atlas WebP (sprite trụ/quái/boss/nền) + style reference sheet
    │   ├── storage/          # IndexedDB Local-First store + navigator.sendBeacon checkpoint sync
    │   ├── game/             # PixiJS renderer, nội suy/deterministic replay, particle pool, Pointer Events
    │   └── screens/          # Sảnh, Trong Trận, Kho Trụ (1★/2★/3★ viewer), Túi Mù, BXH
├── tools/
│   └── assets/               # Script hậu kỳ asset: tách nền, ép bảng màu, chuẩn hóa viền & kích thước, đóng atlas
```

### 5.4. Bộ Quy Chuẩn Mỹ Thuật (Style Bible) & Prompt Thống Nhất
Mục tiêu: **~82 sprite trụ** (`24 × 3 sao + 10 trụ 4★`), ~30 quái, 8 boss, 8 bộ nền bối cảnh — nhìn như **do 1 họa sĩ vẽ**, không rời rạc.

#### 5.4.1. Luật cứng (áp dụng cho mọi asset)
| Hạng mục | Quy định |
|---|---|
| Phong cách | 2D chibi hoạt hình mobile casual, viền dày, tô bóng cel 2 tông + 1 điểm sáng, biểu cảm hài |
| Viền | 1 màu duy nhất `#3B2010` (nâu đậm), độ dày đồng đều ~4px tại kích thước 256px |
| Ánh sáng | Nguồn sáng **trên-trái 45°**; bóng đổ nằm dưới-phải; không đổ bóng xuống nền (bóng mặt đất do engine vẽ) |
| Góc nhìn | 3/4 nhìn từ trên xuống, nhân vật hướng mặt về phía trước-phải |
| Tỉ lệ | Chibi đầu : thân ≈ 1 : 1; đồ vật được "nhân cách hóa" bằng mắt to tròn có 1 chấm sáng trắng |
| Bảng màu | Chỉ dùng **Master Palette 16 màu** bên dưới (+ 4 màu nhấn riêng của bối cảnh) |
| Nền & khung | Nền trong suốt; vật thể căn giữa, chiếm ~80% khung, chừa lề 10% |
| Cấm | Chữ, logo, watermark, hiệu ứng mờ (blur), gradient phức tạp (trừ hào quang `3★/4★`), phong cách 3D/realistic |
| Kích thước gốc | Trụ & quái `512×512` → xuất `256` và `128` WebP; Boss `1024×1024`; nền bối cảnh tile `512×512` liền mạch |
| Icon UI | **Không dùng AI** — dùng bộ icon vector đồng bộ (nét 2px) để đảm bảo nhất quán tuyệt đối |

**Master Palette 16 màu (dùng chung toàn game):**
`#3B2010` viền • `#FFF8EC` kem sáng • `#FDE68A` vàng nhạt • `#FBBF24` vàng • `#F97316` cam • `#EF4444` đỏ • `#F472B6` hồng • `#A855F7` tím • `#6366F1` chàm • `#38BDF8` xanh trời • `#14B8A6` xanh ngọc • `#22C55E` xanh lá • `#B45309` nâu gỗ • `#78350F` nâu đậm • `#94A3B8` xám • `#FFFFFF` điểm sáng

#### 5.4.2. Luật tiến hóa hình dạng theo sao (để 3 cấp sao khác nhau rõ nhưng vẫn nhận ra là cùng 1 vũ khí)
| Cấp | Giữ nguyên | Thay đổi bắt buộc | Khung độ hiếm |
|---|---|---|---|
| `1★` | Hình khối gốc, màu chủ đạo | Bản cơ bản, hơi cũ/sứt mẻ, biểu cảm ngây ngô | Không khung |
| `2★` | Hình khối gốc + màu chủ đạo | **+1 phụ kiện lớn** (mũ, cánh, ống hút, đinh…) + màu tươi hơn + biểu cảm quyết tâm | Viền bạc |
| `3★` | Màu chủ đạo + 1 đặc điểm nhận diện (VD: mỏ vịt) | **Đổi form** (to hơn, dáng mới) + viền vàng kim + hào quang nhẹ + biểu cảm "ngầu" | Viền vàng |
| `4★` | Kết hợp đặc điểm của 2 trụ nguyên liệu | **Silhouette độc bản** + hạt hiệu ứng bay quanh + hào quang cầu vồng | Khung cầu vồng động |

#### 5.4.3. Prompt mẫu thống nhất (dùng tiếng Anh cho công cụ tạo ảnh)
```text
[STYLE LOCK]
2D chibi mobile game sprite, cute hilarious anthropomorphic household object,
thick uniform dark brown outline (#3B2010), flat cel shading with 2 tones and 1 white highlight,
light source from top-left, 3/4 top-down front view facing front-right,
big round eyes with single white sparkle, limited palette: cream, yellow, orange, red, pink,
purple, sky blue, teal, green, wood brown, grey, centered, object fills 80% of frame,
transparent background, no ground shadow, clean vector-like edges.

[SUBJECT]
{tên vật thể bằng tiếng Anh}, {đặc điểm nhận diện bắt buộc giữ}, {biểu cảm}

[STAR TIER]
{1★: basic worn version | 2★: adds {phụ kiện}, brighter colors, determined face |
 3★: evolved bigger form, gold trim, soft glow aura, cool confident face}

[NEGATIVE]
text, letters, logo, watermark, realistic, 3D render, photo, blur, gradient background,
thin lines, sketch, multiple outline colors, drop shadow on ground, cropped, extra limbs
```
*Ví dụ:* `[SUBJECT] yellow rubber duck toy, orange beak (keep), cross-eyed silly face` + `[STAR TIER] 2★: adds red motorcycle helmet, brighter yellow, determined face`.

#### 5.4.4. Quy trình giữ đồng bộ (không để asset rời rạc)
1. **Style Reference Sheet:** Chốt 3 asset "chuẩn" đầu tiên (VD: Vịt, Dép, Mèo Mướp). Mọi lần tạo ảnh sau đều **đính kèm sheet này làm ảnh tham chiếu**.
2. **Tạo cả 3 cấp sao trong 1 lần (1 ảnh 3 cột):** Đảm bảo `1★/2★/3★` cùng nét, cùng tỉ lệ; giữ cố định seed theo từng vũ khí.
3. **Hậu kỳ tự động (`tools/assets`):** tách nền → ép về Master Palette → chuẩn hóa độ dày viền → cắt căn giữa đúng 80% khung → xuất WebP `256/128` → đóng texture atlas.
4. **Duyệt bằng contact sheet:** Đặt asset mới cạnh lưới asset đã duyệt ở cùng kích thước `128px` trên nền game thật. Loại ngay nếu: lệch màu viền, sai hướng sáng, sai góc nhìn, khác tỉ lệ chibi, chi tiết quá nhỏ không đọc được ở `64px`.
5. **Đặt tên thống nhất:** `weapon_{id}_s{1-4}.webp`, `enemy_{id}_{anim}_{frame}.webp`, `boss_{id}.webp`, `bg_{chuong}_{lop}.webp`.

### 5.5. Animation Mượt 60fps (Chiến Đấu & Giao Diện)
**Chọn công nghệ hiển thị:**
- *Canvas 2D (bản mockup hiện tại):* đơn giản nhưng tụt khung hình khi > 100 quái + nhiều hạt hiệu ứng trên Android tầm trung.
- ***PixiJS v8 (WebGL, tự lùi về Canvas nếu máy không hỗ trợ) — CHỌN:*** vẽ hàng trăm sprite/hạt trong vài lệnh vẽ nhờ texture atlas, phù hợp bàn 30 ô + 6 kiểu map + hiệu ứng nguyên tố.

**Kỹ thuật làm mượt:**
1. **Nội suy trạng thái (interpolation):** Server gửi 20 lần/giây; client đệm 100ms và nội suy vị trí quái/đạn giữa 2 snapshot → chuyển động liền mạch 60fps dù mạng 4G dao động.
2. **Phản hồi tức thì khi kéo-thả (optimistic UI):** Ghép/chuyển trụ hiển thị ngay trên máy, server xác nhận sau; nếu server từ chối thì trả trụ về chỗ cũ bằng animation trượt.
3. **Animation trụ:** thở nhẹ khi đứng yên (co giãn 2–3%), **lấy đà 80ms → bắn → giật lùi**, mỗi vũ khí có hiệu ứng đạn & điểm trúng riêng.
4. **Animation ghép sao:** 2 trụ bay vào nhau → chớp sáng trắng → bật lên to `115%` rồi về `100%` (easing *back-out*) → nổ sao; ghép `4★` có đoạn diễn 0.6s.
5. **Animation quái:** chu kỳ đi 4–6 khung hình, chớp trắng 60ms khi trúng đòn, bị đẩy lùi có quán tính, chết nổ khói + đồng vàng bay về thanh vàng trên HUD.
6. **Cảm giác đánh (game feel):** dừng hình 40ms khi chí mạng / trúng Boss; rung chỉ áp dụng cho lớp bản đồ (không rung UI); tôn trọng cài đặt *giảm chuyển động* của máy.
7. **Hiệu năng:** tái sử dụng object (object pooling) cho đạn/hạt; giới hạn ~150 sprite + 300 hạt cùng lúc; chế độ Tiết Kiệm Pin 30fps + giảm hạt.
8. **Nguồn animation:** chủ yếu là **tween theo code trên sprite tĩnh** (co giãn, xoay, nhún — rẻ và luôn đồng bộ phong cách); chỉ boss & trụ `4★` mới có thêm 2–4 khung hình vẽ riêng theo đúng Style Bible.

**Âm thanh (SFX):** Tổng hợp bằng Web Audio API (chít chít, bốp dép, vù quạt, ting ghép sao, nổ nồi cơm, trống hội), tự unlock ở cú chạm đầu tiên trên iOS Safari; mỗi bối cảnh có 1 vòng nhạc nền riêng.

### 5.6. Thiết Kế Cloudflare D1 Siêu Nhẹ (Giảm 98% Đọc/Ghi) & Tài Khoản 2 Lớp

Mục tiêu: Vận hành thoải mái trên **Cloudflare D1 Free Tier (`5.000.000 reads` & `100.000 writes/ngày`)** cho tới **`10.000–15.000 DAU`** bằng mô hình **Local-First + Signed State Token + Checkpoint Sync**:

#### 5.6.1. Cấu Trúc 3 Bảng D1 Phẳng
1. **`players`:** `id`, `nickname`, `recovery_code` (duy nhất, VD: `VIT-8492-K9`), `pin_hash` (tùy chọn đặt PIN 4 số), `google_sub` (tùy chọn gắn Gmail), `coins`, `gems`, `dust`, `tickets`, `highest_chapter`, `highest_tower_floor`, `save_json` *(chứa toàn bộ `weapons`, `decks`, `gear`, `skins`, `mastery`, `quest_step`, `afk_claimed_at`)*, `save_version` (chống ghi đè 2 máy), `updated_at`.
2. **`relationships`:** `couple_code`, `user_a`, `user_b`, `family_skill_tree` (JSON), `daily_meal_bonus_at`.
3. **`leaderboards`:** `user_id`, `mode` (`tower` / `coop`), `score`, `partner_nickname`, `updated_at` (`INDEX (mode, score DESC)`).

#### 5.6.2. Giao Thức Giảm 98% Lượt Đọc/Ghi (`~1 Read & ~5–8 Writes/người/ngày`)
1. **Đọc D1 1 lần khi mở game (`1 row read/session`):** Mở app → Worker đọc 1 dòng `players`, trả về `save_json` kèm chữ ký chống sửa **`stateSig = HMAC-SHA256(save_json + save_version, SECRET)`**.
2. **Thao tác nhỏ 0 đụng DB:** Nâng 24 vũ khí, đổi Bộ bài 6 ô, vuốt Mèo, leo Tháp Solo lưu tức thì vào **`IndexedDB` trên máy** (`0` D1 I/O). Khi mở **Túi Mù** hoặc **đập Phụ Kiện RNG**, client gửi `save_json + stateSig` lên Worker để kiểm tra chữ ký ngay trên RAM (`0` lượt đọc D1), quay RNG trên server rồi trả `save_json + stateSig` mới.
3. **Chỉ ghi D1 theo Checkpoint lớn (`~5–8 writes/người/ngày`):** Chỉ chạy `1 UPDATE players WHERE id = ? AND save_version = ?` khi: (a) hết trận Co-op (`MatchRoomDO` lưu kết quả), (b) ẩn tab / khóa màn hình (`visibilitychange` gửi `navigator.sendBeacon`), (c) mỗi `10 phút` khi treo Auto Tháp, hoặc (d) người chơi bấm **"Đồng bộ"**.
4. **BXH tốn `0` Read cho 99% lượt xem:** Cache Top 50 trong **Cloudflare Cache API (`TTL = 300s`)** — tối đa `288` lượt đọc D1/ngày cho toàn bộ server.

#### 5.6.3. Hệ Thống Tài Khoản 2 Lớp (`Vào chơi 1s → Khóa máy lâu dài`)
1. **Lớp 1 — Guest Tự Động (0 cần đăng ký):** Lần đầu mở web, Worker tự sinh `player_id` + **`recovery_code` ngắn** (`VIT-8492-K9`) + **`JWT` 365 ngày** (`HttpOnly Cookie` + backup trong `IndexedDB`). Người chơi chỉ gõ Tên hiển thị là vào thẳng trận Tân Thủ.
2. **Lớp 2 — Chuyển Máy & Khôi Phục (Android ↔ iPhone ↔ iPad):** Trong góc Sảnh luôn hiện thẻ **`Mã Tài Khoản`** cho đặt thêm **PIN 4 số** hoặc bấm **Liên kết Google 1 chạm** (`google_sub` gắn vào đúng dòng `players` hiện tại). Sang máy mới chỉ cần nhập `Mã + PIN` (hoặc bấm Google) để tải bản lưu cloud; cột `save_version` chặn máy cũ ghi đè máy mới.

---

## 6. Lộ Trình Triển Khai 5 Mốc & Kế Hoạch Kiểm Thử

### Mốc 1 — Core Engine, Bàn 5×3 (9→15 ô), Map Chữ S, 8 Vũ Khí Tiến Hóa & Co-op Thật trên Cloudflare
- Dựng monorepo (`shared/`, `worker/`, `client/`) với **Cloudflare Workers + Durable Objects (`MatchmakerDO`, `MatchRoomDO`) + Vite + React + TypeScript + PixiJS**.
- Engine TD xác định trong `shared/engine/` (bàn 5×3 mở 9 ô + 6 ô dọn rác `50g→120g`, dời chỗ hồi chiêu 10s, bản đồ đọc từ `maps.json` — Map 1 Chữ S, công thức sát thương phẳng 9 thông số, `1★→2★→3★` + `4★`, PRNG theo `matchSeed`).
- **Chốt Style Bible + Style Reference Sheet** trước khi làm asset hàng loạt; dựng pipeline hậu kỳ `tools/assets`.
- **8 Vũ Khí đầu tiên** (đủ 24 hình tiến hóa `1★/2★/3★` + 2 Trụ `4★`: *Bão Vịt Chít Chít*, *Lỗ Đen Thịt Kho*) + popup thông số long-press.
- Animation mượt: nội suy snapshot, lấy đà/bắn/giật lùi, ghép sao, chết + đồng vàng bay.
- Phòng Co-op **Ghép Nhanh + Mã Phòng 4 ký tự (`K84P`)** trên `MatchRoomDO` (WebSocket Hibernation) + **2 Ô Tiếp Viện (hồi chiêu gửi 25s)** + **Bot Gối Ôm** + **Chương 1 (3 ải + Boss Mèo Mướp 12 Cân)**.
- Kéo-thả Pointer Events + bắn trụ/bắn vàng/đại bác/nhắc nhẹ + Web Audio SFX + PWA manifest cơ bản.
- **Hệ Thống Dẫn Dắt Tân Thủ (FTUE):** Trận mở màn tương tác **60 giây** (Spotlight + con trỏ tay hướng dẫn Triệu Hồi → Ghép 2★ → Ghép 4★ từ Bot tiếp viện → Xé Túi Mù đầu tiên), mở khóa giao diện từng bước từ Ải 1-1 đến xong Ch.1, gợi ý phát sáng cặp ghép khi đầy bàn, dây nối tím `4★`, và banner **Lộ Trình Tân Thủ 7 Bước**.

### Mốc 2 — Cloudflare D1 Local-First, Tài Khoản 2 Lớp, Bộ Bài 6 Ô, AFK & Tháp Cày 8h/Ngày
- Tích hợp **Cloudflare D1 SQLite (`0001_init.sql`: 3 bảng `players`, `relationships`, `leaderboards`)** với mô hình **`IndexedDB` Local-First + `HMAC` State Token + Checkpoint Sync (`visibilitychange` / hết trận)**.
- Tài khoản 2 lớp: Guest tự động kèm **`recovery_code` (`VIT-8492-K9`) + PIN 4 số** & **Liên kết Google 1 chạm**, chống ghi đè bằng `save_version`.
- Hệ thống **Bộ Bài 6 Ô (3 Preset)**, nâng cấp Trụ (`Lv.1–15` + mở khóa nội tại), **Phòng AFK Mèo/Capybara** (Server UTC timestamp 12h + Vuốt Mèo + Thưởng cặp đôi +25%).
- **Tháp Chung Cư Vô Tri (Tầng 1→999+)** với **Tự Lặp Tầng**, **Auto-Merge `1★→2★`**, **Tiết Kiệm Pin 30fps**, tách nguồn thưởng (Xu & Bụi theo trần ngày), và **BXH Public Cache API (TTL 5 phút)**.

### Mốc 3 — Đủ 24 Vũ Khí (72 Hình Tiến Hóa), 10 Trụ `4★`, 5 Phản Ứng Nguyên Tố, 8 Bối Cảnh & 6 Kiểu Bản Đồ
- Thêm 16 vũ khí còn lại + đủ **10 Trụ Huyền Thoại `4★`** + **5 Phản Ứng Nguyên Tố** trực quan trên đường đi.
- Hệ thống **Phụ Kiện RNG 5 phẩm chất** (rớt từ Co-op) + **Tách Bụi + Đập Cường Hóa `+1→+15` (Bảo hiểm 5/5)**.
- Hoàn thiện **Chương 2–8** với nền & hiểm họa riêng + **Map 2–6** (Zíc-zắc, Ngã Ba, Xoắn Ốc, 2 Cổng, Đường Biến Đổi) + **25+ Thẻ Vote giữa trận**.

### Mốc 4 — Xé Túi Mù, Decor, Mastery, Chuyển Sinh, Endless & Độ Khó Ác Mộng
- **Xé Túi Mù (60+ Skin)** + Sổ Tay Bộ Sưu Tập + **Decor Tổ Ấm** + **Cây Kỹ Năng Gia Đình**.
- **Thành Thạo Trụ (Mastery Lv.1–100)** + **Chuyển Sinh Mở Chi Nhánh** (mở ô Phụ Kiện thứ 2–3).
- Chế độ **Endless Xuyên Đêm**, độ khó **Nóc Nhà Nổi Nóng (Ác Mộng)**, **Chiêu Cuối Chung (Siêu Chảo)**, **Chế độ Đồng Cân**, và **Danh Hiệu Khịa Cuối Trận**.

### Mốc 5 — Tối Ưu Bảo Mật, Reconnect, QA Tự Động & Deploy Cloudflare 1 Chạm
- Chống rate-limit spam & xác thực mọi chữ ký `stateSig` / thao tác kinh tế / ghép / AFK phía Cloudflare Worker.
- Khôi phục phiên trận sống **120s** trên `MatchRoomDO` khi iOS Safari khóa màn/đổi mạng 4G→Wi-Fi (tạm bật Bot giữ lane và đẩy lại `actionLog` khi kết nối lại).
- Deploy trọn gói bằng **`wrangler deploy`** lên **Cloudflare Workers + Durable Objects + D1 + Pages** (có HTTPS sẵn cho PWA & kiểm thử local bằng **`wrangler dev`**).

### Kế Hoạch Kiểm Thử Tự Động (Sau Mỗi Mốc)
- **Shared Engine Tests:** Unit test xác định (deterministic) cho công thức sát thương phẳng 9 thông số, dọn ô `9→15`, hồi chiêu dời chỗ 10s, `1★→2★→3★→4★`, 5 Phản Ứng Nguyên Tố, Ô Tiếp Viện 25s, AFK cap, và đập Phụ Kiện pity `5/5`.
- **Worker & DO Integration Tests (`wrangler dev` / Vitest):** Test 2 WebSocket client ghép phòng `MatchRoomDO` + đồng bộ `actionLog` + ngắt kết nối 120s kết nối lại + ký `HMAC stateSig` + D1 checkpoint & chống ghi đè `save_version`.
- **UI & Mobile Runtime Verification (Playwright Chromium):** Kiểm tra không tràn ngang trên viewport `390px`, `375px`, `480px`, `1440px`, test luồng tân thủ 60s (Spotlight + nút `Bỏ qua`), test kéo-thả ghép/bắn trụ, mở popup thông số, kiểm tra `0` console/pageerror và chụp ảnh lưu kiểm chứng.
- **Hiệu năng & asset:** đo FPS khi 150 sprite + 300 hạt trên viewport mobile (mục tiêu ≥ 55fps, chế độ tiết kiệm ≥ 30fps); script kiểm tra mọi sprite đúng Master Palette, đúng kích thước & đúng quy tắc đặt tên.

---

## 7. Tự Rà Soát Rủi Ro, Edge Cases & Gợi Ý Mở Rộng (Tùy Chọn)

- **Chống ngợp người chơi mới (FTUE):** Không ném người mới vào Sảnh đầy nút; dùng trận mở màn 60s tương tác + mở khóa UI theo từng ải (mục 3.4) + gợi ý ghép thông minh tự tắt sau khi quen tay.
- **Chống iOS Safari rớt Socket khi khóa màn hình:** Giữ match state trên `MatchRoomDO` tối thiểu 120s; nếu 1 máy mất kết nối quá 5s, máy còn lại tạm chạy Bot giữ nhịp và đồng bộ lại qua `actionLog` ngay khi điện thoại mở lại app.
- **Chống loãng tỉ lệ quay đồ khi kho có 24 vũ khí:** Khóa cứng pool quay trong trận đúng **6 vũ khí từ Loadout Deck** của mỗi người, giúp người chơi luôn lên được `3★` và nhắm đúng công thức `4★` mong muốn.
- **Đa dạng nhưng vẫn cân bằng:** Mỗi vũ khí mới phải qua mô phỏng tự động (DPS trung bình, khả năng giữ chân, giá trị hỗ trợ) so với nhóm cùng phẩm chất, lệch quá `±15%` thì chỉnh trước khi mở.
- **Asset rời rạc:** Bắt buộc Style Bible + Reference Sheet + hậu kỳ ép bảng màu (mục 5.4); không nhận asset chưa qua bước duyệt contact sheet.
- **Bàn 15 ô trên máy nhỏ (375px):** Ô vẫn ≥ 44pt; sprite trụ phải đọc được ở `64px` (luật trong Style Bible).
- **Bản quyền nhân vật:** Không dùng meme/nhân vật có bản quyền hoặc nhạy cảm (đã bỏ *Ếch Pepe*); toàn bộ quái/trụ là nhân vật tự thiết kế.
- **Chống vỡ kinh tế & giữ động lực Co-op:** Trần phần thưởng Tháp theo ngày (mục 4.4) + tách nguồn thưởng (Tháp Auto chỉ rớt Xu & Bụi; Phụ Kiện hiếm, công thức `4★` và Vé Túi Mù Đặc Biệt chỉ rớt từ Co-op chủ động).
- **Chống lạm dụng Co-op & Nổ số học:** Giới hạn **2 Ô Tiếp Viện** + hồi chiêu gửi 25s (`+20%` Hưng Phấn 20s thay vì vĩnh viễn); dời chỗ có hồi chiêu 10s để giữ chiến thuật né Boss; công thức Meta cộng gộp tuyến tính giữ khoảng cách người cũ/mới ở mức ~3x + tùy chọn phòng **Đồng Cân**.
- **Gợi ý mở rộng quy mô (Tùy chọn — chỉ dùng khi vượt ngưỡng):** Kiến trúc Local-First + Cloudflare Free Tier chịu thoải mái `10.000–15.000 DAU`. Khi vượt trần Free Tier (`100K requests/ngày` Workers hoặc `100K writes/ngày` D1), chỉ cần bật gói **Workers Paid (`$5/tháng`)** — toàn bộ cấu trúc code `shared/`, `worker/`, D1 không cần viết lại.

---

## 8. Nâng Cấp Production Đã Triển Khai (Game Feel, Thực Đơn Ngày, Kiến Trúc Mô-đun & Chuẩn Hóa Ngôn Ngữ)

- **Kiến trúc mô-đun chuẩn Production (chi tiết tại [ARCHITECTURE.md](ARCHITECTURE.md)):**
  - `shared/`: Tách `constants.ts`, `types/{domain,match,meta}.ts`, `protocol.ts` barrel, và 7 mô-đun lõi mô phỏng (`rng`, `pathing`, `economy`, `waves`, `actions`, `step`, `simulation`).
  - `worker/src/`: Bật Cloudflare Workers `observability` trong `wrangler.jsonc`, tách router `index.ts`, bộ kiểm tra/chống gian lận `validation/saveGuard.ts`, các handler tách biệt, và tự dọn bộ nhớ phòng quá hạn trong `MatchRoomDO.alarm()`.
  - `client/src/`: Tách riêng CSS (`styles/{base,lobby,battle}.css` không biến CSS `--*`, hỗ trợ `@media (prefers-reduced-motion: reduce)`), hệ thống `vfx/juiceEngine.ts` (trauma shake + hit-stop thời gian thực + hạt va chạm), điều khiển `input/battleInput.ts` (kéo-thả, chạm 2 lần, phím tắt PC), và các view/state tách gọn.
- **Game Feel & Trải nghiệm chiến đấu:**
  - Hiệu ứng rung màn hình, Hit-Stop theo đồng hồ thực (không lỗi khi tua `2x`), hạt bung nổ, và 5 nhóm âm thanh tổng hợp mới có giới hạn tần suất.
  - Hỗ trợ **Chạm 2 lần** (chọn trụ rồi chạm ô trống để dời hoặc chạm trụ cùng cặp/công thức để ghép), nút **Đổi mục tiêu nhanh** (`#btn-cycle-priority`), nút **Đổi 3 thẻ bầu chọn (`REROLL_VOTE`, 25g, 1 lần/đợt)**, và cảnh báo đợt quái tiếp theo + nhịp sóng xả hơi + tiền thưởng hạ quái tăng dần theo đợt.
- **Thực Đơn Hôm Nay (`DAILY`) & Chuẩn Hóa Ngôn Ngữ:**
  - Mỗi ngày (UTC+7) tạo ngẫu nhiên có xác định (`computeDailyMenuConfig`) 1 bàn chơi 12 đợt kèm thẻ hiệu ứng chung và bảng xếp hạng `GET /api/leaderboard?mode=daily` làm mới theo ngày.
  - Toàn bộ nhãn giao diện, mô tả chương/thẻ/vũ khí được rà soát cho tự nhiên, thân thiện người chơi, bỏ thuật ngữ kỹ thuật và ký tự máy móc.
