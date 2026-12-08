import { tr } from '../i18n/appText';

/**
 * White-label branding: the colors a company picks for the app and its maps, kept readable, and the
 * colors found in its logo for the branding window's swatches and eyedropper. Pure functions, so the
 * window (cloud/BrandingDialog.tsx) only draws and the rules are tested here.
 */

/** What a company saved in its branding window (table company_branding). */
export interface Branding {
  enabled: boolean;
  displayName: string | null;
  logoPath: string | null;
  iconPath: string | null;
  brandColor: string | null;
  barColor: string | null;
}

/** Dark text used on light colors: the app's own text color. */
export const DARK_TEXT = '#0f172a';
const WHITE = '#ffffff';
/** WCAG AA for normal text, the bar our accessibility audit holds the app to. */
export const READABLE = 4.5;

/** "#1D4ED8", "1d4ed8" or "#14b" as "#1d4ed8"; null when it isn't a hex color. */
export function normalizeHex(input: string): string | null {
  const s = input.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(s)) return `#${s}`;
  if (/^[0-9a-f]{3}$/.test(s)) return `#${[...s].map((c) => c + c).join('')}`;
  return null;
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) =>
  `#${rgb
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

/** Relative luminance (WCAG 2.1). */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex)
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** How far apart two colors are for reading (1 to 21). */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** White or dark text, whichever reads better on this color. */
export const textOn = (bg: string) => (contrast(bg, WHITE) >= contrast(bg, DARK_TEXT) ? WHITE : DARK_TEXT);

/**
 * The color to use and the text on it. Some middle colors (a mid grey, a bright orange) are hard to
 * read with white and with dark text alike: those are darkened a little at a time until white text
 * passes, and `adjusted` says so, so the window can tell the person.
 */
export function readableColor(hex: string): { color: string; text: string; adjusted: boolean } {
  let color = hex;
  for (let step = 0; step < 40 && contrast(color, textOn(color)) < READABLE; step++)
    color = toHex(channels(color).map((v) => v * 0.94));
  return { color, text: textOn(color), adjusted: color !== hex };
}

/** The CSS variables the branded app uses (the same names as styles.css), from the saved colors. */
export function brandVars(b: Pick<Branding, 'brandColor' | 'barColor'>): Record<string, string> {
  const vars: Record<string, string> = {};
  if (b.brandColor) {
    const p = readableColor(b.brandColor);
    Object.assign(vars, {
      '--primary': p.color,
      '--primary-hover': toHex(channels(p.color).map((v) => v * 0.85)),
      // A faint wash of the brand color for the selected side bar item: 12% over white.
      '--primary-soft': toHex(channels(p.color).map((v) => 255 - (255 - v) * 0.12)),
      '--on-primary': p.text,
      '--focus': p.color,
    });
  }
  if (b.barColor) {
    const bar = readableColor(b.barColor);
    Object.assign(vars, { '--chrome': bar.color, '--chrome-text': bar.text, '--chrome-border': bar.color });
  }
  return vars;
}

/** The color of one pixel in RGBA image data (as a canvas gives it), or null where it is see-through. */
export function pixelHex(data: ArrayLike<number>, width: number, x: number, y: number): string | null {
  const i = (Math.floor(y) * width + Math.floor(x)) * 4;
  if (i < 0 || i + 3 >= data.length || data[i + 3] < 128) return null;
  return toHex([data[i], data[i + 1], data[i + 2]]);
}

/**
 * The main colors of a logo, most used first, for one-click swatches. Pixels are grouped into
 * buckets of similar color; see-through pixels and the near-white background most logos sit on are
 * skipped, and colors too close to one already picked are dropped so the swatches differ.
 */
export function logoPalette(data: ArrayLike<number>, max = 5): string[] {
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < data.length; i += 4) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (a < 128 || (r > 240 && g > 240 && b > 240)) continue;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const c = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    c.n++;
    c.r += r;
    c.g += g;
    c.b += b;
    counts.set(key, c);
  }
  const ranked = [...counts.values()].sort((x, y) => y.n - x.n).map((c) => [c.r / c.n, c.g / c.n, c.b / c.n]);
  const picked: number[][] = [];
  for (const rgb of ranked) {
    if (picked.length >= max) break;
    if (picked.every((p) => Math.hypot(p[0] - rgb[0], p[1] - rgb[1], p[2] - rgb[2]) > 48)) picked.push(rgb);
  }
  return picked.map(toHex);
}

/** Logos and icons the branding window accepts: no SVG, which can carry scripts. */
export const BRAND_FILE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};
export const BRAND_FILE_MAX = 2 * 1024 * 1024;

/** Why a chosen file can't be a logo or icon, or null when it can. */
export function brandFileProblem(file: { type: string; size: number }): string | null {
  if (!BRAND_FILE_TYPES[file.type]) return tr('Choose a PNG, JPG or WebP picture.');
  if (file.size > BRAND_FILE_MAX) return tr('That picture is over 2 MB. Save a smaller copy and try again.');
  return null;
}
