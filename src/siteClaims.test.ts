import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The marketing site may only promise what the app does today (docs/SITE_CLAIMS.md).
 * This guard catches the claims that are easiest to slip in by accident: features
 * that are planned but not live, and things the product deliberately doesn't do.
 * HTML comments are ignored, so a finished-but-hidden section can wait there.
 * If one of these becomes true in the app, remove its line here in the same PR.
 */
const NOT_LIVE: [RegExp, string][] = [
  [/\bstripe\b|checkout|credit card|pay online/i, 'online payment happens only on the purchase page'],
  [/subscribe now|free trial/i, 'there is no free trial or one-click subscription'],
  [/\$\s?[1-9]/, 'prices are not published on the site yet'],
  [
    /white[- ]label|your own (domain|subdomain)|maps\.[a-z]+\.com|custom domain/i,
    'white-label branding and subdomains are not live',
  ],
  [/sign up (now|today|free)|create (an|your) account|self[- ]serve/i, 'self-serve sign-up is not live'],
  [
    /\bgps\b|real[- ]time|live (tracking|location|occupancy)|occupancy (sensor|detection)|(?<!(don't|doesn't|not|never) )track(s|ing)? (vehicles|cars|people)/i,
    'the product does not track anything',
  ],
  [/use my location|current location/i, '"Use my location" is not built'],
  [/\bapi\b|integrates? with|integration/i, 'there is no public API or integration'],
  [/offline/i, 'the viewer needs a connection'],
  [/\bpdf\b(?! reference)/i, 'PDF import is not built'],
  [
    /artificial intelligence|reads? (a |the |your )?(photo|picture|sketch|drawing)|(photo|picture) of your (sketch|drawing)/i,
    'reading a sketch photo is a quiet bonus in the app, never promised on the site (Alex, 2026-12-16)',
  ],
  [
    /four questions|we('ll| will)? (help you )?build|build (it|the map|your first map|the first map) (for|with) you|map it with you|done for you|assisted setup|talk to alex/i,
    'we give customers the tools and training, not a map built for them or extras for bigger orders (Alex, 2026-12-17)',
  ],
  // Capital letters only: "ai" is a Vietnamese word on the translated pages.
  [/\bAI\b/, 'reading a sketch photo is a quiet bonus in the app, never promised on the site (Alex, 2026-12-16)'],
  [/\b\d+% (faster|more|less|fewer|of)|\b\d+x faster|thousands of (customers|sites)/i, 'no made-up statistics'],
];

/** The Get Your Map Now purchase page, and the NOT_LIVE rules that are true on it. */
const BUY_PAGE = join('site', 'get-your-map', 'index.html');
const PURCHASE_TRUTHS = [
  'online payment happens only on the purchase page',
  'prices are not published on the site yet',
];

/**
 * The privacy policy and terms describe how buying works (Stripe, the prices), which is true, so the
 * same rules as the purchase page apply. The lawyers' name for the signed agreement contains
 * "White-Label"; it is the document's title, not a feature claim, so only that exact title is skipped.
 */
const LEGAL_PAGES = ['privacy', 'terms'].flatMap((n) => [
  join('site', n, 'index.html'),
  join('site', 'src', 'legal', `${n}.html`),
]);
// The Customer Agreement is the MSA buyers accept: a contract, which names plan options that are not built
// yet (white-label, custom domains). It is not checked for claims; instead it must stay out of search and
// be linked only from the purchase page (the test below).
const CONTRACT_PAGES = [
  join('site', 'customer-agreement', 'index.html'),
  join('site', 'src', 'legal', 'customer-agreement.html'),
];
const LEGAL_DISCLAIMERS = ['the product does not track anything', 'there is no public API or integration'];
const AGREEMENT_TITLE = /Master White-Label Software License & SaaS Subscription Agreement/g;

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (n === 'vendor' || n === 'img' || n === 'fonts') return [];
    return statSync(p).isDirectory() ? pages(p) : p.endsWith('.html') ? [p] : [];
  });
}

/** What a visitor or a link preview can read: text, alt text, titles and meta content. */
export function readable(html: string): string {
  const meta = [...html.matchAll(/<meta[^>]+content="([^"]*)"/g)].map((m) => m[1]);
  const attrs = [...html.matchAll(/\b(?:alt|title|aria-label|placeholder)="([^"]*)"/g)].map((m) => m[1]);
  const body = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  return [...meta, ...attrs, body]
    .join('\n')
    .replace(/&amp;/g, '&')
    .replace(/&[a-z]+;|&#\d+;/g, ' ');
}

describe('site claims', () => {
  it('finds a not-live claim in a sample', () => {
    const t = readable('<p>Pay online with Stripe</p><!-- <p>White-label</p> -->');
    expect(NOT_LIVE.some(([re]) => re.test(t))).toBe(true);
    expect(/white/i.test(readable('<!-- White-label -->'))).toBe(false);
  });

  it('the site promises nothing the app does not do', () => {
    const found: string[] = [];
    for (const f of pages('site')) {
      if (CONTRACT_PAGES.includes(f)) continue;
      const legal = LEGAL_PAGES.includes(f);
      const text = readable(readFileSync(f, 'utf8'));
      const lines = (legal ? text.replace(AGREEMENT_TITLE, 'the MSA') : text).split('\n');
      // The purchase page really takes payment (worker/stripe.js), so prices and payment are true
      // there. Every other claim on it is still checked.
      const rules = f === BUY_PAGE || legal ? NOT_LIVE.filter(([, why]) => !PURCHASE_TRUTHS.includes(why)) : NOT_LIVE;
      // The Terms of Use mention tracking and API responses only to forbid or disclaim them
      // ("does not track vehicles or people in real time", "scrape ... API responses").
      const checked = legal ? rules.filter(([, why]) => !LEGAL_DISCLAIMERS.includes(why)) : rules;
      for (const line of lines)
        for (const [re, why] of checked) {
          const m = line.match(re);
          if (m) found.push(`${f}: "${m[0]}" (${why})`);
        }
    }
    expect(found).toEqual([]);
  });

  it('the Customer Agreement stays out of search and is linked only from the purchase page', () => {
    expect(readFileSync(CONTRACT_PAGES[0], 'utf8')).toMatch(/<meta name="robots" content="noindex"/);
    const linking = pages('site').filter(
      (f) => f !== BUY_PAGE && !CONTRACT_PAGES.includes(f) && /customer-agreement/.test(readFileSync(f, 'utf8')),
    );
    expect(linking).toEqual([]);
    expect(readFileSync('site/sitemap.xml', 'utf8')).not.toMatch(/customer-agreement/);
  });
});
