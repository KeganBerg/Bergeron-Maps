// Writes bergeronmaps.com in every language of the map viewer: site/es/, site/zh/ and the rest.
//
// Each English page is copied and every unit of text people read (scripts/site-i18n/units.mjs) is
// swapped for its translation from site/i18n/<code>.json, found by the unit's id. Links between pages
// stay inside the language's folder; pictures, styles and scripts come from the root. The scripts'
// own words (form messages, the demos) go in <folder>/strings.js.
//
// It also writes:
//  - site/i18n/en.json: every unit in English, by id, for translators and reviewers;
//  - the language picker into every page, including the English ones;
//  - hreflang links on every page and in sitemap.xml, so search engines show each person their language.
//
// Runs in `npm run build:site`, after scripts/site-pages.mjs. The copies are build output (.gitignore).
// src/siteI18n.test.ts fails when a unit has no translation, so the English wording can change freely
// and the test lists what needs translating.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import { pageUnits, scriptStrings, unitId } from './site-i18n/units.mjs';
import { SITE_LANGUAGES, TRANSLATED_PAGES, pathIn, picker } from './site-i18n/languages.mjs';

// Pages that exist in English only and still belong in the sitemap.
const ENGLISH_ONLY_PAGES = ['get-your-map/', 'privacy/', 'terms/'];

const SITE = 'https://bergeronmaps.com/';
export const SCRIPTS = ['site/main.js', 'site/nav.js', 'site/try.js', 'site/clips.js'];
const fileOf = (path) => `site/${path}index.html`;

/** The units of every page and script, in the order a reader meets them, without repeats. */
export function englishCatalog() {
  const out = new Map();
  for (const path of TRANSLATED_PAGES) {
    const doc = new JSDOM(readFileSync(fileOf(path), 'utf8')).window.document;
    for (const u of pageUnits(doc)) out.set(u.id, u.key);
  }
  for (const f of SCRIPTS) for (const s of scriptStrings(readFileSync(f, 'utf8'))) out.set(unitId(s), s);
  return out;
}

export const loadCatalog = (code) => {
  const file = `site/i18n/${code}.json`;
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
};

/** A relative link from a page's folder to a folder ("es/about/") or a file ("styles.css"). */
function relPath(fromDir, target) {
  const from = fromDir.split('/').filter(Boolean);
  const to = target.split('/');
  const file = to.pop(); // "" for a folder
  let i = 0;
  while (i < from.length && i < to.length && from[i] === to[i]) i++;
  const rest = [...to.slice(i), file].join('/');
  return '../'.repeat(from.length - i) + rest || './';
}

/**
 * The phone demos are recorded in every site language (scripts/industry-shots/clips.mjs --lang=<code>)
 * into img/industries/<code>/; a page uses its own language's recording when there is one.
 */
function phoneClipIn(lang, target) {
  const m = target.match(/^img\/industries\/([\w-]+-phone\.(?:mp4|webp))$/);
  const own = m && `img/industries/${lang.code}/${m[1]}`;
  return own && existsSync(`site/${own}`) ? own : target;
}

