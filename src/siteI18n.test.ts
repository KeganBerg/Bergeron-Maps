import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: plain JavaScript build scripts, without type declarations.
import { englishCatalog, loadCatalog, translatePage } from '../scripts/site-i18n.mjs';
// @ts-expect-error: plain JavaScript build scripts, without type declarations.
import { SITE_LANGUAGES, TRANSLATED_PAGES } from '../scripts/site-i18n/languages.mjs';
// @ts-expect-error: plain JavaScript build scripts, without type declarations.
import { placeholders } from '../scripts/site-i18n/units.mjs';
import { LANGUAGES } from './i18n/languages';

/**
 * The marketing site in every language (scripts/site-i18n.mjs, docs/LANGUAGES.md). When the English
 * wording of the site changes, the first test lists the units that need a translation in each language.
 */
interface SiteLanguage {
  code: string;
  folder: string;
  app: string;
  native: string;
  htmlLang: string;
  locale: string;
}
const english = englishCatalog() as Map<string, string>;
const others = (SITE_LANGUAGES as SiteLanguage[]).filter((l) => l.folder);
const variables = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe('site translations', () => {
  it.each(others)('$code has every unit, with the same inline tags and {names}', (lang) => {
    const catalog = loadCatalog(lang.code) as Record<string, string>;
    const missing = [...english].filter(([id]) => catalog[id] == null).map(([id, en]) => `${id}: ${en}`);
    expect(missing).toEqual([]);
    const broken = [...english]
      .filter(
        ([id, en]) =>
          placeholders(catalog[id]).join() !== placeholders(en).join() ||
          variables(catalog[id]).join() !== variables(en).join(),
      )
      .map(([id]) => `${id}: ${catalog[id]}`);
    expect(broken).toEqual([]);
  });

  it.each(others)('$code keeps no units that are gone from the English site', (lang) => {
    const stale = Object.keys(loadCatalog(lang.code)).filter((id) => !english.has(id));
    expect(stale).toEqual([]);
  });

  it.each(others)('$code has no dashes, arrows or middle dots (CLAUDE.md)', (lang) => {
    const bad = Object.values(loadCatalog(lang.code) as Record<string, string>).filter((t) => /—|–|→|·/.test(t));
    expect(bad).toEqual([]);
  });

  it('French puts a no-break space before : ? ! and inside « » (as the app does)', () => {
    const bad = Object.values(loadCatalog('fr') as Record<string, string>).filter((t) => / [:?!»]|« /.test(t));
    expect(bad).toEqual([]);
  });

  it('lists the same languages as the map viewer', () => {
    const site = (SITE_LANGUAGES as SiteLanguage[]).map(({ app, native, htmlLang, locale }) => ({
      code: app,
      native,
      htmlLang,
      locale,
    }));
    const app = LANGUAGES.map(({ code, native, htmlLang, locale }) => ({ code, native, htmlLang, locale }));
    expect(site).toEqual(app);
  });
});

describe('translated pages', () => {
  const es = others.find((l) => l.code === 'es') as SiteLanguage;
  const page = (path: string) =>
    translatePage(readFileSync(`site/${path}index.html`, 'utf8'), path, es, loadCatalog('es')) as {
      html: string;
      missing: string[];
    };

  it.each(TRANSLATED_PAGES as string[])('/es/%s is complete and in Spanish', (path) => {
    const { html, missing } = page(path);
    expect(missing).toEqual([]);
    expect(html).toContain('<html lang="es" data-locale="es-US">');
    expect(html).toContain(`<link rel="canonical" href="https://bergeronmaps.com/es/${path}">`);
    expect(html).toContain('hreflang="x-default"');
  });

  it('keeps links inside the language, and takes pictures, styles and the app from the root', () => {
    const { html } = page('about/');
    expect(html).toContain('href="../../styles.css"');
    expect(html).toContain('href="../industries/schools/"');
    expect(html).toContain('href="../../app/?lang=es"');
    expect(html).toContain('href="../#contact"');
    expect(html).toContain('src="../strings.js"');
    // The picker: English is the same page at the root, this page is marked current.
    expect(html).toContain('href="../../about/" hreflang="en"');
    expect(html).toMatch(/href="\.\/" hreflang="es"[^>]*aria-current="true"/);
  });

  it('sends sales the English industry and number of sites', () => {
    const { html } = page('');
    expect(html).toContain('<option value="dealerships" data-en="Dealership">Concesionario</option>');
    expect(html).toContain('<option value="2 to 5" data-en="2 to 5">2 a 5</option>');
  });

  it('translates the copy of the editor like the app, but not the names typed on its map', () => {
    const { html } = page('');
    expect(html).toContain(
      'id="am-preview"><svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"></path></svg>Vista previa</span>',
    );
    expect(html).toContain('Agregar fila por número');
    expect(html).not.toContain('Employees see this version');
    expect(html).toContain('id="am-vph">Buscar un espacio, por ejemplo B16<');
  });
});
