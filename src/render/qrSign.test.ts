import { describe, expect, it } from 'vitest';
import { BERGERON_SIGN_BRAND, signBody, signStyles } from './qrSign';

const sign = {
  url: 'https://bergeronmaps.com/app/#/view/site/m1?from=e1',
  place: 'Elevator 1',
  floor: 'Floor 2',
  site: 'Site Name',
  company: 'Company',
  size: 'letter' as const,
};

describe('printed QR sign', () => {
  it('names the site, company, floor and spot, with the logo at the foot', () => {
    const html = signBody(sign);
    expect(html).toContain('<p class="where">Site Name<span>, Company</span></p>');
    expect(html).toContain('<h1>Floor 2</h1><p>Elevator 1</p>');
    expect(html).toContain('aria-label="Bergeron Maps"');
    expect(html).not.toContain('sign in');
  });

  it('tells people to sign in when the map is private', () => {
    expect(signBody({ ...sign, signIn: true })).toContain('at the code and sign in');
  });

  it('takes another company’s logo in place of ours', () => {
    const html = signBody({ ...sign, brand: { name: 'Other', logo: '<svg id="theirs"></svg>' } });
    expect(html).toContain('id="theirs"');
    expect(html).not.toContain(BERGERON_SIGN_BRAND.logo);
  });

  it('escapes names people typed', () => {
    expect(signBody({ ...sign, site: '<b>Lot</b>' })).toContain('&#60;b&#62;Lot');
  });

  it('puts each sign on its own page, in one type face, without capitals styling', () => {
    const css = signStyles('poster');
    expect(css).toContain('.sign + .sign { break-before: page; }');
    expect(css).not.toMatch(/uppercase|letter-spacing/);
  });
});

describe('sign language', () => {
  it('writes the sign in the language picked for it', async () => {
    const { textIn } = await import('../i18n/appText');
    const html = signBody(sign, await textIn('es'));
    expect(html).toContain('Escanee');
    expect(html).not.toContain('Scan for directions');
  });
});
