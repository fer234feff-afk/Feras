export interface VipLevel {
  level: number;
  totalPoints: number;
  keepPoints: number;
  days: number;
}

export const VIP_LEVELS: VipLevel[] = [
  { level: 1, totalPoints: 500, keepPoints: 200, days: 90 },
  { level: 2, totalPoints: 2500, keepPoints: 600, days: 90 },
  { level: 3, totalPoints: 10500, keepPoints: 2400, days: 90 },
  { level: 4, totalPoints: 30500, keepPoints: 5700, days: 90 },
  { level: 5, totalPoints: 65500, keepPoints: 10000, days: 90 },
  { level: 6, totalPoints: 120500, keepPoints: 15000, days: 90 },
  { level: 7, totalPoints: 210500, keepPoints: 24000, days: 90 },
  { level: 8, totalPoints: 360500, keepPoints: 40000, days: 90 },
  { level: 9, totalPoints: 660500, keepPoints: 80000, days: 90 },
  { level: 10, totalPoints: 1160500, keepPoints: 100000, days: 90 },
  { level: 11, totalPoints: 2160500, keepPoints: 120000, days: 90 },
  { level: 12, totalPoints: 4160500, keepPoints: 200000, days: 90 },
  { level: 13, totalPoints: 7160500, keepPoints: 240000, days: 90 },
  { level: 14, totalPoints: 12160500, keepPoints: 400000, days: 180 },
  { level: 15, totalPoints: 22160500, keepPoints: 600000, days: 180 },
  { level: 16, totalPoints: 42160500, keepPoints: 1200000, days: 180 },
  { level: 17, totalPoints: 82160500, keepPoints: 1600000, days: 180 },
  { level: 18, totalPoints: 182160500, keepPoints: 2400000, days: 180 },
  { level: 19, totalPoints: 322160500, keepPoints: 3600000, days: 365 },
  { level: 20, totalPoints: 482160500, keepPoints: 5000000, days: 365 },
  { level: 21, totalPoints: 682160500, keepPoints: 7500000, days: 365 },
  { level: 22, totalPoints: 800000000, keepPoints: 10000000, days: 365 },
  { level: 23, totalPoints: 950000000, keepPoints: 15000000, days: 365 },
];

export function vipLevelFor(points: number): number {
  let lvl = 0;
  for (const v of VIP_LEVELS) {
    if (points >= v.totalPoints) lvl = v.level;
  }
  return lvl;
}

export interface VipBadgeSpec {
  level: number;
  group: 'green' | 'blue' | 'purple' | 'metal' | 'crimson' | 'legendary';
  groupTitle: string;
  title: string;
  accent: string;
  colors: [string, string];
}

export const VIP_BADGE_CATALOG: VipBadgeSpec[] = [
  { level: 4, group: 'green', groupTitle: 'المجموعة الخضراء', title: 'أخضر زمردي داكن', accent: '#26B86F', colors: ['#26B86F', '#0B5431'] },
  { level: 5, group: 'green', groupTitle: 'المجموعة الخضراء', title: 'أخضر زمردي', accent: '#3CE894', colors: ['#3CE894', '#127545'] },
  { level: 6, group: 'green', groupTitle: 'المجموعة الخضراء', title: 'أخضر زمردي لامع', accent: '#62FFAD', colors: ['#62FFAD', '#1CA35C'] },
  { level: 7, group: 'green', groupTitle: 'المجموعة الخضراء', title: 'أخضر زمردي فاخر', accent: '#4FF5A1', colors: ['#4FF5A1', '#0B6E3D'] },
  { level: 8, group: 'green', groupTitle: 'المجموعة الخضراء', title: 'أخضر زمردي ملكي', accent: '#7DFFBC', colors: ['#7DFFBC', '#148F50'] },

  { level: 9, group: 'blue', groupTitle: 'المجموعة الزرقاء', title: 'أزرق سماوي فاتح', accent: '#6CE0FF', colors: ['#6CE0FF', '#1E8CD4'] },
  { level: 10, group: 'blue', groupTitle: 'المجموعة الزرقاء', title: 'أزرق ملكي داكن', accent: '#4DA6FF', colors: ['#4DA6FF', '#0E42A8'] },
  { level: 11, group: 'blue', groupTitle: 'المجموعة الزرقاء', title: 'بنفسجي مائل للأزرق', accent: '#8E85FF', colors: ['#8E85FF', '#3F35C7'] },

  { level: 12, group: 'purple', groupTitle: 'المجموعة البنفسجية', title: 'بنفسجي ملكي', accent: '#C878FF', colors: ['#C878FF', '#6F1EC2'] },

  { level: 13, group: 'metal', groupTitle: 'المجموعة النحاسية والذهبية', title: 'برونزي نحاسي', accent: '#ED9B61', colors: ['#ED9B61', '#8C441C'] },
  { level: 14, group: 'metal', groupTitle: 'المجموعة النحاسية والذهبية', title: 'ذهبي فاخر', accent: '#FFD95E', colors: ['#FFD95E', '#A87414'] },

  { level: 15, group: 'crimson', groupTitle: 'المجموعة الحمراء والوردية', title: 'أحمر برتقالي', accent: '#FF7D3B', colors: ['#FF7D3B', '#BF2C0E'] },
  { level: 16, group: 'crimson', groupTitle: 'المجموعة الحمراء والوردية', title: 'برغندي ملكي', accent: '#A3163B', colors: ['#A3163B', '#4A0418'] },
  { level: 17, group: 'crimson', groupTitle: 'المجموعة الحمراء والوردية', title: 'فوشي ووردي', accent: '#FF6BD6', colors: ['#FF6BD6', '#B0147D'] },

  { level: 18, group: 'legendary', groupTitle: 'المستوى الملكي', title: 'الشارة الأسطورية', accent: '#FFE47A', colors: ['#FFE47A', '#57178F'] },
  { level: 19, group: 'legendary', groupTitle: 'المستوى الملكي', title: 'التاج الماسي السماوي', accent: '#67E8F9', colors: ['#67E8F9', '#0E3B6E'] },
  { level: 20, group: 'legendary', groupTitle: 'المستوى الملكي', title: 'التاج الإمبراطوري الأعلى', accent: '#FFE885', colors: ['#FFE885', '#9F1239'] },
  { level: 21, group: 'legendary', groupTitle: 'المستوى الملكي', title: 'التاج الوردي الإمبراطوري', accent: '#FF75C3', colors: ['#FF75C3', '#9D174D'] },
  { level: 22, group: 'legendary', groupTitle: 'المستوى الملكي', title: 'العرش البلاتيني المظلم', accent: '#E2E8F0', colors: ['#E2E8F0', '#1E293B'] },
  { level: 23, group: 'legendary', groupTitle: 'المستوى الملكي', title: 'التاج الأسود الملكي', accent: '#FFFFFF', colors: ['#FFFFFF', '#050507'] },
];

export function vipColors(level: number): [string, string] {
  const match = VIP_BADGE_CATALOG.find((item) => item.level === level);
  if (match) return match.colors;
  if (level >= 23) return ['#FFFFFF', '#050507'];
  if (level >= 22) return ['#E2E8F0', '#1E293B'];
  if (level >= 21) return ['#FF75C3', '#9D174D'];
  if (level >= 20) return ['#FFE885', '#9F1239'];
  if (level >= 19) return ['#67E8F9', '#0E3B6E'];
  if (level >= 18) return ['#FFE47A', '#57178F'];
  return ['#C8CDD9', '#6E7485']; // فضي لمستويات V1–V3
}

export function nameColorFor(level: number): string {
  return level <= 0 ? '#F7F3E8' : vipColors(level)[0];
}

export type VipNameEffectTier =
  | 'none'
  | 'silver'
  | 'metallic'
  | 'shimmer'
  | 'glow_shimmer'
  | 'legendary'
  | 'obsidian';

export interface VipNameVisualSpec {
  tier: VipNameEffectTier;
  baseColor: string;
  baseGradient: string;
  highlightColor: string;
  glowFilter?: string;
}

const VIP_NAME_GRADIENTS: Record<number, { base: string; highlight: string; glow: string; glowStrong?: string }> = {
  4: {
    base: 'linear-gradient(135deg, #168A4F 0%, #2BD480 42%, #86F7BC 52%, #26B86F 64%, #127040 100%)',
    highlight: 'rgba(204, 255, 228, 0.72)',
    glow: 'drop-shadow(0 1px 4px rgba(38, 184, 111, 0.32))',
  },
  5: {
    base: 'linear-gradient(135deg, #189456 0%, #3CE894 40%, #A8FFD4 52%, #29C478 66%, #147846 100%)',
    highlight: 'rgba(214, 255, 234, 0.76)',
    glow: 'drop-shadow(0 1px 4px rgba(60, 232, 148, 0.35))',
  },
  6: {
    base: 'linear-gradient(135deg, #21AD63 0%, #62FFAD 42%, #C9FFE2 52%, #3EE08D 65%, #1B9655 100%)',
    highlight: 'rgba(224, 255, 239, 0.8)',
    glow: 'drop-shadow(0 1px 5px rgba(98, 255, 173, 0.38))',
  },
  7: {
    base: 'linear-gradient(135deg, #12854B 0%, #4FF5A1 40%, #BCFFDD 51%, #2BCE7C 64%, #0E6E3E 100%)',
    highlight: 'rgba(218, 255, 236, 0.78)',
    glow: 'drop-shadow(0 1px 5px rgba(79, 245, 161, 0.38))',
  },
  8: {
    base: 'linear-gradient(135deg, #199E59 0%, #7DFFBC 40%, #DCFFED 52%, #47E392 65%, #137D46 100%)',
    highlight: 'rgba(232, 255, 243, 0.82)',
    glow: 'drop-shadow(0 1px 6px rgba(125, 255, 188, 0.42))',
  },
  9: {
    base: 'linear-gradient(135deg, #2496DE 0%, #6CE0FF 40%, #D4F7FF 52%, #48C8F5 65%, #1B7AC2 100%)',
    highlight: 'rgba(225, 249, 255, 0.82)',
    glow: 'drop-shadow(0 1px 6px rgba(108, 224, 255, 0.42))',
  },
  10: {
    base: 'linear-gradient(135deg, #1E6BE6 0%, #5EB4FF 42%, #C4E6FF 52%, #3E92F2 65%, #1652BD 100%)',
    highlight: 'rgba(218, 240, 255, 0.82)',
    glow: 'drop-shadow(0 1px 6px rgba(77, 166, 255, 0.44))',
  },
  11: {
    base: 'linear-gradient(135deg, #564BE8 0%, #8E85FF 36%, #ABA4FF 52%, #7D73F5 70%, #483ED1 100%)',
    highlight: 'rgba(232, 229, 255, 0.88)',
    glow: 'drop-shadow(0 0 5px rgba(142, 133, 255, 0.48))',
  },
  12: {
    base: 'linear-gradient(135deg, #832CD9 0%, #C878FF 36%, #DA9EFF 52%, #B25CF2 70%, #7320C4 100%)',
    highlight: 'rgba(246, 227, 255, 0.9)',
    glow: 'drop-shadow(0 0 5px rgba(200, 120, 255, 0.5))',
  },
  13: {
    base: 'linear-gradient(135deg, #AD5826 0%, #ED9B61 36%, #F7B786 52%, #DC854B 70%, #94461B 100%)',
    highlight: 'rgba(255, 236, 217, 0.9)',
    glow: 'drop-shadow(0 0 5px rgba(237, 155, 97, 0.5))',
  },
  14: {
    base: 'linear-gradient(135deg, #C48B1B 0%, #FFD95E 35%, #FFE78E 52%, #EAB534 70%, #AD7814 100%)',
    highlight: 'rgba(255, 249, 214, 0.92)',
    glow: 'drop-shadow(0 0 6px rgba(255, 217, 94, 0.54))',
  },
  15: {
    base: 'linear-gradient(135deg, #D13313 0%, #FF7D3B 35%, #FFA65C 52%, #F05A22 70%, #C22A0E 100%)',
    highlight: 'rgba(255, 238, 209, 0.94)',
    glow: 'drop-shadow(0 0 5px rgba(255, 125, 59, 0.62)) drop-shadow(0 0 11px rgba(255, 78, 24, 0.34))',
  },
  16: {
    base: 'linear-gradient(128deg, #4A0418 0%, #9E193E 22%, #E5B974 44%, #C92A54 62%, #F6DCE3 74%, #6D0A26 100%)',
    highlight: 'rgba(255, 240, 206, 0.98)',
    glow: 'drop-shadow(0 0 7px rgba(184, 29, 70, 0.8)) drop-shadow(0 0 15px rgba(229, 185, 116, 0.36)) drop-shadow(0 1px 6px rgba(0, 0, 0, 0.78))',
  },
  17: {
    base: 'linear-gradient(135deg, #C41A8E 0%, #FF6BD6 35%, #FF9CE3 52%, #EB3FC0 70%, #AD147A 100%)',
    highlight: 'rgba(255, 227, 248, 0.95)',
    glow: 'drop-shadow(0 0 6px rgba(255, 107, 214, 0.66)) drop-shadow(0 0 13px rgba(217, 38, 166, 0.38))',
  },
  18: {
    base: 'linear-gradient(128deg, #D9961A 0%, #FFE47A 26%, #BF74FF 49%, #FFD44A 74%, #A45EE5 100%)',
    highlight: 'rgba(255, 250, 212, 0.96)',
    glow: 'drop-shadow(0 0 5px rgba(255, 224, 122, 0.7)) drop-shadow(0 0 12px rgba(168, 85, 247, 0.4))',
  },
  19: {
    base: 'linear-gradient(128deg, #0EA5E9 0%, #A5F3FC 26%, #FFE47A 50%, #38BDF8 74%, #1D4ED8 100%)',
    highlight: 'rgba(236, 254, 255, 0.98)',
    glow: 'drop-shadow(0 0 6px rgba(103, 232, 249, 0.78)) drop-shadow(0 0 14px rgba(56, 189, 248, 0.45))',
  },
  20: {
    base: 'linear-gradient(128deg, #FFE885 0%, #FFF7D6 22%, #FF5C93 48%, #FFD44A 72%, #A855F7 100%)',
    highlight: 'rgba(255, 252, 230, 0.99)',
    glow: 'drop-shadow(0 0 7px rgba(255, 232, 133, 0.84)) drop-shadow(0 0 16px rgba(255, 79, 163, 0.52))',
  },
  21: {
    base: 'linear-gradient(128deg, #FF75C3 0%, #FFE4F2 24%, #FF3D9A 48%, #FDE047 72%, #EC4899 100%)',
    highlight: 'rgba(255, 240, 250, 0.99)',
    glow: 'drop-shadow(0 0 8px rgba(255, 117, 195, 0.88)) drop-shadow(0 0 18px rgba(236, 72, 153, 0.56))',
  },
  22: {
    base: 'linear-gradient(128deg, #FFFFFF 0%, #CBD5E1 28%, #F8FAFC 48%, #94A3B8 72%, #E2E8F0 100%)',
    highlight: 'rgba(255, 255, 255, 0.99)',
    glow: 'drop-shadow(0 0 8px rgba(226, 232, 240, 0.85)) drop-shadow(0 1px 6px rgba(15, 23, 42, 0.65))',
  },
  23: {
    base: 'linear-gradient(128deg, #FFFFFF 0%, #E5E7EB 26%, #A1A1AA 46%, #FFFFFF 66%, #D4D4D8 84%, #FFFFFF 100%)',
    highlight: 'rgba(255, 255, 255, 1)',
    glow: 'drop-shadow(0 0 9px rgba(255, 255, 255, 0.92)) drop-shadow(0 1px 8px rgba(0, 0, 0, 0.9))',
  },
};

