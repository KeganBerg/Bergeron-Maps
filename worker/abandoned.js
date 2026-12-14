// One reminder to a buyer who started paying on the purchase page and left without finishing.
// Stripe closes an unpaid Checkout page after 24 hours and sends checkout.session.expired; the
// company inbox gets the lead (describeEvent in stripe.js) and the buyer gets this email, once.
// Stripe sends each event until it is answered, so a failed reminder is not retried: one missed
// reminder is better than two.

import { esc, sendEmail } from './shared.js';
import { customerLanguage, letter, heading, para, small, greeting, button } from './emailParts.js';
import { readBusinessType } from './orders.js';

const SITE = 'https://bergeronmaps.com';
// A marketing email must carry the sender's postal address (US CAN-SPAM).
const POSTAL_ADDRESS = 'Bergeron Maps LLC, 1125 21st Street, Apt 1, West Palm Beach, FL 33407';

/**
 * The reminder to send for an expired Checkout page, as {to, link}, or null when none should go:
 * only first orders from the purchase page (not the app's Billing page, and not a customer who
 * already has an account), and only when the buyer left an email.
 */
export function abandonedReminder(session) {
  const m = session?.metadata || {};
  if (session?.status !== 'expired' || session.payment_status === 'paid') return null;
  if (m.source !== 'get-your-map-now' || (m.order_kind && m.order_kind !== 'new') || session.customer) return null;
  const to = session.customer_details?.email || session.customer_email || '';
  if (!to) return null;
  const q = new URLSearchParams();
  const n = Number(m.locations);
  if (Number.isInteger(n) && n >= 1) q.set('n', String(n));
  if (m.term_months === '6' || m.term_months === '12') q.set('term', m.term_months);
  const kind = readBusinessType(m.business_type);
  if (kind) q.set('site', kind);
  const query = q.toString();
  return { to, company: m.company || '', name: m.contact_name || '', lang: m.lang || '', link: `${SITE}/get-your-map/${query ? `?${query}` : ''}` };
}

/** The reminder email, in the language the order was started in. */
export function abandonedMessage(reminder) {
  const L = customerLanguage(reminder.lang);
  const w = L.words, x = w.unfinished;
  const body = `${heading(esc(x.heading))}
${greeting(w, reminder.name)}
${para(x.started(reminder.company ? `<strong>${esc(reminder.company)}</strong>` : ''))}
${para(esc(x.ifStill))}
${button(esc(reminder.link), esc(x.button))}
${small(`${esc(x.onlyOnce)} ${POSTAL_ADDRESS}.`)}`;
  return { subject: x.subject, ...letter(L, { preview: x.preview, body }) };
}

/** Sends the reminder. Answers true when it was sent. */
export async function sendAbandonedReminder(env, send, reminder) {
  return sendEmail(env, send, { to: [reminder.to], ...abandonedMessage(reminder) });
}
