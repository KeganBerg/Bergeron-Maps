import { ASSET_BY_KEY } from '../assets/library';
import { floorTitle } from './interiors';
import type { MapDocument, MapObject } from './types';
import { ENGLISH, type MapWords } from './words';

export interface SearchHit {
  floorId: string;
  floorName: string;
  object: MapObject;
  title: string;
  exact: boolean;
}

/** "b-16", "B 16" and "B16" all match space B16. */
export const normalizeQuery = (s: string) => s.toUpperCase().replace(/[\s\-_.]/g, '');

export const MAX_HITS = 30;

/**
 * Lower case with accents dropped, so "bano" finds "Baño" and "thang may" finds
 * "Thang máy": people often type without accents on a phone keyboard. Vietnamese
 * đ is its own letter, not d with a mark, so it is mapped by hand.
 */
export const foldAccents = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();

/** "Space B16", "Espacio B16" or "车位B16" searches for B16: the reader may type the word the card shows. */
function withoutSpaceWord(query: string, words: MapWords): string {
  const q = foldAccents(query).trim();
  const prefixes = [ENGLISH.space('\u0000'), words.space('\u0000')].map((p) =>
    foldAccents(p.split('\u0000')[0]).trim(),
  );
  for (const p of prefixes) if (p && q.startsWith(p) && q.length > p.length) return q.slice(p.length);
  return query;
}

/**
 * A bare number finds the spaces with that number after their prefix, so
 * "12" finds F1 12, F2 12… on a garage whose spaces carry a floor prefix.
 */
const numberOnly = (label: string, q: string) => {
  if (!/^\d+$/.test(q)) return false;
  const n = label.trim().match(/(?:^|\D)(\d+)$/)?.[1];
  return n !== undefined && Number(n) === Number(q);
};

/**
 * Finds parking spaces by identifier (exact matches first, then identifiers that
 * start with the query) and landmarks by name or label, across every floor.
 * Hidden layers are skipped so viewers never land on something they can't see.
 */
export function searchMap(doc: MapDocument, query: string, words: MapWords = ENGLISH): SearchHit[] {
  const q = normalizeQuery(withoutSpaceWord(query, words));
  if (!q) return [];
  const terms = foldAccents(query).trim().split(/\s+/);
  const exact: SearchHit[] = [];
  const byNumber: SearchHit[] = [];
  const partial: SearchHit[] = [];
  for (const f of doc.floors) {
    const floorName = floorTitle(doc, f, words);
    const hidden = new Set(f.layers.filter((l) => !l.visible).map((l) => l.id));
    for (const o of f.objects) {
      if (o.hidden || hidden.has(o.layerId)) continue;
      if (o.kind === 'space') {
        const id = normalizeQuery(o.label);
        if (!id) continue;
        const hit = { floorId: f.id, floorName, object: o, title: words.space(o.label) };
        // Garages often number spaces per floor, like "F6 37": searching just "37"
        // should still find them (one hit per floor), right after full matches.
        const tail = normalizeQuery(
          o.label
            .split(/[\s\-_.]+/)
            .filter(Boolean)
            .pop() ?? '',
        );
        if (id === q) exact.push({ ...hit, exact: true });
        // Quick lots put the floor number in front ("1B1" is floor 1, row B, space 1).
        else if (
          (tail !== id && tail === q) ||
          numberOnly(o.label, q) ||
          (id.length > q.length && id.endsWith(q) && /^\d+$/.test(id.slice(0, -q.length)) && /^[A-Z]/.test(q))
        )
          byNumber.push({ ...hit, exact: true });
        else if (id.startsWith(q) || (tail !== id && tail.startsWith(q))) partial.push({ ...hit, exact: false });
      } else {
        // A symbol is found by its English name and by its name in the reader's language.
        const local = o.kind === 'asset' ? words.symbol(o.assetKey) : undefined;
        const name =
          o.kind === 'text'
            ? o.text
            : [o.name, o.label, ASSET_BY_KEY[o.assetKey]?.name, local].filter(Boolean).join(' ');
        const hay = foldAccents(name);
        if (terms.every((w) => hay.includes(w))) {
          const title =
            o.kind === 'text' ? o.text : o.name || o.label || local || ASSET_BY_KEY[o.assetKey]?.name || words.place;
          const isExact = foldAccents(title) === foldAccents(query).trim();
          (isExact ? exact : partial).push({ floorId: f.id, floorName, object: o, title, exact: isExact });
        }
      }
    }
  }
  const byLabel = (a: SearchHit, b: SearchHit) => a.title.localeCompare(b.title, undefined, { numeric: true });
  return [...exact.sort(byLabel), ...byNumber.sort(byLabel), ...partial.sort(byLabel)].slice(0, MAX_HITS);
}
