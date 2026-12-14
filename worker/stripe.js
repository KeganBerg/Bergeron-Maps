// Get Your Map Now payments through Stripe Checkout. Setup and steps: docs/STRIPE.md.
//
//   POST /api/checkout        {company, name, email, locations, term}: starts a Stripe Checkout page
//                             and answers {url} to send the buyer to. One subscription with the
//                             setup fee charged today and the monthly fee starting 30 days later,
//                             both times the number of locations.
//   POST /api/stripe-webhook  Stripe's signed events: emails the company inbox about new orders,
//                             unfinished checkouts, failed payments, cancellations, refunds and
//                             disputes.
//   GET  /api/checkout-test   a bare test form, only while the Stripe key is a test key.
//
// Stripe is called over plain HTTPS (fetch) rather than with the stripe package, like the
// Resend calls in index.js: the Worker stays dependency-free and every call is easy to fake in
// the tests. The secret values live only in Cloudflare (Worker → Settings → Variables and
// Secrets): STRIPE_SECRET_KEY (a restricted key), STRIPE_WEBHOOK_SECRET, STRIPE_SETUP_PRICE,
// STRIPE_MONTHLY_PRICE.

import { matchLanguage } from '../src/i18n/languages.ts';
import { INBOX, ORIGIN, EMAIL, reply, esc, shell, button, takeDailySend } from './shared.js';
import { STRIPE_VERSION, StripeError } from './stripe-api.js';
import { findReferrer, readReferralCode, settleReferral } from './referrals.js';
import { accountChange, applyAccountChange } from './accounts.js';
import { invoicePaid, isAdmin } from './invoices.js';
import { overVisitorLimit } from './limits.js';
import { abandonedReminder, sendAbandonedReminder } from './abandoned.js';
import { addTermToInvoice } from './term.js';
import { MAX_LOCATIONS, MONTHLY_STARTS_AFTER_DAYS, TERMS_VERSION, checkoutForm, findCustomerByEmail, readBusinessType, readLeadSource, BUSINESS_TYPES } from './orders.js';

const STRIPE_API = 'https://api.stripe.com/v1';
export { STRIPE_VERSION, MAX_LOCATIONS, MONTHLY_STARTS_AFTER_DAYS };
// Contract terms (Alex, 2026-11-24): 6 or 12 months at the same monthly price. Recorded on the
// order for the agreement; Stripe bills monthly either way.
export const TERMS = [6, 12];
// First-time orders this size get assisted setup: the team helps build the first maps.
export const ASSISTED_FROM_LOCATIONS = 5;
// How old a signed webhook may be before it's refused as a replay (Stripe's own default).
const SIGNATURE_TOLERANCE_SECONDS = 300;
/** What a buyer whose email already has an account is told (POST /api/checkout answers 409). */
export const ALREADY_A_CUSTOMER = 'This email already has a Bergeron Maps account. Sign in and open Billing to add locations, or call (802) 635-5329';

