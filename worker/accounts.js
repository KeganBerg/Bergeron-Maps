// Opens and pauses Bergeron Maps accounts from Stripe events (Alex's rules, 2026-11-24): an order
// opens the account at once, and an account whose payment fails for good is paused, with nobody
// able to use its maps and its public links dark, until it pays again. The database does the
// work (supabase/migrations/20261124030000_paid_accounts.sql); this file decides when, and calls
// it with the Supabase service role key (Cloudflare secret SUPABASE_SERVICE_ROLE_KEY).

import { esc, shell, button, sendEmail, para, serviceHeaders } from './shared.js';
import { stripeCall } from './stripe-api.js';
import { invoicePaid, startMonthly } from './invoices.js';

export const APP_URL = 'https://bergeronmaps.com/app/';

/**
 * What a Stripe event means for the customer's account: {open: {...}}, {pause: customerId},
 * {resume: customerId}, or null. A monthly payment that is only overdue (past_due) changes
 * nothing: that is the 10-day grace period, and the daily reminders cover it.
 */
export function accountChange(event) {
  const o = event?.data?.object || {};
  switch (event?.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      // A bank payment still clearing opens the account too; if it fails, the account pauses.
      const m = o.metadata || {};
      const term = Number(m.term_months);
      return {
        open: {
          session: o.id || '', customer: o.customer, subscription: o.subscription || '', company: m.company || o.customer_details?.name || 'Company',
          email: o.customer_details?.email || o.customer_email || '', locations: Number(m.locations) || 1,
          term: term === 6 || term === 12 ? term : null, businessType: m.business_type || '', leadSource: m.lead_source || '',
        },
      };
    }
    case 'checkout.session.async_payment_failed':
      // A failed bank payment for extra locations leaves the first order's sites working, like a
      // canceled extra subscription; the order email tells the team to lower the site limit.
      return extraLocations(o) ? null : { pause: o.customer };
    case 'invoice.paid': {
      // The first invoice an admin sent from All accounts (invoices.js); monthly invoices are ignored.
      const paid = invoicePaid(o);
      if (!paid) return null;
      const m = paid.metadata, term = Number(m.term_months);
      return {
        open: {
          session: o.id || '', customer: o.customer, subscription: paid.subscription, company: m.company || o.customer_name || 'Company',
          email: m.contact_email || o.customer_email || '', locations: Number(m.locations) || 1,
          term: term === 6 || term === 12 ? term : null, businessType: m.business_type || '', leadSource: 'invoice',
        },
        startMonthly: { subscription: paid.subscription, paidAt: paid.paidAt },
      };
    }
    case 'customer.subscription.updated': {
      const was = event.data?.previous_attributes?.status;
      if (!was || was === o.status) return null;
      if (o.status === 'unpaid' || (o.status === 'canceled' && !extraLocations(o))) return { pause: o.customer };
      if (o.status === 'active' && (was === 'past_due' || was === 'unpaid')) return { resume: o.customer };
      return null;
    }
    case 'customer.subscription.deleted':
      // Canceling the subscription for locations bought later leaves the first order's sites
      // working; the order email tells the team to lower the site limit by hand.
      return extraLocations(o) ? null : { pause: o.customer };
    default:
      return null;
  }
}

/** True for the subscription of locations bought after the first order (Billing page or a repeat order). */
const extraLocations = (subscription) => subscription?.metadata?.order_kind === 'more_locations';

/** Subscription states in which the company keeps its maps. */
const PAYING = ['active', 'trialing', 'past_due'];

/**
 * Why a customer's company must stay paused even though one subscription was just paid, or ''
 * when nothing else is owed: another subscription is unpaid, or the first order's subscription
 * has ended (its locations were the account itself).
 */
export function owedReason(subscriptions) {
  if (subscriptions.some((s) => s?.status === 'unpaid')) return 'another subscription of this customer is still unpaid';
  const first = subscriptions.filter((s) => !extraLocations(s));
  if (first.length && !first.some((s) => PAYING.includes(s?.status)))
    return 'the subscription for their first order has ended';
  return '';
}

async function stillOwed(env, send, customer) {
  const list = await stripeCall(env, send, 'GET', `/subscriptions?customer=${encodeURIComponent(customer)}&status=all&limit=100`);
  return owedReason(list?.data || []);
}

