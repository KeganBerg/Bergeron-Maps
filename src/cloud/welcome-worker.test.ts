import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { welcomeMessage, moreLocationsMessage } from '../../worker/welcome.js';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { plainText, greeting, summary, customerLanguage } from '../../worker/emailParts.js';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { pausedMessage } from '../../worker/accounts.js';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { customerQuoteMessage, readQuote } from '../../worker/quote.js';
import { CUSTOMER_EMAILS } from '../i18n/customerEmails';

const APP = 'https://bergeronmaps.com/app/';
const first = { name: 'Pat Lee', company: 'Company', email: 'pat@example.com', locations: 2, term: 12, appUrl: APP };

describe('the building blocks every customer email shares', () => {
  it('greets by first name, or plainly when there is no name', () => {
    const en = customerLanguage('en').words;
    expect(greeting(en, 'Pat Lee')).toContain('Hi Pat,');
    expect(greeting(en, '  ')).toContain('Hello,');
    expect(greeting(customerLanguage('es').words, 'Pat Lee')).toContain('Hola, Pat:');
  });
  it('leaves empty rows out of the grey box', () => {
    const html = summary('Your order', [
      ['Company', 'Company'],
      ['Contract', ''],
    ]);
    expect(html).toContain('Company');
    expect(html).not.toContain('Contract');
  });
  it('writes the plain-text copy from the HTML, with each button as label and link', () => {
    const text = plainText(
      '<h1>Hi</h1><p>One &amp; two</p><a href="https://x.example/?a=1&amp;b=2" style="">Go</a><div style="display:none">hidden</div>',
    );
    expect(text).toBe('Hi\n\nOne & two\n\nGo: https://x.example/?a=1&b=2');
  });
  it('unknown languages fall back to English', () => {
    expect(customerLanguage('xx').code).toBe('en');
    expect(customerLanguage(undefined).code).toBe('en');
    expect(customerLanguage('zh-hant').code).toBe('zh-Hant');
  });
  it('every language has every word, with no em dashes or middle dots', () => {
    for (const [code, w] of Object.entries(CUSTOMER_EMAILS)) {
      const json = JSON.stringify(w, (_k, v) => (typeof v === 'function' ? String(v) : v));
      expect(json, code).not.toMatch(/[—–·]/);
      expect(w.welcome.steps(2), code).toHaveLength(5);
    }
  });
});

describe('payment emails', () => {
  it('a first order gets a welcome with the sign-in button, first steps, the order and help', () => {
    const m = welcomeMessage({ ...first, link: `${APP}?token_hash=t&type=magiclink&auto=1` });
    expect(m.subject).toBe('Welcome to Bergeron Maps');
    expect(m.html).toContain('Hi Pat,');
    expect(m.html).toContain('?token_hash=t&amp;type=magiclink&amp;auto=1');
    expect(m.html).toContain('Your first steps');
    expect(m.html).toContain('12 months, paid monthly');
    expect(m.html).toContain('(802) 635-5329');
    expect(m.html).toContain('Your account is open. Here are your first steps.');
    expect(m.text).toContain(`Sign in and get started: ${APP}?token_hash=t&type=magiclink&auto=1`);
    expect(m.text).toContain('The Bergeron Maps team');
  });
  it('without a sign-in link the welcome opens sign-in with the email filled in, and skips an unknown term', () => {
    const m = welcomeMessage({ ...first, term: null, link: '' });
    expect(m.html).toContain(`${APP}?email=pat%40example.com`);
    expect(m.html).not.toContain('Contract');
  });
  it('escapes the company name the buyer typed', () => {
    const m = welcomeMessage({ ...first, company: '<b>Co</b>', link: '' });
    expect(m.html).not.toContain('<b>Co</b>');
    expect(m.html).toContain('&lt;b&gt;Co&lt;/b&gt;');
  });
  it('a welcome in the language the buyer read the site in', () => {
    const m = welcomeMessage({ ...first, lang: 'fr', link: '' });
    expect(m.subject).toBe('Bienvenue chez Bergeron Maps');
    expect(m.html).toContain('<html lang="fr">');
  });
  it('a later order says how many locations were added and how to add them', () => {
    const one = moreLocationsMessage({ ...first, locations: 1, link: '' });
    expect(one.subject).toBe('Your new Bergeron Maps location is ready');
    expect(one.html).toContain('room for 1 more location.');
    expect(one.html).toContain('Open Sites &amp; people');
    expect(one.html).toContain(`href="${APP}"`);
  });
  it('a paused account is told the amount due and how to pay, in its language', () => {
    const m = pausedMessage(
      { name: 'Pat Lee', payUrl: 'https://pay.example', due: { cents: 50000, currency: 'usd' }, lang: '' },
      APP,
    );
    expect(m.subject).toBe('Your Bergeron Maps service is paused');
    expect(m.html).toContain('$500.00');
    expect(m.text).toContain('Pay now: https://pay.example');
    const es = pausedMessage({ name: '', payUrl: '', due: null, lang: 'es' }, APP);
    expect(es.subject).toBe('Su servicio de Bergeron Maps está en pausa');
    expect(es.text).toContain(`Abrir Bergeron Maps: ${APP}`);
  });
  it('a quote is written in the language of the page, and only a known language is kept', () => {
    const q = readQuote({ locations: 2, term: 12, site: 'valet', email: 'p@example.com', lang: 'pt' });
    expect(q.lang).toBe('pt');
    expect(readQuote({ locations: 2, term: 12, site: 'valet', email: 'p@example.com', lang: '<x>' }).lang).toBe('en');
    const m = customerQuoteMessage(q, 'https://bergeronmaps.com/get-your-map/?n=2');
    expect(m.subject).toBe('Seu orçamento do Bergeron Maps');
    expect(m.html).toContain('Abrir este pedido');
  });
});
