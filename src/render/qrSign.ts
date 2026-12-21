import { msg, textIn, tr } from '../i18n/appText';
import { languageOf, type LanguageCode } from '../i18n/languages';
import { useLanguage } from '../i18n/useLanguage';
import { qrSvg } from '../model/qr';
import { MAP_FONT } from '../theme';
import monogram from '../assets/brand/monogram.svg?raw';
import wordmark from '../assets/brand/wordmark.svg?raw';
import type { FloorImage } from '../editor/view';

/**
 * Printed "You are here" signs: a QR code that opens the map on the sign's floor with
 * "You are here" on the spot, and (on the bigger sizes) the floor with a pin on it.
 *
 * How far away a code reads depends on its printed width. In scan tests (a 1080p camera
 * frame, blur, noise, uneven light) a code read every time from about 8 times its width
 * away, so the sizes below say that; most phones do better.
 */
export type SignSize = 'card' | 'letter' | 'poster';

export const SIGN_SIZES: { key: SignSize; label: string; page: string; use: string }[] = [
  {
    key: 'card',
    label: msg('Card, 4 × 6 in'),
    page: '4in 6in',
    use: msg('For a desk, a pillar or next to an elevator button.'),
  },
  { key: 'letter', label: msg('Letter, 8.5 × 11 in'), page: 'letter portrait', use: msg('For a wall or a door.') },
  { key: 'poster', label: msg('Poster, 11 × 17 in'), page: '11in 17in', use: msg('For a lobby or an entrance.') },
];

/** QR width in inches, with and without the floor map on the sign. */
const QR_IN: Record<SignSize, { map: number; alone: number }> = {
  card: { map: 2.5, alone: 2.5 },
  letter: { map: 4, alone: 5 },
  poster: { map: 6.5, alone: 8 },
};
export const qrInches = (size: SignSize, withMap: boolean) => QR_IN[size][withMap && size !== 'card' ? 'map' : 'alone'];
/** About how far away, in feet, the code still reads: 8 times its width, to the half foot. */
export const scanFeet = (qrIn: number) => Math.max(1, Math.round((qrIn * 8) / 6) / 2);

/** Usable page area in inches, inside the margins. */
const PAGE_IN: Record<SignSize, { w: number; h: number; margin: number }> = {
  card: { w: 4, h: 6, margin: 0.3 },
  letter: { w: 8.5, h: 11, margin: 0.5 },
  poster: { w: 11, h: 17, margin: 0.6 },
};
/**
 * The maker's logo at the foot of every sign. White-label companies will swap it for their
 * own; anything else on the sign comes from their map. Markup is trusted SVG drawn in
 * currentColor (src/assets/brand), never text set in a font.
 */
export interface SignBrand {
  name: string;
  logo: string;
}

export const BERGERON_SIGN_BRAND: SignBrand = {
  name: 'Bergeron Maps',
  logo: `<span class="mark">${monogram}</span><span class="word">${wordmark}</span>`,
};

