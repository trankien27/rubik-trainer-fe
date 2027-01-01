export type UiThemeId = 'light' | 'dark';

export interface UiThemeMeta {
  id: UiThemeId;
  name: string;
  tagline: string;
  description: string;
  mode: 'light' | 'dark';
  swatches: [string, string, string]; // [bg, surface, accent]
}

export const DEFAULT_UI_THEME: UiThemeId = 'light';
export const UI_THEME_STORAGE_KEY = 'rubik_trainer_ui_theme_v3';

export const UI_THEMES: UiThemeMeta[] = [
  {
    id: 'light',
    name: 'Apple Light',
    tagline: 'Trắng đen tối giản • Mặc định',
    description: 'Nền sáng tinh gọn kiểu Apple, chữ mực sâu sắc nét, viền mảnh và độ tương phản cao.',
    mode: 'light',
    swatches: ['#f5f5f7', '#ffffff', '#1d1d1f'],
  },
  {
    id: 'dark',
    name: 'Apple Dark',
    tagline: 'Chế độ tối • Dịu mắt ban đêm',
    description: 'Nền tối chuẩn Apple OLED, bề mặt xám than tinh tế giúp tập trung hoàn toàn vào đồng hồ.',
    mode: 'dark',
    swatches: ['#000000', '#161618', '#f5f5f7'],
  },
];

export function isValidUiTheme(value: unknown): value is UiThemeId {
  return value === 'light' || value === 'dark';
}

export function normalizeUiTheme(value: unknown): UiThemeId {
  if (value === 'dark' || value === 'obsidian' || value === 'hud') return 'dark';
  return 'light';
}

export function getCachedUiTheme(): UiThemeId {
  try {
    const saved = localStorage.getItem(UI_THEME_STORAGE_KEY);
    if (isValidUiTheme(saved)) return saved;
    const legacy = localStorage.getItem('rubik_trainer_ui_theme_v2');
    if (legacy) return normalizeUiTheme(legacy);
  } catch {
    // ignore storage access errors
  }
  return DEFAULT_UI_THEME;
}

export function applyUiTheme(theme: UiThemeId) {
  const normalized = normalizeUiTheme(theme);
  document.documentElement.setAttribute('data-theme', normalized);
  try {
    localStorage.setItem(UI_THEME_STORAGE_KEY, normalized);
  } catch {
    // ignore storage access errors
  }
}
