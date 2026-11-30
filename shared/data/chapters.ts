import type { ChapterDef, VoteCardDef } from '../protocol';

export interface EnemyArchetype {
  id: string;
  name: string;
  svgPath: string;
  baseHp: number;
  speed: number;
  armor: number;
  isBoss: boolean;
  isFlying?: boolean;
  traitSummary: string;
}

export interface ClutterPropDef {
  id: string;
  propName: string;
  svgPath: string;
  cleanCostGold: number;
}

export const ENEMY_ARCHETYPES: EnemyArchetype[] = [
  {
    id: 'roach',
    name: 'Gián Hiphop',
    svgPath: '/assets/enemies/enemy_roach.svg',
    baseHp: 62,
    speed: 0.045,
    armor: 0,
    isBoss: false,
    traitSummary: 'Chạy lẹ, máu giấy, đụng Vịt hay Quạt là khựng ngay.',
  },
  {
    id: 'rat',
    name: 'Chuột Ba Lỗ',
    svgPath: '/assets/enemies/enemy_rat.svg',
    baseHp: 94,
    speed: 0.037,
    armor: 6,
    isBoss: false,
    traitSummary: 'Lách góc cua cực gắt, có chút giáp mỏng phòng thân.',
  },
  {
    id: 'flying_roach',
    name: 'Gián Bay Phi Công',
    svgPath: '/assets/enemies/enemy_flying_roach.svg',
    baseHp: 78,
    speed: 0.042,
    armor: 0,
    isBoss: false,
    isFlying: true,
    traitSummary: 'Bay là là né đòn cận chiến dưới 3 sao, sợ đồ tầm xa.',
  },
  {
    id: 'carton',
    name: 'Đơn Hàng 1K',
    svgPath: '/assets/enemies/enemy_carton.svg',
    baseHp: 145,
    speed: 0.027,
    armor: 16,
    isBoss: false,
    traitSummary: 'Bọc bìa cứng dày cộm, cần phá giáp hoặc nổ lan.',
  },
  {
    id: 'boss_cat',
    name: 'Mèo Mướp 12 Cân',
    svgPath: '/assets/enemies/boss_cat.svg',
    baseHp: 780,
    speed: 0.019,
    armor: 20,
    isBoss: true,
    traitSummary: 'Lăn ra ăn vạ gọi đàn mèo con, rất kỵ Vịt Cao Su làm choáng.',
  },
  {
    id: 'boss_capy',
    name: 'Capybara Đội Quýt',
    svgPath: '/assets/enemies/boss_capy.svg',
    baseHp: 1120,
    speed: 0.017,
    armor: 28,
    isBoss: true,
    traitSummary: 'Mặt tỉnh bơ miễn hoảng loạn, máu siêu dày, phải dồn phản ứng.',
  },
];

export const ENEMY_ARCHETYPE_MAP: Record<string, EnemyArchetype> = ENEMY_ARCHETYPES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, EnemyArchetype>
);

export const CLUTTER_PROPS: ClutterPropDef[] = [
  {
    id: 'clutter_1',
    propName: 'Dép Rách Đứt Quai',
    svgPath: '/assets/props/prop_clutter_slipper.svg',
    cleanCostGold: 50,
  },
  {
    id: 'clutter_2',
    propName: 'Chồng Bát Chưa Rửa',
    svgPath: '/assets/props/prop_clutter_slipper.svg',
    cleanCostGold: 60,
  },
  {
    id: 'clutter_3',
    propName: 'Thùng Carton Cũ',
    svgPath: '/assets/props/prop_clutter_box.svg',
    cleanCostGold: 75,
  },
  {
    id: 'clutter_4',
    propName: 'Túi Rác Quên Đổ',
    svgPath: '/assets/props/prop_clutter_slipper.svg',
    cleanCostGold: 90,
  },
  {
    id: 'clutter_5',
    propName: 'Thùng Đồ Đóng Bụi',
    svgPath: '/assets/props/prop_clutter_box.svg',
    cleanCostGold: 105,
  },
  {
    id: 'clutter_6',
    propName: 'Kiện Hàng Flash Sale',
    svgPath: '/assets/props/prop_clutter_box.svg',
    cleanCostGold: 120,
  },
];