export function vipNameVisualFor(level: number): VipNameVisualSpec {
  if (level <= 0) {
    return {
      tier: 'none',
      baseColor: '#F7F3E8',
      baseGradient: '',
      highlightColor: '',
    };
  }
  const clamped = Math.min(23, Math.max(1, Math.floor(level)));
  if (clamped <= 3) {
    return {
      tier: 'silver',
      baseColor: '#D6DCE8',
      baseGradient: 'linear-gradient(135deg, #9EA7B8 0%, #E3E8F2 45%, #FFFFFF 54%, #8F98AA 100%)',
      highlightColor: 'rgba(255, 255, 255, 0.72)',
      glowFilter: 'drop-shadow(0 1px 2px rgba(200, 205, 217, 0.25))',
    };
  }

  const preset = VIP_NAME_GRADIENTS[clamped] || VIP_NAME_GRADIENTS[23];
  const tier: VipNameEffectTier =
    clamped >= 23
      ? 'obsidian'
      : clamped >= 18
        ? 'legendary'
        : clamped >= 15
          ? 'glow_shimmer'
          : clamped >= 11
            ? 'shimmer'
            : 'metallic';

  return {
    tier,
    baseColor: vipColors(clamped)[0],
    baseGradient: preset.base,
    highlightColor: preset.highlight,
    glowFilter: preset.glow,
  };
}

export interface VipTierPerkDetail {
  rankTitle: string;
  entryBanner: string;
  chatBubbleUnlock: string;
  highlightSeat: string;
  perks: string[];
}

export function vipTierPerksFor(level: number): VipTierPerkDetail {
  const lvl = Math.max(0, Math.min(23, Math.floor(level)));
  if (lvl >= 23) {
    return {
      rankTitle: 'التاج الأسود الملكي — أوبسيديان',
      entryBanner: 'موكب الأوبسيديان الأسود والأبيض + تاج سباعي متوهج بالأبيض النقي',
      chatBubbleUnlock: 'فقاعة دردشة سوداء فاخرة (أوبسيديان) بإطار أبيض مضيء',
      highlightSeat: 'هالة الأوبسيديان الخماسية مع موجات وتوهج أبيض نقي',
      perks: [
        'الشارة السوداء الأسطورية VIP 23 بتاج سباعي وإطار أبيض نقي عالي الفخامة',
        'موكب دخول ملكي بالأسود والأبيض يهيمن على أجواء الغرفة للجميع',
        'فقاعة دردشة سوداء حصرية وموجات صوتية خماسية بتوهج أبيض ساطع',
        'أعلى رتبة هيبة في التطبيق بصلاحية كاملة 365 يوماً وأقصى أولوية ظهور',
      ],
    };
  }
  if (lvl >= 22) {
    return {
      rankTitle: 'العرش البلاتيني المظلم',
      entryBanner: 'موكب الفارس البلاتيني + تاج فضي مصقول بالأوبسيديان',
      chatBubbleUnlock: 'فقاعة دردشة بلاتينية داكنة بإطار فضي متوهج',
      highlightSeat: 'هالة موجات بلاتينية رباعية الحلقات',
      perks: [
        'الشارة البلاتينية الداكنة VIP 22 بتاج فضي مصقول وحواف كربونية',
        'بنر دخول بلاتيني مهيب يلفت الأنظار فور دخول الغرفة',
        'موجات صوتية بلاتينية وفقاعة دردشة داكنة حصرية',
        'صلاحية كاملة لمدة 365 يوماً وأولوية قصوى في جميع القوائم',
      ],
    };
  }
  if (lvl >= 21) {
    return {
      rankTitle: 'التاج الوردي الإمبراطوري',
      entryBanner: 'موكب الورود الماسية + تاج وردي خماسي مرصّع',
      chatBubbleUnlock: 'فقاعة دردشة وردية فاخرة بإطار ماسي متوهج',
      highlightSeat: 'هالة موجات وردية خماسية وبريق الكريستال',
      perks: [
        'الشارة الوردية الإمبراطورية VIP 21 بتاج وردي ذهبي مرصع بالماس',
        'موكب دخول وردي فاخر يضيء الغرفة لجميع المتواجدين عند الانضمام',
        'هالة موجات صوتية وردية متلألئة وفقاعة دردشة وردية حصرية',
        'صلاحية كاملة لمدة 365 يوماً وأقصى أولوية ظهور في التطبيق',
      ],
    };
  }
  if (lvl >= 20) {
    return {
      rankTitle: 'السيادة الإمبراطورية الأبدية',
      entryBanner: 'موكب القمة الإمبراطوري + تاج خماسي مرصّع بالجواهر',
      chatBubbleUnlock: 'فقاعة دردشة إمبراطورية قرمزية وذهبية متوهجة',
      highlightSeat: 'هالة القمة رباعية الحلقات وبريق النجوم الماسية',
      perks: [
        'الشارة الإمبراطورية العليا VIP 20 بتاج خماسي مرصع وتدرج ذهبي وقرمزي',
        'أعلى بنر دخول إمبراطوري يضيء ساحة الغرفة لجميع المتواجدين',
        'هالة موجات صوت رباعية الحلقات وفقاعة دردشة قرمزية مذهّبة حصرية',
        'صلاحية كاملة لمدة 365 يوماً وأقصى أولوية ظهور في كل القوائم',
      ],
    };
  }
  if (lvl >= 19) {
    return {
      rankTitle: 'التاج الماسي السماوي',
      entryBanner: 'موكب الشفق الماسي السماوي + تاج بلاتيني ثلاثي الأبعاد',
      chatBubbleUnlock: 'فقاعة دردشة ماسية سماوية بإطار بلاتيني مضيء',
      highlightSeat: 'هالة موجات بلورية رباعية الحلقات',
      perks: [
        'الشارة الملكية VIP 19 بتاج ماسي بلاتيني وتدرج سماوي متوهج',
        'بنر دخول ماسي فاخر يلفت الأنظار فور دخولك أي غرفة صوتية',
        'موجات صوتية بلورية رباعية الحلقات وفقاعة دردشة سماوية حصرية',
        'صلاحية ممتدة 365 يوماً وأولوية قصوى في قوائم المتحدثين',
      ],
    };
  }
  if (lvl >= 18) {
    return {
      rankTitle: 'التاج الإمبراطوري الأسطوري',
      entryBanner: 'شريط دخول ملكي مزدوج + تاج ثلاثي الأبعاد',
      chatBubbleUnlock: 'فقاعة دردشة ذهبية وبنفسجية فاخرة',
      highlightSeat: 'هالة موجات صوتية متعددة الحلقات',
      perks: [
        'الشارة الأسطورية VIP 18 بتاج ثلاثي الأبعاد وتدرج ذهبي وبنفسجي',
        'بنر دخول أسطوري يظهر لجميع المتواجدين عند دخول الغرفة',
        'أعلى هالة موجات صوت متعددة الحلقات وفقاعة دردشة حصرية',
        'صلاحية 180 يوماً وأعلى أولوية ظهور في جميع القوائم والفعاليات',
      ],
    };
  }
  if (lvl >= 15) {
    return {
      rankTitle: 'نخبة الياقوت القرمزي',
      entryBanner: 'دخول الشهاب الملكي المتوهج',
      chatBubbleUnlock: 'فقاعة دردشة قرمزية بإضاءة نيون',
      highlightSeat: 'موجات صوتية متقدمة ومضيئة',
      perks: [
        'شارة VIP حمراء ووردية فاخرة بحواف ذهبية ثلاثية الأبعاد',
        'بنر دخول الشهاب الملكي تلقائياً في الغرف الصوتية',
        'فقاعة دردشة مميزة وإضاءة متدرجة للاسم في المحادثات',
        'صلاحية 180 يوماً لكل دورة تجديد',
      ],
    };
  }
  if (lvl >= 13) {
    return {
      rankTitle: 'طبقة الذهب والبرونز الملكي',
      entryBanner: lvl >= 14 ? 'دخول الشهاب الملكي المتوهج' : 'دخول الصقر الذهبي اللامع',
      chatBubbleUnlock: 'فقاعة دردشة معدنية فاخرة',
      highlightSeat: 'موجات صوت معدنية متناغمة',
      perks: [
        'شارة VIP نحاسية برونزية (V13) أو ذهبية فاخرة (V14)',
        'تدرج اسم معدني متحرك يلفت الأنظار في المقاعد والشات',
        'أولوية متقدمة في قوائم المتحدثين والمجتمع',
        'صلاحية تصل إلى 180 يوماً في المستوى V14',
      ],
    };
  }
  if (lvl >= 11) {
    return {
      rankTitle: 'سفراء البنفسج واللازورد',
      entryBanner: 'دخول الصقر الذهبي الفاخر',
      chatBubbleUnlock: 'فقاعة دردشة بنفسجية بإطار مضيء',
      highlightSeat: 'موجات صوتية متدرجة عالية الوضوح',
      perks: [
        'تدرج اسم لامع متحرك (Shimmer) في الغرف والملفات',
        'فقاعة دردشة بإطار بلوري مخصص من VIP 11 فما فوق',
        'بنر دخول مميز في الغرف الصوتية مع شارة VIP بارزة',
        'صلاحية 90 يوماً قابلة للتمديد بنقاط الحفاظ',
      ],
    };
  }
  if (lvl >= 7) {
    return {
      rankTitle: 'أعيان الزمرد والياقوت',
      entryBanner: 'شريط انضمام الصقر الذهبي في الغرف',
      chatBubbleUnlock: 'فقاعة دردشة ملونة بإطار VIP 7+',
      highlightSeat: 'موجات صوت خضراء/سماوية حية',
      perks: [
        'تفعيل فقاعة الدردشة الملونة داخل الغرف ابتداءً من VIP 7',
        'تفعيل بنر الدخول الفاخر تلقائياً عند دخول الغرف الصوتية',
        'شارة زمردية أو سماوية متدرجة مع موجات صوت ملونة',
        'صلاحية 90 يوماً لكل مستوى',
      ],
    };
  }
  if (lvl >= 4) {
    return {
      rankTitle: 'عضوية الزمرد',
      entryBanner: 'إبراز الانضمام الزمردي في قائمة الغرفة',
      chatBubbleUnlock: 'يُفتح من VIP 7',
      highlightSeat: 'موجات صوتية زمردية متدرجة',
      perks: [
        'شارة VIP زمردية فاخرة بإطار ذهبي ثلاثي الأبعاد',
        'لون اسم زمردي مميز وموجات صوتية خضراء على المايك',
        'صلاحية 90 يوماً قابلة للتمديد',
      ],
    };
  }
  return {
    rankTitle: lvl === 0 ? 'عضو جديد' : 'العضوية الفضية',
    entryBanner: 'يُفتح من VIP 7 أو عبر اقتناء تأثير دخول',
    chatBubbleUnlock: 'يُفتح من VIP 7',
    highlightSeat: 'موجات صوتية فضية أساسية',
    perks: [
      'شارة VIP فضية بجانب الاسم في الملف الشخصي والغرف',
      'احتساب فوري لنقاط VIP مع كل شحنة أو إرسال هدية',
      'صلاحية 90 يوماً لكل مستوى من V1 إلى V3',
    ],
  };
}

