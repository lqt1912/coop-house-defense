export const viErrors = {
  ACTION_UNAVAILABLE: 'Thao tác này hiện chưa thực hiện được.',
  NOT_ENOUGH_GOLD: 'Chưa đủ Vàng ({{need}}g)!',
  BOARD_FULL: 'Bàn đã kín trụ, hãy ghép sao hoặc mở ô bừa!',
  INVALID_CELL: 'Ô bàn cờ không hợp lệ!',
  MOVE_ON_COOLDOWN: 'Đang hồi chiêu dời trụ (cần {{cost}}g để dời ngay)!',
  CANNOT_MERGE_PAIR: 'Hai trụ này chưa cùng sao hoặc chưa có công thức 4★!',
  REINFORCE_EMPTY: 'Ô Viện Trợ trống, chờ đồng đội gửi trụ (25s)!',
  REINFORCE_COOLDOWN: 'Đang hồi chiêu gửi trụ (25 giây)!',
  REINFORCE_SLOTS_FULL: '2 Ô Viện Trợ của đồng đội đã đầy!',
  NO_PENDING_VOTE: 'Hiện chưa có thẻ để bầu chọn hoặc đổi!',
  ALREADY_REROLLED: 'Bạn đã đổi bài đợt này rồi!',
  ULTIMATE_NOT_READY: 'Chảo Siêu Cấp chưa tích đủ 100%!',
  COUPLE_MEAL_ALREADY_CLAIMED: 'Hôm nay bạn đã nhận Cơm Trưa Đôi rồi!',
  INSUFFICIENT_TICKETS: 'Không đủ Vé Túi Mù!',
  INSUFFICIENT_COINS_OR_DUST: 'Không đủ Xu hoặc Bụi Gia Dụng!',
  STATE_VERSION_CONFLICT: 'Dữ liệu đã được cập nhật trên thiết bị khác.',
  INVALID_SIGNATURE: 'Không xác thực được bản lưu, vui lòng đồng bộ lại.',
  COUPLE_NOT_FOUND: 'Không tìm thấy mã cặp đôi này.',
  PIN_INVALID: 'Mã PIN cần đúng 4 chữ số.',
} as const;

export type ErrorsLocaleShape = {
  readonly [K in keyof typeof viErrors]: string;
};
