// The two emails a buyer gets when a payment goes through (Kegan, 2026-12-12: the first email a
// customer gets besides a quote, so it should feel like a welcome, not a receipt):
//   - welcomeMessage: a first order, which opens a new company;
//   - moreLocationsMessage: a later order from the same Stripe customer, which adds locations.
// Both are plain data in, {subject, html, text} out, so the tests and the preview script
// render exactly what customers get. accounts.js sends them.
// The first steps match the Getting started checklist on the home page (src/model/gettingStarted.ts).

import { esc, shell, button, para, FONT } from './shared.js';

const PHONE = '(802) 635-5329';
const PHONE_LINK = 'tel:+18026355329';
const SUPPORT = 'support@bergeronmaps.com';

// The help section already gives the support address, so the footer carries only the site.
const FOOTER = '<a href="https://bergeronmaps.com" style="color:#777777;">bergeronmaps.com</a>';

const plural = (n, one, many) => (n === 1 ? one : many);

/** "Hi Pat," from the buyer's name, or a plain "Hello," when Stripe has none. */
export function greeting(name) {
  const first = String(name || '').trim().split(/\s+/)[0];
  return first ? `Hi ${first},` : 'Hello,';
}

const heading = (text) => `<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;font-weight:bold;">${text}</h1>`;
const subheading = (text) =>
  `<h2 style="margin:0 0 12px;font-size:17px;line-height:1.4;font-weight:bold;color:#0b0b0b;">${text}</h2>`;
const small = (html, bottom = 24) =>
  `<p style="margin:12px 0 ${bottom}px;font-size:14px;line-height:1.5;color:#555555;">${html}</p>`;
const rule = '<div style="height:1px;background:#e6e6e1;margin:8px 0 24px;line-height:1px;font-size:1px;">&nbsp;</div>';

/** Numbered steps as a table, so the numbers line up in every mail app (lists indent differently in each). */
function steps(items) {
  const rows = items
    .map(
      ([title, detail], i) => `<tr>
<td valign="top" width="32" style="padding:0 0 14px;${FONT}font-size:15px;line-height:1.5;font-weight:bold;color:#0b0b0b;">${i + 1}.</td>
<td valign="top" style="padding:0 0 14px;${FONT}font-size:15px;line-height:1.5;color:#0b0b0b;"><strong>${title}</strong><br><span style="color:#555555;">${detail}</span></td>
</tr>`,
    )
    .join('\n');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;">\n${rows}\n</table>`;
}

