import { describe, expect, it } from 'vitest';
// @ts-expect-error: the Worker is plain JavaScript with no type declarations
import { greeting, welcomeMessage, moreLocationsMessage } from '../../worker/welcome.js';

const APP = 'https://bergeronmaps.com/app/';
const first = { name: 'Pat Lee', company: 'Company', email: 'pat@example.com', locations: 2, term: 12, appUrl: APP };

describe('payment emails', () => {
  it('greets the buyer by first name, or plainly when Stripe has no name', () => {
    expect(greeting('Pat Lee')).toBe('Hi Pat,');
    expect(greeting('  ')).toBe('Hello,');
    expect(greeting(undefined)).toBe('Hello,');
  });
  it('a first order gets a welcome with the sign-in button, first steps and the order', () => {
    const m = welcomeMessage({ ...first, link: `${APP}?token_hash=t&type=magiclink&auto=1` });
    expect(m.subject).toBe('Welcome to Bergeron Maps');
    expect(m.html).toContain('Welcome to Bergeron Maps');
    expect(m.html).toContain('Hi Pat,');
    expect(m.html).toContain('?token_hash=t&amp;type=magiclink&amp;auto=1');
    expect(m.html).toContain('Your first steps');
    expect(m.html).toContain('12 months, paid monthly');
    expect(m.html).toContain('(802) 635-5329');
    expect(m.text).toContain(`${APP}?token_hash=t&type=magiclink&auto=1`);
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
  it('a later order says how many locations were added and how to add them', () => {
    const one = moreLocationsMessage({ ...first, locations: 1, link: '' });
    expect(one.subject).toBe('Your new Bergeron Maps location is ready');
    expect(one.html).toContain('room for 1 more location.');
    expect(one.html).toContain('Add site');
    expect(one.html).toContain(`href="${APP}"`);
  });
});