export const CHAPTERS: ChapterDef[] = [
  {
    id: 1,
    name: 'Phòng Bếp',
    subtitle: 'Chương 1 - Gạch bông kem thơm mùi thịt kho',
    mapType: 'S_CURVE',
    waves: 10,
    bossName: 'Mèo Mướp 12 Cân',
    bossSvg: '/assets/enemies/boss_cat.svg',
    bossHint: 'Cần Vịt choáng!',
    hazardDesc: 'Bếp nhà yên ả, chưa có bẫy môi trường để bạn làm quen đội hình.',
    recommendedLv: 1,
    paletteBg: '#FFF8EC',
    paletteTile: '#FDE68A',
    waypoints: [
      { x: 0.08, y: 0.08 },
      { x: 0.92, y: 0.08 },
      { x: 0.92, y: 0.35 },
      { x: 0.07, y: 0.35 },
      { x: 0.07, y: 0.92 },
      { x: 0.9, y: 0.92 },
    ],
  },
  {
    id: 2,
    name: 'Phòng Khách Đêm Flash Sale',
    subtitle: 'Chương 2 - Sàn gỗ sáng đèn TV giờ săn sale',
    mapType: 'ZIGZAG',
    waves: 12,
    bossName: 'Trùm Shipper 47 Đơn',
    bossSvg: '/assets/enemies/enemy_carton.svg',
    bossHint: 'Hút hộp carton!',
    hazardDesc: 'Boss quăng thùng hàng khóa trụ 4s nếu bàn thiếu Máy Hút Bụi.',
    recommendedLv: 3,
    paletteBg: '#EDE9FE',
    paletteTile: '#DDD6FE',
    waypoints: [
      { x: 0.08, y: 0.08 },
      { x: 0.34, y: 0.28 },
      { x: 0.66, y: 0.09 },
      { x: 0.92, y: 0.35 },
      { x: 0.07, y: 0.37 },
      { x: 0.07, y: 0.92 },
      { x: 0.9, y: 0.92 },
    ],
  },
  {
    id: 3,
    name: 'Sân Thượng Mùa Nồm',
    subtitle: 'Chương 3 - Sân xi măng ẩm hơi sương đầu mùa',
    mapType: 'TRIPLE_FORK',
    waves: 14,
    bossName: 'Bà Cô Hỏi Lương Nhiêu?',
    bossSvg: '/assets/enemies/boss_capy.svg',
    bossHint: 'Chảo chặn bóng thoại!',
    hazardDesc: 'Mưa nồm thấm ướt quái và giảm 50% tốc đánh trụ nếu thiếu Quạt.',
    recommendedLv: 5,
    paletteBg: '#E0F2FE',
    paletteTile: '#BAE6FD',
    waypoints: [
      { x: 0.1, y: 0.08 },
      { x: 0.5, y: 0.2 },
      { x: 0.9, y: 0.09 },
      { x: 0.92, y: 0.36 },
      { x: 0.5, y: 0.36 },
      { x: 0.07, y: 0.38 },
      { x: 0.07, y: 0.91 },
      { x: 0.9, y: 0.92 },
    ],
  },
  {
    id: 4,
    name: 'Phòng Tắm',
    subtitle: 'Chương 4 - Gạch men xanh mát và bọt xà phòng',
    mapType: 'SPIRAL',
    waves: 15,
    bossName: 'Cống Thoát Nước Tắc',
    bossSvg: '/assets/enemies/enemy_flying_roach.svg',
    bossHint: 'Bàn Chải + Vòi Sen!',
    hazardDesc: 'Sàn trơn xoắn ốc bao quanh bàn, Boss vừa khóa trụ vừa té nước.',
    recommendedLv: 7,
    paletteBg: '#CCFBF1',
    paletteTile: '#99F6E4',
    waypoints: [
      { x: 0.07, y: 0.08 },
      { x: 0.93, y: 0.08 },
      { x: 0.93, y: 0.92 },
      { x: 0.07, y: 0.92 },
      { x: 0.07, y: 0.36 },
      { x: 0.85, y: 0.36 },
      { x: 0.85, y: 0.2 },
      { x: 0.5, y: 0.35 },
    ],
  },
  {
    id: 5,
    name: 'Phòng Ngủ Lúc 0h',
    subtitle: 'Chương 5 - Đèn ngủ vàng dịu giữa đêm khuya',
    mapType: 'S_CURVE',
    waves: 16,
    bossName: 'Cây Cân Điện Tử +3.0 KG',
    bossSvg: '/assets/enemies/boss_cat.svg',
    bossHint: 'Bấm Nhắc Nhẹ & Đại Bác!',
    hazardDesc: 'Đường chữ S đảo chiều cùng hơi buồn ngủ làm chậm nhịp trụ.',
    recommendedLv: 9,
    paletteBg: '#312E81',
    paletteTile: '#4338CA',
    waypoints: [
      { x: 0.92, y: 0.08 },
      { x: 0.08, y: 0.08 },
      { x: 0.08, y: 0.35 },
      { x: 0.93, y: 0.35 },
      { x: 0.93, y: 0.92 },
      { x: 0.1, y: 0.92 },
    ],
  },
  {
    id: 6,
    name: 'Chợ Tết',
    subtitle: 'Chương 6 - Câu đối đỏ thắm dưới ánh đèn lồng',
    mapType: 'DUAL_GATE',
    waves: 18,
    bossName: 'Ông Đồ Cho Chữ Nợ',
    bossSvg: '/assets/enemies/enemy_rat.svg',
    bossHint: 'Sổ Nợ + Cuộn Giấy!',
    hazardDesc: 'Hai ngả dồn về trục Đại Bác, Boss dán giấy khóa trụ liên tục.',
    recommendedLv: 11,
    paletteBg: '#FEF2F2',
    paletteTile: '#FECACA',
    waypoints: [
      { x: 0.08, y: 0.08 },
      { x: 0.5, y: 0.35 },
      { x: 0.92, y: 0.08 },
      { x: 0.92, y: 0.37 },
      { x: 0.07, y: 0.37 },
      { x: 0.07, y: 0.92 },
      { x: 0.9, y: 0.92 },
    ],
  },
  {
    id: 7,
    name: 'Hẻm Nhà Mùa Mưa Ngập',
    subtitle: 'Chương 7 - Nước ngập ngang mắt cá dưới đèn đường',
    mapType: 'SHIFTING_CONVEYOR',
    waves: 20,
    bossName: 'Xe Rác Trôi Dạt',
    bossSvg: '/assets/enemies/enemy_rat.svg',
    bossHint: 'Hút Bụi + Con Quay!',
    hazardDesc: 'Nước mưa dâng quanh hẻm làm quái luôn ướt sũng suốt trận.',
    recommendedLv: 13,
    paletteBg: '#ECFDF5',
    paletteTile: '#A7F3D0',
    waypoints: [
      { x: 0.08, y: 0.1 },
      { x: 0.46, y: 0.1 },
      { x: 0.46, y: 0.34 },
      { x: 0.92, y: 0.34 },
      { x: 0.92, y: 0.38 },
      { x: 0.07, y: 0.38 },
      { x: 0.07, y: 0.92 },
      { x: 0.9, y: 0.92 },
    ],
  },
  {
    id: 8,
    name: 'Vũ Trụ Vô Tri',
    subtitle: 'Chương 8 - Trời đêm tím thẫm đầy hành tinh tròn vo',
    mapType: 'SPIRAL',
    waves: 20,
    bossName: 'Siêu Capybara Thờ Ơ',
    bossSvg: '/assets/enemies/boss_capy.svg',
    bossHint: 'Dồn 4 sao & Chiêu Cuối!',
    hazardDesc: 'Quái giáp dày kịch trần và Boss mặt lạnh miễn nhiễm hoảng loạn.',
    recommendedLv: 15,
    paletteBg: '#1E1B4B',
    paletteTile: '#3730A3',
    waypoints: [
      { x: 0.08, y: 0.08 },
      { x: 0.92, y: 0.08 },
      { x: 0.92, y: 0.92 },
      { x: 0.08, y: 0.92 },
      { x: 0.08, y: 0.36 },
      { x: 0.9, y: 0.36 },
      { x: 0.9, y: 0.2 },
      { x: 0.5, y: 0.35 },
    ],
  },
];