export function vipChatBubbleStyle(level: number): React.CSSProperties | undefined {
  if (level < 7) return undefined;
  const clamped = Math.min(23, Math.floor(level));
  const [c1, c2] = vipColors(clamped);

  if (clamped >= 23) {
    return {
      background:
        'linear-gradient(128deg, rgba(4, 4, 6, 0.97) 0%, rgba(24, 24, 28, 0.95) 52%, rgba(0, 0, 0, 0.99) 100%)',
      border: '1px solid rgba(255, 255, 255, 0.72)',
      boxShadow:
        '0 4px 22px rgba(0, 0, 0, 0.85), 0 0 16px rgba(255, 255, 255, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.42), inset 0 -1px 0 rgba(255, 255, 255, 0.14)',
    };
  }
  if (clamped >= 22) {
    return {
      background:
        'linear-gradient(125deg, rgba(15, 23, 42, 0.94) 0%, rgba(51, 65, 85, 0.35) 52%, rgba(9, 11, 18, 0.95) 100%)',
      border: '1px solid rgba(226, 232, 240, 0.5)',
      boxShadow: '0 2px 18px rgba(148, 163, 184, 0.22), inset 0 1px 0 rgba(248, 250, 252, 0.25)',
    };
  }
  if (clamped >= 21) {
    return {
      background:
        'linear-gradient(125deg, rgba(255, 117, 195, 0.22) 0%, rgba(236, 72, 153, 0.17) 52%, rgba(28, 11, 24, 0.92) 100%)',
      border: '1px solid rgba(255, 117, 195, 0.55)',
      boxShadow: '0 2px 18px rgba(255, 117, 195, 0.2), 0 0 12px rgba(253, 224, 71, 0.12), inset 0 1px 0 rgba(255, 228, 242, 0.24)',
    };
  }
  if (clamped >= 20) {
    return {
      background:
        'linear-gradient(125deg, rgba(255, 232, 133, 0.2) 0%, rgba(255, 79, 163, 0.16) 52%, rgba(18, 12, 26, 0.92) 100%)',
      border: '1px solid rgba(255, 232, 133, 0.5)',
      boxShadow: '0 2px 18px rgba(255, 212, 74, 0.18), 0 0 12px rgba(255, 79, 163, 0.14), inset 0 1px 0 rgba(255, 248, 214, 0.2)',
    };
  }
  if (clamped >= 19) {
    return {
      background:
        'linear-gradient(125deg, rgba(103, 232, 249, 0.18) 0%, rgba(37, 99, 235, 0.16) 55%, rgba(15, 22, 38, 0.9) 100%)',
      border: '1px solid rgba(103, 232, 249, 0.45)',
      boxShadow: '0 2px 16px rgba(103, 232, 249, 0.16), inset 0 1px 0 rgba(224, 249, 255, 0.18)',
    };
  }
  if (clamped >= 18) {
    return {
      background:
        'linear-gradient(125deg, rgba(255, 224, 122, 0.16) 0%, rgba(155, 93, 229, 0.14) 55%, rgba(28, 28, 36, 0.88) 100%)',
      border: '1px solid rgba(255, 224, 122, 0.38)',
      boxShadow: '0 2px 14px rgba(255, 212, 74, 0.12), inset 0 1px 0 rgba(255, 244, 194, 0.14)',
    };
  }
  if (clamped === 16) {
    return {
      background:
        'linear-gradient(130deg, rgba(92, 7, 32, 0.92) 0%, rgba(163, 22, 59, 0.48) 46%, rgba(36, 4, 15, 0.95) 100%)',
      border: '1px solid rgba(229, 185, 116, 0.56)',
      boxShadow:
        '0 3px 16px rgba(163, 22, 59, 0.32), 0 0 10px rgba(229, 185, 116, 0.14), inset 0 1px 0 rgba(255, 232, 190, 0.28)',
    };
  }
  if (clamped >= 15) {
    return {
      background: `linear-gradient(125deg, ${c1}24 0%, ${c2}1c 58%, rgba(255,255,255,0.05) 100%)`,
      border: `1px solid ${c1}48`,
      boxShadow: `0 2px 12px ${c1}18`,
    };
  }
  if (clamped >= 11) {
    return {
      background: `linear-gradient(125deg, ${c1}1a 0%, ${c2}12 65%, rgba(255,255,255,0.05) 100%)`,
      border: `1px solid ${c1}36`,
    };
  }
  return {
    background: `linear-gradient(125deg, ${c1}14 0%, rgba(255,255,255,0.065) 100%)`,
    border: `1px solid ${c1}26`,
  };
}

import { auth } from '../firebase';

export const ADMIN_EMAIL = 'fer234feff@gmail.com';

export function isAppAdmin(
  profile: UserProfile | null | undefined,
  email?: string | null
): boolean {
  const currentUser = auth.currentUser;
  const emailVerified = Boolean(currentUser?.emailVerified);
  if (profile?.role === 'admin' && emailVerified) return true;
  if (emailVerified) {
    if (email && email.trim().toLowerCase() === ADMIN_EMAIL) return true;
    try {
      if (currentUser?.email && currentUser.email.trim().toLowerCase() === ADMIN_EMAIL) {
        return true;
      }
    } catch {
      // ignore
    }
  }
  return false;
}

export type PublicIdLength = 3 | 4 | 5 | 6 | 8 | 10;

export const PUBLIC_ID_LENGTH_OPTIONS: readonly PublicIdLength[] = [3, 4, 5, 6, 8, 10] as const;
export const DEFAULT_PUBLIC_ID_LENGTH: PublicIdLength = 6;

export type PublicIdStyleId =
  | 'default'
  | 'silver'
  | 'gold'
  | 'purple'
  | 'blue'
  | 'pink'
  | 'green'
  | 'monochrome';

export interface PublicIdStyleSpec {
  id: PublicIdStyleId;
  label: string;
  previewSwatch: string;
}

export const PUBLIC_ID_STYLES: readonly PublicIdStyleSpec[] = [
  { id: 'default', label: 'افتراضي', previewSwatch: '#94A3B8' },
  { id: 'silver', label: 'فضي', previewSwatch: '#E2E8F0' },
  { id: 'gold', label: 'ذهبي', previewSwatch: '#F5B82E' },
  { id: 'purple', label: 'بنفسجي', previewSwatch: '#A78BFA' },
  { id: 'blue', label: 'أزرق', previewSwatch: '#60A5FA' },
  { id: 'pink', label: 'وردي', previewSwatch: '#F472B6' },
  { id: 'green', label: 'أخضر', previewSwatch: '#22C55E' },
  { id: 'monochrome', label: 'أبيض وأسود', previewSwatch: '#FFFFFF' },
] as const;

export function resolvePublicIdStyle(styleId?: string | null): PublicIdStyleSpec {
  const found = PUBLIC_ID_STYLES.find((s) => s.id === styleId);
  return found || PUBLIC_ID_STYLES[0];
}

export function isNonRandomPublicId(publicId: number | string | null | undefined): boolean {
  const clean = String(publicId ?? '').replace(/\D/g, '');
  if (!clean) return false;
  // 1-4 digit rare IDs
  if (clean.length <= 4) return true;
  // 3+ consecutive identical digits anywhere (e.g., 9999872, 77712, 10005, 888888)
  if (/(\d)\1{2,}/.test(clean)) return true;
  // Clean round multiples of 1000 (e.g., 10000, 50000, 200000)
  if (/000$/.test(clean)) return true;
  // Repeating pairs (e.g., 112233, 445566, 121212)
  if (/^(\d\d)\1+$/.test(clean) || /^(\d\d\d)\1+$/.test(clean)) return true;
  if (/(\d)\1(\d)\2/.test(clean)) return true;
  // Palindrome (e.g., 123321, 90009)
  if (clean === clean.split('').reverse().join('')) return true;
  // Ascending or descending 4+ sequential runs (e.g., 1234, 654321)
  const runs = '0123456789|9876543210';
  for (let i = 0; i <= clean.length - 4; i++) {
    if (runs.includes(clean.slice(i, i + 4))) return true;
  }
  return false;
}

export interface PublicIdSettings {
  defaultLength: PublicIdLength;
  defaultStyle: PublicIdStyleId;
  updatedBy: string;
  updatedAt?: unknown;
}

export type StaffBadgeId =
  | 'none'
  | 'founder'
  | 'director'
  | 'admin_official'
  | 'supervisor'
  | 'support'
  | 'events';

export interface StaffBadgeSpec {
  id: Exclude<StaffBadgeId, 'none'>;
  title: string;
  subtitle: string;
  accentHex: string;
  secondaryHex: string;
  bgCss: string;
  borderCss: string;
  glowCss: string;
  textHex: string;
  icon: 'crown' | 'shield_crown' | 'shield_check' | 'star_shield' | 'headset' | 'sparkles';
  sealLabel: string;
  rankCode: string;
  titleGradientCss: string;
  titlePresets: string[];
}

export const STAFF_BADGE_CATALOG: StaffBadgeSpec[] = [
  {
    id: 'founder',
    title: 'مؤسس التطبيق',
    subtitle: 'شارة سيادية معتمدة من القيادة العليا',
    accentHex: '#FFE293',
    secondaryHex: '#C68214',
    bgCss: 'linear-gradient(128deg, #161004 0%, #3E2707 42%, #593609 56%, #140D03 100%)',
    borderCss: 'linear-gradient(120deg, #FFF8DC 0%, #F5B82E 28%, #FFE8A3 54%, #B45309 78%, #FFE082 100%)',
    glowCss: '0 0 26px rgba(245, 184, 46, 0.44), 0 0 10px rgba(255, 232, 163, 0.22), 0 10px 28px rgba(0,0,0,0.65)',
    textHex: '#FFF6CF',
    icon: 'crown',
    sealLabel: 'سيادي',
    rankCode: 'SOVEREIGN',
    titleGradientCss: 'linear-gradient(180deg, #FFFFFF 0%, #FFE8A3 48%, #E0A42A 100%)',
    titlePresets: ['المؤسس العام', 'مالك التطبيق', 'القيادة العليا'],
  },
  {
    id: 'director',
    title: 'الإدارة العليا',
    subtitle: 'بنر قيادي ملكي معتمد داخل التطبيق',
    accentHex: '#E5B974',
    secondaryHex: '#8C1538',
    bgCss: 'linear-gradient(128deg, #1E030B 0%, #56081F 44%, #7A1030 58%, #180209 100%)',
    borderCss: 'linear-gradient(120deg, #FFF2D0 0%, #E5B974 28%, #C92A54 56%, #5C0720 80%, #E5B974 100%)',
    glowCss: '0 0 26px rgba(184, 29, 70, 0.48), 0 0 12px rgba(229, 185, 116, 0.22), 0 10px 28px rgba(0,0,0,0.68)',
    textHex: '#FFF0DC',
    icon: 'shield_crown',
    sealLabel: 'قيادي',
    rankCode: 'EXECUTIVE',
    titleGradientCss: 'linear-gradient(180deg, #FFF8EC 0%, #F2D29B 50%, #D99B58 100%)',
    titlePresets: ['رئيس الإدارة العليا', 'نائب المدير العام', 'المدير التنفيذي'],
  },
  {
    id: 'admin_official',
    title: 'إدارة رسمية',
    subtitle: 'حساب إداري موثّق ومعتمد رسمياً',
    accentHex: '#7CE8FF',
    secondaryHex: '#0284C7',
    bgCss: 'linear-gradient(128deg, #041524 0%, #0A3C5C 46%, #0D4F77 58%, #04121E 100%)',
    borderCss: 'linear-gradient(120deg, #ECFEFF 0%, #38BDF8 32%, #A5F3FC 58%, #0369A1 84%, #67E8F9 100%)',
    glowCss: '0 0 24px rgba(56, 189, 248, 0.42), 0 10px 26px rgba(0,0,0,0.62)',
    textHex: '#E6F9FF',
    icon: 'shield_check',
    sealLabel: 'موثّق',
    rankCode: 'OFFICIAL',
    titleGradientCss: 'linear-gradient(180deg, #FFFFFF 0%, #B8F2FF 52%, #38BDF8 100%)',
    titlePresets: ['مدير العمليات', 'رئيس القسم الإداري', 'إداري معتمد'],
  },
  {
    id: 'supervisor',
    title: 'مراقب عام',
    subtitle: 'إشراف وتنظيم الغرف والمجتمع',
    accentHex: '#7CF2BE',
    secondaryHex: '#059669',
    bgCss: 'linear-gradient(128deg, #031A13 0%, #0A4634 46%, #0D5942 58%, #03140F 100%)',
    borderCss: 'linear-gradient(120deg, #ECFDF5 0%, #34D399 34%, #A7F3D0 60%, #047857 84%, #6EE7B7 100%)',
    glowCss: '0 0 24px rgba(52, 211, 153, 0.4), 0 10px 26px rgba(0,0,0,0.62)',
    textHex: '#E6FFF4',
    icon: 'star_shield',
    sealLabel: 'إشرافي',
    rankCode: 'SUPERVISOR',
    titleGradientCss: 'linear-gradient(180deg, #FFFFFF 0%, #A7F3D0 52%, #10B981 100%)',
    titlePresets: ['رئيس الرقابة العامة', 'مراقب الغرف الصوتية', 'مشرف عام معتمد'],
  },
  {
    id: 'support',
    title: 'الدعم الفني',
    subtitle: 'فريق مساعدة الأعضاء الرسمي',
    accentHex: '#A5CCFF',
    secondaryHex: '#2563EB',
    bgCss: 'linear-gradient(128deg, #081229 0%, #173073 46%, #1D3E91 58%, #070F22 100%)',
    borderCss: 'linear-gradient(120deg, #EFF6FF 0%, #60A5FA 34%, #BFDBFE 60%, #1D4ED8 84%, #93C5FD 100%)',
    glowCss: '0 0 22px rgba(96, 165, 250, 0.4), 0 10px 26px rgba(0,0,0,0.62)',
    textHex: '#EAF2FF',
    icon: 'headset',
    sealLabel: 'دعم رسمي',
    rankCode: 'SUPPORT',
    titleGradientCss: 'linear-gradient(180deg, #FFFFFF 0%, #BFDBFE 52%, #60A5FA 100%)',
    titlePresets: ['قائد فريق الدعم', 'أخصائي خدمة الأعضاء', 'دعم فني مباشر'],
  },
  {
    id: 'events',
    title: 'إدارة الفعاليات',
    subtitle: 'تنظيم المسابقات والبطولات الرسمية',
    accentHex: '#E9D5FF',
    secondaryHex: '#9333EA',
    bgCss: 'linear-gradient(128deg, #160726 0%, #44166B 44%, #5B1D8C 58%, #120520 100%)',
    borderCss: 'linear-gradient(120deg, #FAF5FF 0%, #C084FC 30%, #FDE68A 58%, #7E22CE 84%, #E9D5FF 100%)',
    glowCss: '0 0 24px rgba(192, 132, 252, 0.44), 0 10px 26px rgba(0,0,0,0.64)',
    textHex: '#F7EFFF',
    icon: 'sparkles',
    sealLabel: 'فعاليات',
    rankCode: 'EVENTS',
    titleGradientCss: 'linear-gradient(180deg, #FFFFFF 0%, #E9D5FF 48%, #FDE68A 100%)',
    titlePresets: ['رئيس الفعاليات', 'منظم البطولات الرسمية', 'إدارة المسابقات'],
  },
];

