// Contract terms that renew automatically (Kegan, 2026-12-11), as the Customer Agreement says in
// 16.2: a 6- or 12-month term renews for the same length unless either side gives 30 days' notice
// before it ends. Stripe already bills every month with no end date, so renewing needs no change in
// Stripe. This file only works out where each subscription is in its term, and tells the customer:
//
//   - on every monthly invoice: "Month 4 of 12" and the date the term ends (invoice.created webhook);
//   - by email: 60 days before the term ends, one week before the 30-day notice deadline, and on
//     the day a new term starts (the Worker's daily cron).
//
// When a customer gives notice, the team sets the subscription to cancel on the term's last day in
// Stripe (docs/STRIPE.md). From then on the invoices say when the service ends and the reminders stop.
//
// Each location purchase is its own subscription with its own start date, so each has its own term.
// Which emails a subscription already got is kept on the subscription itself (metadata term_notice),
// so no database table is needed.

import { INBOX, SUPPORT_EMAIL, esc, shell, para, sendEmail } from './shared.js';
import { stripeCall, StripeError } from './stripe-api.js';

// The Customer Agreement's notice period (16.2).
export const NOTICE_DAYS = 30;
// The first reminder: two months before the end, so the customer has a month to decide.
export const HEADS_UP_DAYS = 60;
// The last reminder: one week before the notice deadline.
export const LAST_CALL_DAYS = NOTICE_DAYS + 7;
// How long after a new term starts the "renewed" email may still go out (a missed cron day).
const RENEWED_WINDOW_DAYS = 7;
const DAY = 86400;

/**
 * `seconds` plus whole calendar months, the way Stripe moves a monthly billing date: the 31st
 * becomes the last day of a shorter month, and later months go back to the 31st.
 */
export function addMonths(seconds, months) {
  const d = new Date(seconds * 1000);
  const firstOfMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()));
  const lastDay = new Date(Date.UTC(firstOfMonth.getUTCFullYear(), firstOfMonth.getUTCMonth() + 1, 0)).getUTCDate();
  firstOfMonth.setUTCDate(Math.min(d.getUTCDate(), lastDay));
  return Math.floor(firstOfMonth.getTime() / 1000);
}

/**
 * When the first term starts: the first monthly payment, after the free first 30 days, so a term
 * of 12 months is 12 monthly payments. Both ways of buying (Checkout and an emailed invoice) start
 * the monthly fee with a trial that ends on that day.
 */
export function termStart(subscription) {
  return subscription?.trial_end || subscription?.start_date || null;
}

/**
 * Where a subscription is in its term at `at` (Unix seconds), or null when it has no 6 or 12 month
 * term. `number` is 1 for the first term, 2 after the first renewal. `month` is 1 to `months`, or 0
 * during the free first 30 days. `stops` is the date the service ends when notice was given.
 */
export function termOf(subscription, at) {
  const start = termStart(subscription);
  const elapsed = at >= start ? wholeMonths(start, at) : 0;
  return termFor(subscription, elapsed, at, at < start);
}

/**
 * The term a monthly invoice belongs to, from the period it pays for. The billing day may be moved
 * later (Kegan and Alex will choose it), so the month is counted from the end of the period,
 * rounded to the nearest whole month: each invoice is one month further on, whatever day it lands.
 */
export function termOfInvoice(subscription, period) {
  const start = termStart(subscription);
  if (!start || !period?.end || period.end <= start) return null;
  const whole = wholeMonths(start, period.end);
  const from = addMonths(start, whole), to = addMonths(start, whole + 1);
  const count = Math.max(1, Math.round(whole + (period.end - from) / (to - from)));
  return termFor(subscription, count - 1, period.start || period.end, false);
}

/** Whole calendar months from `start` to `at` (an `at` before `start` counts 0). */
function wholeMonths(start, at) {
  const a = new Date(start * 1000), b = new Date(at * 1000);
  let n = Math.max(0, (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth());
  while (n > 0 && addMonths(start, n) > at) n--;
  while (addMonths(start, n + 1) <= at) n++;
  return n;
}

/** The term facts once we know how many whole months of paid service came before. */
function termFor(subscription, elapsed, at, free) {
  const months = Number(subscription?.metadata?.term_months);
  const start = termStart(subscription);
  if ((months !== 6 && months !== 12) || !start) return null;
  const index = Math.floor(elapsed / months);
  const ends = addMonths(start, (index + 1) * months);
  return {
    months,
    number: index + 1,
    month: free ? 0 : elapsed - index * months + 1,
    begins: addMonths(start, index * months),
    ends,
    noticeBy: ends - NOTICE_DAYS * DAY,
    daysLeft: Math.ceil((ends - at) / DAY),
    stops: stopDate(subscription),
  };
}

/** The day a subscription is set to stop (notice was given), or null when it renews. */
function stopDate(subscription) {
  if (subscription?.cancel_at) return subscription.cancel_at;
  if (!subscription?.cancel_at_period_end) return null;
  const ends = (subscription.items?.data || []).map((i) => i.current_period_end).filter(Boolean);
  return ends.length ? Math.min(...ends) : null;
}

/** A date the way the emails and invoices write it: "June 9, 2027", in Florida time. */
export const dateText = (seconds) =>
  new Date(seconds * 1000).toLocaleDateString('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'long', day: 'numeric' });

const money = (cents, currency = 'usd') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase() }).format((cents || 0) / 100);