export interface SignContent {
  url: string;
  /** What the sign is at, e.g. "Elevator 1". */
  place: string;
  floor: string;
  /** The site's name, e.g. "Site Name"; the map's name where the site isn't known. */
  site: string;
  /** The company's name, online; left off in browser-only mode. */
  company?: string;
  size: SignSize;
  /** The floor picture with the pin already drawn on it; left out on a card. */
  mapPicture?: string;
  /** The code only opens for people signed in to the site (a private map): the sign says so. */
  signIn?: boolean;
  brand?: SignBrand;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/**
 * One sign fills one page. Black on white with a single type face, so it prints on any office
 * printer and reads from a distance: the floor is the biggest thing on it, then the code.
 */
export function signStyles(size: SignSize): string {
  const p = PAGE_IN[size];
  const scale = size === 'card' ? 0.55 : size === 'letter' ? 1 : 1.4;
  const pt = (n: number) => `${Math.round(n * scale * 10) / 10}pt`;
  // Small fixed gaps: the code's block takes the spare height and centers itself, so long
  // names still leave room for the code at its full printed size.
  const gap = size === 'card' ? 0.06 : 0.1;
  return `@page { size: ${SIGN_SIZES.find((s) => s.key === size)!.page}; margin: ${p.margin}in; }
    * { box-sizing: border-box; }
    html, body { margin: 0; background: #fff; color: #000; font-family: ${MAP_FONT}; }
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .sign { width: ${p.w - p.margin * 2}in; height: ${p.h - p.margin * 2 - 0.05}in; display: flex; flex-direction: column; gap: ${gap}in; overflow: hidden; break-inside: avoid; }
    .sign + .sign { break-before: page; }
    .where { margin: 0; font-size: ${pt(16)}; line-height: 1.25; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .where span { font-weight: 400; color: #333; }
    .here { border-top: ${size === 'card' ? 3 : 6}px solid #000; padding-top: ${gap * 2}in; }
    .here h1 { margin: 0; font-size: ${pt(56)}; line-height: 1.05; font-weight: 700; }
    .here p { margin: ${size === 'card' ? 0.04 : 0.08}in 0 0; font-size: ${pt(24)}; line-height: 1.2; font-weight: 600; }
    .map { flex: 1 1 auto; min-height: 0; display: flex; align-items: center; justify-content: center; }
    .map img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; border: 1px solid #000; }
    .scan { display: flex; align-items: center; gap: ${size === 'card' ? 0.14 : 0.3}in; ${size === 'card' ? 'flex-direction: column; text-align: center;' : ''} }
    .sign.alone .scan { flex: 1 1 auto; flex-direction: column; justify-content: center; text-align: center; }
    .sign.alone .scan p { max-width: ${size === 'card' ? 3 : size === 'letter' ? 5.5 : 8}in; margin-left: auto; margin-right: auto; }
    .qr { flex: none; display: block; }
    .scan h2 { margin: 0 0 0.06in; font-size: ${pt(28)}; line-height: 1.2; font-weight: 700; }
    .scan p { margin: 0 0 0.06in; font-size: ${pt(15)}; line-height: 1.3; }
    .foot { flex: none; display: flex; align-items: center; justify-content: flex-end; border-top: 1px solid #000; padding-top: ${size === 'card' ? 0.06 : 0.1}in; }
    .logo { display: flex; align-items: center; gap: ${pt(8)}; color: #000; }
    .logo svg { display: block; height: 100%; width: auto; }
    .logo .mark { display: block; height: ${pt(14)}; }
    .logo .word { display: block; height: ${pt(8)}; }`;
}

/** Words on a sign, in the language picked for it. */
type SignWords = (english: string, values?: Record<string, string | number>) => string;

export function signBody(c: SignContent, t: SignWords = tr): string {
  const qrIn = qrInches(c.size, !!c.mapPicture);
  const qr = qrSvg(c.url, { label: t('QR code: opens the map at {place}', { place: c.place }) }).replace(
    '<svg ',
    `<svg class="qr" width="${qrIn * 96}" height="${qrIn * 96}" style="width:${qrIn}in;height:${qrIn}in" data-testid="sign-qr" data-link="${esc(c.url)}" `,
  );
  const map =
    c.mapPicture && c.size !== 'card'
      ? `<div class="map"><img src="${c.mapPicture}" alt="${esc(t('{floor} map with {place} marked', { floor: c.floor, place: c.place }))}" data-testid="sign-map"></div>`
      : '';
  const brand = c.brand ?? BERGERON_SIGN_BRAND;
  const how = c.signIn
    ? t(
        'Point your phone’s camera at the code and sign in. The map opens on this floor, ready to find any space or place.',
      )
    : t('Point your phone’s camera at the code. The map opens on this floor, ready to find any space or place.');
  return `<div class="sign ${map ? 'with-map' : 'alone'} ${c.size}" data-testid="sign">
    <p class="where">${esc(c.site)}${c.company ? `<span>, ${esc(c.company)}</span>` : ''}</p>
    <div class="here"><h1>${esc(c.floor)}</h1><p>${esc(c.place)}</p></div>
    ${map}
    <div class="scan">${qr}<div>
      <h2>${t('Scan for directions')}</h2>
      <p>${how}</p>
    </div></div>
    <div class="foot"><span class="logo" role="img" aria-label="${esc(brand.name)}">${brand.logo}</span></div>
  </div>`;
}

/** Marks the spot on the floor picture: a pin and a "You are here" tag, sized to the picture. */
export async function pinnedPicture(img: FloorImage, at: { x: number; y: number }, t: SignWords = tr): Promise<string> {
  const bmp = await createImageBitmap(img.blob);
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const ctx = cv.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0);
  const p = img.toPixel(at.x, at.y);
  const r = Math.max(img.width, img.height) * 0.014;
  // A white halo, then the red dot, so it shows on a light or a dark map.
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 1.45, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#d0021b';
  ctx.fill();
  ctx.lineWidth = r * 0.18;
  ctx.strokeStyle = '#000000';
  ctx.stroke();
  // The tag above the pin, kept inside the picture.
  const font = Math.round(r * 1.5);
  ctx.font = `700 ${font}px ${MAP_FONT}`;
  const text = t('You are here');
  const tw = ctx.measureText(text).width;
  const pad = font * 0.45;
  const w = tw + pad * 2,
    h = font + pad * 1.4;
  const above = p.y - r * 1.6 - h >= 0;
  const x = Math.min(Math.max(p.x - w / 2, 2), cv.width - w - 2);
  const y = above ? p.y - r * 1.6 - h : p.y + r * 1.6;
  ctx.fillStyle = '#000000';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + pad, y + h / 2);
  return cv.toDataURL('image/png');
}

/**
 * Fills a print window (opened by the caller while the click still counts) with the signs,
 * one to a page, and opens the print dialog once their pictures are ready. All signs in one
 * print share a size and a language (the reader's unless another is picked).
 */
export async function printSigns(w: Window, signs: SignContent[], lang: LanguageCode = useLanguage.getState().code) {
  if (signs.length === 0) return;
  const t = await textIn(lang);
  const d = w.document;
  const first = signs[0];
  d.title =
    signs.length === 1
      ? t('QR sign: {place}, {floor}', { place: first.place, floor: first.floor })
      : t('QR signs: {site}', { site: first.site });
  d.documentElement.lang = languageOf(lang).htmlLang;
  d.head.innerHTML = '';
  const style = d.createElement('style');
  style.textContent = signStyles(first.size);
  d.head.appendChild(style);
  d.body.innerHTML = signs.map((c) => signBody(c, t)).join('');
  await d.fonts?.ready;
  await Promise.all([...d.images].map((im) => im.decode().catch(() => undefined)));
  w.focus();
  w.print();
}