export function resolveStaffBadge(
  badgeId?: string | null,
  customTitle?: string | null
): (StaffBadgeSpec & { displayTitle: string }) | null {
  if (!badgeId || badgeId === 'none') return null;
  const spec = STAFF_BADGE_CATALOG.find((item) => item.id === badgeId);
  if (!spec) return null;
  const trimmed = (customTitle || '').trim();
  return {
    ...spec,
    displayTitle: trimmed.length > 0 ? trimmed.slice(0, 32) : spec.title,
  };
}

export interface UserProfile {
  id: string;
  publicId: number;
  publicIdStyle?: PublicIdStyleId;
  displayName: string;
  avatarUrl: string;
  coverUrl?: string;
  bio: string;
  vipPoints: number;
  activeFrameId: string;
  activeEntryEffectId: string;
  staffBadgeId?: StaffBadgeId;
  staffBadgeTitle?: string;
  role: 'member' | 'moderator' | 'admin';
  isBanned: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserFollow {
  id: string;
  followerId: string;
  targetId: string;
  createdAt?: unknown;
}

export type SubscriptionTier = 'none' | 'gold' | 'platinum' | 'diamond';

export interface WalletData {
  userId: string;
  balance: number;
  subscriptionTier: SubscriptionTier;
  subscriptionExpiresAtMs: number;
  lastDailyClaimDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type:
    | 'topup'
    | 'subscription'
    | 'daily_bonus'
    | 'gift_sent'
    | 'gift_received'
    | 'store_purchase'
    | 'game_win'
    | 'game_bet'
    | 'daily_checkin'
    | 'relation_reward';
  amount: number;
  title: string;
  details: string;
  createdAt?: unknown;
}

export interface CoinPack {
  productId: string;
  coins: number;
  price: string;
  vipBonus: number;
}

export const COIN_PACKS: CoinPack[] = [
  { productId: 'fff.coins.099', coins: 33750, price: '0.99 $', vipBonus: 500 },
  { productId: 'fff.coins.499', coins: 176850, price: '4.99 $', vipBonus: 2500 },
  { productId: 'fff.coins.999', coins: 369450, price: '9.99 $', vipBonus: 8000 },
  { productId: 'fff.coins.1999', coins: 755550, price: '19.99 $', vipBonus: 20000 },
  { productId: 'fff.coins.4999', coins: 1928700, price: '49.99 $', vipBonus: 55000 },
  { productId: 'fff.coins.9999', coins: 4018050, price: '99.99 $', vipBonus: 120000 },
];

export interface SubscriptionPlan {
  tier: Exclude<SubscriptionTier, 'none'>;
  name: string;
  monthly: number;
  instant: number;
  daily: number;
  price: string;
  vipBonus: number;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  { tier: 'gold', name: 'باس', monthly: 630000, instant: 180000, daily: 15000, price: '9.99 $', vipBonus: 5000 },
  { tier: 'platinum', name: 'بلس', monthly: 2350000, instant: 700000, daily: 55000, price: '19.99 $', vipBonus: 18000 },
  { tier: 'diamond', name: 'ماكس', monthly: 5800000, instant: 1900000, daily: 130000, price: '49.99 $', vipBonus: 50000 },
];

export type RoomSeatPermission = 'all' | 'members';
export type RoomChatPermission = 'all' | 'members' | 'moderators';

export interface RoomModPermissions {
  canLockSeats: boolean;
  canMuteMembers: boolean;
  canKickBan: boolean;
  canManageMedia: boolean;
  canClearChat: boolean;
}

export const DEFAULT_ROOM_MOD_PERMISSIONS: RoomModPermissions = {
  canLockSeats: true,
  canMuteMembers: true,
  canKickBan: true,
  canManageMedia: true,
  canClearChat: true,
};

export interface VoiceRoom {
  id: string;
  title: string;
  logoUrl?: string;
  category: string;
  coverUrl: string;
  backgroundId?: string;
  seatCount?: 4 | 8 | 12 | 16;
  seatPermission?: RoomSeatPermission;
  chatPermission?: RoomChatPermission;
  modPermissions?: RoomModPermissions;
  hostSeatReserved?: boolean;
  vipSeatIndex?: number; // -1 or undefined when disabled; 0..15 when reserved
  vipSeatMinLevel?: number; // 1..21
  announcement: string;
  ownerId: string;
  ownerName: string;
  isActive: boolean;
  isFeatured: boolean;
  isPrivate: boolean;
  lockedSeats: number[];
  memberCount: number;
  roomXp?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function roomLevelFor(roomXp?: number, memberCount?: number): number {
  const xp = Math.max(0, Math.floor(roomXp || 0));
  const members = Math.max(0, Math.floor(memberCount || 0));
  const fromXp = Math.floor(Math.sqrt(xp / 180));
  const fromMembers = Math.floor(members / 3);
  return Math.max(1, Math.min(180, 1 + fromXp + fromMembers));
}

export interface RoomAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  details: string;
  createdAt?: unknown;
}

export type RoomRole = 'host' | 'moderator' | 'speaker' | 'listener';

export interface RoomMember {
  userId: string;
  displayName: string;
  avatarUrl: string;
  vipLevel: number;
  activeFrameId: string;
  role: RoomRole;
  seatNumber: number | null;
  isMuted: boolean;
  mutedByModerator: boolean;
  handRaised: boolean;
  isSpeaking: boolean;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderVipLevel: number;
  text: string;
  type: 'chat' | 'gift' | 'system';
  giftName: string;
  giftCoins: number;
  recipientName: string;
  giftMessage?: string;
  giftTheme?: GiftMessageThemeId;
  giftEffect?: GiftMotionEffectId;
  createdAt?: unknown;
}

export interface RoomBan {
  userId: string;
  bannedBy: string;
  reason: string;
  createdAt?: unknown;
}

export interface GiftDefinition {
  id: string;
  name: string;
  coins: number;
  vipBonus: number;
  emoji: string;
  tierColor: string;
}

export const GIFT_CATALOG: GiftDefinition[] = [
  { id: 'gift_rose', name: 'وردة ذهبية', coins: 99, vipBonus: 120, emoji: '🌹', tierColor: '#F5DE9A' },
  { id: 'gift_coffee', name: 'قهوة ملكية', coins: 299, vipBonus: 350, emoji: '☕', tierColor: '#D4AF37' },
  { id: 'gift_falcon', name: 'صقر المملكة', coins: 1500, vipBonus: 1800, emoji: '🦅', tierColor: '#5BE0A0' },
  { id: 'gift_crown', name: 'تاج FFF', coins: 4999, vipBonus: 6500, emoji: '👑', tierColor: '#4FC3FF' },
  { id: 'gift_yacht', name: 'يخت فاخر', coins: 18000, vipBonus: 24000, emoji: '🛥️', tierColor: '#B57BFF' },
  { id: 'gift_palace', name: 'قصر الذهب', coins: 50000, vipBonus: 70000, emoji: '🏰', tierColor: '#FF4FA3' },
];

export const GIFT_MULTIPLIERS = [1, 5, 10, 99] as const;
export type GiftMultiplier = (typeof GIFT_MULTIPLIERS)[number];

export const ROOM_GIFT_CATALOG: GiftDefinition[] = [
  { id: 'room_gift_rose', name: 'وردة', coins: 10, vipBonus: 15, emoji: '🌹', tierColor: '#F6E3A1' },
  { id: 'room_gift_dallah', name: 'دلة', coins: 50, vipBonus: 70, emoji: '☕', tierColor: '#D4AF37' },
  { id: 'room_gift_sword', name: 'سيف', coins: 300, vipBonus: 400, emoji: '🗡️', tierColor: '#60A5FA' },
  { id: 'room_gift_horse', name: 'حصان', coins: 800, vipBonus: 1050, emoji: '🐎', tierColor: '#35D39A' },
  { id: 'room_gift_falcon', name: 'صقر', coins: 1200, vipBonus: 1600, emoji: '🦅', tierColor: '#2DD4BF' },
  { id: 'room_gift_car', name: 'سيارة', coins: 2000, vipBonus: 2600, emoji: '🚘', tierColor: '#A78BFA' },
  { id: 'room_gift_crown', name: 'تاج', coins: 3000, vipBonus: 4000, emoji: '👑', tierColor: '#F5B82E' },
  { id: 'room_gift_palace', name: 'قصر', coins: 5000, vipBonus: 7000, emoji: '🏰', tierColor: '#F0516B' },
];

export const ROOM_GIFT_MULTIPLIERS = [1, 7, 17, 77] as const;
export type RoomGiftMultiplier = (typeof ROOM_GIFT_MULTIPLIERS)[number];

export type GiftMessageThemeId =
  | 'royal_gold'
  | 'emerald_aurora'
  | 'ruby_flame'
  | 'sapphire_nebula'
  | 'velvet_rose';

export type GiftMotionEffectId =
  | 'golden_burst'
  | 'floating_petals'
  | 'royal_shockwave'
  | 'starlight_cascade'
  | 'diamond_shimmer';

export interface GiftMessageThemeSpec {
  id: GiftMessageThemeId;
  label: string;
  primaryHex: string;
  secondaryHex: string;
  borderHex: string;
  cardBgCss: string;
  badgeBgCss: string;
  quoteBgCss: string;
  glowShadow: string;
  textHex: string;
  quoteHex: string;
}

export const GIFT_MESSAGE_THEMES: GiftMessageThemeSpec[] = [
  {
    id: 'royal_gold',
    label: 'ذهب ملكي',
    primaryHex: '#F5B82E',
    secondaryHex: '#FFF0B3',
    borderHex: 'rgba(245, 184, 46, 0.48)',
    cardBgCss: 'linear-gradient(135deg, rgba(46, 33, 10, 0.95) 0%, rgba(17, 14, 10, 0.97) 100%)',
    badgeBgCss: 'linear-gradient(135deg, #F5B82E, #FFF0B3)',
    quoteBgCss: 'rgba(245, 184, 46, 0.11)',
    glowShadow: '0 14px 38px rgba(245, 184, 46, 0.24)',
    textHex: '#FDE68A',
    quoteHex: '#FFFBEB',
  },
  {
    id: 'emerald_aurora',
    label: 'زمرد ليلي',
    primaryHex: '#2DD4BF',
    secondaryHex: '#A7F3D0',
    borderHex: 'rgba(45, 212, 191, 0.46)',
    cardBgCss: 'linear-gradient(135deg, rgba(10, 38, 34, 0.95) 0%, rgba(10, 17, 21, 0.97) 100%)',
    badgeBgCss: 'linear-gradient(135deg, #2DD4BF, #A7F3D0)',
    quoteBgCss: 'rgba(45, 212, 191, 0.11)',
    glowShadow: '0 14px 38px rgba(45, 212, 191, 0.24)',
    textHex: '#99F6E4',
    quoteHex: '#ECFDF5',
  },
  {
    id: 'ruby_flame',
    label: 'ياقوت ناري',
    primaryHex: '#FB7185',
    secondaryHex: '#FDBA74',
    borderHex: 'rgba(251, 113, 133, 0.46)',
    cardBgCss: 'linear-gradient(135deg, rgba(48, 16, 26, 0.95) 0%, rgba(19, 11, 16, 0.97) 100%)',
    badgeBgCss: 'linear-gradient(135deg, #FB7185, #FDBA74)',
    quoteBgCss: 'rgba(251, 113, 133, 0.12)',
    glowShadow: '0 14px 38px rgba(251, 113, 133, 0.24)',
    textHex: '#FECDD3',
    quoteHex: '#FFF1F2',
  },
  {
    id: 'sapphire_nebula',
    label: 'سديم أزرق',
    primaryHex: '#60A5FA',
    secondaryHex: '#C4B5FD',
    borderHex: 'rgba(96, 165, 250, 0.46)',
    cardBgCss: 'linear-gradient(135deg, rgba(14, 28, 56, 0.95) 0%, rgba(10, 14, 26, 0.97) 100%)',
    badgeBgCss: 'linear-gradient(135deg, #60A5FA, #C4B5FD)',
    quoteBgCss: 'rgba(96, 165, 250, 0.12)',
    glowShadow: '0 14px 38px rgba(96, 165, 250, 0.24)',
    textHex: '#BFDBFE',
    quoteHex: '#EFF6FF',
  },
  {
    id: 'velvet_rose',
    label: 'مخمل أرجواني',
    primaryHex: '#E879F9',
    secondaryHex: '#FDE68A',
    borderHex: 'rgba(232, 121, 249, 0.45)',
    cardBgCss: 'linear-gradient(135deg, rgba(42, 16, 48, 0.95) 0%, rgba(17, 11, 22, 0.97) 100%)',
    badgeBgCss: 'linear-gradient(135deg, #E879F9, #FDE68A)',
    quoteBgCss: 'rgba(232, 121, 249, 0.12)',
    glowShadow: '0 14px 38px rgba(232, 121, 249, 0.24)',
    textHex: '#F5D0FE',
    quoteHex: '#FDF4FF',
  },
];

export interface GiftMotionEffectSpec {
  id: GiftMotionEffectId;
  label: string;
  shortDesc: string;
  emojiHint: string;
  particles: string[];
}

export const GIFT_MOTION_EFFECTS: GiftMotionEffectSpec[] = [
  {
    id: 'golden_burst',
    label: 'انفجار ذهبي',
    shortDesc: 'وميض شعاعي وتناثر بريق',
    emojiHint: '✨',
    particles: ['✨', '🌟', '💫', '✨'],
  },
  {
    id: 'floating_petals',
    label: 'مطر التوهج',
    shortDesc: 'صعود ناعم بأقواس متلألئة',
    emojiHint: '🌸',
    particles: ['🌸', '✨', '🤍', '🌺'],
  },
  {
    id: 'royal_shockwave',
    label: 'موجة ملكية',
    shortDesc: 'حلقات طاقة متسعة وبريق',
    emojiHint: '👑',
    particles: ['👑', '⚡', '✨', '🔥'],
  },
  {
    id: 'starlight_cascade',
    label: 'شلال النجوم',
    shortDesc: 'نجوم متساقطة بلمعان هادئ',
    emojiHint: '🌠',
    particles: ['🌠', '⭐', '✨', '💫'],
  },
  {
    id: 'diamond_shimmer',
    label: 'بريق الألماس',
    shortDesc: 'انعكاس ضوئي وجواهر دوّارة',
    emojiHint: '💎',
    particles: ['💎', '✨', '💠', '🌟'],
  },
];

export const GIFT_MESSAGE_QUICK_PRESETS: string[] = [
  'تستاهل كل خير ✨',
  'هدية خاصة لأغلى الناس 👑',
  'نورت الـ Room بطلتك 💎',
  'إهداء من القلب 🤍',
  'ألف مبروك والتألق دائم 🔥',
];

export function formatRoomDisplayTitle(title?: string): string {
  const clean = (title || '').trim();
  if (!clean) return 'Room';
  if (clean === 'مجلس') return 'Room';
  if (clean.startsWith('مجلس ')) {
    const rest = clean.slice(5).trim();
    return rest ? `room ${rest}` : 'room';
  }
  return clean;
}

export function resolveGiftTheme(id?: string): GiftMessageThemeSpec {
  return GIFT_MESSAGE_THEMES.find((t) => t.id === id) || GIFT_MESSAGE_THEMES[0];
}

export function resolveGiftMotionEffect(id?: string): GiftMotionEffectSpec {
  return GIFT_MOTION_EFFECTS.find((e) => e.id === id) || GIFT_MOTION_EFFECTS[0];
}

export interface MomentPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  authorVipLevel: number;
  authorFrameId: string;
  content: string;
  tag: string;
  likesCount: number;
  commentsCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MomentComment {
  id: string;
  authorId: string;
  authorName: string;
  authorVipLevel: number;
  text: string;
  createdAt?: unknown;
}

export type RelationLabel = 'friend' | 'bestie' | 'brother' | 'partner';

export interface Friendship {
  id: string;
  users: string[];
  requesterId: string;
  addresseeId: string;
  status: 'pending' | 'accepted';
  relationLabel: RelationLabel;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Conversation {
  id: string;
  participants: string[];
  userA: string;
  userB: string;
  userAName: string;
  userBName: string;
  userAAvatar: string;
  userBAvatar: string;
  lastMessage: string;
  lastSenderId: string;
  updatedAt?: unknown;
}

export type DirectMessageMediaType = 'image' | 'sticker';

export interface DmStickerSpec {
  id: string;
  emoji: string;
  label: string;
  gradient: string;
  borderHex: string;
  textHex: string;
}

export const DM_STICKERS: readonly DmStickerSpec[] = [
  { id: 'stk_salam', emoji: '👋', label: 'هلا وغلا', gradient: 'linear-gradient(135deg, rgba(45,212,191,0.28), rgba(15,118,110,0.42))', borderHex: 'rgba(45,212,191,0.55)', textHex: '#99F6E4' },
  { id: 'stk_love', emoji: '❤️', label: 'من القلب', gradient: 'linear-gradient(135deg, rgba(244,63,94,0.28), rgba(159,18,57,0.44))', borderHex: 'rgba(251,113,133,0.55)', textHex: '#FECDD3' },
  { id: 'stk_crown', emoji: '👑', label: 'كفو يا ملك', gradient: 'linear-gradient(135deg, rgba(245,184,46,0.3), rgba(146,64,14,0.45))', borderHex: 'rgba(245,184,46,0.58)', textHex: '#FDE68A' },
  { id: 'stk_fire', emoji: '🔥', label: 'ولّعها', gradient: 'linear-gradient(135deg, rgba(249,115,22,0.3), rgba(154,52,18,0.45))', borderHex: 'rgba(251,146,60,0.58)', textHex: '#FED7AA' },
  { id: 'stk_laugh', emoji: '😂', label: 'متت ضحك', gradient: 'linear-gradient(135deg, rgba(250,204,21,0.28), rgba(161,98,7,0.42))', borderHex: 'rgba(253,224,71,0.55)', textHex: '#FEF08A' },
  { id: 'stk_rose', emoji: '🌹', label: 'تستاهل ورد', gradient: 'linear-gradient(135deg, rgba(236,72,153,0.28), rgba(131,24,67,0.44))', borderHex: 'rgba(244,114,182,0.55)', textHex: '#FBCFE8' },
  { id: 'stk_coffee', emoji: '☕', label: 'قهوتنا عليك', gradient: 'linear-gradient(135deg, rgba(180,83,9,0.32), rgba(69,26,3,0.5))', borderHex: 'rgba(217,119,6,0.55)', textHex: '#FDE68A' },
  { id: 'stk_gg', emoji: '🏆', label: 'كسبت الجولة', gradient: 'linear-gradient(135deg, rgba(168,85,247,0.28), rgba(88,28,135,0.45))', borderHex: 'rgba(192,132,252,0.55)', textHex: '#E9D5FF' },
  { id: 'stk_sparkle', emoji: '✨', label: 'نورت الدنيا', gradient: 'linear-gradient(135deg, rgba(56,189,248,0.28), rgba(12,74,110,0.44))', borderHex: 'rgba(125,211,252,0.55)', textHex: '#BAE6FD' },
  { id: 'stk_clap', emoji: '👏', label: 'تصفيق حار', gradient: 'linear-gradient(135deg, rgba(16,185,129,0.28), rgba(6,78,59,0.44))', borderHex: 'rgba(52,211,153,0.55)', textHex: '#A7F3D0' },
  { id: 'stk_party', emoji: '🎉', label: 'ألف مبروك', gradient: 'linear-gradient(135deg, rgba(232,121,249,0.28), rgba(112,26,117,0.45))', borderHex: 'rgba(240,171,252,0.55)', textHex: '#F5D0FE' },
  { id: 'stk_gem', emoji: '💎', label: 'ذوق فخم', gradient: 'linear-gradient(135deg, rgba(99,102,241,0.3), rgba(49,46,129,0.45))', borderHex: 'rgba(129,140,248,0.55)', textHex: '#C7D2FE' },
] as const;

export function getDmStickerById(id?: string): DmStickerSpec | null {
  if (!id) return null;
  return DM_STICKERS.find((s) => s.id === id) || null;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  text: string;
  mediaType?: DirectMessageMediaType;
  mediaUrl?: string;
  stickerId?: string;
  replyToId?: string;
  replyToSenderName?: string;
  replyToText?: string;
  reactions?: Record<string, string>;
  createdAt?: unknown;
}

export interface GiftRecord {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  roomId: string;
  giftId: string;
  giftName: string;
  coinCost: number;
  claimed: boolean;
  createdAt?: unknown;
}

export type NotificationType =
  | 'system'
  | 'gift'
  | 'friend'
  | 'vip'
  | 'room'
  | 'relation'
  | 'warning'
  | 'security'
  | 'reply';

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: NotificationType;
  severity?: 'info' | 'warning' | 'critical';
  roomId?: string;
  senderId?: string;
  actionLabel?: string;
  isRead: boolean;
  createdAt?: unknown;
}

export interface ProfileVisit {
  id: string;
  visitorId: string;
  profileId: string;
  visitorName: string;
  visitorAvatar: string;
  visitorPublicId: number;
  visitorVipPoints: number;
  visitCount: number;
  lastVisitedAt?: unknown;
}

export interface UserBlock {
  id: string;
  blockerId: string;
  blockedId: string;
  blockedName: string;
  blockedAvatar: string;
  blockedPublicId: number;
  createdAt?: unknown;
}

export interface StoreItem {
  id: string;
  category: 'frame' | 'entry' | 'keepsake';
  name: string;
  description: string;
  price: number;
  rarity: 'gold' | 'emerald' | 'royal' | 'celestial';
  accentHex: string;
}

export type StoryBgStyle = 'obsidian' | 'gold' | 'teal' | 'crimson' | 'royal' | 'sunset';

export const STORY_BG_STYLES: Array<{
  id: StoryBgStyle;
  label: string;
  className: string;
  textClass: string;
  swatchHex: string;
}> = [
  {
    id: 'obsidian',
    label: 'أسود ليلي',
    className: 'bg-gradient-to-br from-[#1C1C26] via-[#0E0E14] to-[#1A1625]',
    textClass: 'text-white',
    swatchHex: '#1C1C26',
  },
  {
    id: 'gold',
    label: 'ذهبي ملكي',
    className: 'bg-gradient-to-br from-[#593E0A] via-[#2B1D05] to-[#120C03]',
    textClass: 'text-[#FDE68A]',
    swatchHex: '#F5B82E',
  },
  {
    id: 'teal',
    label: 'فيروزي',
    className: 'bg-gradient-to-br from-[#0F5E57] via-[#092C2B] to-[#081214]',
    textClass: 'text-[#CCFBF1]',
    swatchHex: '#2DD4BF',
  },
  {
    id: 'crimson',
    label: 'عنابي',
    className: 'bg-gradient-to-br from-[#6B1528] via-[#2E0B15] to-[#12060A]',
    textClass: 'text-[#FECDD3]',
    swatchHex: '#F43F5E',
  },
  {
    id: 'royal',
    label: 'بنفسجي',
    className: 'bg-gradient-to-br from-[#411E74] via-[#1C0F38] to-[#0C0818]',
    textClass: 'text-[#E9D5FF]',
    swatchHex: '#A855F7',
  },
  {
    id: 'sunset',
    label: 'غروب',
    className: 'bg-gradient-to-br from-[#7C2D12] via-[#3B170A] to-[#1A090E]',
    textClass: 'text-[#FFEDD5]',
    swatchHex: '#FB923C',
  },
];

export interface StoryItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  authorVipLevel: number;
  authorFrameId: string;
  text: string;
  imageUrl: string;
  bgStyle: StoryBgStyle;
  viewsCount: number;
  expiresAtMs: number;
  createdAt?: unknown;
}