/**
 * What a monthly invoice says about the term: two short fields at the top of the invoice and one
 * sentence in its memo. `term` is termOf at the start of the month the invoice is for.
 */
export function invoiceTermText(term) {
  const left = term.months - term.month;
  const monthsLeft = `${left} month${left === 1 ? '' : 's'}`;
  if (term.stops) {
    return {
      fields: [['Term', `Month ${term.month} of ${term.months}`], ['Service ends', dateText(term.stops)]],
      description: `This is month ${term.month} of your ${term.months}-month term. You asked us not to renew it, so your service ends on ${dateText(term.stops)}.`,
    };
  }
  return {
    fields: [['Term', `Month ${term.month} of ${term.months}`], ['Term ends', dateText(term.ends)]],
    description: `This is month ${term.month} of your ${term.months}-month term. ${left ? `${monthsLeft} left after this one. ` : 'This is the last month of the term. '}The term ends on ${dateText(term.ends)} and renews automatically for another ${term.months} months unless you tell us by ${dateText(term.noticeBy)}. To tell us, email ${SUPPORT_EMAIL}.`,
  };
}

/** The subscription an invoice belongs to (newer Stripe versions keep it under parent). */
const invoiceSubscription = (invoice) => {
  const s = invoice?.parent?.subscription_details?.subscription || invoice?.subscription || '';
  return typeof s === 'string' ? s : s.id || '';
};

/**
 * invoice.created: writes the term onto a monthly invoice while it is still a draft (Stripe waits
 * about an hour before charging it). Only monthly charges (subscription_cycle) get it; the first
 * invoice of a sale has its own wording (invoices.js). A failure is logged and the invoice goes out
 * without the line: the text must never hold up a payment.
 */
export async function addTermToInvoice(env, send, invoice) {
  if (invoice?.billing_reason !== 'subscription_cycle' || invoice.status !== 'draft') return false;
  const id = invoiceSubscription(invoice);
  if (!id) return false;
  try {
    const subscription = await stripeCall(env, send, 'GET', `/subscriptions/${id}`);
    // The month the invoice pays for is its line's period (Stripe bills in advance).
    const period = (invoice.lines?.data || []).find((l) => l.period?.end)?.period;
    const term = termOfInvoice(subscription, period);
    if (!term || term.month < 1) return false;
    const text = invoiceTermText(term);
    const form = new URLSearchParams({ description: text.description });
    text.fields.forEach(([name, value], i) => {
      form.set(`custom_fields[${i}][name]`, name);
      form.set(`custom_fields[${i}][value]`, value);
    });
    await stripeCall(env, send, 'POST', `/invoices/${invoice.id}`, form);
    return true;
  } catch (e) {
    if (!(e instanceof StripeError)) throw e;
    console.error('Could not add the term to the invoice', invoice.id, e.status, e.message);
    return false;
  }
}

/** The monthly total and number of locations on a subscription, from its monthly price lines. */
function plan(subscription) {
  const items = (subscription?.items?.data || []).filter((i) => i.price?.recurring);
  return {
    monthly: items.reduce((n, i) => n + (i.price.unit_amount || 0) * (i.quantity || 1), 0),
    currency: items[0]?.price?.currency || 'usd',
    locations: items.reduce((n, i) => Math.max(n, i.quantity || 1), 0) || Number(subscription?.metadata?.locations) || 1,
  };
}

/**
 * Which term email is due for a subscription today, as {key, message}, or null. `key` says which
 * email for which term, and is kept on the subscription once sent, so each goes out only once.
 */
