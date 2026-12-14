// The two emails a buyer gets when a payment goes through (Kegan, 2026-12-12: the first email a
// customer gets besides a quote, so it should feel like a welcome, not a receipt):
//   - welcomeMessage: a first order, which opens a new company;
//   - moreLocationsMessage: a later order from the same Stripe customer, which adds locations.
// Both are plain data in, {subject, html, text} out, so the tests render exactly what customers
// get. accounts.js sends them. The first steps match the Getting started checklist on the home
// page (src/model/gettingStarted.ts). `lang` is the buyer's language from the order.

import { esc } from './shared.js';
import { customerLanguage, letter, heading, para, small, rule, subheading, steps, summary, greeting, button } from './emailParts.js';

/**
 * The welcome for a first order. `link` is the one-time sign-in link ('' when Supabase wouldn't
 * make one; the button then opens sign-in with the email filled in).
 */
export function welcomeMessage({ name, company, email, locations, term, link, appUrl, lang }) {
  const L = customerLanguage(lang);
  const w = L.words, o = w.order, x = w.welcome;
  const fallback = `${appUrl}?email=${encodeURIComponent(email)}`;
  const body = `${heading(esc(x.heading))}
${greeting(w, name)}
${para(x.intro(`<strong>${esc(company)}</strong>`))}
${button(esc(link || fallback), esc(x.button))}
${small(link ? esc(w.signInLink.once) : w.signInLink.withEmail(esc(email)))}
${rule}
${subheading(esc(x.stepsHeading))}
${steps(x.steps(locations))}
${small(esc(x.checklist))}
${summary(o.heading, [
  [o.company, esc(company)],
  [o.locations, String(locations)],
  [o.contract, term === 6 || term === 12 ? esc(o.contractValue(term)) : ''],
  [o.monthlyFee, esc(o.monthlyStarts)],
])}`;
  return { subject: x.subject, ...letter(L, { preview: x.preview, body, closing: w.welcomeAboard }) };
}

/** The email for a later order that adds locations to an existing company. */
export function moreLocationsMessage({ name, company, locations, link, appUrl, lang }) {
  const L = customerLanguage(lang);
  const w = L.words, o = w.order, x = w.moreLocations, n = locations;
  const body = `${heading(esc(x.heading(n)))}
${greeting(w, name)}
${para(x.intro(`<strong>${esc(company)}</strong>`, n))}
${button(esc(link || appUrl), esc(x.button(n)))}
${small(esc(link ? w.signInLink.onceShort : w.signInLink.usual))}
${rule}
${subheading(esc(x.stepsHeading(n)))}
${steps(x.steps(n))}
${summary(o.heading, [
  [o.company, esc(company)],
  [o.newLocations, String(n)],
  [o.monthlyFee, esc(o.monthlyStarts)],
])}`;
  return { subject: x.subject(n), ...letter(L, { preview: x.preview(n), body }) };
}
