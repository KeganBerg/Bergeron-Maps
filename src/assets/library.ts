/**
 * Built-in asset library. Every symbol here is original artwork drawn for this
 * project in code (see docs/ASSET_LICENSES.md and docs/ASSET_STYLE.md), so it
 * can be used commercially and white-labeled without third-party attribution.
 *
 * Each asset is a draw function that returns SVG for the object's real size and
 * paint, so roads, walls and zones stay crisp at any length and every object's
 * fill, fill opacity, border color and border thickness can be changed.
 */
import { BACKGROUNDS, CUSTOM, DRAWING, MARKERS, TEXTS, ZONES } from './catalog/misc';
import { OUTDOOR, SIGNS } from './catalog/outdoor-signs';
import { BUILDINGS, GARAGE, PEDESTRIAN, SERVICE } from './catalog/places';
import { SCHOOL, SCHOOL_SHARED, SCHOOLS } from './catalog/school';
import { OFFICE, OFFICE_SHARED, OFFICES } from './catalog/office';
import { SPACES } from './catalog/spaces';
import { isSafePath, type MapSymbol } from './symbols';
import { bandWidth, DEFAULT_BLEND, isBanded, localOutline, type ShapeSource } from '../model/shape';
import type { AssetObject, LabelLayout } from '../model/types';
import { cleanLabelLayout } from '../model/labelLayout';
import { ARROWS, ROADS, STRUCTURE } from './catalog/structure-roads';
import { VALET, VEHICLES } from './catalog/valet-vehicles';
import { ASSET_CATEGORIES, ASSET_GROUPS, type AssetCategory, type AssetDef } from './defs';
import { svgDataUrl, svgDoc, type DrawCtx } from './style';
import { curvePx } from '../model/curve';

export { ASSET_CATEGORIES, ASSET_GROUPS, svgDataUrl };
export type { AssetCategory, AssetDef };

export const ASSETS: AssetDef[] = [
  ...SPACES,
  ...VALET,
  ...VEHICLES,
  ...STRUCTURE,
  ...ROADS,
  ...ARROWS,
  ...PEDESTRIAN,
  ...GARAGE,
  ...BUILDINGS,
  ...SERVICE,
  ...SCHOOLS,
  ...OFFICES,
  ...OUTDOOR,
  ...SIGNS,
  ...ZONES,
  ...TEXTS,
  ...MARKERS,
  ...BACKGROUNDS,
  ...DRAWING,
  ...CUSTOM,
];

/** Keys used by earlier versions whose asset now lives under another key. */
const ALIASES: Record<string, string> = {
  office: 'lobby-entrance',
  // "Pedestrian crossing" was a second crosswalk; old maps show it as the Crosswalk.
  'pedestrian-crossing': 'crosswalk',
};

// General assets that also cover items on the school or office lists are shown
// there too, with their words added to search, so the library has one of each.
for (const [cat, shared] of [
  [SCHOOL, SCHOOL_SHARED],
  [OFFICE, OFFICE_SHARED],
] as const) {
  for (const a of ASSETS) {
    const extra = shared[a.key];
    if (!extra) continue;
    a.also = [...(a.also ?? []), cat];
    a.keywords = [...a.keywords, ...extra];
  }
}

export const ASSET_BY_KEY: Record<string, AssetDef> = Object.fromEntries(ASSETS.map((a) => [a.key, a]));
for (const [old, now] of Object.entries(ALIASES)) ASSET_BY_KEY[old] ??= ASSET_BY_KEY[now];

/** Assets listed under a category, including ones that also appear there. */
export function assetsIn(cat: AssetCategory, assets: AssetDef[] = ASSETS): AssetDef[] {
  return assets.filter((a) => a.category === cat || a.also?.includes(cat));
}

