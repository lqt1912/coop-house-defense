export const viFtue = {
  stepBadge: 'Bước {{step}}/4',
  step1: 'Bấm TRIỆU HỒI 2 lần ({{count}}/2)',
  step2: 'Kéo 2 Vịt 1★ ghép thành 2★!',
  step3: 'Kéo Quạt 3★ (Viện Trợ 1) lên Gà Hét 3★!',
  step4: 'Nhận Quà Tân Thủ!',
  skip: 'Bỏ qua',
  hintCleanClutter: 'Chạm ô bừa bộn để mở thêm chỗ đặt trụ!',
  hintCannon: 'Góp chung 50g để khai hỏa Đại Bác!',
  followCoach: 'Hãy làm theo hướng dẫn ở vòng sáng nhé!',
} as const;

export type FtueLocaleShape = {
  readonly [K in keyof typeof viFtue]: string;
};