/** Calls a database function as the service role. Throws with the database's message on failure. */
async function rpc(env, send, name, args) {
  const headers = serviceHeaders(env);
  const res = await send(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args) });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Supabase ${name} answered ${res.status}: ${body?.message || ''}`);
  return body;
}

/**
 * Applies the change and answers one line for the order email, such as "Opened, owner invited".
 * Without the service role key nothing changes and the line says it must be done by hand. Throws
 * when the database call fails, so the webhook answers 500 and Stripe retries (both calls are
 * safe to repeat).
 */
export async function applyAccountChange(env, send, change) {
  if (!change) return '';
  const target = change.open?.customer || change.pause || change.resume;
  if (!target) return '';
  if (!(env.SUPABASE_SERVICE_ROLE_KEY || '').trim()) {
    return 'Not changed: SUPABASE_SERVICE_ROLE_KEY isn\'t set in Cloudflare, so do it by hand in All accounts';
  }
  if (change.open) {
    const line = await openAccount(env, send, change.open);
    // An invoiced order also starts its monthly charges now (invoices.js).
    return change.startMonthly ? `${line}. ${await startMonthly(env, send, change.startMonthly)}` : line;
  }
  const paused = Boolean(change.pause);
  // One customer can pay several subscriptions (the first order and later locations). Paying one
  // of them must not reopen a company whose other subscription is still unpaid or has ended.
  if (!paused) {
    const owed = await stillOwed(env, send, target);
    if (owed) return `Not resumed: ${owed}`;
  }
  const { company, changed } = readPauseResult(await rpc(env, send, 'set_account_paused', { p_customer: target, p_paused: paused }));
  if (!company) return 'No Bergeron Maps account belongs to this customer';
  // Stripe can report the same pause more than once (unpaid, then canceled, or a retried event).
  // The customer hears about it only the first time.
  if (!changed) return paused ? 'Already paused' : 'Already open';
  if (paused) await pausedEmail(env, send, target);
  return paused ? 'Paused: nobody can open its maps and its public links are off until it pays' : 'Resumed: everyone has their access back';
}

/** Opens the account or adds the locations, emails the buyer, and answers the order email's line. */
async function openAccount(env, send, o) {
  const { created, added } = await provisionOrder(env, send, o);
  if (added) {
    const told = await moreLocationsEmail(env, send, o);
    return `${o.locations} more location${o.locations === 1 ? '' : 's'} added to their existing account${told ? '' : ' (the email to the buyer FAILED)'}`;
  }
  if (!created) return 'Already open';
  // A failed welcome email isn't retried (the account is already open, so a Stripe retry answers
  // "Already open"), so the order email must say so: the buyer has no sign-in link yet.
  const welcomed = await welcomeEmail(env, send, o);
  return welcomed
    ? `Opened, ${o.email} is the owner and got a welcome email`
    : `Opened, ${o.email} is the owner, but the welcome email FAILED. Email them the sign-in page (${APP_URL}) by hand`;
}

/**
 * Records the order: a first order opens a company, a later one from the same Stripe customer adds
 * locations to it (provision_paid_order, migration 20261207000000). Until that SQL step has run on
 * the live database the function doesn't exist (PostgREST answers 404), so the order opens an
 * account the old way, which never adds locations.
 */
async function provisionOrder(env, send, o) {
  const args = {
    p_customer: o.customer, p_subscription: o.subscription, p_company: o.company,
    p_email: o.email, p_locations: o.locations, p_term: o.term,
  };
  try {
    const rows = await rpc(env, send, 'provision_paid_order', {
      ...args, p_session: o.session, p_business_type: o.businessType || null, p_lead_source: o.leadSource || null,
    });
    return { created: Boolean(rows?.[0]?.created), added: Boolean(rows?.[0]?.added) };
  } catch (e) {
    if (!/answered 404/.test(e.message) || !o.session) throw e;
  }
  const rows = await rpc(env, send, 'provision_paid_account', args);
  return { created: Boolean(rows?.[0]?.created), added: false };
}

/**
 * set_account_paused answers [{company_id, changed}] (migration 20261130010000). Before that SQL
 * step ran it answered the bare company id, which counts as changed, as it always did.
 */
export function readPauseResult(body) {
  if (Array.isArray(body)) return { company: body[0]?.company_id || null, changed: Boolean(body[0]?.changed) };
  return { company: body || null, changed: Boolean(body) };
}

/**
 * A one-time link that signs the owner straight in: Supabase makes a sign-in token for the email
 * (a new person is created through an invite, which also hands them their owner invitation), and
 * the app's own address carries it (src/cloud/client.ts reads token_hash; auto=1 uses it at once
 * instead of waiting for "Finish signing in"). It lasts as long as Supabase's email link setting
 * (1 hour by default). Answers '' when Supabase won't make one; the email then links to sign-in.
 */
export async function signInLink(env, send, email) {
  for (const type of ['magiclink', 'invite']) {
    try {
      const res = await send(`${env.SUPABASE_URL}/auth/v1/admin/generate_link`, {
        method: 'POST', headers: serviceHeaders(env), body: JSON.stringify({ type, email }),
      });
      const body = await res.json().catch(() => null);
      const token = body?.hashed_token || body?.properties?.hashed_token;
      if (res.ok && token) return `${APP_URL}?token_hash=${encodeURIComponent(token)}&type=${type}&auto=1`;
    } catch (e) {
      console.error('Sign-in link failed', type, e.message);
    }
  }
  return '';
}

async function welcomeEmail(env, send, o) {
  const link = await signInLink(env, send, o.email);
  const fallback = `${APP_URL}?email=${encodeURIComponent(o.email)}`;
  const html = shell(`<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;">Your Bergeron Maps account is open</h1>
