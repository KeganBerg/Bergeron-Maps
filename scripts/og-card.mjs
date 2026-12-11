// The home page's link preview (site/img/og.png, 1200x630): what people see when bergeronmaps.com
// is shared in a chat app or on social media. Rendered by scripts/og-shots.mjs.
//
// Left: the logo and one headline. Right: the sample dealership map from the industry pages
// (site/img/industries/dealership-map.webp, a real app render) with space U19 found by search and
// the walking distance, as the phone viewer shows it. Big type and one product moment, so it still
// reads at chat-card size (about 440px wide). The title and description above the picture are in
// site/index.html and say different words, so nothing is repeated.
import { readFileSync } from 'node:fs';

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif';
const INK = '#0b0b0b';
const NAVY = '#0a2545'; // phone viewer header and route colour
const FOUND = '#166fd2'; // a found space in the viewer

const brand = (file, height) =>
  readFileSync(`src/assets/brand/${file}`, 'utf8').replace(
    '<svg ',
    `<svg style="height:${height}px;width:auto;display:block;color:#fff" `,
  );
const mapPicture = `data:image/webp;base64,${readFileSync('site/img/industries/dealership-map.webp').toString('base64')}`;

// The map render is 2000x1408. These coordinates are in that picture: the entrance, the lane
// below the used inventory rows, and space U19. The route follows the lanes as the viewer draws it.
const ROUTE = 'M193 155 V1040 Q193 1060 213 1060 H672 Q692 1060 692 1040 V900';
const found = `<svg viewBox="0 0 2000 1408" style="position:absolute;inset:0;width:100%;height:100%">
  <path d="${ROUTE}" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${ROUTE}" fill="none" stroke="${NAVY}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="670" y="836" width="44" height="88" rx="4" fill="${FOUND}" stroke="#fff" stroke-width="4"/>
  <text x="692" y="888" font-size="22" font-weight="700" fill="#fff" text-anchor="middle" font-family='${FONT}'>U19</text>
</svg>`;

// Shows the map at 90% with the used inventory rows in view.
const SCALE = 0.9;
const map = `<div style="position:absolute;left:-135px;top:-396px;width:${2000 * SCALE}px;height:${1408 * SCALE}px">
  <img src="${mapPicture}" style="width:100%;height:100%;display:block">${found}
</div>`;

const searchBox = `<div class="search">
  <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#555" stroke-width="2.4"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>U19
</div>`;
const answer = `<div class="answer">
  <div class="to">To Space U19</div>
  <div class="far">270 ft, about 1 min from Entrance</div>
</div>`;

export const homeCard = () => `<!doctype html>
<html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1200px;height:630px;overflow:hidden}
body{position:relative;background:${INK};color:#fff;font-family:${FONT};-webkit-font-smoothing:antialiased}
.logo{position:absolute;left:72px;top:72px;display:flex;align-items:center;gap:15px}
h1{position:absolute;left:72px;top:210px;width:460px;font-size:64px;line-height:1.06;font-weight:700;letter-spacing:-0.02em}
p{position:absolute;left:74px;top:394px;width:440px;font-size:26px;line-height:1.4;color:rgba(255,255,255,.72)}
.side{position:absolute;left:600px;top:0;width:600px;height:630px;overflow:hidden;background:#e7e4de}
.search{position:absolute;left:28px;top:28px;width:544px;height:64px;background:#fff;border:2px solid #c9c6bf;border-radius:8px;
  display:flex;align-items:center;gap:16px;padding:0 22px;font-size:28px;color:${INK}}
.answer{position:absolute;left:28px;bottom:28px;width:544px;background:#fff;border-radius:12px;padding:24px 28px}
.to{font-size:32px;font-weight:700;color:${NAVY}}
.far{font-size:24px;margin-top:6px;color:#4a4a4a}
</style></head><body>
  <div class="logo">${brand('monogram.svg', 28)}${brand('wordmark.svg', 12)}</div>
  <h1>Find any space in seconds.</h1>
  <p>Facility and parking maps your whole team can search.</p>
  <div class="side">${map}${searchBox}${answer}</div>
</body></html>`;
