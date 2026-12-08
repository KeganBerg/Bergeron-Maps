/**
 * The languages the map viewer speaks: the five most spoken at home in the US
 * (Census Bureau, American Community Survey): English, Spanish, Chinese,
 * Tagalog and Vietnamese, plus Traditional Chinese (for readers from Taiwan
 * and Hong Kong), French, and the next two most spoken in Florida, where the
 * first customers are: Haitian Creole and (Brazilian) Portuguese. Each is listed by its own name, so people can find
 * theirs without reading English.
 */
export type LanguageCode = 'en' | 'es' | 'zh' | 'zh-Hant' | 'tl' | 'vi' | 'fr' | 'ht' | 'pt';

export interface Language {
  code: LanguageCode;
  /** Its own name, shown in the picker. */
  native: string;
  /** Its English name, for people helping someone else pick. */
  english: string;
  /** For the page's lang attribute (screen readers, fonts, hyphens). */
  htmlLang: string;
  /** For dates and numbers. */
  locale: string;
  /** Month names, for a language browsers can't write dates in. */
  months?: readonly string[];
  /** Weekday names from Sunday, for the same reason. */
  weekdays?: readonly string[];
}

export const LANGUAGES: Language[] = [
  { code: 'en', native: 'English', english: 'English', htmlLang: 'en', locale: 'en-US' },
  { code: 'es', native: 'Español', english: 'Spanish', htmlLang: 'es', locale: 'es-US' },
  // Simplified characters, the form most US Chinese readers are taught today.
  { code: 'zh', native: '简体中文', english: 'Simplified Chinese', htmlLang: 'zh-Hans', locale: 'zh-CN' },
  { code: 'zh-Hant', native: '繁體中文', english: 'Traditional Chinese', htmlLang: 'zh-Hant', locale: 'zh-TW' },
  { code: 'tl', native: 'Tagalog', english: 'Tagalog', htmlLang: 'tl', locale: 'fil-PH' },
  { code: 'vi', native: 'Tiếng Việt', english: 'Vietnamese', htmlLang: 'vi', locale: 'vi-VN' },
  { code: 'fr', native: 'Français', english: 'French', htmlLang: 'fr', locale: 'fr-CA' },
  // Browsers have no Haitian Creole dates: the French order with Haitian month names.
  {
    code: 'ht',
    native: 'Kreyòl ayisyen',
    english: 'Haitian Creole',
    htmlLang: 'ht',
    locale: 'fr-HT',
    months: ['janvye', 'fevriye', 'mas', 'avril', 'me', 'jen', 'jiyè', 'out', 'septanm', 'oktòb', 'novanm', 'desanm'],
    weekdays: ['dimanch', 'lendi', 'madi', 'mèkredi', 'jedi', 'vandredi', 'samdi'],
  },
  { code: 'pt', native: 'Português', english: 'Portuguese', htmlLang: 'pt-BR', locale: 'pt-BR' },
];

export const languageOf = (code: LanguageCode): Language => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];

const isCode = (s: string): s is LanguageCode => LANGUAGES.some((l) => l.code === s);

/**
 * "es-MX" to "es", "fil" to "tl", "fr-CA" to "fr". Chinese goes to Traditional
 * for a Traditional script or a place that writes it (Taiwan, Hong Kong, Macau),
 * and to Simplified otherwise. Undefined when it isn't one of ours.
 */
export function matchLanguage(tag: string | null | undefined): LanguageCode | undefined {
  const parts = (tag ?? '').trim().toLowerCase().split(/[-_]/);
  const base = parts[0];
  if (base === 'fil') return 'tl';
  if (base === 'zh') {
    if (parts.includes('hant') || parts.some((p) => ['tw', 'hk', 'mo'].includes(p))) return 'zh-Hant';
    return 'zh';
  }
  return isCode(base) ? base : undefined;
}

/**
 * The language to start in: one asked for in the link (a sign's QR code can
 * say ?lang=es), else the one picked before on this device, else the first
 * of the phone's own languages we have, else English.
 */
export function pickLanguage(link: string | null, saved: string | null, device: readonly string[]): LanguageCode {
  return matchLanguage(link) ?? matchLanguage(saved) ?? device.map(matchLanguage).find(Boolean) ?? 'en';
}
