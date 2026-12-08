// Text size and contrast for bergeronmaps.com: a menu beside the language globe in the header, and the
// same choices under the languages in the phone menu. site/display.js applies the saved choice before the
// page draws, site/nav.js handles the buttons and the CSS is under "Text size and contrast" in
// site/src/input.css. Drawn inside the language picker, so every language's pages get it in their words.

/** The words, per site language. Text sizes agree with "size"/"text" in each language (French: la taille). */
export const DISPLAY_WORDS = {
  en: {
    title: 'Text size and contrast',
    size: 'Text size',
    contrast: 'Contrast',
    standard: 'Standard',
    larger: 'Larger',
    largest: 'Largest',
    normal: 'Standard',
    high: 'High',
  },
  es: {
    title: 'Tamaño del texto y contraste',
    size: 'Tamaño del texto',
    contrast: 'Contraste',
    standard: 'Normal',
    larger: 'Grande',
    largest: 'Muy grande',
    normal: 'Normal',
    high: 'Alto',
  },
  zh: {
    title: '文字大小和对比度',
    size: '文字大小',
    contrast: '对比度',
    standard: '标准',
    larger: '大',
    largest: '特大',
    normal: '标准',
    high: '高',
  },
  'zh-Hant': {
    title: '文字大小與對比',
    size: '文字大小',
    contrast: '對比',
    standard: '標準',
    larger: '大',
    largest: '特大',
    normal: '標準',
    high: '高',
  },
  tl: {
    title: 'Laki ng teksto at contrast',
    size: 'Laki ng teksto',
    contrast: 'Contrast',
    standard: 'Karaniwan',
    larger: 'Malaki',
    largest: 'Napakalaki',
    normal: 'Karaniwan',
    high: 'Mataas',
  },
  vi: {
    title: 'Cỡ chữ và độ tương phản',
    size: 'Cỡ chữ',
    contrast: 'Độ tương phản',
    standard: 'Bình thường',
    larger: 'Lớn',
    largest: 'Rất lớn',
    normal: 'Bình thường',
    high: 'Cao',
  },
  fr: {
    title: 'Taille du texte et contraste',
    size: 'Taille du texte',
    contrast: 'Contraste',
    standard: 'Normale',
    larger: 'Grande',
    largest: 'Très grande',
    normal: 'Normal',
    high: 'Élevé',
  },
  ht: {
    title: 'Gwosè tèks ak kontras',
    size: 'Gwosè tèks',
    contrast: 'Kontras',
    standard: 'Nòmal',
    larger: 'Gwo',
    largest: 'Trè gwo',
    normal: 'Nòmal',
    high: 'Wo',
  },
  pt: {
    title: 'Tamanho do texto e contraste',
    size: 'Tamanho do texto',
    contrast: 'Contraste',
    standard: 'Normal',
    larger: 'Grande',
    largest: 'Muito grande',
    normal: 'Normal',
    high: 'Alto',
  },
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Two letters of different sizes, drawn as lines (not set in a font), the usual sign for text size.
export const textIcon =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 19 8.5 5 14 19M5.2 14h6.6M15 19l3.5-9 3.5 9M16.3 16h4.4"/></svg>';

/** One row of choices: buttons that say which one is on (aria-pressed); nav.js marks the saved one. */
function choices(w, id, setting, options) {
  const buttons = options
    .map(
      ([value, word]) =>
        `<button type="button" data-display="${setting}" value="${value}" aria-pressed="${value === 'standard'}">${esc(word)}</button>`,
    )
    .join('');
  return `<div class="display-row" role="group" aria-labelledby="${id}"><p id="${id}" class="display-l">${esc(w[setting === 'text' ? 'size' : 'contrast'])}</p><div class="display-pick">${buttons}</div></div>`;
}

function rows(w, prefix) {
  return (
    choices(w, `${prefix}-size`, 'text', [
      ['standard', w.standard],
      ['larger', w.larger],
      ['largest', w.largest],
    ]) +
    choices(w, `${prefix}-contrast`, 'contrast', [
      ['standard', w.normal],
      ['high', w.high],
    ])
  );
}

/** head: the menu in the header (computers); menu: the rows in the phone menu. */
export function displayControls(kind, code) {
  const w = DISPLAY_WORDS[code];
  if (kind === 'head')
    return `<div class="nav-drop display-drop" data-menu translate="no">
          <button type="button" class="flex items-center hover:text-white" aria-expanded="false" aria-controls="display-menu" aria-label="${esc(w.title)}" title="${esc(w.title)}">${textIcon}</button>
          <div class="nav-menu display-menu" id="display-menu">${rows(w, 'dh')}</div>
        </div>`;
  return `<div class="mb-4 border-b border-white/15 pb-4" translate="no"><p class="label flex items-center gap-2 text-white/50">${textIcon}${esc(w.title)}</p>${rows(w, 'dm')}</div>`;
}