/** The Supabase sign-in token a request carries, or ''. */
const bearer = (request) => (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');

const isTestKey = (key) => /^(sk|rk)_test_/.test(key || '');
const isLiveKey = (key) => /^(sk|rk)_live_/.test(key || '');
/**
 * Stripe's own reason for a failed call, added to the error only while the key is a test key, so
 * setup mistakes (a missing key permission, a wrong price) are easy to spot. Live buyers only ever
 * see the plain message.
 */
const testDetail = (key, message) => (isTestKey(key) && message ? `: ${String(message).slice(0, 300)}` : '');

/** POST /api/checkout. Answers {success, url} or {success: false, error}. */
export async function checkout(request, env, send = fetch) {
  if (request.method !== 'POST') return reply(405, { success: false, error: 'POST only' });
  const origin = request.headers.get('origin') || '';
  if (!ORIGIN.test(origin)) return reply(403, { success: false, error: 'Not allowed' });
  // Trimmed because values pasted into the Cloudflare dashboard can carry a stray line break.
  const key = (env.STRIPE_SECRET_KEY || '').trim();
  const setupPrice = (env.STRIPE_SETUP_PRICE || '').trim(), monthlyPrice = (env.STRIPE_MONTHLY_PRICE || '').trim();
  const missing = [['STRIPE_SECRET_KEY', key], ['STRIPE_SETUP_PRICE', setupPrice], ['STRIPE_MONTHLY_PRICE', monthlyPrice]].filter(([, v]) => !v).map(([k]) => k);
  // Names only, never values, so the page can say which setting is empty.
  if (missing.length) return reply(503, { success: false, error: `Not set up: ${missing.join(', ')} is empty` });
  // A product ID (prod_) is the easy mistake to make in the dashboard; say so plainly.
  if (!setupPrice.startsWith('price_') || !monthlyPrice.startsWith('price_'))
    return reply(503, { success: false, error: 'Not set up: STRIPE_SETUP_PRICE and STRIPE_MONTHLY_PRICE must be price IDs (price_...), not product IDs' });
  // Live keys sell for real, so they only work once Kegan turns sales on (CHECKOUT_LIVE=true).
  if (isLiveKey(key) && env.CHECKOUT_LIVE !== 'true') return reply(503, { success: false, error: 'Not open yet' });
  if (await overVisitorLimit(env, request, 'checkout')) return reply(429, { success: false, error: 'Too many tries at once. Wait a minute and try again.' });

  const text = await request.text();
  if (text.length > 4000) return reply(413, { success: false, error: 'Too long' });
  let data;
  try { data = JSON.parse(text); } catch { return reply(400, { success: false, error: 'Bad request' }); }
  const order = readOrder(data);
  if (typeof order === 'string') return reply(400, { success: false, error: order });

  const back = `${origin}${order.returnPath}`;
  // A buyer whose email already has a Stripe customer (they bought before) pays as that customer, so the
  // order adds locations to their company instead of opening a second one (provision_paid_order,
  // migration 20261207000000). Only a Bergeron Maps admin may open that page (New sale, with the customer
  // beside them): anyone can type any email here, and a Checkout page for an existing customer shows that
  // customer's saved card, name and billing address. Everyone else is sent to the app's Billing page,
  // which checks the account lead's sign-in first (POST /api/add-locations).
  let existing = null;
  try { existing = await findCustomerByEmail(env, send, order.email); } catch (e) {
    if (!(e instanceof StripeError)) throw e;
    console.error('Customer lookup failed', e.status, e.message);
    return reply(502, { success: false, error: `Payment service failed${testDetail(key, e.message)}` });
  }
  if (existing && !(await isAdmin(env, send, bearer(request)))) return reply(409, { success: false, error: ALREADY_A_CUSTOMER });
  const form = checkoutForm({
    setupPrice, monthlyPrice, locations: order.locations, customer: existing, email: order.email,
    note: `${order.term}-month term, paid monthly, that renews automatically unless either side gives 30 days' notice before it ends. Today you pay the one-time setup fee, which is non-refundable. The monthly fee starts ${MONTHLY_STARTS_AFTER_DAYS} days from today.`,
    successUrl: `${back}?checkout=done&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${back}?checkout=canceled`,
    facts: {
      company: order.company, contact_name: order.name, locations: String(order.locations),
      term_months: String(order.term), assisted_setup: !existing && order.locations >= ASSISTED_FROM_LOCATIONS ? 'yes' : 'no',
      source: 'get-your-map-now', order_kind: existing ? 'more_locations' : 'new',
      business_type: order.businessType, lead_source: order.leadSource, lang: order.lang,
      // The buyer ticked "I agree" on the purchase page (readOrder refuses an order without it).
      terms_version: TERMS_VERSION, terms_accepted: 'checkbox on the purchase page',
    },
  });
  // A referral code typed by the buyer: the customer who owns it gets one month free once this
  // order is paid (settleReferral in the webhook).
  if (data.referralCode != null && String(data.referralCode).trim()) {
    const code = readReferralCode(data.referralCode);
    let referrer = null;
    try { referrer = code && (await findReferrer(env, send, code)); } catch (e) {
      if (!(e instanceof StripeError)) throw e;
      console.error('Referral lookup failed', e.status, e.message);
      return reply(502, { success: false, error: `Payment service failed${testDetail(key, e.message)}` });
    }
    if (!referrer || referrer.email === order.email || referrer.id === existing) return reply(400, { success: false, error: "That referral code wasn't found" });
    form.set('metadata[referred_by]', referrer.id);
    form.set('metadata[referral_code]', code);
  }
  // The "I agree to the terms" box. Stripe needs a terms page link in its settings first.
  if (env.STRIPE_TERMS === 'required') form.set('consent_collection[terms_of_service]', 'required');

  const res = await send(`${STRIPE_API}/checkout/sessions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'stripe-version': STRIPE_VERSION, 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const session = await res.json().catch(() => null);
  if (!res.ok || !session?.url) {
    console.error('Stripe Checkout failed', res.status, session?.error?.message);
    return reply(502, { success: false, error: `Payment service failed${testDetail(key, session?.error?.message)}` });
  }
  return reply(200, { success: true, url: session.url });
}

/** Checks the buyer's details. Answers the cleaned order, or an error message to show. */
export function readOrder(data) {
  if (!data || typeof data !== 'object') return 'Bad request';
  const field = (k, max = 200) => String(data[k] ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
  const company = field('company'), name = field('name'), email = field('email').toLowerCase();
  const locations = Number(data.locations);
  if (!company || !name) return 'Company and name are needed';
  if (!EMAIL.test(email)) return 'A valid email is needed';
  if (!Number.isInteger(locations) || locations < 1) return 'Choose how many locations';
  // The attorney's rule: an affirmative "I agree" before payment (site/get-your-map/page.js).
  if (data.agreedToTerms !== true) return 'Agree to the Customer Agreement first';
  if (locations > MAX_LOCATIONS) return `For more than ${MAX_LOCATIONS} locations, contact us`;
  const term = data.term == null || data.term === '' ? 12 : Number(data.term);
  if (!TERMS.includes(term)) return 'Choose a 6 or 12 month term';
  // Only a page on this same site, so the redirect can't be pointed somewhere else.
  const path = String(data.returnPath || '/get-your-map/');
  const returnPath = /^\/[a-z0-9/_-]*$/i.test(path) && !path.startsWith('//') ? path : '/get-your-map/';
  // The language of the site pages the buyer read, for the emails about this order (one of the app's, or English).
  const lang = matchLanguage(typeof data.lang === 'string' ? data.lang : '') || 'en';
  return { company, name, email, locations, term, returnPath, lang, businessType: readBusinessType(data.businessType), leadSource: readLeadSource(data.source) };
}

/** POST /api/stripe-webhook. Answers 200 once handled, so Stripe stops retrying. */
export async function stripeWebhook(request, env, send = fetch, now = Date.now()) {
  if (request.method !== 'POST') return reply(405, { received: false });
  if (!env.STRIPE_WEBHOOK_SECRET) return reply(503, { received: false });
  const raw = await request.text();
  const signed = await verifySignature(raw, request.headers.get('stripe-signature') || '', env.STRIPE_WEBHOOK_SECRET.trim(), now);
  if (!signed) return reply(400, { received: false });
  let event;
  try { event = JSON.parse(raw); } catch { return reply(400, { received: false }); }

  // A monthly invoice still in draft: write the term on it ("Month 4 of 12"), worker/term.js.
  if (event.type === 'invoice.created') {
    await addTermToInvoice(env, send, event.data?.object);
    return reply(200, { received: true });
  }
  const note = describeEvent(event);
  const change = accountChange(event);
  if (!note && !change) return reply(200, { received: true });
  // Opening or pausing the account. A failed database call answers 500 before any email, so
  // Stripe retries; opening and pausing are both safe to repeat.
  let account = '';
  try {
    account = await applyAccountChange(env, send, change);
  } catch (e) {
    console.error('Account step failed', e.message);
    return reply(500, { received: false });
  }
  if (!note) return reply(200, { received: true });
  // Anyone can open a Checkout page for any email, and each one Stripe closes unpaid sends two emails
  // (the lead to the inbox, the reminder to that email). A daily ceiling keeps a script from spending the
  // Resend allowance that sign-in emails share.
  if (event.type === 'checkout.session.expired' && !(await takeDailySend(env, send, 'checkout-expired')))
    return reply(200, { received: true, emailed: false });
  if (account) note.rows.push(['Bergeron Maps account', account]);
  if (note.paidOrder) {
    // A failed Stripe call answers 500 before any email goes out, so Stripe retries the whole
    // event; the referral credit's idempotency key keeps a retry from crediting twice.
    try {
      const { code, reward } = await settleReferral(env, send, event.data.object);
      if (code) note.rows.push(['Their referral code', code]);
      if (reward) note.rows.push(['Referral reward', `${money(reward)} credit to the customer who referred them`]);
    } catch (e) {
      if (!(e instanceof StripeError)) throw e;
      console.error('Referral step failed', e.status, e.message);
      return reply(500, { received: false });
    }
  }
  if (!env.RESEND_API_KEY) return reply(200, { received: true, emailed: false });
  const res = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: 'Bergeron Maps orders <noreply@bergeronmaps.com>',
      to: [INBOX],
      subject: `${event.livemode ? '' : 'Test: '}${note.title}`.replace(/[\r\n]+/g, ' '),
      html: orderEmail(note),
      text: [note.title, ...note.rows.map(([k, v]) => `${k}: ${v}`), note.link].join('\n'),
    }),
  });
  // A failed email answers 500 so Stripe sends the event again later.
  if (!res.ok) return reply(500, { received: false });
  // The buyer's one reminder goes only after the inbox has the lead, so a retried event can't
  // send it twice (abandoned.js).
  const reminder = event.type === 'checkout.session.expired' ? abandonedReminder(event.data.object) : null;
  if (reminder) await sendAbandonedReminder(env, send, reminder);
  return reply(200, { received: true, emailed: true });
}

/**
 * Stripe-Signature is "t=<seconds>,v1=<hex>[,v1=<hex>]": an HMAC-SHA256 of "<t>.<raw body>"
 * with the endpoint's signing secret. Checked in constant time, and refused when older than
 * five minutes so a captured request can't be replayed.
 */
export async function verifySignature(raw, header, secret, now = Date.now()) {
  const parts = header.split(',').map((p) => p.split('='));
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!Number.isFinite(t) || !sigs.length) return false;
  if (Math.abs(now / 1000 - t) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const expected = await hmacHex(secret, `${t}.${raw}`);
  return sigs.some((s) => sameText(s, expected));
}

export async function hmacHex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function sameText(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const money = (cents, currency = 'usd') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase() }).format((cents || 0) / 100);

/**
 * What an event means for the business, as {title, rows, link, button}, or null for events the
 * Worker doesn't act on. Only the events listed in docs/STRIPE.md are sent to this endpoint.
 */
export function describeEvent(event) {
  const o = event?.data?.object || {};
  const dash = `https://dashboard.stripe.com/${event?.livemode ? '' : 'test/'}`;
  const who = (c = {}) => [c.name, c.email].filter(Boolean).join(', ');
  const order = (title, paidOrder = false) => {
    const m = o.metadata || {};
    return {
      title: `${title}: ${m.company || o.customer_details?.name || 'new customer'}`,
      rows: [
        ['Company', m.company],
        ['Contact', who(o.customer_details) || m.contact_name],
        ['Phone', o.customer_details?.phone],
        ['Locations', m.locations],
        ['Term', m.term_months && `${m.term_months} months`],
        ['Assisted setup', m.assisted_setup === 'yes' && 'Yes, help build their first maps'],
        ['Paid today', o.amount_total != null && money(o.amount_total, o.currency)],
        ['Referred with code', m.referral_code],
        ['Business type', BUSINESS_TYPES[m.business_type]],
        ['Lead source', m.lead_source],
        ['Order', m.order_kind === 'more_locations' && 'More locations for an existing account'],
      ],
      // Paid orders also settle the referral (stripeWebhook).
      paidOrder,
      link: o.customer ? `${dash}customers/${o.customer}` : `${dash}payments`,
      button: 'Open the customer in Stripe',
    };
  };
  switch (event?.type) {
    case 'checkout.session.completed':
      // Bank payments (ACH) finish days later: async_payment_succeeded says when the money is in.
      return o.payment_status === 'unpaid' ? order('Order placed, bank payment pending') : order('New order paid', true);
    case 'checkout.session.async_payment_succeeded':
      return order('Bank payment cleared, order paid', true);
    case 'checkout.session.async_payment_failed': {
      const note = order('Bank payment failed');
      if (o.metadata?.order_kind === 'more_locations')
        note.rows.push(['Account', 'Not paused: these were extra locations. Lower the site limit in All accounts by hand.']);
      return note;
    }
    case 'checkout.session.expired': {
      // Someone started paying and left (Stripe closes an unpaid Checkout page after 24 hours).
      // A lead worth a call; the buyer gets one reminder too (abandoned.js).
      const note = order('Checkout not finished');
      note.rows = note.rows.map(([k, v]) => [k === 'Paid today' ? 'Not paid' : k, v]);
      note.rows.push(['Email', o.customer_details?.email || o.customer_email]);
      return note;
    }
    case 'invoice.paid': {
      // Only the first invoice an admin sent from All accounts is news; monthly ones aren't.
      const paid = invoicePaid(o);
      if (!paid) return null;
      const m = paid.metadata;
      return {
        title: `Invoice paid: ${m.company || o.customer_name || 'a customer'}`,
        rows: [
          ['Company', m.company], ['Contact', who({ name: m.contact_name, email: m.contact_email || o.customer_email })],
          ['Locations', m.locations], ['Term', m.term_months && `${m.term_months} months`],
          ['Assisted setup', m.assisted_setup === 'yes' && 'Yes, help build their first maps'],
          ['Paid', money(o.amount_paid, o.currency)], ['Invoice', o.number],
          ['Business type', BUSINESS_TYPES[m.business_type]],
          ['Order', m.order_kind === 'more_locations' && 'More locations for an existing account'],
        ],
        link: `${dash}invoices/${o.id}`,
        button: 'Open the invoice in Stripe',
      };
    }
    case 'invoice.payment_failed':
      return {
        title: `Payment failed: ${o.customer_name || o.customer_email || 'a customer'}`,
        rows: [['Customer', who({ name: o.customer_name, email: o.customer_email })], ['Amount due', money(o.amount_due, o.currency)], ['Attempt', o.attempt_count && String(o.attempt_count)]],
        link: `${dash}invoices/${o.id}`,
        button: 'Open the invoice in Stripe',
      };
    case 'customer.subscription.updated': {
      // The 10-day grace period: Stripe retries a failed monthly payment (past_due), and when the
      // last retry fails the subscription becomes unpaid. Only a change of status is news.
      const was = event.data?.previous_attributes?.status;
      if (!was || was === o.status) return null;
      const titles = {
        past_due: 'Monthly payment overdue, 10-day grace period started',
        unpaid: 'Grace period over, payment still missing',
        active: was === 'trialing' ? null : 'Payment received, subscription active again',
      };
      const title = titles[o.status];
      if (!title) return null;
      return {
        title: `${title}: ${o.metadata?.company || 'a customer'}`,
        rows: [['Company', o.metadata?.company], ['Locations', o.metadata?.locations], ['Status', `${was} to ${o.status}`]],
        link: `${dash}subscriptions/${o.id}`,
        button: 'Open the subscription in Stripe',
      };
    }
    case 'customer.subscription.deleted':
      return {
        title: `Subscription canceled: ${o.metadata?.company || 'a customer'}`,
        rows: [
          ['Company', o.metadata?.company], ['Locations', o.metadata?.locations], ['Reason', o.cancellation_details?.reason],
          ['Account', o.metadata?.order_kind === 'more_locations' && 'Not paused: these were extra locations. Lower the site limit in All accounts by hand.'],
        ],
        link: `${dash}subscriptions/${o.id}`,
        button: 'Open the subscription in Stripe',
      };
    case 'charge.refunded':
      return {
        title: `Refund issued: ${money(o.amount_refunded, o.currency)}`,
        rows: [['Customer', who(o.billing_details)], ['Refunded', money(o.amount_refunded, o.currency)], ['Of', money(o.amount, o.currency)]],
        link: `${dash}payments/${o.payment_intent || o.id}`,
        button: 'Open the payment in Stripe',
      };
    case 'charge.dispute.created':
      return {
        title: `Card dispute opened: ${money(o.amount, o.currency)}`,
        rows: [['Amount', money(o.amount, o.currency)], ['Reason', o.reason], ['Respond by', o.evidence_details?.due_by && new Date(o.evidence_details.due_by * 1000).toDateString()]],
        link: `${dash}disputes/${o.id}`,
        button: 'Respond in Stripe',
      };
    case 'radar.early_fraud_warning.created':
      return {
        title: 'Fraud warning on a payment',
        rows: [['Type', o.fraud_type], ['Charge', o.charge]],
        link: `${dash}payments/${o.payment_intent || o.charge}`,
        button: 'Open the payment in Stripe',
      };
    default:
      return null;
  }
}

function orderEmail({ title, rows, link, button: label }) {
  const row = ([k, v]) =>
    `<tr><td style="padding:10px 16px 10px 0;border-top:1px solid #e6e6e1;font-size:14px;color:#666666;vertical-align:top;white-space:nowrap;width:110px;">${esc(k)}</td>` +
    `<td style="padding:10px 0;border-top:1px solid #e6e6e1;font-size:15px;color:#0b0b0b;">${esc(v)}</td></tr>`;
  return shell(`<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;">${esc(title)}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;border-bottom:1px solid #e6e6e1;">${rows.filter(([, v]) => v).map(row).join('')}</table>
${button(esc(link), esc(label))}
<p style="margin:16px 0 24px;font-size:13px;line-height:1.5;color:#777777;">Sent by the bergeronmaps.com payment system.</p>`,
  'Bergeron Maps orders');
}

/**
 * GET /api/checkout-test. A plain form to try Checkout end to end with Stripe's test cards. It
 * exists only while the key is a test key, and it isn't linked from the site, so nothing public
 * offers online purchase before it's real (docs/SITE_CLAIMS.md).
 */
export function checkoutTestPage(request, env) {
  if (request.method !== 'GET' || !isTestKey((env.STRIPE_SECRET_KEY || '').trim())) return new Response('Not found', { status: 404 });
  const state = new URL(request.url).searchParams.get('checkout');
  const notice = state === 'done'
    ? '<p class="note">Checkout finished. The order email goes to the company inbox within a minute.</p>'
    : state === 'canceled' ? '<p class="note">Checkout was canceled. Nothing was charged.</p>' : '';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Checkout test</title>
<style>
body{margin:0;background:#f2f2ef;color:#0b0b0b;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
main{max-width:440px;margin:40px auto;padding:24px;background:#fff;border:1px solid #dcdcd6}
h1{font-size:22px;font-weight:700;margin:0 0 4px}p{margin:0 0 16px;color:#444}
label{display:block;font-weight:600;margin:12px 0 4px}input{width:100%;box-sizing:border-box;padding:10px;font:inherit;border:1px solid #b8b8b0;border-radius:4px}
button{margin-top:20px;padding:12px 20px;font:inherit;font-weight:600;color:#fff;background:#0b0b0b;border:0;border-radius:4px;cursor:pointer}
.agree{display:flex;gap:8px;align-items:center;font-weight:400;margin-top:16px}.agree input{width:auto}
.note{padding:12px;background:#f7f7f4;border-left:3px solid #0b0b0b}#error{color:#a00000}
</style></head><body><main>
<h1>Checkout test</h1>
<p>Test mode only. Pay with card 4242 4242 4242 4242, any future date and any CVC.</p>
${notice}
<form id="f">
<label for="company">Company</label><input id="company" required maxlength="200" value="Company">
<label for="name">Your name</label><input id="name" required maxlength="200">
<label for="email">Email</label><input id="email" type="email" required>
<label for="locations">Locations</label><input id="locations" type="number" min="1" max="${MAX_LOCATIONS}" value="1" required>
<label class="agree"><input id="agree" type="checkbox" required> I agree to the <a href="/customer-agreement/" target="_blank" rel="noopener">Customer Agreement</a></label>
<button type="submit">Continue to payment</button>
<p id="error" role="alert"></p>
</form></main>
<script>
document.getElementById('f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = (id) => document.getElementById(id).value;
  const err = document.getElementById('error');
  err.textContent = '';
  const res = await fetch('/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ company: v('company'), name: v('name'), email: v('email'), locations: Number(v('locations')),
      agreedToTerms: document.getElementById('agree').checked }) });
  const out = await res.json().catch(() => ({}));
  if (out.url) location.href = out.url; else err.textContent = out.error || 'Something went wrong.';
});
</script></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