/** The order at a glance: label on the left, value on the right, on a light panel. */
function summary(title, rows) {
  const body = rows
    .filter(([, value]) => value)
    .map(
      ([label, value]) => `<tr>
<td valign="top" style="padding:6px 0;${FONT}font-size:14px;line-height:1.4;color:#555555;">${label}</td>
<td valign="top" align="right" style="padding:6px 0;${FONT}font-size:14px;line-height:1.4;color:#0b0b0b;font-weight:bold;">${value}</td>
</tr>`,
    )
    .join('\n');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;background:#f6f6f3;border:1px solid #e6e6e1;">
<tr><td style="padding:16px 20px;">
<p style="margin:0 0 6px;${FONT}font-size:15px;line-height:1.4;font-weight:bold;color:#0b0b0b;">${title}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${body}
</table>
</td></tr></table>`;
}

const help = () => `${subheading('We are here to help')}
${para(`Call us at <a href="${PHONE_LINK}" style="color:#0b0b0b;">${PHONE}</a>, email <a href="mailto:${SUPPORT}" style="color:#0b0b0b;">${SUPPORT}</a>, or reply to this email.`)}`;

const signOff = (first) => para(`${first}<br>The Bergeron Maps team`);

/** Words for the contract term on the summary, or '' when the order didn't say (older orders). */
const termText = (term) => (term === 6 || term === 12 ? `${term} months, paid monthly` : '');

/**
 * The welcome for a first order. `link` is the one-time sign-in link ('' when Supabase wouldn't
 * make one; the button then opens sign-in with the email filled in).
 */
export function welcomeMessage({ name, company, email, locations, term, link, appUrl }) {
  const fallback = `${appUrl}?email=${encodeURIComponent(email)}`;
  const n = locations;
  const html = shell(`${heading('Welcome to Bergeron Maps')}
${para(esc(greeting(name)))}
${para(`Thank you for choosing Bergeron Maps. The account for <strong>${esc(company)}</strong> is open and ready for you.`)}
${button(esc(link || fallback), 'Sign in and get started')}
${small(
  link
    ? 'This button signs you in once, within an hour. After that, sign in with this email address and we send you a new link. There is no password to remember.'
    : `Sign in with this email address (${esc(email)}) and we send you a sign-in link. There is no password to remember.`,
)}
${rule}
${subheading('Your first steps')}
${steps([
  [`Name your company and your ${plural(n, 'location', 'locations')}`, 'Add each site’s name and address.'],
  ['Build your first map', 'Answer four questions and we lay out the rows, or start from a photo of your hand-drawn sketch.'],
  ['Publish it', 'Your changes stay in draft until you publish.'],
  ['Print QR signs', 'Print one for each floor. Visitors scan it to open your map.'],
  ['Give your team access', 'Share your site code, or add managers by email.'],
])}
${small('A checklist on your home page takes you through each step. Short training videos are under Training in the side bar.', 24)}
${summary('Your order', [
  ['Company', esc(company)],
  ['Locations', String(n)],
  ['Contract', termText(term)],
  ['Monthly fee', 'Starts 30 days after your payment'],
])}
${help()}
${signOff('Welcome aboard,')}`, FOOTER);
  const text = [
    greeting(name),
    '',
    `Welcome to Bergeron Maps. The account for ${company} is open and ready for you.`,
    '',
    `Sign in and get started: ${link || fallback}`,
    '',
    'Your first steps:',
    `1. Name your company and your ${plural(n, 'location', 'locations')}.`,
    '2. Build your first map.',
    '3. Publish it.',
    '4. Print QR signs.',
    '5. Give your team access.',
    '',
    `Questions? Call ${PHONE}, email ${SUPPORT}, or reply to this email.`,
    '',
    'Welcome aboard,',
    'The Bergeron Maps team',
  ].join('\n');
  return { subject: 'Welcome to Bergeron Maps', html, text };
}

/** The email for a later order that adds locations to an existing company. */
export function moreLocationsMessage({ name, company, locations, link, appUrl }) {
  const n = locations;
  const title = n === 1 ? 'Your new location is ready' : `Your ${n} new locations are ready`;
  const html = shell(`${heading(title)}
${para(esc(greeting(name)))}
${para(`Thank you for growing with Bergeron Maps. <strong>${esc(company)}</strong> now has room for ${n} more ${plural(n, 'location', 'locations')}.`)}
${button(esc(link || appUrl), plural(n, 'Add your new location', 'Add your new locations'))}
${small(link ? 'This button signs you in once, within an hour. After that, sign in as usual.' : 'Sign in with the email address you use for Bergeron Maps.')}
${rule}
${subheading(plural(n, 'How to add it', 'How to add them'))}
${steps([
  ['Open Sites &amp; people', 'It is in the side bar.'],
  ['Click Add site', `Give ${plural(n, 'it', 'each one')} a name and an address.`],
  ['Build the map and publish it', 'Then print QR signs for each floor.'],
])}
${summary('Your order', [
  ['Company', esc(company)],
  ['New locations', String(n)],
  ['Monthly fee', 'Starts 30 days after your payment'],
])}
${help()}
${signOff('Thank you,')}`, FOOTER);
  const text = [
    greeting(name),
    '',
    `Thank you for growing with Bergeron Maps. ${company} now has room for ${n} more ${plural(n, 'location', 'locations')}.`,
    '',
    `Sign in: ${link || appUrl}`,
    'Then open Sites & people, click Add site, and give each one a name and an address.',
    '',
    `Questions? Call ${PHONE}, email ${SUPPORT}, or reply to this email.`,
    '',
    'Thank you,',
    'The Bergeron Maps team',
  ].join('\n');
  return { subject: n === 1 ? 'Your new Bergeron Maps location is ready' : `Your ${n} new Bergeron Maps locations are ready`, html, text };
}
