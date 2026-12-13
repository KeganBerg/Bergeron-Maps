// Invoices sent by a Bergeron Maps admin from All accounts (New sale, "Email an invoice"), for a
// customer who would rather pay by invoice than on Stripe's Checkout page (a phone sale, a
// manager who needs approval, a bank transfer).
//
//   POST /api/send-invoice {company, name, email, locations, term, dueDays, businessType}
//
// It sells exactly what Checkout sells: the setup fee per location now, then the monthly fee per
// location. Stripe makes one subscription for the monthly fee, starting with a 30-day trial, and
// puts the setup fees on its first invoice, which Stripe emails to the customer with a Pay
// button. Nothing opens until that invoice is paid. Then the webhook (invoice.paid, see
// invoicePaid below and accountChange in accounts.js) opens or adds to the account like a paid
// Checkout, moves the first monthly charge to 30 days after the payment, and switches the
// subscription to charging the saved card or bank account automatically, so from then on it is
// the normal monthly subscription. An invoice nobody pays cancels its subscription (a Stripe
// Dashboard setting) and nothing ever opens.

import { ORIGIN, EMAIL, reply } from './shared.js';
import { overVisitorLimit } from './limits.js';
import { stripeCall, StripeError } from './stripe-api.js';
import { MONTHLY_STARTS_AFTER_DAYS, TERMS_VERSION, findCustomerByEmail, readBusinessType } from './orders.js';

export const INVOICE_SOURCE = 'admin-invoice';
// Invoices may be bigger than self-serve orders: the admin has spoken with the customer.
export const MAX_INVOICE_LOCATIONS = 200;
export const DUE_DAYS = [7, 14, 30];
const ASSISTED_FROM_LOCATIONS = 5;
// Stripe Dashboard setting (docs/STRIPE.md): cancel the subscription when an invoice is still unpaid
// this many days after its due date.
export const UNPAID_CANCEL_DAYS = 30;

/** Checks the admin's form. Answers the cleaned invoice, or an error message to show. */
export function readInvoice(data) {
  if (!data || typeof data !== 'object') return 'Bad request';
  const field = (k, max = 200) => String(data[k] ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
  const company = field('company', 120), name = field('name'), email = field('email').toLowerCase();
  const locations = Number(data.locations), term = Number(data.term), dueDays = Number(data.dueDays ?? 14);
  if (!company || !name) return 'Company and contact name are needed';
  if (!EMAIL.test(email)) return 'A valid email is needed';
  if (!Number.isInteger(locations) || locations < 1 || locations > MAX_INVOICE_LOCATIONS)
    return `Locations must be from 1 to ${MAX_INVOICE_LOCATIONS}`;
  if (term !== 6 && term !== 12) return 'Choose a 6 or 12 month term';
  if (!DUE_DAYS.includes(dueDays)) return `Due in ${DUE_DAYS.join(', ')} days`;
  const requestId = String(data.requestId || '').replace(/[^\w-]/g, '').slice(0, 64);
  return { company, name, email, locations, term, dueDays, businessType: readBusinessType(data.businessType), requestId };
}

/** True when the signed-in person behind `token` is a Bergeron Maps admin (is_platform_admin). */
export async function isAdmin(env, send, token) {
  if (!token || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return false;
  const res = await send(`${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/is_platform_admin`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: '{}',
  });
  return res.ok && (await res.json().catch(() => false)) === true;
}

/** The subscription that carries the invoice: monthly fee from day 30, setup fees on the first invoice. */
export function invoiceSubscriptionForm({ customer, setupPrice, monthlyPrice, order, existing }) {
  const form = new URLSearchParams({
    customer,
    'items[0][price]': monthlyPrice,
    'items[0][quantity]': String(order.locations),
    'add_invoice_items[0][price]': setupPrice,
    'add_invoice_items[0][quantity]': String(order.locations),
    // A placeholder start, moved to 30 days after the payment once it's paid (startMonthly). It sits
    // past the due date plus the 30 days Stripe waits before canceling an unpaid invoice's
    // subscription (docs/STRIPE.md), so an invoice nobody pays never turns into a monthly charge.
    trial_period_days: String(order.dueDays + UNPAID_CANCEL_DAYS + MONTHLY_STARTS_AFTER_DAYS),
    collection_method: 'send_invoice',
    days_until_due: String(order.dueDays),
    // Whatever the customer pays the invoice with is kept for the monthly charges.
    'payment_settings[save_default_payment_method]': 'on_subscription',
    'expand[]': 'latest_invoice',
    // Shown on the invoice: paying it is how the customer accepts the terms (click-to-accept, per the attorney).
    description: `Bergeron Maps, ${order.locations} location${order.locations === 1 ? '' : 's'}, ${order.term}-month term paid monthly that renews automatically unless either side gives 30 days' notice. The setup fee is non-refundable. By paying this invoice you agree, for your company, to the Customer Agreement at bergeronmaps.com/customer-agreement/.`,
  });
  const facts = {
    company: order.company, contact_name: order.name, locations: String(order.locations),
    term_months: String(order.term), assisted_setup: !existing && order.locations >= ASSISTED_FROM_LOCATIONS ? 'yes' : 'no',
    source: INVOICE_SOURCE, order_kind: existing ? 'more_locations' : 'new', business_type: order.businessType,
    contact_email: order.email, terms_version: TERMS_VERSION, terms_accepted: 'by paying the invoice',
  };
  for (const [k, v] of Object.entries(facts)) if (v) form.set(`metadata[${k}]`, v);
  return form;
}

/** POST /api/send-invoice. Answers {success, invoiceUrl, number, amountDue} or {success: false, error}. */
export async function sendInvoice(request, env, send = fetch) {
  if (request.method !== 'POST') return reply(405, { success: false, error: 'POST only' });
  if (!ORIGIN.test(request.headers.get('origin') || '')) return reply(403, { success: false, error: 'Not allowed' });
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return reply(401, { success: false, error: 'Sign in first' });
  if (await overVisitorLimit(env, request, 'send-invoice')) return reply(429, { success: false, error: 'Too many tries at once. Wait a minute.' });
  const setupPrice = (env.STRIPE_SETUP_PRICE || '').trim(), monthlyPrice = (env.STRIPE_MONTHLY_PRICE || '').trim();
  if (!(env.STRIPE_SECRET_KEY || '').trim() || !setupPrice || !monthlyPrice || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY)
    return reply(503, { success: false, error: 'Stripe is not set up yet' });
  // Like Checkout, a live key only sells once Kegan turns sales on (CHECKOUT_LIVE=true).
  if (/^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY.trim()) && env.CHECKOUT_LIVE !== 'true')
    return reply(503, { success: false, error: 'Live payments are not turned on yet' });
  let data;
  try { data = JSON.parse((await request.text()).slice(0, 4000)); } catch { return reply(400, { success: false, error: 'Bad request' }); }
  const order = readInvoice(data);
  if (typeof order === 'string') return reply(400, { success: false, error: order });
  if (!(await isAdmin(env, send, token))) return reply(403, { success: false, error: 'Only Bergeron Maps admins can send invoices' });

  // The same button pressed twice (a slow connection) must not send two invoices.
  const key = (step) => (order.requestId ? `invoice-${order.requestId}-${step}` : undefined);
  let subscription = null;
  try {
    const existing = await findCustomerByEmail(env, send, order.email);
    const customer = existing || (await stripeCall(env, send, 'POST', '/customers', {
      name: order.company, email: order.email, 'metadata[contact_name]': order.name,
    }, key('customer'))).id;
    subscription = await stripeCall(env, send, 'POST', '/subscriptions',
      invoiceSubscriptionForm({ customer, setupPrice, monthlyPrice, order, existing }), key('subscription'));
    const draft = subscription.latest_invoice;
    const id = typeof draft === 'string' ? draft : draft?.id;
    if (!id) throw new StripeError(500, 'Stripe made no invoice');
    // Stripe would finalize and email it on its own within about an hour; do it now.
    const status = typeof draft === 'object' ? draft.status : 'draft';
    if (status === 'draft') await stripeCall(env, send, 'POST', `/invoices/${id}/finalize`, { auto_advance: 'true' }, key('finalize'));
    const sent = await stripeCall(env, send, 'POST', `/invoices/${id}/send`, undefined, key('send'));
    return reply(200, { success: true, invoiceUrl: sent.hosted_invoice_url || '', number: sent.number || '', amountDue: sent.amount_due ?? null });
  } catch (e) {
    if (!(e instanceof StripeError)) throw e;
    console.error('Send invoice failed', e.status, e.message);
    // Don't leave a half-made subscription that would start billing in 30 days.
    if (subscription?.id) await stripeCall(env, send, 'DELETE', `/subscriptions/${subscription.id}`).catch(() => {});
    const detail = /^(sk|rk)_test_/.test((env.STRIPE_SECRET_KEY || '').trim()) ? `: ${String(e.message).slice(0, 300)}` : '';
    return reply(502, { success: false, error: `Stripe could not send the invoice${detail}` });
  }
}

