// The languages of bergeronmaps.com: the same nine as the map viewer (src/i18n/languages.ts, which
// src/siteI18n.test.ts checks this list against). English pages are at the root; each other language
// has its own folder, such as bergeronmaps.com/es/.
//  - folder: the URL folder (lowercase, as URLs usually are).
//  - app: the code the app takes in ?lang=.
//  - word: "Language" in that language, from the viewer's own translations.
//  - offer: the line shown to a visitor whose browser asks for that language.
//  - close: the button that hides that line.
import { DISPLAY_WORDS, displayControls, displayRows } from './display.mjs';

export const SITE_LANGUAGES = [
  {
    code: 'en',
    folder: '',
    app: 'en',
    native: 'English',
    english: 'English',
    htmlLang: 'en',
    locale: 'en-US',
    og: 'en_US',
    word: 'Language',
    offer: 'View this site in English',
    close: 'No, thanks',
  },
  {
    code: 'es',
    folder: 'es',
    app: 'es',
    native: 'Español',
    english: 'Spanish',
    htmlLang: 'es',
    locale: 'es-US',
    og: 'es_US',
    word: 'Idioma',
    offer: 'Ver este sitio en español',
    close: 'No, gracias',
  },
  {
    code: 'zh',
    folder: 'zh',
    app: 'zh',
    native: '简体中文',
    english: 'Simplified Chinese',
    htmlLang: 'zh-Hans',
    locale: 'zh-CN',
    og: 'zh_CN',
    word: '语言',
    offer: '查看本网站的简体中文版',
    close: '不用了，谢谢',
  },
  {
    code: 'zh-Hant',
    folder: 'zh-hant',
    app: 'zh-Hant',
    native: '繁體中文',
    english: 'Traditional Chinese',
    htmlLang: 'zh-Hant',
    locale: 'zh-TW',
    og: 'zh_TW',
    word: '語言',
    offer: '查看本網站的繁體中文版',
    close: '不用了，謝謝',
  },
  {
    code: 'tl',
    folder: 'tl',
    app: 'tl',
    native: 'Tagalog',
    english: 'Tagalog',
    htmlLang: 'tl',
    locale: 'fil-PH',
    og: 'tl_PH',
    word: 'Wika',
    offer: 'Tingnan ang site na ito sa Tagalog',
    close: 'Hindi, salamat',
  },
  {
    code: 'vi',
    folder: 'vi',
    app: 'vi',
    native: 'Tiếng Việt',
    english: 'Vietnamese',
    htmlLang: 'vi',
    locale: 'vi-VN',
    og: 'vi_VN',
    word: 'Ngôn ngữ',
    offer: 'Xem trang web này bằng tiếng Việt',
    close: 'Không, cảm ơn',
  },
  {
    code: 'fr',
    folder: 'fr',
    app: 'fr',
    native: 'Français',
    english: 'French',
    htmlLang: 'fr',
    locale: 'fr-CA',
    og: 'fr_CA',
    word: 'Langue',
    offer: 'Voir ce site en français',
    close: 'Non merci',
  },
  {
    code: 'ht',
    folder: 'ht',
    app: 'ht',
    native: 'Kreyòl ayisyen',
    english: 'Haitian Creole',
    htmlLang: 'ht',
    locale: 'fr-HT',
    og: 'ht_HT',
    word: 'Lang',
    offer: 'Gade sit sa a an kreyòl ayisyen',
    close: 'Non, mèsi',
  },
  {
    code: 'pt',
    folder: 'pt',
    app: 'pt',
    native: 'Português',
    english: 'Portuguese',
    htmlLang: 'pt-BR',
    locale: 'pt-BR',
    og: 'pt_BR',
    word: 'Idioma',
    offer: 'Ver este site em português',
    close: 'Não, obrigado',
  },
];

export const languageByCode = (code) => SITE_LANGUAGES.find((l) => l.code === code);

/** Pages that come in every language, by path from the site root. */
export const TRANSLATED_PAGES = [
  '',
  'about/',
  'accessibility/',
  'industries/schools/',
  'industries/dealerships/',
  'industries/valet/',
  'industries/warehouses/',
  'industries/other/',
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const globe =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z"/></svg>';
const caret =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

/** From one page to another, as a relative link: works on any host and in a local preview. */
export function relative(fromPath, toPath) {
  const from = fromPath.split('/').filter(Boolean);
  const to = toPath.split('/').filter(Boolean);
  let i = 0;
  while (i < from.length && i < to.length && from[i] === to[i]) i++;
  const up = '../'.repeat(from.length - i);
  const rest = to.slice(i).join('/');
  return up + (rest ? `${rest}/` : '') || './';
}

/** Where a page is in a language: "about/" in Spanish is "es/about/". */
export const pathIn = (lang, path) => (lang.folder ? `${lang.folder}/${path}` : path);

/**
 * The language picker, as links so it works without scripts and search engines find every version.
 *  - head: the globe and current language in the header, opening one menu that holds the languages
 *    and, under them, text size and contrast (display.mjs), so the header has a single settings button;
 *  - menu: a row of languages at the top of the phone menu, then the text size and contrast choices;
 *  - foot: the list in the footer.
 * Wrapped in <!--LANG:kind-->…<!--/LANG--> so the translated copies can redraw it for their own page, and
 * marked translate="no": it is already in every language (and browsers' own translators leave it alone).
 */
export function picker(kind, path, code) {
  const here = languageByCode(code);
  const label = code === 'en' ? 'Language' : `${here.word} (Language)`;
  const links = SITE_LANGUAGES.map((l) => {
    const href = relative(pathIn(here, path), pathIn(l, path));
    const cur = l.code === code ? ' aria-current="true"' : '';
    return `<a href="${href}" hreflang="${l.htmlLang}" lang="${l.htmlLang}"${cur} data-offer="${esc(l.offer)}" data-close="${esc(l.close)}">${esc(l.native)}</a>`;
  }).join('');
  let html;
  if (kind === 'head') {
    // One button for language, text size and contrast. Its name says all three, so a screen reader user
    // knows text size is in here too; on screen it stays the familiar globe and language.
    const settings = DISPLAY_WORDS[code].title;
    const name = `${here.word}, ${settings.charAt(0).toLowerCase()}${settings.slice(1)}`;
    const buttonLabel = code === 'en' ? name : `${name} (Language)`;
    html = `<div class="nav-drop lang-drop" data-menu translate="no">
          <button type="button" class="flex items-center gap-1.5 hover:text-white" aria-expanded="false" aria-controls="lang-menu" aria-label="${esc(buttonLabel)}: ${esc(here.native)}" title="${esc(buttonLabel)}">${globe}<span class="hidden xl:inline">${esc(here.native)}</span>${caret}</button>
          <div class="nav-menu lang-menu" id="lang-menu"><p id="lh-lang" class="display-l lang-menu-l">${esc(here.word)}</p><div class="lang-list" role="group" aria-labelledby="lh-lang" data-lang-links>${links}</div><div class="lang-display">${displayRows('head', code)}</div></div>
        </div>`;
  } else if (kind === 'menu')
    html = `<div class="mb-4 border-b border-white/15 pb-2" translate="no"><p class="label flex items-center gap-2 text-white/50">${globe}${esc(label)}</p>
        <div class="mnav-lang">${links}</div></div>${displayControls(code)}`;
  else
    html = `<nav translate="no" class="foot-lang flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="${esc(label)}">${globe}${links}</nav>`;
  return `<!--LANG:${kind}-->${html}<!--/LANG-->`;
}
