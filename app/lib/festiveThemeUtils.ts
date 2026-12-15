import type { DecorationPresetKey, FestiveFontKey } from '@/app/types/events';

export interface FestiveFontOption {
  value: FestiveFontKey;
  label: string;
  sample: string;
  cssFamily: string;
}

export const FESTIVE_FONT_OPTIONS: FestiveFontOption[] = [
  {
    value: 'default',
    label: 'Classique de l’hôtel',
    sample: 'Hôtel Le Pays · Élégance intemporelle',
    cssFamily: 'inherit',
  },
  {
    value: 'playfair',
    label: 'Playfair Display (Gala & Prestige)',
    sample: 'Célébration Royale à Sendou',
    cssFamily: "var(--font-festive-playfair), 'Playfair Display', Georgia, serif",
  },
  {
    value: 'cormorant',
    label: 'Cormorant Garamond (Romantique & Poétique)',
    sample: 'Douceur & Lumières au bord de l’eau',
    cssFamily: "var(--font-festive-cormorant), 'Cormorant Garamond', Georgia, serif",
  },
  {
    value: 'cinzel',
    label: 'Cinzel (Impérial & Solennel)',
    sample: 'RÉCEPTION & FESTIVITÉS',
    cssFamily: "var(--font-festive-cinzel), 'Cinzel', Georgia, serif",
  },
  {
    value: 'marcellus',
    label: 'Marcellus (Spirituel & Épuré)',
    sample: 'Quiétude & Teranga de Sendou',
    cssFamily: "var(--font-festive-marcellus), 'Marcellus', Georgia, serif",
  },
  {
    value: 'outfit',
    label: 'Outfit (Moderne & Estival)',
    sample: 'Escapade Balnéaire · Sendou',
    cssFamily: "var(--font-festive-outfit), 'Outfit', system-ui, sans-serif",
  },
];

export function getFestiveFontStack(fontKey?: FestiveFontKey | null): string {
  const matched = FESTIVE_FONT_OPTIONS.find((f) => f.value === fontKey);
  return matched ? matched.cssFamily : FESTIVE_FONT_OPTIONS[1].cssFamily;
}

export function hexToRgba(hex: string | undefined | null, alpha: number): string {
  const fallback = `rgba(90, 10, 10, ${alpha})`;
  if (!hex || typeof hex !== 'string') return fallback;
  const cleaned = hex.trim().replace(/^#/, '');
  let r = 90;
  let g = 10;
  let b = 10;

  if (cleaned.length === 3 || cleaned.length === 4) {
    r = parseInt(cleaned[0] + cleaned[0], 16);
    g = parseInt(cleaned[1] + cleaned[1], 16);
    b = parseInt(cleaned[2] + cleaned[2], 16);
  } else if (cleaned.length >= 6) {
    r = parseInt(cleaned.slice(0, 2), 16);
    g = parseInt(cleaned.slice(2, 4), 16);
    b = parseInt(cleaned.slice(4, 6), 16);
  } else {
    return fallback;
  }

  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return fallback;
  }
  const safeAlpha = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
}

export function getFestiveContrastText(hex: string | undefined | null): '#1C1714' | '#FAF8F5' {
  if (!hex || typeof hex !== 'string') return '#FAF8F5';
  const cleaned = hex.trim().replace(/^#/, '');
  let r = 90;
  let g = 10;
  let b = 10;
  if (cleaned.length === 3) {
    r = parseInt(cleaned[0] + cleaned[0], 16);
    g = parseInt(cleaned[1] + cleaned[1], 16);
    b = parseInt(cleaned[2] + cleaned[2], 16);
  } else if (cleaned.length >= 6) {
    r = parseInt(cleaned.slice(0, 2), 16);
    g = parseInt(cleaned.slice(2, 4), 16);
    b = parseInt(cleaned.slice(4, 6), 16);
  } else {
    return '#FAF8F5';
  }
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#1C1714' : '#FAF8F5';
}

export function getPresetEmojis(preset: DecorationPresetKey): string[] {
  switch (preset) {
    case 'christmas':
      return ['🎄', '❄️', '⭐', '🎁', '✨'];
    case 'new_year':
      return ['🥂', '✨', '🎆', '🎊', '⭐'];
    case 'valentine':
      return ['💖', '🌹', '✨', '💕', '🕊️'];
    case 'easter':
      return ['🌷', '🐣', '🌼', '✨', '🌸'];
    case 'womens_day':
      return ['🌸', '💐', '✨', '👑', '🌺'];
    case 'ramadan':
      return ['🌙', '🏮', '✨', '⭐', '🕌'];
    case 'korite':
      return ['🌙', '✨', '🏮', '🎊', '⭐'];
    case 'tabaski':
      return ['🐑', '🏮', '✨', '⭐', '🌙'];
    case 'magal':
      return ['🕌', '🌙', '✨', '🏮', '⭐'];
    case 'maouloud':
      return ['🌙', '🌟', '🏮', '✨', '🕌'];
    case 'senegal_cultural':
      return ['✨', '🥁', '🌟', '🌿', '🎉'];
    case 'tourism_season':
      return ['☀️', '🌴', '🌊', '✨', '🐚'];
    case 'school_holidays':
      return ['🏖️', '☀️', '🌴', '✨', '🏊'];
    case 'summer_holidays':
      return ['🌴', '☀️', '🍹', '🌊', '✨'];
    case 'wedding_season':
      return ['💐', '💍', '🕊️', '✨', '🌸'];
    case 'special_weekend':
      return ['✨', '🥂', '🌅', '🌿', '⭐'];
    case 'year_end':
      return ['✨', '🎉', '⭐', '🥂', '🎊'];
    case 'hotel_special':
      return ['🏨', '✨', '🥂', '⭐', '🌿'];
    case 'custom':
    default:
      return ['✨', '⭐', '🌿', '🎉'];
  }
}

export function getDefaultHeaderEmoji(preset: DecorationPresetKey): string {
  return getPresetEmojis(preset)[0] || '✨';
}
