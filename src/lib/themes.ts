export type UiThemeId =
  | 'stripe'
  | 'linear'
  | 'bento'
  | 'obsidian'
  | 'swiss'
  | 'hud'
  | 'paper'
  | 'neo2'
  | 'classic';

export interface UiThemeMeta {
  id: UiThemeId;
  name: string;
  tagline: string;
  description: string;
  mode: 'light' | 'dark';
  swatches: [string, string, string]; // [bg, surface, accent]
}

export const DEFAULT_UI_THEME: UiThemeId = 'stripe';
export const UI_THEME_STORAGE_KEY = 'rubik_trainer_ui_theme_v2';

export const UI_THEMES: UiThemeMeta[] = [
  {
    id: 'stripe',
    name: 'Studio Light (Apple / Stripe)',
    tagline: 'Mặc định • Tinh tế & Thoáng',
    description: 'Nền trắng sáng sạch kiểu Apple/Stripe, đổ bóng đa tầng siêu nhẹ, chữ mực sâu sắc nét và nhiều khoảng trắng.',
    mode: 'light',
    swatches: ['#f7f8fa', '#ffffff', '#0071e3'],
  },
  {
    id: 'linear',
    name: 'Linear Minimal (Đen than)',
    tagline: 'Tối giản • Phẳng & Sạch',
    description: 'Nền sáng tối giản kiểu Linear/Vercel, nút chủ đạo đen than phẳng #111827 không chói, tab phụ trắng viền mảnh.',
    mode: 'light',
    swatches: ['#f6f7f9', '#ffffff', '#111827'],
  },
  {
    id: 'bento',
    name: 'Bento Glass',
    tagline: 'Kính mờ Spatial',
    description: 'Các khối Bento bo tròn lớn, hiệu ứng kính mờ trên nền gradient dịu nhẹ, hiện đại.',
    mode: 'light',
    swatches: ['#eef2ff', '#ffffff', '#4f46e5'],
  },
  {
    id: 'obsidian',
    name: 'Obsidian Pro',
    tagline: 'Midnight Speedcuber • Tối',
    description: 'Nền đen nhám giảm mỏi mắt khi luyện đêm, đồng hồ nổi bật với ánh sáng cyan nhẹ.',
    mode: 'dark',
    swatches: ['#09090b', '#141419', '#22d3ee'],
  },
  {
    id: 'swiss',
    name: 'Swiss Precision',
    tagline: 'WCA Chronometer • Tối giản',
    description: 'Cảm hứng đồng hồ bấm giờ Thụy Sĩ: sáng, sạch, viền mảnh, nhấn cam-đỏ WCA.',
    mode: 'light',
    swatches: ['#f6f6f4', '#ffffff', '#ea580c'],
  },
  {
    id: 'hud',
    name: 'Cyber Telemetry HUD',
    tagline: 'Speedrun Arena • Tối',
    description: 'Nền xanh đen chấm lưới, góc vuông kỹ thuật, nhấn xanh lime & cyan cho Solo 1v1.',
    mode: 'dark',
    swatches: ['#050814', '#0b1224', '#a3e635'],
  },
  {
    id: 'paper',
    name: 'Warm Paper Studio',
    tagline: 'Sổ tay luyện tập • Dịu mắt',
    description: 'Màu giấy kem ấm, chữ mực nâu đen, nhấn xanh rêu rất dễ chịu khi học CFOP lâu.',
    mode: 'light',
    swatches: ['#f5f1e8', '#fcfaf5', '#2f6f4e'],
  },
  {
    id: 'neo2',
    name: 'Neo-Brutalism 2.0',
    tagline: 'Clean Pop • Tinh gọn',
    description: 'Nền kem sáng sạch, viền đen mảnh 1.5px và bóng đổ gọn gàng, giữ chất Rubik năng động.',
    mode: 'light',
    swatches: ['#f4f4ef', '#ffffff', '#2563eb'],
  },
  {
    id: 'classic',
    name: 'Classic Neo-Brutal',
    tagline: 'Giao diện gốc • Vàng rực',
    description: 'Bản giao diện Neo-Brutalist nền vàng nguyên bản của RubikTrainer.',
    mode: 'light',
    swatches: ['#fef9c3', '#ffffff', '#ef4444'],
  },
];

export function isValidUiTheme(value: unknown): value is UiThemeId {
  return typeof value === 'string' && UI_THEMES.some((t) => t.id === value);
}

export function getCachedUiTheme(): UiThemeId {
  try {
    const saved = localStorage.getItem(UI_THEME_STORAGE_KEY);
    if (isValidUiTheme(saved)) return saved;
  } catch {
    // ignore storage access errors
  }
  return DEFAULT_UI_THEME;
}

export function applyUiTheme(theme: UiThemeId) {
  document.documentElement.setAttribute('data-theme', theme);
  try {
    localStorage.setItem(UI_THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage access errors
  }
}