/**
 * The parts of an invoice.paid event that matter here, or null when it isn't the first invoice of
 * a subscription sent from All accounts (monthly invoices and Checkout orders are handled elsewhere).
 * Newer Stripe API versions keep the subscription under parent.subscription_details.
 */
export function invoicePaid(invoice) {
  const details = invoice?.parent?.subscription_details || invoice?.subscription_details || {};
  const metadata = details.metadata || {};
  if (metadata.source !== INVOICE_SOURCE || invoice?.billing_reason !== 'subscription_create') return null;
  const subscription = details.subscription || invoice.subscription || '';
  const paidAt = invoice.status_transitions?.paid_at || Math.floor(Date.now() / 1000);
  return { metadata, subscription: typeof subscription === 'string' ? subscription : subscription.id, paidAt };
}

/**
 * Once the first invoice is paid: the first monthly charge moves to 30 days after the payment
 * (Kegan's rule), and later charges come off the saved card or bank account. If the customer paid
 * some way Stripe can't charge again (a check marked paid by hand), the subscription keeps emailing
 * an invoice each month. Answers one line for the order email.
 */
export async function startMonthly(env, send, { subscription, paidAt }) {
  const firstCharge = paidAt + MONTHLY_STARTS_AFTER_DAYS * 86400;
  try {
    await stripeCall(env, send, 'POST', `/subscriptions/${subscription}`, { trial_end: String(firstCharge), proration_behavior: 'none' });
  } catch (e) {
    if (!(e instanceof StripeError)) throw e;
    return `Could not move the first monthly charge (${e.message}). Check the subscription in Stripe`;
  }
  const date = new Date(firstCharge * 1000).toDateString();
  try {
    await stripeCall(env, send, 'POST', `/subscriptions/${subscription}`, { collection_method: 'charge_automatically' });
    return `First monthly charge ${date}, then automatic`;
  } catch (e) {
    if (!(e instanceof StripeError)) throw e;
    return `First monthly charge ${date}. No saved card or bank account, so Stripe will email them an invoice each month`;
  }
}