/** Where a link on `path` should point on the same page in `lang`. */
function moveLink(value, path, lang) {
  if (!value || /^(#|mailto:|tel:|data:|javascript:|[a-z][a-z0-9+.-]*:)/i.test(value)) return value;
  const u = new URL(value, `${SITE}${path}`);
  let target = u.pathname.slice(1);
  let search = u.search;
  if (TRANSLATED_PAGES.includes(target)) target = pathIn(lang, target);
  else if (target === 'app/' || target.startsWith('app/')) {
    const q = new URLSearchParams(search);
    q.set('lang', lang.app);
    search = `?${q}`;
  } else target = phoneClipIn(lang, target);
  return relPath(pathIn(lang, path), target) + search + u.hash;
}

const alternates = (path) =>
  [
    ...SITE_LANGUAGES.map((l) => `<link rel="alternate" hreflang="${l.htmlLang}" href="${SITE}${pathIn(l, path)}" />`),
    `<link rel="alternate" hreflang="x-default" href="${SITE}${path}" />`,
  ].join('\n  ');

const redrawPickers = (html, path, code) =>
  html.replace(/<!--LANG:(\w+)-->[\s\S]*?<!--\/LANG-->/g, (_, kind) => picker(kind, path, code));

/** One English page in another language. Returns the HTML and the ids that had no translation. */
export function translatePage(englishHtml, path, lang, catalog) {
  const dom = new JSDOM(englishHtml);
  const doc = dom.window.document;
  const missing = [];
  // Sales reads the industry in English, and the number of sites is sent as chosen.
  for (const o of doc.querySelectorAll('option')) {
    if (!o.hasAttribute('value')) o.setAttribute('value', o.textContent);
    o.setAttribute('data-en', o.textContent);
  }
  for (const u of pageUnits(doc)) {
    const t = catalog[u.id];
    if (t == null) missing.push(u.id);
    else u.put(t);
  }
  const html = doc.documentElement;
  html.setAttribute('lang', lang.htmlLang);
  html.setAttribute('data-locale', lang.locale);
  const url = `${SITE}${pathIn(lang, path)}`;
  doc.querySelector('meta[property="og:locale"]')?.setAttribute('content', lang.og);
  doc.querySelector('meta[property="og:url"]')?.setAttribute('content', url);
  doc.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
  for (const el of doc.querySelectorAll('[href], [src], [poster], [action]'))
    for (const a of ['href', 'src', 'poster', 'action'])
      if (el.hasAttribute(a) && !el.closest('[data-lang-links]'))
        el.setAttribute(a, moveLink(el.getAttribute(a), path, lang));
  for (const el of doc.querySelectorAll('[srcset]'))
    el.setAttribute(
      'srcset',
      el
        .getAttribute('srcset')
        .split(',')
        .map((part) => part.trim().replace(/^\S+/, (u) => moveLink(u, path, lang)))
        .join(', '),
    );
  // The scripts' own words load before the scripts that use them (all deferred, so in order).
  const first = doc.querySelector('script[src][defer]');
  if (first) {
    const s = doc.createElement('script');
    s.setAttribute('src', relPath(pathIn(lang, path), `${lang.folder}/strings.js`));
    s.setAttribute('defer', '');
    first.before(s);
  }
  let out = dom.serialize();
  out = redrawPickers(out, path, lang.code);
  out = out.replace(/(<link rel="canonical"[^>]*>)/, `$1\n  ${alternates(path)}`);
  return { html: `${out}\n`, missing };
}

function build() {
  const english = englishCatalog();
  writeFileSync('site/i18n/en.json', `${JSON.stringify(Object.fromEntries(english), null, 2)}\n`);
  const scriptWords = SCRIPTS.flatMap((f) => scriptStrings(readFileSync(f, 'utf8')));

  // English pages: picker and alternates, in place (idempotent).
  for (const path of TRANSLATED_PAGES) {
    const file = fileOf(path);
    let html = redrawPickers(readFileSync(file, 'utf8'), path, 'en');
    html = html.replace(/\n\s*<link rel="alternate" hreflang[^>]*>/g, '');
    html = html.replace(/(<link rel="canonical"[^>]*>)/, `$1\n  ${alternates(path)}`);
    writeFileSync(file, html);
  }

  for (const lang of SITE_LANGUAGES.filter((l) => l.folder)) {
    const catalog = loadCatalog(lang.code);
    const dir = `site/${lang.folder}`;
    rmSync(dir, { recursive: true, force: true });
    const missing = new Set();
    for (const path of TRANSLATED_PAGES) {
      const { html, missing: m } = translatePage(readFileSync(fileOf(path), 'utf8'), path, lang, catalog);
      m.forEach((id) => missing.add(id));
      mkdirSync(`${dir}/${path}`, { recursive: true });
      writeFileSync(`${dir}/${path}index.html`, html);
    }
    const strings = {};
    for (const s of scriptWords) {
      const t = catalog[unitId(s)];
      if (t == null) missing.add(unitId(s));
      else strings[s] = t;
    }
    writeFileSync(
      `${dir}/strings.js`,
      `// Generated by scripts/site-i18n.mjs from site/i18n/${lang.code}.json. Edit that file, not this one.\nwindow.BM_STRINGS = ${JSON.stringify(strings, null, 1)};\n`,
    );
    if (missing.size) console.warn(`site-i18n: ${lang.code} has ${missing.size} untranslated units (shown in English)`);
  }

  // Sitemap: every page in every language, each listing the others.
  const entry = (path) =>
    SITE_LANGUAGES.map(
      (l) =>
        `  <url><loc>${SITE}${pathIn(l, path)}</loc>\n${SITE_LANGUAGES.map((a) => `    <xhtml:link rel="alternate" hreflang="${a.htmlLang}" href="${SITE}${pathIn(a, path)}"/>`).join('\n')}\n  </url>`,
    ).join('\n');
  writeFileSync(
    'site/sitemap.xml',
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
      ...TRANSLATED_PAGES.map(entry),
      // English-only pages (the legal pages, scripts/site-pages.mjs LEGAL_PAGES): no other languages to list.
      ...ENGLISH_ONLY_PAGES.map((path) => `  <url><loc>${SITE}${path}</loc></url>`),
      '</urlset>',
      '',
    ].join('\n'),
  );
  console.log(`site languages: ${SITE_LANGUAGES.map((l) => l.code).join(', ')} (${english.size} units)`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) build();
