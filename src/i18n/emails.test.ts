import { describe, expect, it } from 'vitest';
import { EMAILS, emailWords, type AccessKind, type EmailWords } from './emails';
import { langLink } from '../cloud/teamAccess';

/** Every sentence of a language's emails, by name, with sample names filled in. */
function sentences(w: EmailWords): [string, string][] {
  const kinds: AccessKind[] = ['view', 'manageAll', 'manage'];
  return [
    ...Object.entries(w.signIn),
    ['questions', w.questions.join('support@bergeronmaps.com')],
    ['access.subject', w.access.subject('Site Name')],
    ['access.heading', w.access.heading],
    ...kinds.map((k): [string, string] => [`access.canNow.${k}`, w.access.canNow(k, 'Site Name')]),
    ['access.open', w.access.open],
    ['access.signInWith', w.access.signInWith('pat@example.com')],
    ['maintenance.subject', w.maintenance.subject('Sunday, December 13')],
    ['maintenance.heading', w.maintenance.heading],
    ['maintenance.when', w.maintenance.when('Sunday, December 13', '1 AM', `4 AM ${w.maintenance.zone}`)],
    ['maintenance.during', w.maintenance.during],
    ['maintenance.zone', w.maintenance.zone],
  ];
}

describe('email words', () => {
  const en = new Map(sentences(EMAILS.en));
  for (const [code, w] of Object.entries(EMAILS)) {
    it(`${code}: clean punctuation and spacing, translated, same ending as English`, () => {
      for (const [k, s] of sentences(w)) {
        const where = `${code} ${k}: ${s}`;
        expect(s, where).toBe(s.trim());
        expect(s, where).not.toMatch(/ {2}|["'—–→·]/);
        if (code === 'fr') expect(s.replace(/\S+@\S+/g, ''), where).not.toMatch(/[^\u00a0][:?!]/);
        if (code === 'ht') expect(s, where).not.toMatch(/[éêàâôûçîë]/i);
        if (code !== 'en' && k !== 'access.open' && !k.startsWith('signIn.button'))
          expect(s, where).not.toBe(en.get(k));
        if (!code.startsWith('zh')) expect(/[.!?:]$/.test(s), where).toBe(/[.!?:]$/.test(en.get(k)!));
      }
    });
  }
  it('an unknown or missing language is English', () => {
    expect(emailWords('xx')).toBe(EMAILS.en);
    expect(emailWords(undefined)).toBe(EMAILS.en);
    expect(emailWords('toString')).toBe(EMAILS.en);
    expect(emailWords('pt')).toBe(EMAILS.pt);
  });
  it('a link in another language opens the app in it, before the route', () => {
    expect(langLink('https://bergeronmaps.com/app/#/site-name', 'es')).toBe(
      'https://bergeronmaps.com/app/?lang=es#/site-name',
    );
    expect(langLink('https://bergeronmaps.com/app/', 'zh-Hant')).toBe('https://bergeronmaps.com/app/?lang=zh-Hant');
    expect(langLink('https://bergeronmaps.com/app/#/x', 'en')).toBe('https://bergeronmaps.com/app/#/x');
  });
});