export const CHAPTER_MAP: Record<number, ChapterDef> = CHAPTERS.reduce(
  (acc, chapter) => {
    acc[chapter.id] = chapter;
    return acc;
  },
  {} as Record<number, ChapterDef>
);

export const VOTE_CARDS: VoteCardDef[] = [
  {
    id: 'buff_atk_15',
    title: 'Nêm Thêm Nước Mắm',
    category: 'BUFF',
    desc: 'Tăng 15% sát thương trụ và +25% uy lực phản ứng nguyên tố.',
    atkMult: 1.15,
    reactionDmgMult: 1.25,
  },
  {
    id: 'buff_atk_25',
    title: 'Bật Bếp Hết Cỡ',
    category: 'BUFF',
    desc: 'Tăng 25% sát thương trụ và +40% uy lực phản ứng nguyên tố.',
    atkMult: 1.25,
    reactionDmgMult: 1.4,
  },
  {
    id: 'buff_spd_15',
    title: 'Tay Chân Nhanh Nhẹn',
    category: 'BUFF',
    desc: 'Đánh nhanh hơn 15%, có 15% cơ hội gọi ra thẳng trụ 2 sao.',
    speedMult: 1.15,
    doubleStarChance: 0.15,
  },
  {
    id: 'buff_spd_22',
    title: 'Nhạc Bếp Xập Xình',
    category: 'BUFF',
    desc: 'Tăng 22% tốc độ đánh cho cả bàn.',
    speedMult: 1.22,
  },
  {
    id: 'buff_balanced',
    title: 'Mâm Cơm Đủ Món',
    category: 'BUFF',
    desc: '+12% sát thương, +12% tốc đánh và bắn thêm +1 mục tiêu.',
    atkMult: 1.12,
    speedMult: 1.12,
    extraChainTargets: 1,
  },
  {
    id: 'buff_cannon_amp',
    title: 'Nhồi Chặt Thuốc Pháo',
    category: 'BUFF',
    desc: 'Tăng 18% sát thương trụ và +35% sát thương phản ứng.',
    atkMult: 1.18,
    reactionDmgMult: 1.35,
  },
  {
    id: 'buff_crit_focus',
    title: 'Nhắm Đâu Trúng Đó',
    category: 'BUFF',
    desc: '+20% sát thương, +5% tốc đánh và nảy thêm +1 mục tiêu.',
    atkMult: 1.2,
    speedMult: 1.05,
    extraChainTargets: 1,
  },
  {
    id: 'econ_instant_90',
    title: 'Tiền Thối Đi Chợ',
    category: 'ECONOMY',
    desc: 'Bỏ túi ngay +90 Vàng và giảm 6g mỗi lượt triệu hồi.',
    goldBonus: 90,
    summonDiscountGold: 6,
  },
  {
    id: 'econ_instant_150',
    title: 'Lì Xì Hàng Xóm',
    category: 'ECONOMY',
    desc: 'Nhận ngay +150 Vàng để xoay bài thoải mái.',
    goldBonus: 150,
  },
  {
    id: 'econ_clean_subsidy',
    title: 'Tổ Dân Phố Hỗ Trợ',
    category: 'ECONOMY',
    desc: 'Nhận +110 Vàng và giảm 8g giá triệu hồi trụ.',
    goldBonus: 110,
    summonDiscountGold: 8,
  },
  {
    id: 'econ_piggy_dividend',
    title: 'Đập Heo Đất Cuối Tuần',
    category: 'ECONOMY',
    desc: '+80 Vàng, +5% tốc đánh và 12% ra thẳng trụ 2 sao.',
    goldBonus: 80,
    speedMult: 1.05,
    doubleStarChance: 0.12,
  },
  {
    id: 'econ_snack_fund',
    title: 'Quỹ Trà Đá Vỉa Hè',
    category: 'ECONOMY',
    desc: '+75 Vàng, +8% sát thương và +20% uy lực phản ứng.',
    goldBonus: 75,
    atkMult: 1.08,
    reactionDmgMult: 1.2,
  },
  {
    id: 'econ_flash_voucher',
    title: 'Săn Mã Giảm Giá',
    category: 'ECONOMY',
    desc: 'Nhận +125 Vàng và bớt hẳn 12g tiền triệu hồi.',
    goldBonus: 125,
    summonDiscountGold: 12,
  },
  {
    id: 'econ_coop_share',
    title: 'Góp Gạo Thổi Cơm Chung',
    category: 'ECONOMY',
    desc: '+100 Vàng, +6% tốc đánh và giảm 6g giá triệu hồi.',
    goldBonus: 100,
    speedMult: 1.06,
    summonDiscountGold: 6,
  },
  {
    id: 'curse_heavy_pan',
    title: 'Chảo Gang Nặng Tay',
    category: 'CURSE',
    desc: '+30% sát thương và +1 mục tiêu nảy, nhưng đánh chậm đi 10%.',
    atkMult: 1.3,
    speedMult: 0.9,
    extraChainTargets: 1,
  },
  {
    id: 'curse_rush_hour',
    title: 'Giờ Tan Tầm Kẹt Xe',
    category: 'CURSE',
    desc: 'Đánh nhanh hơn 28%, đổi lại mỗi phát nhẹ đi 10% sát thương.',
    atkMult: 0.9,
    speedMult: 1.28,
  },
  {
    id: 'curse_debt_deal',
    title: 'Ứng Trước Lương Tháng',
    category: 'CURSE',
    desc: 'Nhận +200 Vàng và bớt 10g triệu hồi, nhưng giảm 12% sát thương.',
    atkMult: 0.88,
    goldBonus: 200,
    summonDiscountGold: 10,
  },
  {
    id: 'curse_power_bill',
    title: 'Tiền Điện Tháng Này',
    category: 'CURSE',
    desc: 'Bù ngay +160 Vàng dự trữ nhưng tốc đánh cả bàn giảm 10%.',
    speedMult: 0.9,
    goldBonus: 160,
  },
  {
    id: 'curse_sleepy_midnight',
    title: 'Thức Khuya Cày Phim',
    category: 'CURSE',
    desc: '+22% sát thương, +40 Vàng, 20% ra 2 sao, giảm 8% tốc đánh.',
    atkMult: 1.22,
    speedMult: 0.92,
    goldBonus: 40,
    doubleStarChance: 0.2,
  },
  {
    id: 'curse_spicy_smoke',
    title: 'Khói Bếp Cay Xè Mắt',
    category: 'CURSE',
    desc: '+24% tốc đánh, +40 Vàng, +45% phản ứng, giảm 8% sát thương tay.',
    atkMult: 0.92,
    speedMult: 1.24,
    goldBonus: 40,
    reactionDmgMult: 1.45,
  },
  {
    id: 'curse_tight_budget',
    title: 'Gói Ghém Cuối Tháng',
    category: 'CURSE',
    desc: 'Đánh chậm đi 5% nhưng gom được +180 Vàng bỏ ống.',
    speedMult: 0.95,
    goldBonus: 180,
  },
  {
    id: 'chaos_disco_fever',
    title: 'Quẩy Đèn Nháy Phòng Khách',
    category: 'CHAOS',
    desc: '+18% sát thương, +18% tốc đánh, +1 mục tiêu nảy, tốn 30 Vàng.',
    atkMult: 1.18,
    speedMult: 1.18,
    goldBonus: -30,
    extraChainTargets: 1,
  },
  {
    id: 'chaos_mystery_bag',
    title: 'Khui Túi Mù Chợ Phiên',
    category: 'CHAOS',
    desc: '+14% sát thương, +85 Vàng và 25% ra thẳng trụ 2 sao.',
    atkMult: 1.14,
    goldBonus: 85,
    doubleStarChance: 0.25,
  },
  {
    id: 'chaos_overclock_router',
    title: 'Kích Sóng Wi-Fi Hết Cỡ',
    category: 'CHAOS',
    desc: '+35% tốc đánh, +2 mục tiêu nảy, nhưng giảm 12% sát thương.',
    atkMult: 0.88,
    speedMult: 1.35,
    extraChainTargets: 2,
  },
  {
    id: 'chaos_nuclear_cooker',
    title: 'Quên Bật Nút Nấu Cơm',
    category: 'CHAOS',
    desc: '+35% sát thương và +50% phản ứng, nhưng tốc đánh giảm 12%.',
    atkMult: 1.35,
    speedMult: 0.88,
    reactionDmgMult: 1.5,
  },
  {
    id: 'chaos_double_spice',
    title: 'Rắc Gấp Đôi Sa Tế',
    category: 'CHAOS',
    desc: '+16% sát thương, +10% tốc đánh và nhân 1.6x sát thương phản ứng.',
    atkMult: 1.16,
    speedMult: 1.1,
    reactionDmgMult: 1.6,
  },
  {
    id: 'chaos_clean_house',
    title: 'Dọn Nhà Đón Khách',
    category: 'CHAOS',
    desc: '+140 Vàng, +10% tốc đánh và giảm 15g phí triệu hồi.',
    speedMult: 1.1,
    goldBonus: 140,
    summonDiscountGold: 15,
  },
  {
    id: 'chaos_all_in',
    title: 'Dốc Hết Vốn Liếng',
    category: 'CHAOS',
    desc: '+20% sát thương, +15% tốc đánh và 25% ra thẳng trụ 2 sao.',
    atkMult: 1.2,
    speedMult: 1.15,
    doubleStarChance: 0.25,
  },
];