export const DEFAULT_STORE_ITEMS: StoreItem[] = [
  {
    id: 'frame_obsidian_gold',
    category: 'frame',
    name: 'الإطار الذهبي الملكي',
    description: 'هالة ذهبية فاخرة ببريق متدرج تحيط بصورتك في كل مكان.',
    price: 3500,
    rarity: 'gold',
    accentHex: '#F5B82E',
  },
  {
    id: 'frame_desert_teal',
    category: 'frame',
    name: 'إطار الفيروز المضيء',
    description: 'إطار زمردي فيروزي عصري يبرز حضورك في الغرف والرسائل.',
    price: 4500,
    rarity: 'emerald',
    accentHex: '#2DD4BF',
  },
  {
    id: 'frame_royal_violet',
    category: 'frame',
    name: 'إطار البنفسجي الإمبراطوري',
    description: 'تدرج ملكي بنفسجي مع ومضة ذهبية للتميز على المايك.',
    price: 9000,
    rarity: 'royal',
    accentHex: '#A855F7',
  },
  {
    id: 'frame_celestial_nova',
    category: 'frame',
    name: 'إطار السديم السماوي',
    description: 'إطار أسطوري متعدد الأطياف بحافة ماسية متوهجة.',
    price: 15000,
    rarity: 'celestial',
    accentHex: '#38BDF8',
  },
  {
    id: 'entry_golden_falcon',
    category: 'entry',
    name: 'دخول الصقر الذهبي',
    description: 'إعلان دخول مميز بإطار ذهبي عند انضمامك لأي غرفة.',
    price: 8000,
    rarity: 'gold',
    accentHex: '#F5DE9A',
  },
  {
    id: 'entry_royal_meteor',
    category: 'entry',
    name: 'دخول الشهاب الملكي',
    description: 'وميض ناري احتفالي يرحب بك في شات الغرفة.',
    price: 18000,
    rarity: 'royal',
    accentHex: '#FF7A45',
  },
];

