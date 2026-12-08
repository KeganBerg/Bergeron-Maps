import { languageOf } from './languages';
import { useLanguage } from './useLanguage';

/**
 * A date or time written the reader's way: their language's order and month
 * names (Haitian Creole has no browser dates, so its months come from
 * languages.ts). For the editor and manager pages.
 */
export function appDate(when: Date | string | number, options: Intl.DateTimeFormatOptions): string {
  const lang = languageOf(useLanguage.getState().code);
  const date = when instanceof Date ? when : new Date(when);
  const parts = new Intl.DateTimeFormat(lang.locale, options).formatToParts(date);
  return parts
    .map((p) =>
      p.type === 'month' && lang.months && options.month && options.month !== 'numeric' && options.month !== '2-digit'
        ? lang.months[date.getMonth()]
        : p.type === 'weekday' && lang.weekdays
          ? lang.weekdays[date.getDay()]
          : p.value,
    )
    .join('');
}

/** A number written the reader's way ("1,234" or "1 234"). */
export const appNumber = (n: number, options?: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat(languageOf(useLanguage.getState().code).locale, options).format(n);

/** The reader's locale, for code that formats on its own. */
export const appLocale = () => languageOf(useLanguage.getState().code).locale;
