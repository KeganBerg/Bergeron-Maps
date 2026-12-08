/**
 * Lists the app sentences a language's dictionary is missing, as JSON ready to
 * translate, and the ones it keeps that the app no longer says:
 * `npx vite-node scripts/app-text-missing.ts es`. See docs/LANGUAGES.md.
 */
import { readFileSync } from 'node:fs';
import { findAppText } from '../src/i18n/findAppText';

const code = process.argv[2] ?? 'es';
const dict = JSON.parse(readFileSync(`src/i18n/app/${code}.json`, 'utf8')) as Record<string, string>;
const english = findAppText();
const missing = Object.fromEntries([...english].filter(([s]) => !(s in dict)).map(([s, file]) => [s, file]));
const stale = Object.keys(dict).filter((s) => !english.has(s));
console.log(JSON.stringify({ missing, stale }, null, 2));