export interface InventoryItem {
  id: string;
  userId: string;
  itemId: string;
  category: 'frame' | 'entry' | 'keepsake';
  name: string;
  purchasedAt?: unknown;
}

export type GameType = 'ludo' | 'domino' | 'uno' | 'xo' | 'connect4';
export type GameOutcome = 'win' | 'loss' | 'draw';
export type LiveDuelGameType = 'xo' | 'connect4';

export interface LiveDuel {
  id: string;
  gameType: LiveDuelGameType;
  roomId: string;
  hostId: string;
  hostName: string;
  hostAvatar: string;
  guestId: string;
  guestName: string;
  guestAvatar: string;
  status: 'waiting' | 'active' | 'finished';
  boardStr: string;
  turn: 'X' | 'O';
  winner: '' | 'X' | 'O' | 'draw';
  moveCount: number;
  rewardClaimedBy: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GameMatch {
  id: string;
  userId: string;
  playerName: string;
  gameType: GameType;
  outcome: GameOutcome;
  coinsEarned: number;
  vipPointsEarned: number;
  roomId: string;
  createdAt?: unknown;
}

export interface Club {
  id: string;
  name: string;
  tag: string;
  description: string;
  ownerId: string;
  ownerName: string;
  accentHex: string;
  memberCount: number;
  totalScore: number;
  weeklyScore?: number;
  weekKey?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function currentWarWeekKey(date = new Date()): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function effectiveWeeklyScore(club: Club): number {
  const curKey = currentWarWeekKey();
  if (club.weekKey && club.weekKey === curKey) {
    return Math.max(0, club.weeklyScore || 0);
  }
  return 0;
}

export function warWeekCountdownLabel(): string {
  const now = new Date();
  const day = now.getUTCDay() || 7; // 1=Mon..7=Sun
  const daysLeft = Math.max(0, 7 - day);
  const hoursLeft = Math.max(0, 23 - now.getUTCHours());
  if (daysLeft === 0) return `ينتهي اليوم (${hoursLeft} ساعة)`;
  if (daysLeft === 1) return `متبقي يوم و${hoursLeft} س`;
  return `متبقي ${daysLeft} أيام`;
}

export interface ClubLevelSpec {
  level: number;
  title: string;
  minScore: number;
  nextScore: number | null;
  colorHex: string;
}

export const CLUB_LEVELS: ClubLevelSpec[] = [
  { level: 1, title: 'قبيلة ناشئة', minScore: 0, nextScore: 1000, colorHex: '#9A9AA6' },
  { level: 2, title: 'قبيلة صاعدة', minScore: 1000, nextScore: 5000, colorHex: '#2DD4BF' },
  { level: 3, title: 'قبيلة الفرسان', minScore: 5000, nextScore: 15000, colorHex: '#60A5FA' },
  { level: 4, title: 'قبيلة النخبة', minScore: 15000, nextScore: 50000, colorHex: '#C084FC' },
  { level: 5, title: 'قبيلة الملوك', minScore: 50000, nextScore: 150000, colorHex: '#F5B82E' },
  { level: 6, title: 'قبيلة الأساطير', minScore: 150000, nextScore: null, colorHex: '#FB7185' },
];

export function clubLevelFor(totalScore: number): ClubLevelSpec & { progressPct: number } {
  const score = Math.max(0, totalScore || 0);
  let spec = CLUB_LEVELS[0];
  for (const item of CLUB_LEVELS) {
    if (score >= item.minScore) spec = item;
  }
  const progressPct =
    spec.nextScore === null
      ? 100
      : Math.max(
          4,
          Math.min(100, Math.round(((score - spec.minScore) / (spec.nextScore - spec.minScore)) * 100))
        );
  return { ...spec, progressPct };
}

export function getSavedClubId(uid: string): string {
  try {
    return localStorage.getItem(`fff_my_club_${uid}`) || '';
  } catch {
    return '';
  }
}

export function setSavedClubId(uid: string, clubId: string): void {
  try {
    if (clubId) localStorage.setItem(`fff_my_club_${uid}`, clubId);
    else localStorage.removeItem(`fff_my_club_${uid}`);
  } catch {
    // ignore storage errors
  }
}

export interface ClubMember {
  userId: string;
  displayName: string;
  avatarUrl: string;
  vipLevel: number;
  role: 'leader' | 'member';
  joinedAt?: unknown;
}

export interface DailyCheckIn {
  userId: string;
  lastClaimDate: string;
  streak: number;
  gamesWonToday: number;
  updatedAt?: unknown;
}

export interface RoomPk {
  roomId: string;
  isActive: boolean;
  teamAName: string;
  teamBName: string;
  teamAScore: number;
  teamBScore: number;
  endsAtMs: number;
  updatedAt?: unknown;
}

export interface RoomLiveState {
  roomId: string;
  updatedBy: string;
  videoMode: boolean;
  videoTitle: string;
  videoSource: string;
  videoKind: 'mp4' | 'youtube';
  videoPlaying?: boolean;
  videoPositionMs?: number;
  videoVolume?: number;
  videoHostName?: string;
  musicTrackId: string;
  musicPlaying: boolean;
  musicTitle?: string;
  musicDjName?: string;
  musicPositionMs?: number;
  musicVolume?: number;
  timerEndsAtMs: number;
  fxName: string;
  fxTriggeredAtMs: number;
  pollId: string;
  pollQuestion: string;
  pollOptionA: string;
  pollOptionB: string;
  pollVotesA: number;
  pollVotesB: number;
  mutedSeats: number[];
  ambiencePreset?: 'off' | 'obsidian' | 'aurora' | 'sunset' | 'neon' | 'starlight' | 'emerald' | 'velvet';
  ambienceMood?: 'none' | 'sparkles' | 'floating_orbs' | 'embers' | 'rain' | 'pulse';
  ambienceIntensity?: number;
  ambienceDim?: number;
  updatedAt?: unknown;
}

export interface RoomLuckyBag {
  id: string;
  roomId: string;
  creatorId: string;
  creatorName: string;
  totalCoins: number;
  remainingCoins: number;
  sharesTotal: number;
  sharesRemaining: number;
  claimedBy: string[];
  createdAt?: unknown;
}

export interface UserReport {
  id: string;
  reporterId: string;
  targetUserId: string;
  roomId: string;
  reason: 'spam' | 'harassment' | 'hate' | 'sexual' | 'violence' | 'underage' | 'other';
  details: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  createdAt?: unknown;
}

export interface AdminAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  targetId: string;
  targetName: string;
  details: string;
  createdAt?: unknown;
}

export type WarningSeverity = 'notice' | 'warning' | 'strike' | 'temp_ban';
export type WarningCategory = 'spam' | 'harassment' | 'hate' | 'sexual' | 'violence' | 'other';

export interface UserWarning {
  id: string;
  userId: string;
  issuerId: string;
  issuerName: string;
  severity: WarningSeverity;
  category: WarningCategory;
  reason: string;
  strikeNumber: number;
  isActive: boolean;
  createdAt?: unknown;
}

export interface SecurityConfig {
  antiSpamEnabled: boolean;
  maxMessagesPer10s: number;
  autoMuteSeconds: number;
  blockDuplicateMessages: boolean;
  blockExternalLinks: boolean;
  autoBanStrikeLimit: number;
  updatedBy?: string;
  updatedAt?: unknown;
}

export const DEFAULT_SECURITY_CONFIG: SecurityConfig = {
  antiSpamEnabled: true,
  maxMessagesPer10s: 5,
  autoMuteSeconds: 30,
  blockDuplicateMessages: true,
  blockExternalLinks: true,
  autoBanStrikeLimit: 3,
};

export interface AppPermissionFlags {
  canManageReports: boolean;
  canIssueWarnings: boolean;
  canBanUsers: boolean;
  canManageRooms: boolean;
  canEditVipAndCoins: boolean;
  canEditRolesAndBanners: boolean;
  canEditPublicId: boolean;
  canManageSecurityPolicy: boolean;
  canViewAuditLog: boolean;
}

export type AppPermissionKey = keyof AppPermissionFlags;

export interface StaffPermissionDoc extends AppPermissionFlags {
  targetId: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export const APP_PERMISSION_META: readonly {
  key: AppPermissionKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'canManageReports',
    label: 'إدارة البلاغات',
    description: 'مراجعة البلاغات وتغيير حالتها وإغلاقها',
  },
  {
    key: 'canIssueWarnings',
    label: 'إصدار الإنذارات المتدرجة',
    description: 'توجيه تنبيهات وإنذارات رسمية ومخالفات مسجلة',
  },
  {
    key: 'canBanUsers',
    label: 'إيقاف وفك إيقاف الحسابات',
    description: 'تجميد الحسابات المخالفة أو استعادتها',
  },
  {
    key: 'canManageRooms',
    label: 'إدارة الغرف الصوتية',
    description: 'تمييز وتعطيل وتفعيل وحذف الغرف',
  },
  {
    key: 'canEditVipAndCoins',
    label: 'تعديل VIP والعملات',
    description: 'رفع مستوى VIP أو منح عملات للأعضاء',
  },
  {
    key: 'canEditRolesAndBanners',
    label: 'إدارة الرتب والبنرات',
    description: 'تعيين المشرفين والأدمن ومنح البنر الإداري الرسمي',
  },
  {
    key: 'canEditPublicId',
    label: 'تعديل أرقام ID',
    description: 'تخصيص رقم الحساب ونمطه وإعدادات الأرقام الجديدة',
  },
  {
    key: 'canManageSecurityPolicy',
    label: 'سياسات الحماية التلقائية',
    description: 'تعديل إعدادات منع السبام وحدود الإنذارات',
  },
  {
    key: 'canViewAuditLog',
    label: 'عرض سجل التدقيق',
    description: 'الاطلاع الكامل على جميع العمليات الإدارية',
  },
] as const;

export const ROLE_DEFAULT_PERMISSIONS: Record<UserProfile['role'], AppPermissionFlags> = {
  admin: {
    canManageReports: true,
    canIssueWarnings: true,
    canBanUsers: true,
    canManageRooms: true,
    canEditVipAndCoins: true,
    canEditRolesAndBanners: true,
    canEditPublicId: true,
    canManageSecurityPolicy: true,
    canViewAuditLog: true,
  },
  moderator: {
    canManageReports: true,
    canIssueWarnings: true,
    canBanUsers: false,
    canManageRooms: true,
    canEditVipAndCoins: false,
    canEditRolesAndBanners: false,
    canEditPublicId: false,
    canManageSecurityPolicy: false,
    canViewAuditLog: true,
  },
  member: {
    canManageReports: false,
    canIssueWarnings: false,
    canBanUsers: false,
    canManageRooms: false,
    canEditVipAndCoins: false,
    canEditRolesAndBanners: false,
    canEditPublicId: false,
    canManageSecurityPolicy: false,
    canViewAuditLog: false,
  },
};

export function resolveEffectivePermissions(
  role: UserProfile['role'],
  roleOverride?: Partial<AppPermissionFlags> | null
): AppPermissionFlags {
  if (role === 'admin') return ROLE_DEFAULT_PERMISSIONS.admin;
  const base = ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.member;
  if (!roleOverride) return base;
  return {
    canManageReports: Boolean(roleOverride.canManageReports ?? base.canManageReports),
    canIssueWarnings: Boolean(roleOverride.canIssueWarnings ?? base.canIssueWarnings),
    canBanUsers: Boolean(roleOverride.canBanUsers ?? base.canBanUsers),
    canManageRooms: Boolean(roleOverride.canManageRooms ?? base.canManageRooms),
    canEditVipAndCoins: Boolean(roleOverride.canEditVipAndCoins ?? base.canEditVipAndCoins),
    canEditRolesAndBanners: Boolean(roleOverride.canEditRolesAndBanners ?? base.canEditRolesAndBanners),
    canEditPublicId: Boolean(roleOverride.canEditPublicId ?? base.canEditPublicId),
    canManageSecurityPolicy: Boolean(roleOverride.canManageSecurityPolicy ?? base.canManageSecurityPolicy),
    canViewAuditLog: Boolean(roleOverride.canViewAuditLog ?? base.canViewAuditLog),
  };
}

export const DAILY_CHECKIN_REWARDS = [150, 250, 400, 600, 900, 1300, 2500];

export function formatNum(n: number): string {
  return new Intl.NumberFormat('en-US').format(Math.floor(n));
}

export function formatShortRoomId(roomId: string | null | undefined): string {
  const clean = (roomId || '').trim();
  if (!clean) return '10001';
  if (/^\d{5}$/.test(clean)) return clean;
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const fiveDigit = 10000 + ((hash >>> 0) % 90000);
  return String(fiveDigit);
}

const RESERVED_PUBLIC_IDS = new Set<string>([
  '100',
  '123',
  '321',
  '999',
  '1000',
  '1212',
  '1234',
  '4321',
  '9999',
  '10000',
  '10001',
  '12345',
  '54321',
  '99999',
  '100000',
  '123123',
  '121212',
  '112233',
  '123456',
  '654321',
  '999999',
  '10000000',
  '12345678',
  '87654321',
  '12341234',
  '99999999',
  '1000000000',
  '1234567890',
  '9876543210',
  '9999999999',
]);

export function normalizeAsciiDigits(raw: string): string {
  return String(raw ?? '')
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

export function isReservedPublicId(value: number | string): boolean {
  const s = normalizeAsciiDigits(String(value ?? '')).trim();
  if (!/^[1-9]\d*$/.test(s)) return true;
  if (/^(0+|1+|2+|3+|4+|5+|6+|7+|8+|9+)$/.test(s)) return true;
  if (RESERVED_PUBLIC_IDS.has(s)) return true;
  return false;
}

export function validatePublicIdInput(
  raw: string,
  expectedLengthOrOptions?:
    | PublicIdLength
    | { expectedLength?: PublicIdLength; allowCustom?: boolean }
): { ok: true; value: number } | { ok: false; error: string } {
  const opts =
    typeof expectedLengthOrOptions === 'object' && expectedLengthOrOptions !== null
      ? expectedLengthOrOptions
      : { expectedLength: expectedLengthOrOptions, allowCustom: false };
  const clean = normalizeAsciiDigits(raw).trim();
  if (!clean) {
    return { ok: false, error: 'أدخل رقم الحساب الظاهر (publicId).' };
  }
  if (!/^\d+$/.test(clean)) {
    return { ok: false, error: 'يجب أن يحتوي رقم الحساب على أرقام فقط.' };
  }
  if (clean.startsWith('0')) {
    return { ok: false, error: 'لا يمكن أن يبدأ رقم الحساب بصفر (0).' };
  }
  if (opts.allowCustom) {
    if (clean.length < 1 || clean.length > 10) {
      return {
        ok: false,
        error: 'يجب أن يكون طول رقم الحساب المخصص بين 1 و 10 أرقام.',
      };
    }
  } else if (opts.expectedLength) {
    if (clean.length !== opts.expectedLength) {
      return {
        ok: false,
        error: `يجب أن يتكون الرقم من ${opts.expectedLength} أرقام بالضبط.`,
      };
    }
    if (isReservedPublicId(clean)) {
      return {
        ok: false,
        error: 'هذا الرقم محجوز للنظام ولا يمكن استخدامه تلقائياً.',
      };
    }
  } else {
    if (!PUBLIC_ID_LENGTH_OPTIONS.includes(clean.length as PublicIdLength)) {
      return {
        ok: false,
        error: 'الطول المسموح لرقم الحساب التلقائي هو 3 أو 4 أو 5 أو 6 أو 8 أو 10 أرقام.',
      };
    }
    if (isReservedPublicId(clean)) {
      return {
        ok: false,
        error: 'هذا الرقم محجوز للنظام ولا يمكن استخدامه تلقائياً.',
      };
    }
  }
  const num = Number(clean);
  if (!Number.isSafeInteger(num) || num < 1 || num > 9999999999) {
    return { ok: false, error: 'قيمة رقم الحساب خارج النطاق المسموح.' };
  }
  return { ok: true, value: num };
}

export function generateRandomPublicId(length: PublicIdLength = DEFAULT_PUBLIC_ID_LENGTH): number {
  const min = Math.pow(10, length - 1);
  const max = Math.pow(10, length) - 1;
  const span = max - min + 1;
  for (let i = 0; i < 60; i++) {
    let offset = 0;
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const arr = new Uint32Array(2);
      crypto.getRandomValues(arr);
      const combined = arr[0] * 0x100000000 + arr[1];
      offset = combined % span;
    } else {
      offset = Math.floor(Math.random() * span);
    }
    const candidate = min + offset;
    if (!isReservedPublicId(candidate)) {
      return candidate;
    }
  }
  return min + (24719 % Math.max(1, span - 1));
}

export function formatPublicId(publicId: number | string | null | undefined): string {
  const rawDigits =
    typeof publicId === 'number'
      ? Number.isFinite(publicId)
        ? String(Math.floor(publicId))
        : ''
      : normalizeAsciiDigits(String(publicId ?? '')).replace(/[^0-9]/g, '');
  if (!rawDigits) return '10000';
  const n = Number(rawDigits);
  if (!Number.isFinite(n) || n <= 0) return '10000';
  if (n >= 1 && n <= 9999999999) return String(Math.floor(n));
  return '10000';
}

export function matchesPublicIdQuery(
  publicId: number | string | null | undefined,
  query: string
): boolean {
  const q = query.trim().replace(/^id\s*:?\s*/i, '');
  if (!q) return true;
  return formatPublicId(publicId).includes(q) || String(publicId ?? '').includes(q);
}

export function tsMillis(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'number') return ts;
  return 0;
}