/** Case-insensitive search across names, keywords and categories. */
/** `translated` adds the reader's own words for an asset (its name and category in their language). */
export function searchAssets(
  query: string,
  assets: AssetDef[] = ASSETS,
  translated?: (a: AssetDef) => string,
): AssetDef[] {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return assets;
  return assets.filter((a) => {
    const hay = [a.name, a.category, ...(a.also ?? []), ...a.keywords, translated?.(a) ?? ''].join(' ').toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}

/** Buildings and rooms on a site floor can be clicked into to see their floor plan. */
export const canHaveInterior = (def: AssetDef | undefined) => !!def?.enterable;

/** Can this tile be placed on the map as a drawn asset object? */
export const isDrawn = (def: AssetDef) => (def.creates ?? 'asset') === 'asset' && !!def.draw;

export interface PaintSource {
  width: number;
  height: number;
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  strokeWidth?: number;
  label?: string;
  symbol?: MapSymbol;
  symbolHidden?: boolean;
  labelHidden?: boolean;
  labelLayout?: LabelLayout;
  band?: number;
  curve?: number[];
  marksOnly?: boolean;
  rotation?: number;
}

/** The asset's paint with the object's own overrides applied. */
export function resolvePaint(def: AssetDef, o: Partial<PaintSource> = {}) {
  return {
    fill: o.fill ?? def.fill,
    fo: o.fillOpacity ?? def.fillOpacity ?? 1,
    stroke: o.stroke ?? def.stroke,
    sw: o.strokeWidth ?? def.strokeWidth,
  };
}

/** Full SVG document for an asset at the object's size and paint. */
/** Would text drawn on an object turned this far (degrees) read upside down? */
export function isUpsideDown(rotation = 0): boolean {
  const r = ((rotation % 360) + 360) % 360;
  return r > 90 && r < 270;
}

export function renderAssetSvg(def: AssetDef, o: PaintSource): string {
  if (!def.draw) return svgDoc(o.width, o.height, '');
  const p = resolvePaint(def, o);
  const symbol = o.symbolHidden ? null : o.symbol && isSafePath(o.symbol.path) ? o.symbol : undefined;
  const band = isBanded(def.outline)
    ? bandWidth({
        width: o.width,
        height: o.height,
        band: o.band ?? def.band,
        curve: def.outline === 'arc' ? o.curve : undefined,
      })
    : undefined;
  const lay = cleanLabelLayout(o.labelLayout);
  const ctx: DrawCtx = {
    w: o.width,
    h: o.height,
    ...p,
    label: o.label ?? def.label ?? '',
    symbol,
    band,
    curve: def.outline === 'arc' && band !== undefined && o.curve ? curvePx(o, band) : undefined,
    marksOnly: o.marksOnly,
    upsideDown: isUpsideDown(o.rotation),
    badgeAt: lay?.symbol,
    badgeScale: lay?.symbolScale,
    nameHidden: !!o.labelHidden,
    name:
      !o.labelHidden && o.label?.trim() && !lay?.text
        ? { text: o.label.trim(), scale: lay?.textScale ?? 1 }
        : undefined,
  };
  return svgDoc(o.width, o.height, def.draw(ctx));
}

const PROBE: MapSymbol = { name: 'probe', path: 'M0 0h960v-960H0Z' };
const symbolSupportCache = new Map<string, { custom: boolean; builtIn: boolean }>();
/**
 * Which assets can show a symbol, found by drawing each once with and
 * without one: custom = a chosen symbol changes the drawing; builtIn = it has
 * its own symbol that the "Show symbol" switch can turn off.
 */
export function symbolSupport(def: AssetDef): { custom: boolean; builtIn: boolean } {
  let s = symbolSupportCache.get(def.key);
  if (!s) {
    if (!def.draw || (def.creates ?? 'asset') !== 'asset') s = { custom: false, builtIn: false };
    else {
      const base: DrawCtx = { w: def.width, h: def.height, ...resolvePaint(def), label: def.label ?? '' };
      const plain = def.draw(base);
      s = {
        custom: def.draw({ ...base, symbol: PROBE }) !== plain,
        builtIn: def.draw({ ...base, symbol: null }) !== plain,
      };
    }
    symbolSupportCache.set(def.key, s);
  }
  return s;
}

/**
 * A shaped piece (circle, half circle, curved band, triangle...) drawn the way
 * it looks on the map: its drawing clipped to the outline, with the border
 * painted along the outline, so the tile shows the real shape and not a box.
 */
function shapedPreview(def: AssetDef, label?: string): string {
  const { width: w, height: h } = def;
  const rings = localOutline({ width: w, height: h, outline: def.outline, band: def.band });
  const d = rings.map((r) => `M${r.map((v) => Math.round(v * 100) / 100).join(' ')}Z`).join('');
  const inner = renderAssetSvg(def, { width: w, height: h, strokeWidth: 0, label }).replace(
    /^<svg[^>]*>|<\/svg>$/g,
    '',
  );
  const sw = def.strokeWidth;
  const border =
    sw > 0
      ? `<path d="${d}" fill="none" stroke="${def.stroke}" stroke-width="${sw}" stroke-linejoin="round"${def.dashed ? ` stroke-dasharray="${sw * 4} ${sw * 2.5}"` : ''}/>`
      : '';
  return svgDoc(
    w,
    h,
    `<defs><clipPath id="outline"><path d="${d}"/></clipPath></defs><g clip-path="url(#outline)">${inner}</g>${border}`,
  );
}

/** Library tile preview at the asset's default size and paint. */
const previewCache = new Map<string, string>();
/** `label` is the text drawn on it, when the reader's language words it differently ("Servicio"). */
export function assetPreviewUrl(def: AssetDef, label = def.label): string | undefined {
  if (!def.draw) return undefined;
  const key = `${def.key}|${label ?? ''}`;
  let url = previewCache.get(key);
  if (!url) {
    url = svgDataUrl(
      def.outline && def.outline !== 'rect'
        ? shapedPreview(def, label)
        : renderAssetSvg(def, { width: def.width, height: def.height, label }),
    );
    previewCache.set(key, url);
  }
  return url;
}

/** Can this asset be curved, beveled and cut? Ground surfaces, zones, roads and buildings can; icons can't. */
export function isShapeable(def: AssetDef): boolean {
  if (def.outline) return true;
  return !!def.draw && (def.creates ?? 'asset') === 'asset' && def.layer === 'structure' && def.fillable !== false;
}

/** The outline settings for an object: the asset's piece shape plus the object's own curvature and cuts. */
export function shapeSourceFor(def: AssetDef | undefined, o: AssetObject): ShapeSource {
  return {
    width: o.width,
    height: o.height,
    outline: def?.outline,
    corner: o.corner,
    bevel: o.bevel,
    band: o.band ?? def?.band,
    cuts: o.cuts,
    curve: def?.outline === 'arc' ? o.curve : undefined,
  };
}

/** How close (map px) pieces of this asset must be to flow together, unless the object sets its own. */
export const defaultBlend = (def: AssetDef | undefined) => def?.blend ?? DEFAULT_BLEND;

/** Never merged: drains are separate fixtures, and overlapping zones mean different things. */
const NO_MERGE = new Set(['drain-grate', 'storm-drain']);

/**
 * Which pieces flow together when they overlap or sit close: any grass piece
 * with any other ('grass'), and otherwise copies of the same ground, planting
 * or walkway asset (hedges, beds, gravel, pavers, sidewalks...).
 */
export function mergeKey(def: AssetDef): string | undefined {
  if (def.merge) return def.merge;
  if (def.key === 'hedge') return 'hedge';
  if (NO_MERGE.has(def.key) || def.dashed) return undefined;
  if ((def.category === 'Outdoor environment' || def.category === 'Pedestrian areas') && isShapeable(def))
    return def.key;
  return undefined;
}
