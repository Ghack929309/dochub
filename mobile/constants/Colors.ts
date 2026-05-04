export const Colors = {
  bg: '#0A0A0F',
  surface: '#111118',
  surface2: '#1A1A24',
  border: '#1E1E2E',
  accent: '#6366F1',
  accentLight: '#A78BFA',
  textPrimary: '#F1F5F9',
  textSec: '#94A3B8',
  textMuted: '#475569',
  success: '#34D399',
  warning: '#FBBF24',
  danger: '#F87171',
} as const;

export type CategoryName =
  | 'Tax'
  | 'Banking'
  | 'Legal'
  | 'Medical'
  | 'Employment'
  | 'Government'
  | 'Receipts';

export type CategoryMeta = {
  color: string;
  bg: string;
  icon: string;
};

export const CAT_COLORS: Record<CategoryName, CategoryMeta> = {
  Tax: {
    color: '#FBBF24',
    bg: '#FBBF2420',
    icon: 'receipt',
  },
  Banking: {
    color: '#34D399',
    bg: '#34D39920',
    icon: 'card',
  },
  Legal: {
    color: '#F87171',
    bg: '#F8717120',
    icon: 'briefcase',
  },
  Medical: {
    color: '#60A5FA',
    bg: '#60A5FA20',
    icon: 'medkit',
  },
  Employment: {
    color: '#A78BFA',
    bg: '#A78BFA20',
    icon: 'people',
  },
  Government: {
    color: '#FB923C',
    bg: '#FB923C20',
    icon: 'business',
  },
  Receipts: {
    color: '#94A3B8',
    bg: '#94A3B820',
    icon: 'pricetag',
  },
};
