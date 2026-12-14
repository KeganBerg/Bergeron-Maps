// Billing for an account lead (the app's Billing page, src/cloud/BillingPage.tsx): what the
// company pays, and a button to Stripe's own customer page, where they change the card, download
// invoices or cancel. Nothing about payment is stored or shown by the app itself: it all comes
// from Stripe when the page opens.
//
// Hidden until live payments are on (CHECKOUT_LIVE, docs/STRIPE.md), so the app never shows a
// page that doesn't work yet. With a test key it works too, so a test purchase can try it. A
// company that was not opened by an order (no Stripe customer) never sees it either.
import { matchLanguage } from '../src/i18n/languages.ts';
import { ORIGIN, reply, serviceHeaders } from './shared.js';
import { overVisitorLimit } from './limits.js';
import { stripeCall, StripeError } from './stripe-api.js';
import { MAX_LOCATIONS, MONTHLY_STARTS_AFTER_DAYS, checkoutForm } from './orders.js';

const isTestKey = (key) => /^(sk|rk)_test_/.test(key);

/** True when the Billing page may show: a Stripe key, and live payments switched on (or a test key). */
export function billingOn(env) {
  const key = (env.STRIPE_SECRET_KEY || '').trim();
  if (!key || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !(env.SUPABASE_SERVICE_ROLE_KEY || '').trim()) return false;
  return isTestKey(key) || env.CHECKOUT_LIVE === 'true';
}

/**
 * Checks the request comes from the app, from a signed-in account lead of the company it names.
 * Answers { company, origin, customer, subscription } or a Response to send back. Only the
 * account lead (role owner) may see what the company pays; managers may not.
 */
async function leadOf(request, env, send, route) {
  if (request.method !== 'POST') return reply(405, { success: false, error: 'POST only' });
  const origin = request.headers.get('origin') || '';
  if (!ORIGIN.test(origin)) return reply(403, { success: false, error: 'Not allowed' });
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return reply(401, { success: false, error: 'Sign in first' });
  if (await overVisitorLimit(env, request, route)) return reply(429, { success: false, error: 'Too many tries at once. Wait a minute and try again.' });
  let body;
  try { body = JSON.parse((await request.text()).slice(0, 2000)); } catch { return reply(400, { success: false, error: 'Bad request' }); }
  const company = String(body?.company || '');
  const locations = Number(body?.locations);
  if (!/^[0-9a-f-]{36}$/i.test(company)) return reply(400, { success: false, error: 'Bad request' });
  if (!billingOn(env)) return { off: true };

  const base = env.SUPABASE_URL.replace(/\/$/, '');
  // Who is asking: Supabase checks the sign-in token and names the person.
  const who = await send(`${base}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}` } });
  const user = who.ok ? await who.json().catch(() => null) : null;
  if (!user?.id) return reply(401, { success: false, error: 'Sign in first' });
  const headers = serviceHeaders(env);
  const [lead, co] = await Promise.all([
    send(`${base}/rest/v1/memberships?company_id=eq.${company}&user_id=eq.${user.id}&role=eq.owner&select=user_id`, { headers }),
    send(`${base}/rest/v1/companies?id=eq.${company}&select=name,stripe_customer_id,stripe_subscription_id,contract_term_months,paused_at`, { headers }),
  ]);
  if (!lead.ok || !co.ok) return reply(502, { success: false, error: 'Billing could not be loaded. Try again.' });
  if (!((await lead.json()) || []).length) return reply(403, { success: false, error: 'Only the account lead can see billing.' });
  const row = ((await co.json()) || [])[0];
  if (!row?.stripe_customer_id) return { off: true };
  return {
    company, origin, locations, customer: row.stripe_customer_id, subscription: row.stripe_subscription_id,
    name: row.name, term: row.contract_term_months, paused: Boolean(row.paused_at), email: user.email || '',
    // The language the lead uses the app in, for the emails about this order.
    lang: matchLanguage(user.user_metadata?.lang) || 'en',
  };
}

/**
 * The plain facts the page shows, from a Stripe subscription. Amounts are in cents. `next` is the
 * date of the next monthly payment (the end of the free first month while it lasts), and `ends`
 * is set when the subscription is cancelled and stops on that date.
 */
export function readSubscription(sub) {
  const items = (sub?.items?.data || []).filter((i) => i.price?.recurring);
  const monthly = items.reduce((n, i) => n + (i.price.unit_amount || 0) * (i.quantity || 1), 0);
  const locations = items.reduce((n, i) => Math.max(n, i.quantity || 1), 0);
  const periodEnd = Math.min(...items.map((i) => i.current_period_end || Infinity));
  const ends = sub?.cancel_at || (sub?.cancel_at_period_end ? periodEnd : null);
  const stopped = sub?.status === 'canceled' || sub?.status === 'incomplete_expired';
  return {
    status: sub?.status || 'unknown',
    locations,
    eachMonthly: items[0]?.price?.unit_amount ?? null,
    monthly,
    currency: items[0]?.price?.currency || 'usd',
    trialEnds: sub?.status === 'trialing' ? sub.trial_end || null : null,
    next: stopped || ends ? null : Number.isFinite(periodEnd) ? periodEnd : null,
    ends: stopped ? sub?.ended_at || null : ends || null,
  };
}

