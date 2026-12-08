import { tr } from './appText';
import { MESSAGES, useLanguage, useT } from './useLanguage';

/**
 * A symbol's name in the reader's language (src/i18n/symbols/<lang>.ts), for
 * the editor's library, menus and fields. Falls back to the catalog's English.
 */
export function useAssetName() {
  const words = useT().words;
  return (def: { key: string; name: string }) => words.symbol(def.key) ?? def.name;
}

/** The same outside React (store messages, names built in event handlers). */
export const assetNameNow = (def: { key: string; name: string }) =>
  MESSAGES[useLanguage.getState().code].words.symbol(def.key) ?? def.name;

/** The plain name a new object is numbered from ("Column 3"), in the reader's language. */
export const ownPrefix = (def: { name: string; namePrefix: string }) =>
  def.namePrefix !== def.name.replace(/\s*\(.*\)$/, '');

export const namePrefixNow = (def: { key: string; name: string; namePrefix: string }) =>
  ownPrefix(def) ? tr(def.namePrefix) : assetNameNow(def).replace(/\s*\(.*\)$/, '');