export function formatTimeAgo(ts: unknown): string {
  const rawMs = tsMillis(ts);
  const ms = rawMs > 0 ? rawMs : Date.now();
  const diffMin = Math.floor((Date.now() - ms) / 60000);
  if (diffMin < 1) return 'الآن';
  if (diffMin < 60) return `قبل ${diffMin} دقيقة`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs === 1) return 'قبل ساعة واحدة';
  if (diffHrs === 2) return 'قبل ساعتين';
  if (diffHrs < 24) return `قبل ${diffHrs} ساعات`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays === 1) return 'أمس';
  return `قبل ${diffDays} يوم`;
}

// ============================================================
// Relationships & Keepsakes System (FFF KSA)
// ============================================================

export type RelationType =
  | 'partner'
  | 'bestie'
  | 'brother'
  | 'sister'
  | 'close_friend'
  | 'loyal_friend';

export interface RelationTypeSpec {
  id: RelationType;
  label: string;
  subLabel: string;
  pillGradient: string;
  accentHex: string;
  beamColor: string;
  beamHighlight: string;
  beamDeep: string;
  beamGlow: string;
  beamSymbol: 'heart' | 'diamond' | 'shield' | 'flower' | 'spark' | 'crown';
  description: string;
}

export const RELATION_TYPE_SPECS: RelationTypeSpec[] = [
  {
    id: 'partner',
    label: 'شريك',
    subLabel: 'ارتباط عاطفي مميز بالقلب الوردي',
    pillGradient: 'linear-gradient(135deg, #F472B6 0%, #DB2777 100%)',
    accentHex: '#F472B6',
    beamColor: '#EC4899',
    beamHighlight: '#FBCFE8',
    beamDeep: '#BE185D',
    beamGlow: 'rgba(244, 114, 182, 0.78)',
    beamSymbol: 'heart',
    description: 'تظهر موجة قلب وردية متوهجة بينكما عند الجلوس في مقاعد الغرفة المتجاورة.',
  },
  {
    id: 'bestie',
    label: 'صديق مفضل',
    subLabel: 'أعز صديق بالجوهرة البنفسجية',
    pillGradient: 'linear-gradient(135deg, #A78BFA 0%, #6D28D9 100%)',
    accentHex: '#A78BFA',
    beamColor: '#8B5CF6',
    beamHighlight: '#E9D5FF',
    beamDeep: '#5B21B6',
    beamGlow: 'rgba(167, 139, 250, 0.76)',
    beamSymbol: 'diamond',
    description: 'تظهر موجة جوهرة بنفسجية مضيئة بينكما عند الجلوس في مقاعد الغرفة المتجاورة.',
  },
  {
    id: 'brother',
    label: 'أخ',
    subLabel: 'رابطة أخوة بالدرع الأزرق',
    pillGradient: 'linear-gradient(135deg, #60A5FA 0%, #1D4ED8 100%)',
    accentHex: '#60A5FA',
    beamColor: '#3B82F6',
    beamHighlight: '#DBEAFE',
    beamDeep: '#1D4ED8',
    beamGlow: 'rgba(96, 165, 250, 0.72)',
    beamSymbol: 'shield',
    description: 'تظهر موجة درع الأخوة الأزرق المضيء بينكما داخل الغرف وبطاقات العلاقات.',
  },
  {
    id: 'sister',
    label: 'أخت',
    subLabel: 'رابطة أخوة بالزهرة المرجانية',
    pillGradient: 'linear-gradient(135deg, #FB7185 0%, #E11D48 100%)',
    accentHex: '#FB7185',
    beamColor: '#F43F5E',
    beamHighlight: '#FFE4E6',
    beamDeep: '#BE123C',
    beamGlow: 'rgba(251, 113, 133, 0.72)',
    beamSymbol: 'flower',
    description: 'تظهر موجة زهرة مرجانية متوهجة بينكما داخل الغرف وبطاقات العلاقات.',
  },
  {
    id: 'close_friend',
    label: 'صديق مقرب',
    subLabel: 'رفقة دائمة بالنجمة التركوازية',
    pillGradient: 'linear-gradient(135deg, #2DD4BF 0%, #0F766E 100%)',
    accentHex: '#2DD4BF',
    beamColor: '#14B8A6',
    beamHighlight: '#CCFBF1',
    beamDeep: '#0F766E',
    beamGlow: 'rgba(45, 212, 191, 0.72)',
    beamSymbol: 'spark',
    description: 'تظهر موجة نجمة تركوازية مضيئة بينكما عند الجلوس في الغرف.',
  },
  {
    id: 'loyal_friend',
    label: 'صديق وفي',
    subLabel: 'عهد وفاء بالتاج الذهبي',
    pillGradient: 'linear-gradient(135deg, #FACC15 0%, #D97706 100%)',
    accentHex: '#FACC15',
    beamColor: '#F59E0B',
    beamHighlight: '#FEF08A',
    beamDeep: '#B45309',
    beamGlow: 'rgba(250, 204, 21, 0.74)',
    beamSymbol: 'crown',
    description: 'تظهر موجة تاج الوفاء الذهبي المضيء بينكما داخل الغرف وملف العلاقة.',
  },
];

export function relationTypeSpec(type: RelationType): RelationTypeSpec {
  return RELATION_TYPE_SPECS.find((r) => r.id === type) || RELATION_TYPE_SPECS[0];
}

export type KeepsakeCategory = 'bag' | 'flower' | 'ring' | 'watch';
export type KeepsakeGrade = 'B+' | 'A' | 'A+';

export interface KeepsakeDefinition {
  id: string;
  category: KeepsakeCategory;
  name: string;
  grade: KeepsakeGrade;
  price: number;
  accentHex: string;
  secondaryHex: string;
  variant: string;
  description: string;
  isStarter?: boolean;
}

export const KEEPSAKE_CATEGORY_TABS: Array<{ id: KeepsakeCategory; label: string }> = [
  { id: 'bag', label: 'حقيبة' },
  { id: 'flower', label: 'زهرة' },
  { id: 'ring', label: 'خاتم' },
  { id: 'watch', label: 'ساعة' },
];

export const STARTER_KEEPSAKE_ID = 'ks_starter_bond';

