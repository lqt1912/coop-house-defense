import { CHAPTERS, CLUTTER_PROPS, ENEMY_ARCHETYPES, VOTE_CARDS } from '../../../data/chapters';
import { FUSIONS, REACTIONS, WEAPONS } from '../../../data/weapons';
import type {
  CatalogLocaleSchema,
  ChapterTextEntry,
  EnemyTextEntry,
  FusionTextEntry,
  ReactionTextEntry,
  VoteCardTextEntry,
  WeaponTextEntry,
} from '../../types';

const weaponsRecord: Record<string, WeaponTextEntry> = {};
for (const w of WEAPONS) {
  weaponsRecord[w.id] = {
    name: w.name,
    ccSummary: w.ccSummary,
    description: w.description,
    starForms: [
      { name: w.starForms[0].name, title: w.starForms[0].title },
      { name: w.starForms[1].name, title: w.starForms[1].title },
      { name: w.starForms[2].name, title: w.starForms[2].title },
    ],
    passives: { ...w.passives },
  };
}

const fusionsRecord: Record<string, FusionTextEntry> = {};
for (const f of FUSIONS) {
  fusionsRecord[f.id] = {
    name: f.name,
    ultimateName: f.ultimateName,
    ultimateDesc: f.ultimateDesc,
  };
}

const reactionsRecord: Record<string, ReactionTextEntry> = {};
for (const r of REACTIONS) {
  reactionsRecord[r.id] = {
    name: r.name,
    effectSummary: r.effectSummary,
  };
}

const chaptersRecord: Record<string, ChapterTextEntry> = {};
for (const c of CHAPTERS) {
  chaptersRecord[String(c.id)] = {
    name: c.name,
    subtitle: c.subtitle,
    bossName: c.bossName,
    bossHint: c.bossHint,
    hazardDesc: c.hazardDesc,
  };
}

const enemiesRecord: Record<string, EnemyTextEntry> = {};
for (const e of ENEMY_ARCHETYPES) {
  enemiesRecord[e.id] = {
    name: e.name,
    traitSummary: e.traitSummary,
  };
}

const voteCardsRecord: Record<string, VoteCardTextEntry> = {};
for (const card of VOTE_CARDS) {
  voteCardsRecord[card.id] = {
    title: card.title,
    desc: card.desc,
  };
}

const clutterRecord: Record<string, string> = {};
for (const cl of CLUTTER_PROPS) {
  clutterRecord[cl.id] = cl.propName;
}

export const viCatalog: CatalogLocaleSchema = {
  weapons: weaponsRecord,
  fusions: fusionsRecord,
  reactions: reactionsRecord,
  chapters: chaptersRecord,
  enemies: enemiesRecord,
  voteCards: voteCardsRecord,
  clutter: clutterRecord,
  dailyThemes: [
    'Thực Đơn Hôm Nay: Nồi Cá Kho Tiêu',
    'Thực Đơn Hôm Nay: Lẩu Thái Nghi Ngút',
    'Thực Đơn Hôm Nay: Mâm Cơm Nhà Chiều Mưa',
    'Thực Đơn Hôm Nay: Thịt Kho Tàu Trứng Cút',
    'Thực Đơn Hôm Nay: Canh Chua Cá Lóc Đồng',
    'Thực Đơn Hôm Nay: Cơm Tấm Sườn Bì Chả',
    'Thực Đơn Hôm Nay: Bún Bò Huế Sáng Cuối Tuần',
    'Thực Đơn Hôm Nay: Chảo Gà Rang Gừng Nóng Hổi',
    'Thực Đơn Hôm Nay: Bún Đậu Mắm Tôm Giòn Rụm',
    'Thực Đơn Hôm Nay: Phở Bò Tái Nạm Khuya',
    'Thực Đơn Hôm Nay: Cơm Chiên Dưa Bò Bốc Khói',
    'Thực Đơn Hôm Nay: Nồi Lẩu Gà Lá É Ấm Bụng',
  ],
  quests: [
    '1/7 Hoàn thành 60s Tân Thủ',
    '2/7 Nâng 1 vũ khí lên Lv.2 trong Tủ Đồ',
    '3/7 Đánh thắng Chương 1 Phòng Bếp',
    '4/7 Cường hóa Phụ Kiện 1 lần',
    '5/7 Thử 1 trận Ghép Co-op hoặc Tháp Vô Tri',
    '6/7 Xé Túi Mù sưu tầm Skin mới',
    '7/7 Đạt 4 sao Đột Biến trong trận',
  ],
  capyQuotes: [
    'Capy Quýt: Bình tĩnh, chuyện gì khó đã có Nồi Thịt Kho lo!',
    'Capy Quýt: Quýt trên đầu rất thơm, đừng làm rơi nha!',
    'Capy Quýt: Ghép 3 sao Vịt + Quạt để gọi Bão Vịt 4 sao!',
  ],
  elements: {
    HEAT: 'Nhiệt',
    COLD: 'Băng',
    WET: 'Ướt',
    SPICE: 'Cay/Dính',
    SOUND: 'Âm/Điện',
    PHYS: 'Vật Lý',
  },
  rarities: {
    COMMON: 'Thường',
    RARE: 'Hiếm',
    EPIC: 'Sử Thi',
    LEGENDARY: 'Huyền Thoại',
    MYTHIC: 'Thần Thoại',
  },
  gearSlots: {
    HANDLE: 'Tay Cầm',
    SPICE: 'Gia Vị',
    CHARM: 'Bùa May',
  },
};
