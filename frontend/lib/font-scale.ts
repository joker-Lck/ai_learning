/**
 * 字体大小偏好（设置页可改）
 * 小 0.88 / 标准 1 / 大 1.12
 */
export type FontScale = 'small' | 'standard' | 'large';

export const FONT_SCALES: Array<{ key: FontScale; label: string; scale: number }> = [
  { key: 'small', label: '小', scale: 0.88 },
  { key: 'standard', label: '标准', scale: 1 },
  { key: 'large', label: '大', scale: 1.12 },
];

const KEY = 'qizhi_font_scale';

export function getFontScale(): FontScale {
  try {
    const v = localStorage.getItem(KEY) as FontScale | null;
    if (v === 'small' || v === 'standard' || v === 'large') return v;
  } catch {}
  return 'standard';
}

export function applyFontScale(key: FontScale): void {
  const item = FONT_SCALES.find((s) => s.key === key) || FONT_SCALES[1] || { key: 'standard', label: '标准', scale: 1 };
  try {
    localStorage.setItem(KEY, key);
  } catch {}
  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--ui-font-scale', String(item.scale));
  }
}

/** 应用启动时恢复 */
export function restoreFontScale(): void {
  applyFontScale(getFontScale());
}
