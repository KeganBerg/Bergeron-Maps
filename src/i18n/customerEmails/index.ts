import { languageOf, matchLanguage, type LanguageCode } from '../languages';
import type { CustomerWords } from './types';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { ht } from './ht';
import { pt } from './pt';
import { tl } from './tl';
import { vi } from './vi';
import { zh } from './zh';
import { zhHant } from './zhHant';

export type { CustomerWords, TermFacts } from './types';

export const CUSTOMER_EMAILS: Record<LanguageCode, CustomerWords> = {
  en,
  es,
  zh,
  'zh-Hant': zhHant,
  tl,
  vi,
  fr,
  ht,
  pt,
};

/**
 * What a customer email needs for a language from outside (Stripe metadata, user metadata, a
 * form): the language code (English when unknown), its words, and money and dates written the
 * way that language writes them. Dates are in Eastern Time, where the company and the SLA are.
 */
export function customerLanguage(tag: unknown) {
  const code = matchLanguage(typeof tag === 'string' ? tag : '') ?? 'en';
  const { locale, htmlLang } = languageOf(code);
  return {
    code,
    htmlLang,
    words: CUSTOMER_EMAILS[code],
    /** Cents to "$1,234.00" (or the language's way). */
    money: (cents: number, currency = 'usd') =>
      new Intl.NumberFormat(locale, { style: 'currency', currency: currency.toUpperCase() }).format((cents || 0) / 100),
    /** Whole dollars to "$2,500", for list prices. */
    dollars: (amount: number) =>
      new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(amount),
    /** Seconds since 1970 to "June 9, 2027" (or the language's way). */
    date: (seconds: number) =>
      new Date(seconds * 1000).toLocaleDateString(locale, {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
  };
}