export const VOTE_CARD_MAP: Record<string, VoteCardDef> = VOTE_CARDS.reduce(
  (acc, card) => {
    acc[card.id] = card;
    return acc;
  },
  {} as Record<string, VoteCardDef>
);

export function nextWavePreview(chapterId: number, wave: number): string {
  const chapter = CHAPTER_MAP[chapterId] ?? CHAPTER_MAP[1];
  const safeWave = Math.max(1, Math.floor(wave));
  const cleanHint = chapter.bossHint.replace(/!+$/, '');

  if (safeWave >= chapter.waves) {
    return `Boss ${chapter.bossName} (${cleanHint})`;
  }
  if (safeWave % 5 === 0) {
    const miniBossName = chapter.id >= 6 ? 'Capybara Đội Quýt' : 'Mèo Mướp 12 Cân';
    return `Boss ${miniBossName} (${cleanHint})`;
  }
  if (safeWave === 1) {
    return 'Gián Hiphop (Chạy nhanh)';
  }
  if (safeWave === 2) {
    return 'Chuột Ba Lỗ (Lẻn nhanh, giáp nhẹ)';
  }

  const mod = safeWave % 4;
  if (mod === 3) {
    return 'Gián Bay (Né cận chiến)';
  }
  if (mod === 0) {
    return 'Hộp Carton (Máu trâu)';
  }
  if (mod === 1) {
    return 'Đàn Gián & Chuột hỗn hợp';
  }
  return 'Gián Bay & Hộp Carton';
}
