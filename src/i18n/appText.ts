import { useMemo } from 'react';
import { create } from 'zustand';
import { useLanguage } from './useLanguage';
import { languageOf, type LanguageCode } from './languages';

/**
 * The words of the map editor and the manager pages (Maps, Sites and people,
 * Training, Support, All accounts) in the reader's language.
 *
 * The English sentence is the key: `t('Publish')`, `t('Saved {when}', { when })`.
 * Each language has one dictionary, src/i18n/app/<code>.json, from English to
 * that language. A dictionary is only downloaded when someone reads in that
 * language, so the map viewer (which has its own words, en.ts) stays small.
 * Until it arrives, and for any sentence it lacks, the English shows.
 *
 * appText.test.ts finds every sentence passed to t(), tr(), tn() and msg() in
 * the code and fails when a language is missing one, so a new English
 * sentence must be added to all eight dictionaries in the same change.
 */

export type Dictionary = Record<string, string>;
type Values = Record<string, string | number>;

const LOADERS: Record<Exclude<LanguageCode, 'en'>, () => Promise<{ default: Dictionary }>> = {
  es: () => import('./app/es.json'),
  zh: () => import('./app/zh.json'),
  'zh-Hant': () => import('./app/zhHant.json'),
  tl: () => import('./app/tl.json'),
  vi: () => import('./app/vi.json'),
  fr: () => import('./app/fr.json'),
  ht: () => import('./app/ht.json'),
  pt: () => import('./app/pt.json'),
};

/** The dictionaries downloaded so far. */
const useDictionaries = create<Partial<Record<LanguageCode, Dictionary>>>(() => ({}));
const loading = new Set<LanguageCode>();

function load(code: LanguageCode) {
  if (code === 'en' || loading.has(code)) return;
  loading.add(code);
  LOADERS[code]()
    .then((m) => useDictionaries.setState({ [code]: m.default }))
    .catch(() => loading.delete(code)); // offline: English for now, try again next time
}

/** Fills `{name}` with its value. */
export const fill = (text: string, values?: Values) =>
  values ? text.replace(/\{(\w+)\}/g, (all, k: string) => (k in values ? String(values[k]) : all)) : text;

function translate(code: LanguageCode, dict: Dictionary | undefined, english: string, values?: Values) {
  if (code !== 'en' && !dict) load(code);
  return fill((dict && dict[english]) || english, values);
}

export { msg } from './msg';

/** A sentence in the reader's language, outside React (store messages, page titles). Prefer useTr() in components. */
export function tr(english: string, values?: Values): string {
  const code = useLanguage.getState().code;
  return translate(code, useDictionaries.getState()[code], english, values);
}

/** `one` when n is 1, else `other`, with {n} filled in: tn(3, '{n} map', '{n} maps'). */
export function tn(n: number, one: string, other: string, values?: Values): string {
  return tr(n === 1 ? one : other, { n, ...values });
}

export interface Tr {
  (english: string, values?: Values): string;
  /** `one` when n is 1, else `other`, with {n} filled in. */
  n: (n: number, one: string, other: string, values?: Values) => string;
}

/**
 * The translate function for a component. Using it makes the component draw
 * again when the reader picks another language, or when its dictionary arrives.
 */
export function useTr(): Tr {
  const code = useLanguage((s) => s.code);
  const dict = useDictionaries((s) => s[code]);
  if (code !== 'en' && !dict) load(code);
  return useMemo(() => {
    const t = ((english: string, values?: Values) => translate(code, dict, english, values)) as Tr;
    t.n = (n, one, other, values) => translate(code, dict, n === 1 ? one : other, { n, ...values });
    return t;
  }, [code, dict]);
}

/**
 * Sentences in a language picked for something printed (a QR sign in Spanish), which may
 * not be the reader's. Waits for that language's dictionary; English where it can't load.
 */
export async function textIn(code: LanguageCode): Promise<(english: string, values?: Values) => string> {
  let dict = useDictionaries.getState()[code];
  if (code !== 'en' && !dict) {
    dict = await LOADERS[code]()
      .then((m) => m.default)
      .catch(() => undefined);
  }
  return (english, values) => translate(code, dict ?? {}, english, values);
}

/** The reader's lang attribute, for pages the app writes itself (printed signs and maps). */
export const appLang = () => languageOf(useLanguage.getState().code).htmlLang;

/** Starts downloading the reader's dictionary early (when the app opens), so pages rarely show English first. */
export const preloadAppText = () => load(useLanguage.getState().code);
