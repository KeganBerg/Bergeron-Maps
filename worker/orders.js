// What goes on a Stripe Checkout page for an order, shared by the purchase page (POST /api/checkout
// in stripe.js) and the app's Billing page, where the account lead buys more locations
// (POST /api/add-locations in billing.js). Both sell the same thing: the setup fee per location
// today and the monthly fee per location starting 30 days later.

import { stripeCall } from './stripe-api.js';

// Kegan's rule: the monthly fee starts 30 days after the setup payment.
export const MONTHLY_STARTS_AFTER_DAYS = 30;
// The Customer Agreement (the MSA, site/src/legal/customer-agreement.html) the buyer ticks "I agree" to,
// by version. Saved on the Stripe order so we can show which version each customer accepted; change it
// whenever that page changes.
export const TERMS_VERSION = 'msa-2026-12-08-draft';
// Bigger orders go through a conversation first (the assisted path in the sales plan).
export const MAX_LOCATIONS = 20;
// Tags these Checkout pages in the Stripe Dashboard so this flow can be told apart from others.
const INTEGRATION_ID = 'get-your-map-now-qmwvhtrk';

/** The business types on the purchase page (site/get-your-map/page.js KINDS), by their key. */
export const BUSINESS_TYPES = { valet: 'Valet', dealership: 'Dealership', school: 'School', warehouse: 'Warehouse', office: 'Other' };

/** The business type key the buyer picked, or '' when it isn't one of ours. */
export function readBusinessType(value) {
  const key = String(value ?? '').trim().toLowerCase();
  return Object.hasOwn(BUSINESS_TYPES, key) ? key : '';
}

/**
 * Where the buyer came from, as one short line for the order email and the company record:
 * campaign tags from an ad link (utm_source, utm_medium, utm_campaign), the site that sent them,
 * and the first page they opened on bergeronmaps.com. The site keeps these for the visit only
 * (sessionStorage 'bm-source', written by site/nav.js and site/get-your-map/page.js). Answers '' when nothing is known. Stripe metadata values may be 500 characters.
 */
export function readLeadSource(value) {
  if (!value || typeof value !== 'object') return '';
  const clean = (k, max = 80) => String(value[k] ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[^\w .,:/@+-]/g, '').trim().slice(0, max);
  const tags = ['source', 'medium', 'campaign'].map((k) => clean(k)).filter(Boolean);
  const parts = [];
  if (tags.length) parts.push(`campaign: ${tags.join(', ')}`);
  const ref = clean('referrer');
  if (ref) parts.push(`came from ${ref}`);
  else if (!tags.length && value.direct) parts.push('direct visit');
  const landing = clean('landing', 120);
  if (landing) parts.push(`first page ${landing}`);
  return parts.join('; ').slice(0, 300);
}

/** The Stripe customer that already uses this email, if any (a repeat buyer). */
export async function findCustomerByEmail(env, send, email) {
  const found = await stripeCall(env, send, 'GET', `/customers?email=${encodeURIComponent(email)}&limit=1`);
  return found?.data?.[0]?.id || null;
}

/**
 * The Checkout form for `locations` locations. `customer` (an existing Stripe customer) or `email`
 * (a new one) says who pays; `facts` are copied onto the Checkout page and the subscription, so
 * either can be traced back; `note` is the line shown above the Pay button.
 */
export function checkoutForm({ setupPrice, monthlyPrice, locations, customer, email, facts, note, successUrl, cancelUrl }) {
  const form = new URLSearchParams({
    mode: 'subscription',
    'line_items[0][price]': setupPrice,
    'line_items[0][quantity]': String(locations),
    'line_items[1][price]': monthlyPrice,
    'line_items[1][quantity]': String(locations),
    // The monthly price waits 30 days; the one-time setup price is charged today.
    'subscription_data[trial_period_days]': String(MONTHLY_STARTS_AFTER_DAYS),
    billing_address_collection: 'required',
    'phone_number_collection[enabled]': 'true',
    'tax_id_collection[enabled]': 'true',
    'custom_text[submit][message]': note,
    success_url: successUrl,
    cancel_url: cancelUrl,
    integration_identifier: INTEGRATION_ID,
    // Managed Payments (Stripe as reseller, for an extra fee) is on by default for new Stripe
    // accounts and refuses custom_text. Bergeron Maps sells directly, so it stays off.
    'managed_payments[enabled]': 'false',
  });
  if (customer) {
    form.set('customer', customer);
    // Stripe needs these to collect a tax ID and billing address for a customer it already has.
    form.set('customer_update[name]', 'auto');
    form.set('customer_update[address]', 'auto');
  } else {
    form.set('customer_email', email);
  }
  for (const [k, v] of Object.entries(facts)) {
    if (v === '' || v == null) continue;
    form.set(`metadata[${k}]`, v);
    form.set(`subscription_data[metadata][${k}]`, v);
  }
  return form;
}