export const KEEPSAKE_CATALOG: KeepsakeDefinition[] = [
  // Starter (Free baseline keepsake assigned when creating first relation)
  {
    id: 'ks_starter_bond',
    category: 'flower',
    name: 'زهرة العهد الأولى',
    grade: 'B+',
    price: 0,
    accentHex: '#F5B82E',
    secondaryHex: '#2DD4BF',
    variant: 'starter_locket',
    description: 'التذكار الافتراضي لبداية كل علاقة، قابل للتطوير مع ارتفاع المستوى أو الترقية من المتجر.',
    isStarter: true,
  },

  // 1. Bags (حقيبة)
  {
    id: 'ks_bag_pearl',
    category: 'bag',
    name: 'حقيبة اللؤلؤ الملكية',
    grade: 'A+',
    price: 631800,
    accentHex: '#FCE7F3',
    secondaryHex: '#F5B82E',
    variant: 'pearl_white',
    description: 'حقيبة فاخرة مرصعة باللؤلؤ والأحجار الوردية بمقبض ذهبي.',
  },
  {
    id: 'ks_bag_crystal',
    category: 'bag',
    name: 'حقيبة الكريستال الذهبية',
    grade: 'A',
    price: 315900,
    accentHex: '#FDE68A',
    secondaryHex: '#D97706',
    variant: 'crystal_gold',
    description: 'تصميم أنيق مرصع بالكريستال الذهبي الدافئ.',
  },
  {
    id: 'ks_bag_classic',
    category: 'bag',
    name: 'حقيبة الكلاسيك البرونزية',
    grade: 'B+',
    price: 157950,
    accentHex: '#D97706',
    secondaryHex: '#78350F',
    variant: 'classic_brown',
    description: 'حقيبة جلدية كلاسيكية بإبزيم ذهبي عريق.',
  },
  {
    id: 'ks_bag_sapphire',
    category: 'bag',
    name: 'حقيبة الياقوت الليلية',
    grade: 'A+',
    price: 631800,
    accentHex: '#60A5FA',
    secondaryHex: '#1E3A8A',
    variant: 'sapphire_night',
    description: 'حقيبة ليلية مرصعة بالياقوت الأزرق وسلسلة ذهبية.',
  },

  // 2. Flowers (زهرة)
  {
    id: 'ks_flower_sun',
    category: 'flower',
    name: 'زهرة الشمس الذهبية',
    grade: 'B+',
    price: 31590,
    accentHex: '#FBBF24',
    secondaryHex: '#D97706',
    variant: 'sunflower',
    description: 'زهرة شمس مشرقة بتفاصيل ذهبية لامعة.',
  },
  {
    id: 'ks_flower_rose',
    category: 'flower',
    name: 'وردة الشغف الحمراء',
    grade: 'A',
    price: 63180,
    accentHex: '#FB7185',
    secondaryHex: '#9F1239',
    variant: 'crimson_rose',
    description: 'وردة حمراء مخملية مرصعة بالندى الكريستالي.',
  },
  {
    id: 'ks_flower_lily',
    category: 'flower',
    name: 'زهرة الليلي البيضاء',
    grade: 'B+',
    price: 31590,
    accentHex: '#F8FAFC',
    secondaryHex: '#CBD5E1',
    variant: 'white_lily',
    description: 'غصن أبيض نقي يرمز للصفاء والوفاء.',
  },
  {
    id: 'ks_flower_peach',
    category: 'flower',
    name: 'الوردة الذهبية الناعمة',
    grade: 'B+',
    price: 31590,
    accentHex: '#FDBA74',
    secondaryHex: '#EA580C',
    variant: 'peach_rose',
    description: 'وردة دافئة بتدرجات الخوخي والذهبي.',
  },
  {
    id: 'ks_flower_dandelion',
    category: 'flower',
    name: 'زهرة الهندباء الحالمة',
    grade: 'B+',
    price: 31590,
    accentHex: '#E2E8F0',
    secondaryHex: '#94A3B8',
    variant: 'dandelion',
    description: 'بتلات متطايرة رقيقة تحمل أمنيات الصداقة.',
  },
  {
    id: 'ks_flower_sakura',
    category: 'flower',
    name: 'زهرة الكرز الربيعية',
    grade: 'B+',
    price: 31590,
    accentHex: '#F9A8D4',
    secondaryHex: '#DB2777',
    variant: 'sakura',
    description: 'غصن أزهار الكرز الوردي في موسم التفتح.',
  },
  {
    id: 'ks_flower_bouquet',
    category: 'flower',
    name: 'باقة الورود الفاخرة',
    grade: 'A',
    price: 63180,
    accentHex: '#FB7185',
    secondaryHex: '#F59E0B',
    variant: 'bouquet',
    description: 'باقة منسقة من الورود الحمراء والذهبية.',
  },
  {
    id: 'ks_flower_orchid',
    category: 'flower',
    name: 'الأوركيد الملكية',
    grade: 'A',
    price: 63180,
    accentHex: '#C084FC',
    secondaryHex: '#7E22CE',
    variant: 'orchid',
    description: 'زهرة أوركيد بنفسجية نادرة بقلب ذهبي.',
  },
  {
    id: 'ks_flower_lotus',
    category: 'flower',
    name: 'زهرة اللوتس المضيئة',
    grade: 'A',
    price: 63180,
    accentHex: '#F472B6',
    secondaryHex: '#BE185D',
    variant: 'lotus',
    description: 'زهرة لوتس وردية متفتحة وسط هالة من النور.',
  },
  {
    id: 'ks_flower_lavender',
    category: 'flower',
    name: 'باقة اللافندر البنفسجية',
    grade: 'A',
    price: 63180,
    accentHex: '#A78BFA',
    secondaryHex: '#6D28D9',
    variant: 'lavender',
    description: 'باقة خزامى عطرية مربوطة بشريط حريري فاخر.',
  },

  // 3. Rings (خاتم)
  {
    id: 'ks_ring_phoenix',
    category: 'ring',
    name: 'خاتم العنقاء الناري',
    grade: 'A+',
    price: 1263600,
    accentHex: '#FB923C',
    secondaryHex: '#DC2626',
    variant: 'phoenix_ring',
    description: 'خاتم أسطوري بأجنحة لهبية متوهجة وياقوتة قرمزية.',
  },
  {
    id: 'ks_ring_pink',
    category: 'ring',
    name: 'خاتم الألماس الوردي',
    grade: 'A',
    price: 631800,
    accentHex: '#F9A8D4',
    secondaryHex: '#EC4899',
    variant: 'pink_diamond_ring',
    description: 'طوق مرصع بأحجار الألماس الوردي اللامع.',
  },
  {
    id: 'ks_ring_amber',
    category: 'ring',
    name: 'خاتم الياقوت العنبري',
    grade: 'B+',
    price: 315900,
    accentHex: '#FBBF24',
    secondaryHex: '#B45309',
    variant: 'amber_ring',
    description: 'حجر عنبري دافئ يتوسط إطاراً من الذهب الخالص.',
  },
  {
    id: 'ks_ring_wings',
    category: 'ring',
    name: 'خاتم أجنحة الفراشة',
    grade: 'A',
    price: 631800,
    accentHex: '#F472B6',
    secondaryHex: '#F59E0B',
    variant: 'wings_ring',
    description: 'خاتم مرصع بأجنحة ملونة وأحجار كريمة متناغمة.',
  },
  {
    id: 'ks_ring_emerald',
    category: 'ring',
    name: 'خاتم الزمرد الأخضر',
    grade: 'A+',
    price: 1263600,
    accentHex: '#34D399',
    secondaryHex: '#047857',
    variant: 'emerald_ring',
    description: 'زمردة سعودية ملكية محاطة بتاج من الألماس.',
  },
  {
    id: 'ks_ring_galaxy',
    category: 'ring',
    name: 'خاتم المجرة الياقوتية',
    grade: 'A',
    price: 631800,
    accentHex: '#60A5FA',
    secondaryHex: '#1E40AF',
    variant: 'galaxy_ring',
    description: 'خاتم أزرق عميق مرصع بنجوم الألماس المتلألئة.',
  },
  {
    id: 'ks_ring_citrine',
    category: 'ring',
    name: 'خاتم الألماس الأصفر',
    grade: 'B+',
    price: 315900,
    accentHex: '#FEF08A',
    secondaryHex: '#CA8A04',
    variant: 'citrine_ring',
    description: 'ألماسة صفراء مصقولة بقطع دائري مزدوج.',
  },
  {
    id: 'ks_ring_butterfly',
    category: 'ring',
    name: 'خاتم الفراشة الكريستالية',
    grade: 'A+',
    price: 1263600,
    accentHex: '#C084FC',
    secondaryHex: '#4338CA',
    variant: 'butterfly_ring',
    description: 'فراشة كريستالية بنفسجية تزين خاتماً من البلاتين.',
  },

  // 4. Watches (ساعة)
  {
    id: 'ks_watch_dragon',
    category: 'watch',
    name: 'ساعة التنين الذهبية',
    grade: 'A+',
    price: 631800,
    accentHex: '#F87171',
    secondaryHex: '#F59E0B',
    variant: 'dragon_watch',
    description: 'ساعة فاخرة بميناء ناري وتفاصيل ذهبية منقوشة.',
  },
  {
    id: 'ks_watch_moon',
    category: 'watch',
    name: 'ساعة القمر الكلاسيكية',
    grade: 'A',
    price: 315900,
    accentHex: '#A78BFA',
    secondaryHex: '#1E1B4B',
    variant: 'moon_watch',
    description: 'ساعة ليلية بميناء فلكي وعقارب ذهبية.',
  },
  {
    id: 'ks_watch_emerald',
    category: 'watch',
    name: 'ساعة الزمرد الرياضية',
    grade: 'B+',
    price: 157950,
    accentHex: '#34D399',
    secondaryHex: '#065F46',
    variant: 'emerald_watch',
    description: 'ساعة خضراء زاهية بإطار معدني مصقول.',
  },
  {
    id: 'ks_watch_pearl',
    category: 'watch',
    name: 'ساعة اللؤلؤ الفاخرة',
    grade: 'A+',
    price: 631800,
    accentHex: '#FDE68A',
    secondaryHex: '#B45309',
    variant: 'pearl_watch',
    description: 'ساعة ذهبية كلاسيكية بميناء لؤلؤي ناعم.',
  },
  {
    id: 'ks_watch_butterfly',
    category: 'watch',
    name: 'ساعة الفراشة البنفسجية',
    grade: 'A',
    price: 315900,
    accentHex: '#D8B4FE',
    secondaryHex: '#9333EA',
    variant: 'butterfly_watch',
    description: 'سوار لافندر مزين بفراشة وأحجار لامعة.',
  },
  {
    id: 'ks_watch_rose',
    category: 'watch',
    name: 'ساعة الورد المرصعة',
    grade: 'B+',
    price: 157950,
    accentHex: '#F9A8D4',
    secondaryHex: '#BE185D',
    variant: 'rose_watch',
    description: 'ساعة وردية مرصعة بالكريستال مع نقش زهري.',
  },
  {
    id: 'ks_watch_star',
    category: 'watch',
    name: 'ساعة النجوم الزرقاء',
    grade: 'A',
    price: 315900,
    accentHex: '#38BDF8',
    secondaryHex: '#1E3A8A',
    variant: 'star_watch',
    description: 'ميناء سماوي متلألئ بسوار كحلي أنيق.',
  },
];

export function getKeepsakeById(id: string): KeepsakeDefinition {
  return KEEPSAKE_CATALOG.find((k) => k.id === id) || KEEPSAKE_CATALOG[0];
}

export interface KeepsakeEvolutionSpec {
  tier: 1 | 2 | 3 | 4 | 5;
  title: string;
  auraHex: string;
  glowOpacity: number;
  ringStyle: 'subtle' | 'spark' | 'gold' | 'royal' | 'legendary';
}

export function keepsakeEvolutionTier(level: number): KeepsakeEvolutionSpec {
  if (level >= 60) {
    return { tier: 5, title: 'طور الخلود الأسطوري', auraHex: '#FFE47A', glowOpacity: 0.95, ringStyle: 'legendary' };
  }
  if (level >= 30) {
    return { tier: 4, title: 'طور الإشعاع الملكي', auraHex: '#C084FC', glowOpacity: 0.85, ringStyle: 'royal' };
  }
  if (level >= 15) {
    return { tier: 3, title: 'طور الهالة الذهبية', auraHex: '#F5B82E', glowOpacity: 0.72, ringStyle: 'gold' };
  }
  if (level >= 5) {
    return { tier: 2, title: 'طور التلألؤ', auraHex: '#2DD4BF', glowOpacity: 0.58, ringStyle: 'spark' };
  }
  return { tier: 1, title: 'طور البداية', auraHex: '#9A9AA6', glowOpacity: 0.35, ringStyle: 'subtle' };
}

export interface RelationLevelProgress {
  level: number;
  points: number;
  currentFloorPts: number;
  nextLevelPts: number;
  progressPct: number;
  evolution: KeepsakeEvolutionSpec;
}

export function pointsForRelationLevel(level: number): number {
  if (level <= 1) return 0;
  return 12 * (level - 1) * (level - 1);
}

export function relationLevelProgress(points: number): RelationLevelProgress {
  const safePts = Math.max(0, Math.floor(points || 0));
  const level = Math.max(1, Math.min(180, Math.floor(Math.sqrt(safePts / 12)) + 1));
  const currentFloorPts = pointsForRelationLevel(level);
  const nextLevelPts = pointsForRelationLevel(level + 1);
  const span = Math.max(1, nextLevelPts - currentFloorPts);
  const progressPct = Math.max(5, Math.min(100, Math.round(((safePts - currentFloorPts) / span) * 100)));
  return {
    level,
    points: safePts,
    currentFloorPts,
    nextLevelPts,
    progressPct,
    evolution: keepsakeEvolutionTier(level),
  };
}

export interface RelationMilestone {
  level: number;
  coins: number;
  title: string;
  perk: string;
}

export const RELATION_MILESTONES: RelationMilestone[] = [
  { level: 3, coins: 500, title: 'مكافأة الانطلاقة', perk: '+500 عملة عند الوصول للمستوى 3' },
  { level: 5, coins: 1500, title: 'تطور التذكار · الطور 2', perk: '+1,500 عملة + هالة تلألؤ للتذكار' },
  { level: 10, coins: 4000, title: 'وسام الانسجام', perk: '+4,000 عملة عند المستوى 10' },
  { level: 15, coins: 10000, title: 'تطور التذكار · الطور 3', perk: '+10,000 عملة + إشعاع ذهبي' },
  { level: 30, coins: 25000, title: 'تطور التذكار · الطور 4', perk: '+25,000 عملة + هالة ملكية بنفسجية' },
  { level: 60, coins: 80000, title: 'تطور التذكار · الخلود', perk: '+80,000 عملة + تاج الخلود الأسطوري' },
];

export interface Relationship {
  id: string;
  users: string[];
  requesterId: string;
  addresseeId: string;
  requesterName: string;
  requesterAvatar: string;
  addresseeName: string;
  addresseeAvatar: string;
  relationType: RelationType;
  status: 'pending' | 'active';
  keepsakeId: string;
  interactionPoints: number;
  startedAtMs: number;
  lastPulseA: string;
  lastPulseB: string;
  hiddenBy: string[];
  isPublic: boolean;
  claimedRewards: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function relationDaysCount(startedAtMs: number): number {
  if (!startedAtMs || startedAtMs <= 0) return 0;
  return Math.max(1, Math.floor((Date.now() - startedAtMs) / (24 * 60 * 60 * 1000)) + 1);
}

const DEFAULT_PUBLIC_APP_URL =
  'https://ais-pre-rbhy7wm66zqayj4kg3j36o-1029930976450.europe-west2.run.app';

export function getPublicAppUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_PUBLIC_APP_URL;
  const origin = window.location.origin;
  if (/^https:\/\/ais-dev-/i.test(origin)) {
    return origin.replace(/^https:\/\/ais-dev-/i, 'https://ais-pre-');
  }
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return origin;
  }
  return origin || DEFAULT_PUBLIC_APP_URL;
}

export function getPublicRoomShareUrl(roomId: string): string {
  const base = getPublicAppUrl().replace(/\/+$/, '');
  return `${base}/?room=${encodeURIComponent(roomId)}`;
}