export function termNoticeFor(subscription, now = Date.now()) {
  if (subscription?.status !== 'active') return null;
  const at = Math.floor(now / 1000);
  const term = termOf(subscription, at);
  if (!term || term.month < 1 || term.stops) return null;
  const to = subscription.customer?.email;
  if (!to) return null;
  let kind = null;
  if (term.number > 1 && at - term.begins < RENEWED_WINDOW_DAYS * DAY) kind = 'renewed';
  else if (term.daysLeft <= LAST_CALL_DAYS && term.daysLeft > NOTICE_DAYS) kind = 'last-call';
  else if (term.daysLeft <= HEADS_UP_DAYS && term.daysLeft > LAST_CALL_DAYS) kind = 'heads-up';
  if (!kind) return null;
  const key = `${kind} ${new Date((kind === 'renewed' ? term.begins : term.ends) * 1000).toISOString().slice(0, 10)}`;
  if (subscription.metadata?.term_notice === key) return null;
  return { key, message: termEmail(kind, term, subscription, to, at) };
}

/** The email itself: short, plain sentences, with the dates and the price spelled out. */
function termEmail(kind, term, subscription, to, at) {
  const company = subscription.metadata?.company || subscription.customer?.name || 'your company';
  const { monthly, currency, locations } = plan(subscription);
  const where = `${locations} location${locations === 1 ? '' : 's'}`;
  const price = `${money(monthly, currency)} a month`;
  const ends = dateText(term.ends), noticeBy = dateText(term.noticeBy);
  const daysToNotice = Math.max(1, Math.ceil((term.noticeBy - at) / DAY));
  const tell = `Reply to this email or write to <a href="mailto:${SUPPORT_EMAIL}" style="color:#0b0b0b;">${SUPPORT_EMAIL}</a>.`;
  const emails = {
    'heads-up': {
      subject: `Your Bergeron Maps term ends on ${ends}`,
      heading: `Your term ends in ${term.daysLeft} days`,
      lines: [
        `The ${term.months}-month term for ${esc(company)} (${where}) ends on <strong>${ends}</strong>.`,
        `It renews automatically for another ${term.months} months at the same price, ${price}. You don’t need to do anything.`,
        `If you don’t want it to renew, tell us by <strong>${noticeBy}</strong>. ${tell}`,
      ],
    },
    'last-call': {
      subject: `Last reminder: your Bergeron Maps term renews on ${ends}`,
      heading: `Your term renews in ${term.daysLeft} days`,
      lines: [
        `The ${term.months}-month term for ${esc(company)} (${where}) ends on <strong>${ends}</strong>. A new ${term.months}-month term then starts automatically, at ${price}.`,
        `If you don’t want it to renew, tell us by <strong>${noticeBy}</strong>, ${daysToNotice} day${daysToNotice === 1 ? '' : 's'} from now. ${tell}`,
        'If you want to keep your maps, you don’t need to do anything.',
      ],
    },
    renewed: {
      subject: 'Your Bergeron Maps term has renewed',
      heading: 'Your term has renewed',
      lines: [
        `A new ${term.months}-month term for ${esc(company)} (${where}) started on ${dateText(term.begins)}. It ends on <strong>${ends}</strong>.`,
        `The price stays ${price}. Each monthly invoice shows how many months of the term are left.`,
        'Thank you for staying with us.',
      ],
    },
  }[kind];
  const strip = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  return {
    to: [to],
    // The team sees the renewal reminders too, so they can call the customer before the deadline.
    ...(kind === 'renewed' ? {} : { bcc: [INBOX] }),
    subject: emails.subject,
    html: shell(`<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;">${emails.heading}</h1>
${emails.lines.map(para).join('\n')}`),
    text: emails.lines.map(strip).join('\n\n'),
  };
}

/** The daily run: sends the term emails that are due. Answers how many were sent. */
export async function sendTermNotices(env, send = fetch, now = Date.now()) {
  if (!(env.STRIPE_SECRET_KEY || '').trim() || !env.RESEND_API_KEY) return 0;
  let sent = 0;
  let after = '';
  for (let page = 0; page < 20; page++) {
    const list = await stripeCall(env, send, 'GET',
      `/subscriptions?status=active&limit=100&expand[]=data.customer${after ? `&starting_after=${after}` : ''}`);
    for (const subscription of list?.data || []) {
      const due = termNoticeFor(subscription, now);
      if (!due || !(await sendEmail(env, send, due.message))) continue;
      sent++;
      try {
        await stripeCall(env, send, 'POST', `/subscriptions/${subscription.id}`, { 'metadata[term_notice]': due.key });
      } catch (e) {
        if (!(e instanceof StripeError)) throw e;
        console.error('Could not record the term email', subscription.id, e.message);
      }
    }
    if (!list?.has_more || !list.data?.length) break;
    after = list.data[list.data.length - 1].id;
  }
  console.log(`Term emails sent: ${sent}`);
  return sent;
}
