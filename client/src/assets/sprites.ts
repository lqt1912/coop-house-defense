const RAW_ASSETS = import.meta.glob('/assets/**/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const NORMALIZED_ASSET_MAP = new Map<string, string>();
for (const [key, svg] of Object.entries(RAW_ASSETS)) {
  NORMALIZED_ASSET_MAP.set(key, svg);
  const withoutLeading = key.replace(/^\/+/, '');
  NORMALIZED_ASSET_MAP.set(withoutLeading, svg);
  const withoutAssets = withoutLeading.replace(/^assets\//, '');
  NORMALIZED_ASSET_MAP.set(withoutAssets, svg);
}

const IMAGE_CACHE = new Map<string, HTMLImageElement>();

function wrapSvg(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120" style="width:100%;height:100%;overflow:visible;">${body}</svg>`;
}

function kawaiiEyes(cxL: number, cxR: number, cy: number, angry = false, cool = false): string {
  const brows = angry
    ? `<path d="M${cxL - 7} ${cy - 8} L${cxL + 4} ${cy - 4} M${cxR + 7} ${cy - 8} L${cxR - 4} ${cy - 4}" stroke="#3B2010" stroke-width="3.4" stroke-linecap="round"/>`
    : cool
      ? `<rect x="${cxL - 8}" y="${cy - 5}" width="16" height="9" rx="3" fill="#3B2010"/><rect x="${cxR - 8}" y="${cy - 5}" width="16" height="9" rx="3" fill="#3B2010"/><line x1="${cxL - 5}" y1="${cy - 2}" x2="${cxL + 1}" y2="${cy - 2}" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>`
      : '';
  if (cool) {
    return `${brows}<path d="M${(cxL + cxR) / 2 - 6} ${cy + 9} Q${(cxL + cxR) / 2} ${cy + 14} ${(cxL + cxR) / 2 + 6} ${cy + 9}" fill="none" stroke="#3B2010" stroke-width="3" stroke-linecap="round"/>`;
  }
  return `
    <circle cx="${cxL}" cy="${cy}" r="6" fill="#FFFFFF" stroke="#3B2010" stroke-width="3"/>
    <circle cx="${cxR}" cy="${cy}" r="6" fill="#FFFFFF" stroke="#3B2010" stroke-width="3"/>
    <circle cx="${cxL + 1}" cy="${cy}" r="2.6" fill="#3B2010"/>
    <circle cx="${cxR - 1}" cy="${cy}" r="2.6" fill="#3B2010"/>
    <circle cx="${cxL - 1}" cy="${cy - 2}" r="1.4" fill="#FFFFFF"/>
    <circle cx="${cxR - 3}" cy="${cy - 2}" r="1.4" fill="#FFFFFF"/>
    ${brows}
    <path d="M${(cxL + cxR) / 2 - 5} ${cy + 10} Q${(cxL + cxR) / 2} ${cy + 15} ${(cxL + cxR) / 2 + 5} ${cy + 10}" fill="none" stroke="#3B2010" stroke-width="2.8" stroke-linecap="round"/>
  `;
}

function starTierExtras(star: 1 | 2 | 3 | 4): string {
  if (star === 2) {
    return `<polygon points="94,18 97,25 104,26 98,31 100,38 94,34 88,38 90,31 84,26 91,25" fill="#FDE68A" stroke="#3B2010" stroke-width="2.4"/>`;
  }
  if (star === 3) {
    return `
      <circle cx="60" cy="60" r="50" fill="none" stroke="#FBBF24" stroke-width="3" stroke-dasharray="8 6"/>
      <path d="M46 16 L51 8 L60 15 L69 8 L74 16 Z" fill="#FBBF24" stroke="#3B2010" stroke-width="3" stroke-linejoin="round"/>
    `;
  }
  if (star === 4) {
    return `
      <circle cx="60" cy="60" r="52" fill="none" stroke="#BE123C" stroke-width="4" stroke-dasharray="10 5"/>
      <polygon points="18,22 22,12 26,22 36,26 26,30 22,40 18,30 8,26" fill="#FDE68A" stroke="#3B2010" stroke-width="2.2"/>
      <polygon points="98,20 101,12 104,20 112,23 104,26 101,34 98,26 90,23" fill="#1D4ED8" stroke="#3B2010" stroke-width="2.2"/>
    `;
  }
  return '';
}

function buildProceduralWeaponSvg(key: string, star: 1 | 2 | 3 | 4, accentHex: string): string {
  const shadow = `<ellipse cx="60" cy="108" rx="33" ry="7" fill="#3B2010" opacity="0.16"/>`;
  const angry = star >= 2;
  const cool = star >= 3;
  const extra = starTierExtras(star);

  switch (key) {
    case 'vacuum': {
      const fill = star === 1 ? '#1D4ED8' : star === 2 ? '#14B8A6' : '#BE123C';
      return wrapSvg(`
        ${shadow}${extra}
        <circle cx="60" cy="68" r="32" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
        <circle cx="60" cy="68" r="21" fill="#FFF8EC" stroke="#3B2010" stroke-width="3.5"/>
        <path d="M35 45 C30 24, 52 16, 62 32" fill="none" stroke="#3B2010" stroke-width="8" stroke-linecap="round"/>
        <path d="M35 45 C30 24, 52 16, 62 32" fill="none" stroke="#94A3B8" stroke-width="4" stroke-linecap="round"/>
        ${star === 3 ? '<circle cx="60" cy="68" r="10" fill="#3B2010"/><circle cx="60" cy="68" r="5" fill="#F472B6"/>' : ''}
        ${kawaiiEyes(50, 62, 64, angry, cool)}
      `);
    }
    case 'speaker': {
      const fill = star === 1 ? '#1E3A8A' : star === 2 ? '#BE123C' : '#F97316';
      return wrapSvg(`
        ${shadow}${extra}
        <rect x="28" y="24" width="64" height="78" rx="14" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
        <circle cx="60" cy="72" r="20" fill="#3B2010"/>
        <circle cx="60" cy="72" r="12" fill="#FBBF24" stroke="#FFF8EC" stroke-width="2.5"/>
        <rect x="40" y="32" width="40" height="16" rx="6" fill="#FFF8EC" stroke="#3B2010" stroke-width="3"/>
        ${kawaiiEyes(51, 69, 40, angry, cool)}
        ${star >= 2 ? '<path d="M16 48 Q8 60 16 74 M104 48 Q112 60 104 74" fill="none" stroke="#1D4ED8" stroke-width="4" stroke-linecap="round"/>' : ''}
      `);
    }
    case 'spray': {
      const fill = star === 1 ? '#22C55E' : star === 2 ? '#1D4ED8' : '#EF4444';
      return wrapSvg(`
        ${shadow}${extra}
        <rect x="40" y="34" width="40" height="68" rx="12" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
        <path d="M46 34 L50 20 L70 20 L74 34 Z" fill="#FDE68A" stroke="#3B2010" stroke-width="4"/>
        <rect x="64" y="18" width="16" height="8" rx="3" fill="#F97316" stroke="#3B2010" stroke-width="3"/>
        <path d="M84 22 L104 14 M84 24 L106 26 M84 26 L102 36" stroke="#F97316" stroke-width="4" stroke-linecap="round"/>
        ${kawaiiEyes(51, 69, 64, angry, cool)}
      `);
    }
    case 'ac': {
      const fill = star === 3 ? '#1D4ED8' : '#FFF8EC';
      return wrapSvg(`
        ${shadow}${extra}
        <rect x="18" y="32" width="84" height="52" rx="14" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
        <rect x="26" y="66" width="68" height="10" rx="4" fill="#1D4ED8" stroke="#3B2010" stroke-width="3"/>
        <path d="M34 86 L28 102 M58 86 L54 104 M84 86 L88 102" stroke="#1D4ED8" stroke-width="4.5" stroke-linecap="round"/>
        ${kawaiiEyes(48, 72, 49, angry, cool)}
      `);
    }
    case 'router': {
      const fill = star === 1 ? '#FFF8EC' : star === 2 ? '#1D4ED8' : '#1E3A8A';
      return wrapSvg(`
        ${shadow}${extra}
        <line x1="36" y1="54" x2="26" y2="20" stroke="#3B2010" stroke-width="5" stroke-linecap="round"/>
        <line x1="84" y1="54" x2="94" y2="20" stroke="#3B2010" stroke-width="5" stroke-linecap="round"/>
        ${star >= 2 ? '<line x1="60" y1="54" x2="60" y2="16" stroke="#3B2010" stroke-width="5" stroke-linecap="round"/>' : ''}
        <circle cx="26" cy="20" r="5" fill="#22C55E" stroke="#3B2010" stroke-width="2.5"/>
        <circle cx="94" cy="20" r="5" fill="#FBBF24" stroke="#3B2010" stroke-width="2.5"/>
        <rect x="22" y="54" width="76" height="40" rx="12" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
        ${kawaiiEyes(47, 73, 72, angry, cool)}
      `);
    }
    case 'induction': {
      const fill = star === 3 ? '#EF4444' : '#3B2010';
      return wrapSvg(`
        ${shadow}${extra}
        <rect x="20" y="28" width="80" height="72" rx="14" fill="#94A3B8" stroke="#3B2010" stroke-width="5"/>
        <circle cx="60" cy="60" r="24" fill="${fill}" stroke="#F97316" stroke-width="4"/>
        <circle cx="60" cy="60" r="14" fill="none" stroke="#FDE68A" stroke-width="3" stroke-dasharray="6 4"/>
        ${kawaiiEyes(50, 70, 58, angry, false)}
      `);
    }
    case 'microwave': {
      const fill = star === 1 ? '#FFF8EC' : star === 2 ? '#FDE68A' : '#BE123C';
      return wrapSvg(`
        ${shadow}${extra}
        <rect x="18" y="32" width="84" height="62" rx="12" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
        <rect x="26" y="42" width="48" height="42" rx="7" fill="#1D4ED8" stroke="#3B2010" stroke-width="3.5"/>
        <circle cx="88" cy="52" r="6" fill="#F97316" stroke="#3B2010" stroke-width="2.5"/>
        <circle cx="88" cy="70" r="6" fill="#22C55E" stroke="#3B2010" stroke-width="2.5"/>
        <path d="M50 45 L44 61 L52 61 L46 78 L60 58 L52 58 Z" fill="#FDE68A" stroke="#3B2010" stroke-width="2"/>
        ${kawaiiEyes(42, 58, 60, angry, false)}
      `);
    }
    case 'ledger': {
      const fill = star === 1 ? '#FDE68A' : star === 2 ? '#EF4444' : '#FBBF24';
      return wrapSvg(`
        ${shadow}${extra}
        <rect x="28" y="22" width="64" height="80" rx="10" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
        <rect x="28" y="22" width="14" height="80" rx="5" fill="#78350F" stroke="#3B2010" stroke-width="4"/>
        <rect x="48" y="34" width="34" height="14" rx="4" fill="#FFF8EC" stroke="#3B2010" stroke-width="3"/>
        <circle cx="75" cy="84" r="10" fill="#EF4444" stroke="#3B2010" stroke-width="3"/>
        ${kawaiiEyes(55, 73, 62, angry, cool)}
      `);
    }
    case 'rc_car': {
      const fill = star === 1 ? '#EF4444' : star === 2 ? '#1D4ED8' : '#22C55E';
      return wrapSvg(`
        ${shadow}${extra}
        <path d="M24 68 L36 44 L82 44 L96 68 Z" fill="${fill}" stroke="#3B2010" stroke-width="5" stroke-linejoin="round"/>
        <rect x="18" y="66" width="84" height="22" rx="10" fill="#FBBF24" stroke="#3B2010" stroke-width="4.5"/>
        <circle cx="36" cy="90" r="12" fill="#3B2010" stroke="#94A3B8" stroke-width="3"/>
        <circle cx="84" cy="90" r="12" fill="#3B2010" stroke="#94A3B8" stroke-width="3"/>
        <line x1="34" y1="44" x2="26" y2="20" stroke="#3B2010" stroke-width="4" stroke-linecap="round"/>
        ${kawaiiEyes(49, 69, 58, angry, cool)}
      `);
    }
    case 'teddy': {
      const fill = star === 1 ? '#B45309' : star === 2 ? '#F97316' : '#FBBF24';
      return wrapSvg(`
        ${shadow}${extra}
        <circle cx="35" cy="30" r="13" fill="${fill}" stroke="#3B2010" stroke-width="4.5"/>
        <circle cx="85" cy="30" r="13" fill="${fill}" stroke="#3B2010" stroke-width="4.5"/>
        <circle cx="60" cy="48" r="28" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
        <ellipse cx="60" cy="84" rx="28" ry="20" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
        <ellipse cx="60" cy="56" rx="12" ry="9" fill="#FDE68A" stroke="#3B2010" stroke-width="3"/>
        <circle cx="60" cy="53" r="4" fill="#3B2010"/>
        ${star >= 2 ? '<polygon points="48,72 60,79 72,72 72,84 60,79 48,84" fill="#EF4444" stroke="#3B2010" stroke-width="2.5"/>' : ''}
        ${kawaiiEyes(49, 71, 44, angry, false)}
      `);
    }
    case 'lego': {
      const fill = star === 1 ? '#FBBF24' : star === 2 ? '#1D4ED8' : '#EF4444';
      return wrapSvg(`
        ${shadow}${extra}
        <rect x="44" y="16" width="32" height="10" rx="4" fill="${fill}" stroke="#3B2010" stroke-width="4"/>
        <rect x="32" y="26" width="56" height="36" rx="8" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
        <rect x="26" y="64" width="68" height="34" rx="8" fill="#1E3A8A" stroke="#3B2010" stroke-width="5"/>
        ${kawaiiEyes(48, 72, 44, angry, cool)}
      `);
    }
    case 'spinner': {
      const fill = star === 1 ? '#B45309' : star === 2 ? '#94A3B8' : '#F97316';
      return wrapSvg(`
        ${shadow}${extra}
        <rect x="54" y="18" width="12" height="14" rx="4" fill="#FBBF24" stroke="#3B2010" stroke-width="3.5"/>
        <polygon points="22,42 98,42 80,82 40,82" fill="${fill}" stroke="#3B2010" stroke-width="5" stroke-linejoin="round"/>
        <polygon points="48,82 72,82 60,104" fill="#94A3B8" stroke="#3B2010" stroke-width="4"/>
        ${kawaiiEyes(49, 71, 58, angry, cool)}
      `);
    }
    case 'soap': {
      const fill = star === 1 ? '#F472B6' : star === 2 ? '#1D4ED8' : '#BE123C';
      return wrapSvg(`
        ${shadow}${extra}
        <circle cx="30" cy="36" r="9" fill="#FFFFFF" stroke="#3B2010" stroke-width="3"/>
        <circle cx="92" cy="40" r="11" fill="#FFFFFF" stroke="#3B2010" stroke-width="3"/>
        <circle cx="82" cy="24" r="6" fill="#FFF8EC" stroke="#3B2010" stroke-width="2.5"/>
        <rect x="24" y="44" width="72" height="46" rx="20" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
        <rect x="34" y="54" width="52" height="26" rx="12" fill="#FFF8EC" opacity="0.45"/>
        ${kawaiiEyes(48, 72, 65, angry, false)}
      `);
    }
    case 'shower': {
      const fill = star === 1 ? '#94A3B8' : star === 2 ? '#1D4ED8' : '#EF4444';
      return wrapSvg(`
        ${shadow}${extra}
        <path d="M36 98 L40 52 C40 30, 82 28, 82 44" fill="none" stroke="#3B2010" stroke-width="10" stroke-linecap="round"/>
        <path d="M36 98 L40 52 C40 30, 82 28, 82 44" fill="none" stroke="${fill}" stroke-width="5" stroke-linecap="round"/>
        <ellipse cx="80" cy="48" rx="18" ry="10" transform="rotate(24 80 48)" fill="#FFF8EC" stroke="#3B2010" stroke-width="4.5"/>
        <path d="M78 62 L72 86 M88 64 L88 92 M96 58 L104 84" stroke="#1D4ED8" stroke-width="4" stroke-linecap="round"/>
        ${kawaiiEyes(42, 58, 46, angry, cool)}
      `);
    }
    case 'toothbrush': {
      const fill = star === 1 ? '#22C55E' : star === 2 ? '#1D4ED8' : '#F97316';
      return wrapSvg(`
        ${shadow}${extra}
        <g transform="rotate(-18 60 60)">
          <rect x="46" y="22" width="28" height="80" rx="12" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
          <rect x="52" y="16" width="28" height="22" rx="6" fill="#FFFFFF" stroke="#3B2010" stroke-width="4"/>
          <circle cx="60" cy="84" r="6" fill="#EF4444" stroke="#3B2010" stroke-width="3"/>
          ${kawaiiEyes(52, 68, 56, angry, cool)}
        </g>
      `);
    }
    case 'tp_roll': {
      const fill = star === 3 ? '#FBBF24' : '#FFFFFF';
      return wrapSvg(`
        ${shadow}${extra}
        <path d="M32 76 L20 100 L44 98 Z" fill="#FFF8EC" stroke="#3B2010" stroke-width="4"/>
        <rect x="28" y="34" width="64" height="58" rx="12" fill="${fill}" stroke="#3B2010" stroke-width="5"/>
        <ellipse cx="60" cy="34" rx="32" ry="11" fill="#FFF8EC" stroke="#3B2010" stroke-width="4.5"/>
        <ellipse cx="60" cy="34" rx="11" ry="4" fill="#78350F" stroke="#3B2010" stroke-width="2.5"/>
        ${kawaiiEyes(48, 72, 62, angry, cool)}
      `);
    }
    case 'parent_combo': {
      return wrapSvg(`
        ${shadow}${extra}
        <rect x="52" y="64" width="16" height="40" rx="7" fill="#78350F" stroke="#3B2010" stroke-width="4"/>
        <path d="M24 58 C12 42, 22 18, 60 16 C98 18, 108 42, 96 58 Z" fill="#F97316" stroke="#3B2010" stroke-width="5"/>
        <rect x="34" y="24" width="22" height="36" rx="10" transform="rotate(-14 45 42)" fill="#FBBF24" stroke="#3B2010" stroke-width="3.5"/>
        <rect x="64" y="24" width="22" height="36" rx="10" transform="rotate(14 75 42)" fill="#FBBF24" stroke="#3B2010" stroke-width="3.5"/>
        ${kawaiiEyes(48, 72, 46, true, false)}
      `);
    }
    case 'boba_disco': {
      return wrapSvg(`
        ${shadow}${extra}
        <circle cx="60" cy="24" r="14" fill="#94A3B8" stroke="#3B2010" stroke-width="4"/>
        <path d="M32 42 L88 42 L80 100 L40 100 Z" fill="#F472B6" stroke="#3B2010" stroke-width="5" stroke-linejoin="round"/>
        <ellipse cx="60" cy="42" rx="30" ry="6" fill="#FBBF24" stroke="#3B2010" stroke-width="3.5"/>
        ${kawaiiEyes(48, 72, 68, false, true)}
      `);
    }
    case 'freeze_ping': {
      return wrapSvg(`
        ${shadow}${extra}
        <path d="M24 68 C16 48, 38 30, 60 36 C82 28, 104 48, 96 68 Z" fill="#1D4ED8" stroke="#3B2010" stroke-width="5"/>
        <line x1="60" y1="36" x2="60" y2="14" stroke="#EF4444" stroke-width="5" stroke-linecap="round"/>
        <circle cx="60" cy="14" r="5" fill="#FDE68A" stroke="#3B2010" stroke-width="3"/>
        <polygon points="36,80 42,96 48,80" fill="#FFF8EC" stroke="#3B2010" stroke-width="3"/>
        <polygon points="72,80 78,96 84,80" fill="#FFF8EC" stroke="#3B2010" stroke-width="3"/>
        ${kawaiiEyes(48, 72, 56, true, false)}
      `);
    }
    case 'kitchen_reactor': {
      return wrapSvg(`
        ${shadow}${extra}
        <rect x="20" y="28" width="80" height="72" rx="16" fill="#1E3A8A" stroke="#3B2010" stroke-width="5"/>
        <circle cx="60" cy="64" r="24" fill="#EF4444" stroke="#FBBF24" stroke-width="4"/>
        <path d="M60 44 L52 64 L62 64 L54 84 L70 60 L60 60 Z" fill="#FDE68A" stroke="#3B2010" stroke-width="2.5"/>
        ${kawaiiEyes(47, 73, 52, true, false)}
      `);
    }
    case 'toy_train': {
      return wrapSvg(`
        ${shadow}${extra}
        <rect x="20" y="44" width="80" height="44" rx="12" fill="#EF4444" stroke="#3B2010" stroke-width="5"/>
        <rect x="64" y="24" width="30" height="22" rx="6" fill="#FBBF24" stroke="#3B2010" stroke-width="4"/>
        <rect x="28" y="26" width="14" height="18" rx="4" fill="#1D4ED8" stroke="#3B2010" stroke-width="4"/>
        <circle cx="36" cy="92" r="10" fill="#3B2010" stroke="#FDE68A" stroke-width="3"/>
        <circle cx="62" cy="92" r="10" fill="#3B2010" stroke="#FDE68A" stroke-width="3"/>
        <circle cx="86" cy="92" r="10" fill="#3B2010" stroke="#FDE68A" stroke-width="3"/>
        ${kawaiiEyes(42, 58, 62, true, false)}
      `);
    }
    case 'thunder_bath': {
      return wrapSvg(`
        ${shadow}${extra}
        <path d="M22 58 L98 58 L90 92 C86 100, 34 100, 30 92 Z" fill="#FFF8EC" stroke="#3B2010" stroke-width="5"/>
        <path d="M36 28 C28 18, 50 10, 60 18 C72 10, 92 18, 84 32 Z" fill="#1D4ED8" stroke="#3B2010" stroke-width="4"/>
        <path d="M62 32 L54 46 L62 46 L56 58 L69 42 L61 42 Z" fill="#FBBF24" stroke="#3B2010" stroke-width="2"/>
        ${kawaiiEyes(48, 72, 74, true, false)}
      `);
    }
    case 'immortal_bear': {
      return wrapSvg(`
        ${shadow}${extra}
        <circle cx="34" cy="34" r="12" fill="#FBBF24" stroke="#3B2010" stroke-width="4.5"/>
        <circle cx="86" cy="34" r="12" fill="#FBBF24" stroke="#3B2010" stroke-width="4.5"/>
        <circle cx="60" cy="58" r="30" fill="#F97316" stroke="#3B2010" stroke-width="5"/>
        <path d="M28 42 C36 22, 84 22, 92 42 Z" fill="#FBBF24" stroke="#3B2010" stroke-width="4.5"/>
        <circle cx="88" cy="76" r="16" fill="#FDE68A" stroke="#3B2010" stroke-width="4"/>
        ${kawaiiEyes(48, 72, 58, true, false)}
      `);
    }
    case 'royal_tp_storm': {
      return wrapSvg(`
        ${shadow}${extra}
        <path d="M20 42 Q60 22 100 42 Q88 78 60 104 Q32 78 20 42 Z" fill="#FFF8EC" stroke="#3B2010" stroke-width="5"/>
        <rect x="40" y="34" width="40" height="36" rx="9" fill="#FBBF24" stroke="#3B2010" stroke-width="4"/>
        <path d="M46 28 L52 18 L60 26 L68 18 L74 28 Z" fill="#BE123C" stroke="#3B2010" stroke-width="3"/>
        ${kawaiiEyes(50, 70, 52, true, true)}
      `);
    }
    default: {
      const safeLabel = (fallbackOrClean(key) || 'VT').slice(0, 4).toUpperCase();
      return wrapSvg(`
        ${shadow}${extra}
        <rect x="24" y="24" width="72" height="72" rx="22" fill="${accentHex}" stroke="#3B2010" stroke-width="5"/>
        ${kawaiiEyes(47, 73, 52, angry, cool)}
        <text x="60" y="88" text-anchor="middle" font-size="14" font-weight="900" fill="#3B2010">${safeLabel}</text>
      `);
    }
  }
}

function fallbackOrClean(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '');
}

function buildProceduralEnemySvg(idHint: string, accentHex: string): string {
  const shadow = `<ellipse cx="60" cy="108" rx="30" ry="6" fill="#3B2010" opacity="0.16"/>`;
  const isBoss = idHint.includes('boss');
  const crown = isBoss
    ? `<path d="M40 24 L47 10 L60 20 L73 10 L80 24 Z" fill="#FBBF24" stroke="#3B2010" stroke-width="3.5" stroke-linejoin="round"/>`
    : '';
  const bodyColor = isBoss ? '#EF4444' : accentHex;
  return wrapSvg(`
    ${shadow}
    ${crown}
    <path d="M26 66 C24 38, 42 26, 60 26 C78 26, 96 38, 94 66 C94 90, 78 100, 60 100 C42 100, 26 90, 26 66 Z" fill="${bodyColor}" stroke="#3B2010" stroke-width="5"/>
    ${kawaiiEyes(47, 73, 56, true, false)}
    <path d="M46 78 L54 73 L60 79 L66 73 L74 78" fill="none" stroke="#FFF8EC" stroke-width="3.5" stroke-linecap="round"/>
  `);
}

export function getSvgMarkup(svgPath: string, fallbackLabel = 'VT', accentHex = '#FBBF24'): string {
  const cleanPath = svgPath.trim();
  const exact =
    NORMALIZED_ASSET_MAP.get(cleanPath) ||
    NORMALIZED_ASSET_MAP.get(cleanPath.replace(/^\/+/, '')) ||
    NORMALIZED_ASSET_MAP.get(cleanPath.replace(/^\/?assets\//, ''));
  if (exact) {
    return exact;
  }

  // Handle procedural_weapon_s1 / procedural_storm_s4 / procedural_boss_shipper etc.
  const lower = cleanPath.toLowerCase();
  const starMatch = lower.match(/_s([1-4])/);
  const star = (starMatch ? Number(starMatch[1]) : 1) as 1 | 2 | 3 | 4;

  const knownKeys = [
    'parent_combo',
    'boba_disco',
    'freeze_ping',
    'kitchen_reactor',
    'toy_train',
    'thunder_bath',
    'immortal_bear',
    'royal_tp_storm',
    'rc_car',
    'tp_roll',
    'vacuum',
    'speaker',
    'spray',
    'ac',
    'router',
    'induction',
    'microwave',
    'ledger',
    'teddy',
    'lego',
    'spinner',
    'soap',
    'shower',
    'toothbrush',
  ];

  for (const key of knownKeys) {
    if (lower.includes(key)) {
      return buildProceduralWeaponSvg(key, star, accentHex);
    }
  }

  if (lower.includes('enemy') || lower.includes('boss')) {
    return buildProceduralEnemySvg(lower, accentHex);
  }

  return buildProceduralWeaponSvg(fallbackLabel, star, accentHex);
}

export function getSpriteImage(svgPath: string, label?: string, accentHex?: string): HTMLImageElement {
  const cacheKey = `${svgPath}|${label || ''}|${accentHex || ''}`;
  const existing = IMAGE_CACHE.get(cacheKey);
  if (existing) {
    return existing;
  }
  const raw = getSvgMarkup(svgPath, label, accentHex);
  const normalizedSvg = raw.includes('width=')
    ? raw
    : raw.replace('<svg ', '<svg width="120" height="120" ');
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(normalizedSvg)}`;
  IMAGE_CACHE.set(cacheKey, img);
  return img;
}

/* ==================== CRISP INLINE VECTOR UI ICONS (ZERO EMOJI) ==================== */

export const iconCoin = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#FBBF24" stroke="#3B2010" stroke-width="2.4"/><circle cx="12" cy="12" r="6" fill="none" stroke="#B45309" stroke-width="2"/><rect x="10.5" y="9.5" width="3" height="5" rx="0.8" fill="#B45309"/></svg>`;

export const iconGem = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><polygon points="6,3 18,3 22,9 12,21 2,9" fill="#1D4ED8" stroke="#3B2010" stroke-width="2.2" stroke-linejoin="round"/><polyline points="2,9 22,9" fill="none" stroke="#FFFFFF" stroke-width="1.6"/></svg>`;

export const iconTicket = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4V7z" fill="#F472B6" stroke="#3B2010" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="12" r="2" fill="#FFF8EC"/></svg>`;

export const iconDust = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><polygon points="12,2 15,9 22,12 15,15 12,22 9,15 2,12 9,9" fill="#BE123C" stroke="#3B2010" stroke-width="2.2" stroke-linejoin="round"/></svg>`;

export const iconStar = (color = '#FBBF24'): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><polygon points="12,2 15,8.5 22,9.5 17,14.3 18.2,21.2 12,17.8 5.8,21.2 7,14.3 2,9.5 9,8.5" fill="${color}" stroke="#3B2010" stroke-width="2" stroke-linejoin="round"/></svg>`;

export const iconSword = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/><path d="M9.5 17.5L21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4"/></svg>`;

export const iconShield = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><path d="M12 2l8 3.5V11c0 5.5-3.4 9.6-8 11-4.6-1.4-8-5.5-8-11V5.5L12 2z" fill="#1D4ED8" stroke="#3B2010" stroke-width="2.2" stroke-linejoin="round"/></svg>`;

export const iconUsers = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;

export const iconTrophy = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0V4z" fill="#FBBF24" stroke="#3B2010" stroke-width="2.2"/><path d="M4 5h3v4H5a2 2 0 0 1-1-4zm16 0h-3v4h2a2 2 0 0 0 1-4zM10 14h4v4h3v2H7v-2h3v-4z" fill="#F97316" stroke="#3B2010" stroke-width="2" stroke-linejoin="round"/></svg>`;

export const iconGear = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z"/></svg>`;

export const iconBolt = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><polygon points="13,2 4,14 11,14 10,22 20,10 13,10" fill="#FBBF24" stroke="#3B2010" stroke-width="2" stroke-linejoin="round"/></svg>`;

export const iconHeart = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><path d="M12 21s-7.5-4.7-9.5-9A5.4 5.4 0 0 1 12 6.4 5.4 5.4 0 0 1 21.5 12C19.5 16.3 12 21 12 21z" fill="#EF4444" stroke="#3B2010" stroke-width="2.2" stroke-linejoin="round"/></svg>`;

export const iconBook = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;

export const iconBox = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1" fill="#FDE68A"/><path d="M12 8v13M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M7.5 8a2.5 2.5 0 0 1 0-5C9.5 3 12 8 12 8s2.5-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>`;

export const iconHome = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"/></svg>`;

export const iconSoundOn = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>`;

export const iconSoundOff = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`;

export const iconClose = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>`;

export const iconLock = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;

export const iconRefresh = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/></svg>`;

export const iconDice = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="#3B2010" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" fill="#FFF8EC"/><circle cx="8.5" cy="8.5" r="1.4" fill="#3B2010"/><circle cx="15.5" cy="8.5" r="1.4" fill="#3B2010"/><circle cx="12" cy="12" r="1.4" fill="#3B2010"/><circle cx="8.5" cy="15.5" r="1.4" fill="#3B2010"/><circle cx="15.5" cy="15.5" r="1.4" fill="#3B2010"/></svg>`;

export const iconHammer = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 5.5l4 4L9 19l-4-4 9.5-9.5z"/><path d="M13 4l4-1 4 4-1 4"/></svg>`;

export const iconCannon = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="17" r="3"/><path d="M5 12l12-5 2 5-12 4z"/><path d="M19 5l2-2"/></svg>`;

export const iconTower = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 21h12M7 21V9l5-5 5 5v12M9 13h6M9 17h6"/></svg>`;

export const iconHand = (): string =>
  `<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true"><path d="M21 6c-2.4 0-4.2 1.9-4.2 4.3v13.4l-2.6-2.4c-1.8-1.6-4.5-1.4-6 .4-1.4 1.7-1.1 4.2.6 5.6l9.8 8.8c2 1.8 4.6 2.9 7.4 2.9h6.8c5.2 0 9.2-4.2 9.2-9.5v-8.8c0-2.1-1.7-3.8-3.8-3.8-1.2 0-2.2.5-2.9 1.3-.6-1.7-2.2-2.9-4.1-2.9-1.2 0-2.3.5-3.1 1.4-.6-1.6-2.1-2.8-3.9-2.8-.6 0-1.2.1-1.8.4V10.3C25.2 7.9 23.4 6 21 6z" fill="#FFF8EC" stroke="#3B2010" stroke-width="3.2" stroke-linejoin="round"/><circle cx="21" cy="9.5" r="2.2" fill="#F97316"/></svg>`;

export const iconChevronLeft = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>`;

export const iconChevronRight = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>`;

export const iconCopy = (): string =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
