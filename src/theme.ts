/**
 * Visual themes. The app chrome is styled by CSS variables under
 * :root[data-theme=…] in styles.css; the map canvas (drawn by Konva, not CSS)
 * reads its colors from MAP_PALETTE below.
 */
export type ThemeName = 'classic' | 'night' | 'signage';
export const THEMES: ThemeName[] = ['classic', 'night', 'signage'];

export interface MapPalette {
  spaceFill: string;
  spaceStroke: string;
  label: string;
  highlightFill: string;
  highlightLabel: string;
  ring: string;
  /** A thin edge around the ring that sets it apart from dark lines and asphalt (dark edge for a yellow ring, white for a blue one). */
  ringEdge: string;
  selection: string;
  /** The walking route: its line, and the darker edge round it (like a car's map). */
  route: string;
  routeEdge: string;
  font: string;
  /**
   * The ground under the map, for a printed page drawn in other colours than the screen's.
   * Left out on screen, where it is the --canvas CSS variable of the theme.
   */
  ground?: string;
}

/** Map labels use the interface font in every theme: the device's own UI font (docs/TYPOGRAPHY.md). */
export const MAP_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif';

export const PALETTES: Record<ThemeName, MapPalette> = {
  classic: {
    spaceFill: '#ffffff',
    spaceStroke: '#1f2937',
    label: '#111827',
    highlightFill: '#2563eb',
    highlightLabel: '#ffffff',
    ring: '#2563eb',
    ringEdge: '#ffffff',
    selection: '#2563eb',
    route: '#1a73e8',
    routeEdge: '#0b4fb3',
    font: MAP_FONT,
  },
  night: {
    spaceFill: '#383a40',
    spaceStroke: '#f4f1e8',
    label: '#ffffff',
    highlightFill: '#ffc629',
    highlightLabel: '#17181a',
    ring: '#ffc629',
    ringEdge: '#000000',
    selection: '#ffc629',
    // Blue, not the yellow of a highlighted space, so the line never runs into the space it leads to.
    route: '#4da3ff',
    routeEdge: '#0b2a55',
    font: MAP_FONT,
  },
  signage: {
    spaceFill: '#ffffff',
    spaceStroke: '#0b2545',
    label: '#0b2545',
    highlightFill: '#1d6fd8',
    highlightLabel: '#ffffff',
    ring: '#1d6fd8',
    ringEdge: '#ffffff',
    selection: '#0b2545',
    route: '#1d6fd8',
    routeEdge: '#0b2545',
    font: MAP_FONT,
  },
};

/** Real garages color-code their levels; floors get the same treatment. */
export const FLOOR_COLORS = ['#c8102e', '#d4650f', '#007a33', '#0057b8', '#6a1b9a', '#00838f', '#8d6e63', '#455a64'];
export const floorColor = (index: number) => FLOOR_COLORS[index % FLOOR_COLORS.length];

const luminance = (hex: string) => {
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
/** White or near-black, whichever reads better on the floor's color (at least 4.5:1 for every floor color). */
export const floorTextColor = (index: number) => {
  const l = luminance(floorColor(index));
  return 1.05 / (l + 0.05) >= (l + 0.05) / (luminance('#17181a') + 0.05) ? '#ffffff' : '#17181a';
};
/** The map's ground colour for this theme (the --canvas CSS variable), read once. */
let ground: string | undefined;
const mapGround = () => {
  if (ground) return ground;
  const css =
    typeof document === 'undefined'
      ? ''
      : getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim();
  ground = /^#[0-9a-f]{6}$/i.test(css) ? css : '#ffffff';
  return ground;
};

/** `fill` painted at `opacity` over `under`, as one solid colour. */
export function paintedOver(fill: string, opacity: number, under: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(fill)) return under;
  const ch = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  const a = Math.max(0, Math.min(1, opacity));
  const mix = [1, 3, 5].map((i) => Math.round(ch(fill, i) * a + ch(under, i) * (1 - a)));
  return `#${mix.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The outline drawn behind a map name, in the colour of the area it sits on, so
 * lines of the drawing (walls, door swings, canopy posts) stop short of the
 * letters instead of striking through them. Being the same colour as the area,
 * it shows only where it hides a line.
 */
export const labelHalo = (fill: string | undefined, opacity: number, ground = mapGround()) =>
  fill ? paintedOver(fill, opacity, ground) : ground;
/** The CSS variables a floor button or tab needs: its color and readable text on it. */
export const floorVars = (index: number) => ({
  ['--floor-color' as string]: floorColor(index),
  ['--on-floor' as string]: floorTextColor(index),
});

function readTheme(): ThemeName {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('theme') as ThemeName | null;
    if (fromUrl && THEMES.includes(fromUrl)) {
      localStorage.setItem('bm.theme', fromUrl);
      return fromUrl;
    }
    const saved = localStorage.getItem('bm.theme') as ThemeName | null;
    if (saved && THEMES.includes(saved)) return saved;
  } catch {
    /* default below */
  }
  return 'signage';
}

export const THEME: ThemeName = typeof window === 'undefined' ? 'signage' : readTheme();
export const MAP_PALETTE: MapPalette = PALETTES[THEME];

export function applyTheme() {
  document.documentElement.dataset.theme = THEME;
}

/**
 * Colours for a printed floor. Light is a white page in the light map colours, so a printed
 * map never spends ink on the ground (the night theme's dark page, the signage theme's beige).
 * Dark is the night theme's look, for a screen or a lit display. The ground of the night
 * theme matches its --canvas in styles.css (theme.test.ts checks it).
 */
export type PrintShade = 'light' | 'dark';
export const PRINT_SHADES: PrintShade[] = ['light', 'dark'];
export const NIGHT_GROUND = '#2e3035';

export function printPalette(shade: PrintShade, theme: ThemeName = THEME): MapPalette & { ground: string } {
  if (shade === 'dark') return { ...PALETTES.night, ground: NIGHT_GROUND };
  return { ...PALETTES[theme === 'night' ? 'signage' : theme], ground: '#ffffff' };
}

/** True when the screen's map can be copied as it is: only its ground changes on paper. */
export const sameColorsAsScreen = (p: MapPalette, theme: ThemeName = THEME) =>
  (Object.keys(PALETTES[theme]) as (keyof MapPalette)[]).every((k) => p[k] === PALETTES[theme][k]);