${para(`Thank you for your order. The account for ${esc(o.company)} is ready, with room for ${o.locations} location${o.locations === 1 ? '' : 's'}.`)}
${para(link
    ? 'The button below signs you straight in. It works once, within an hour. After that, sign in with this email address and we email you a new link, so there is no password to remember.'
    : `Sign in with this email address (${esc(o.email)}). We email you a sign-in link, so there is no password to remember.`)}
${button(esc(link || fallback), 'Sign in to Bergeron Maps')}
<p style="margin:16px 0 24px;font-size:14px;line-height:1.5;color:#555555;">When you sign in, name your company and your location${o.locations === 1 ? '' : 's'}, then build your first map. Short training videos are under Training in the side bar. For help, call <a href="tel:+18026355329" style="color:#0b0b0b;">(802) 635-5329</a> or reply to this email.</p>`);
  return sendEmail(env, send, {
    to: [o.email],
    subject: 'Your Bergeron Maps account is open',
    html,
    text: `Your Bergeron Maps account for ${o.company} is open. Sign in here: ${link || fallback}`,
  });
}

/** Tells the buyer their extra locations are ready to add under Sites and people. */
async function moreLocationsEmail(env, send, o) {
  const n = o.locations;
  const html = shell(`<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;">Your new location${n === 1 ? ' is' : 's are'} ready</h1>
${para(`Thank you for your order. Your Bergeron Maps account now has room for ${n} more location${n === 1 ? '' : 's'}.`)}
${para('Sign in, open Sites and people, and add each new location by name. The monthly fee for them starts 30 days from today.')}
${button(esc(APP_URL), 'Open Bergeron Maps')}
<p style="margin:16px 0 24px;font-size:14px;line-height:1.5;color:#555555;">For help, call <a href="tel:+18026355329" style="color:#0b0b0b;">(802) 635-5329</a> or reply to this email.</p>`);
  return sendEmail(env, send, {
    to: [o.email],
    subject: `Your new Bergeron Maps location${n === 1 ? ' is' : 's are'} ready`,
    html,
    text: `Your Bergeron Maps account now has room for ${n} more location${n === 1 ? '' : 's'}. Sign in at ${APP_URL}, open Sites and people, and add each one.`,
  });
}

/**
 * The customer's email and the Stripe page where they can pay what's owed (with a new card if
 * needed): the oldest open invoice. Either can be empty when Stripe has nothing.
 */
export async function billingContact(env, send, customerId) {
  const customer = await stripeCall(env, send, 'GET', `/customers/${customerId}`);
  const open = await stripeCall(env, send, 'GET', `/invoices?customer=${customerId}&status=open&limit=1`);
  return { email: customer?.email || '', payUrl: open?.data?.[0]?.hosted_invoice_url || '' };
}

/** Tells the billing contact why the maps stopped, with the link to pay. */
async function pausedEmail(env, send, customerId) {
  let contact = { email: '', payUrl: '' };
  try {
    contact = await billingContact(env, send, customerId);
  } catch (e) {
    console.error('Could not look up the customer for the pause email', e.message);
  }
  if (!contact.email) return;
  const html = shell(`<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;">Your Bergeron Maps service is paused</h1>
${para('We could not collect your payment, so your service is paused: your team can’t open your maps, and your public map links don’t work. Nothing has been deleted.')}
${para('Everything comes back as soon as the payment goes through.')}
${button(esc(contact.payUrl || APP_URL), contact.payUrl ? 'Pay now' : 'Open Bergeron Maps')}
<p style="margin:16px 0 24px;font-size:14px;line-height:1.5;color:#555555;">Questions, or think this is a mistake? Reply to this email.</p>`);
  await sendEmail(env, send, {
    to: [contact.email],
    subject: 'Your Bergeron Maps service is paused',
    html,
    text: `We could not collect your payment, so your Bergeron Maps service is paused. Nothing has been deleted; it comes back as soon as the payment goes through.${contact.payUrl ? ` Pay here: ${contact.payUrl}` : ''}`,
  });
}