/**
 * One plan from several subscriptions: the first order's, plus one for each later purchase of more
 * locations (each starts its own 30 days). Locations and the monthly total add up; the next
 * payment is the soonest one; the status is the first order's unless another one is overdue.
 */
export function combineBilling(subs) {
  const live = subs.filter((s) => s?.status !== 'canceled' && s?.status !== 'incomplete_expired');
  if (!live.length) return subs.length ? readSubscription(subs[0]) : null;
  const plans = live.map(readSubscription);
  const overdue = plans.find((p) => p.status === 'past_due' || p.status === 'unpaid');
  const soonest = (key) => plans.map((p) => p[key]).filter(Boolean).sort((a, b) => a - b)[0] || null;
  return {
    ...plans[0],
    status: overdue?.status || plans[0].status,
    locations: plans.reduce((n, p) => n + p.locations, 0),
    monthly: plans.reduce((n, p) => n + p.monthly, 0),
    trialEnds: plans.every((p) => p.trialEnds) ? soonest('trialEnds') : null,
    next: soonest('next'),
    ends: plans.every((p) => p.ends) ? soonest('ends') : null,
  };
}

/** POST /api/billing {company}. Answers {success, on: false} or {success, on: true, billing}. */
export async function billing(request, env, send = fetch) {
  const lead = await leadOf(request, env, send, 'billing');
  if (lead instanceof Response) return lead;
  if (lead.off) return reply(200, { success: true, on: false });
  if (!lead.subscription) return reply(200, { success: true, on: true, billing: null });
  try {
    const list = await stripeCall(env, send, 'GET', `/subscriptions?customer=${encodeURIComponent(lead.customer)}&status=all&limit=20`);
    const subs = list?.data?.length ? list.data : [await stripeCall(env, send, 'GET', `/subscriptions/${encodeURIComponent(lead.subscription)}`)];
    return reply(200, { success: true, on: true, billing: combineBilling(subs), maxLocations: MAX_LOCATIONS });
  } catch (e) {
    console.error('Billing: Stripe subscription failed', e.message);
    return reply(502, { success: false, error: 'Billing could not be loaded. Try again.' });
  }
}

/**
 * POST /api/add-locations {company, locations}. The account lead buys more locations: a Stripe
 * Checkout page with the same prices as the purchase page, paid by the company's own Stripe
 * customer. Once paid, the webhook raises the company's site limit (provision_paid_order), and
 * Stripe brings the lead back to the Billing page. Answers {success, url}.
 */
export async function addLocations(request, env, send = fetch) {
  const lead = await leadOf(request, env, send, 'add-locations');
  if (lead instanceof Response) return lead;
  if (lead.off) return reply(404, { success: false, error: 'Billing is not open yet.' });
  if (!Number.isInteger(lead.locations) || lead.locations < 1 || lead.locations > MAX_LOCATIONS)
    return reply(400, { success: false, error: `Choose from 1 to ${MAX_LOCATIONS} locations. For more, call us.` });
  if (lead.paused) return reply(409, { success: false, error: 'Pay the overdue amount first, then add locations.' });
  const setupPrice = (env.STRIPE_SETUP_PRICE || '').trim(), monthlyPrice = (env.STRIPE_MONTHLY_PRICE || '').trim();
  if (!setupPrice || !monthlyPrice) return reply(503, { success: false, error: 'Adding locations is not set up yet. Call us.' });
  const form = checkoutForm({
    setupPrice, monthlyPrice, locations: lead.locations, customer: lead.customer,
    note: `Today you pay the one-time setup fee for each new location, which is non-refundable. Their monthly fee starts ${MONTHLY_STARTS_AFTER_DAYS} days from today.`,
    successUrl: `${lead.origin}/app/#/billing?added=${lead.locations}`,
    cancelUrl: `${lead.origin}/app/#/billing`,
    facts: {
      company: lead.name, locations: String(lead.locations), term_months: lead.term ? String(lead.term) : '',
      source: 'app-billing', order_kind: 'more_locations', company_id: lead.company, lang: lead.lang,
    },
  });
  if (env.STRIPE_TERMS === 'required') form.set('consent_collection[terms_of_service]', 'required');
  try {
    const session = await stripeCall(env, send, 'POST', '/checkout/sessions', form);
    return reply(200, { success: true, url: session.url });
  } catch (e) {
    if (!(e instanceof StripeError)) throw e;
    console.error('Add locations: Checkout failed', e.status, e.message);
    return reply(502, { success: false, error: 'The payment page could not be opened. Try again, or call us.' });
  }
}

/** POST /api/billing-portal {company}. Answers {success, url} for Stripe's customer page. */
export async function billingPortal(request, env, send = fetch) {
  const lead = await leadOf(request, env, send, 'billing-portal');
  if (lead instanceof Response) return lead;
  if (lead.off) return reply(404, { success: false, error: 'Billing is not open yet.' });
  try {
    const session = await stripeCall(env, send, 'POST', '/billing_portal/sessions', {
      customer: lead.customer,
      return_url: `${lead.origin}/app/#/billing`,
    });
    return reply(200, { success: true, url: session.url });
  } catch (e) {
    console.error('Billing: customer portal failed', e.message);
    return reply(502, { success: false, error: 'Stripe’s billing page could not be opened. Try again, or call us.' });
  }
}
