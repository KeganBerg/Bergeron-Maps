// One reminder to a buyer who started paying on the purchase page and left without finishing.
// Stripe closes an unpaid Checkout page after 24 hours and sends checkout.session.expired; the
// company inbox gets the lead (describeEvent in stripe.js) and the buyer gets this email, once.
// Stripe sends each event until it is answered, so a failed reminder is not retried: one missed
// reminder is better than two.

import { esc, shell, button, para, sendEmail } from './shared.js';
import { readBusinessType } from './orders.js';

const SITE = 'https://bergeronmaps.com';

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
  return { to, company: m.company || '', link: `${SITE}/get-your-map/${query ? `?${query}` : ''}` };
}

/** Sends the reminder. Answers true when it was sent. */
export async function sendAbandonedReminder(env, send, reminder) {
  const html = shell(`<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;">Your Bergeron Maps order isn’t finished</h1>
${para(`You started an order${reminder.company ? ` for ${esc(reminder.company)}` : ''} on bergeronmaps.com but didn’t finish paying, so nothing was charged.`)}
${para('If you still want your map, the button below opens the order with your choices filled in. If you have questions first, reply to this email or call (802) 578-3856.')}
${button(esc(reminder.link), 'Finish your order')}
<p style="margin:16px 0 24px;font-size:14px;line-height:1.5;color:#555555;">This is the only reminder we’ll send about this order. Bergeron Maps LLC, 1125 21st Street, Apt 1, West Palm Beach, FL 33407.</p>`);
  return sendEmail(env, send, {
    to: [reminder.to],
    subject: 'Your Bergeron Maps order isn’t finished',
    html,
    text: `You started a Bergeron Maps order but didn't finish paying, so nothing was charged. Finish it here: ${reminder.link}\nThis is the only reminder we'll send about this order.`,
  });
}
