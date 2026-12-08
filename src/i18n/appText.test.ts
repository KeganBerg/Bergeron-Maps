import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findAppText } from './findAppText';
import { fill } from './appText';

/**
 * Every sentence of the editor and manager pages must be in every language's
 * dictionary (src/i18n/app/<code>.json), with the same {placeholders}, and the
 * dictionaries may not keep sentences the app no longer says. To list what a
 * language is missing: `npx vite-node scripts/app-text-missing.ts es`.
 */
const CODES = ['es', 'zh', 'zhHant', 'tl', 'vi', 'fr', 'ht', 'pt'];
const english = findAppText();
const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe('app text', () => {
  it('finds the sentences', () => {
    expect(english.size).toBeGreaterThan(0);
  });

  it('fills placeholders', () => {
    expect(fill('Saved {when}', { when: '2 min ago' })).toBe('Saved 2 min ago');
    expect(fill('{n} of {total}', { n: 1 })).toBe('1 of {total}');
  });

  describe.each(CODES)('%s', (code) => {
    const dict = JSON.parse(readFileSync(`src/i18n/app/${code}.json`, 'utf8')) as Record<string, string>;

    it('has every sentence', () => {
      const missing = [...english.keys()].filter((s) => !(s in dict) || !dict[s].trim());
      expect(missing, `Add these to src/i18n/app/${code}.json`).toEqual([]);
    });

    it('keeps no sentence the app no longer says', () => {
      expect(Object.keys(dict).filter((s) => !english.has(s))).toEqual([]);
    });

    it('keeps every {placeholder}', () => {
      const wrong = Object.entries(dict).filter(([en, said]) => holes(en).join() !== holes(said).join());
      expect(wrong).toEqual([]);
    });

    it('follows the copy rules (no em or en dashes, arrows or middle dots)', () => {
      expect(Object.values(dict).filter((s) => /[—–→·]/.test(s))).toEqual([]);
    });
  });
});
