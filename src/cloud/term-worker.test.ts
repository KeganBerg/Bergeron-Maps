import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import * as term from '../../worker/term.js';

const { addMonths, termOf, termOfInvoice, invoiceTermText, addTermToInvoice, termNoticeFor, sendTermNotices } = term;
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { stripeWebhook, hmacHex } from '../../worker/stripe.js';

type Call = [string, RequestInit];
const env = { STRIPE_SECRET_KEY: 'rk_test_abc', STRIPE_WEBHOOK_SECRET: 'whsec_test', RESEND_API_KEY: 're_test' };
const DAY = 86_400;
const at = (iso: string) => Date.parse(iso) / 1000;
// Bought May 10, 2027 at 15:00 UTC: the free first month ends, and the term starts, June 9.
const FIRST_PAYMENT = at('2027-06-09T15:00:00Z');

const sub = (extra: Record<string, unknown> = {}, term = '12') => ({
  id: 'sub_1',
  status: 'active',
  start_date: FIRST_PAYMENT - 30 * DAY,
  trial_end: FIRST_PAYMENT,
  metadata: { company: 'Company', term_months: term, locations: '2' },
  customer: { email: 'lead@example.com', name: 'Company' },
  items: {
    data: [
      {
        quantity: 2,
        price: { unit_amount: 50000, currency: 'usd', recurring: { interval: 'month' } },
        current_period_end: FIRST_PAYMENT + 30 * DAY,
      },
    ],
  },
  ...extra,
});

function fake(answers: Record<string, unknown>) {
  return vi.fn(async (url: string) => {
    const hit = Object.keys(answers).find((k) => url.includes(k));
    return new Response(JSON.stringify(hit ? answers[hit] : {}), { status: 200 });
  });
}
const calls = (send: ReturnType<typeof vi.fn>) => send.mock.calls as unknown as Call[];

describe('where a subscription is in its term', () => {
  it('moves billing dates by calendar months, like Stripe (the 31st stays at the month end)', () => {
    const jan31 = at('2027-01-31T12:00:00Z');
    expect(new Date(addMonths(jan31, 1) * 1000).toISOString()).toBe('2027-02-28T12:00:00.000Z');
    expect(new Date(addMonths(jan31, 2) * 1000).toISOString()).toBe('2027-03-31T12:00:00.000Z');
    expect(new Date(addMonths(jan31, 12) * 1000).toISOString()).toBe('2028-01-31T12:00:00.000Z');
  });
  it('starts the term at the first monthly payment, not during the free first month', () => {
    const free = termOf(sub(), FIRST_PAYMENT - 5 * DAY);
    expect(free.month).toBe(0);
    expect(free.number).toBe(1);
    const first = termOf(sub(), FIRST_PAYMENT);
    expect(first).toMatchObject({
      months: 12,
      number: 1,
      month: 1,
      begins: FIRST_PAYMENT,
      ends: at('2028-06-09T15:00:00Z'),
    });
    expect(first.noticeBy).toBe(at('2028-05-10T15:00:00Z'));
  });
  it('counts months 1 to 12, then renews into a second term of the same length', () => {
    expect(termOf(sub(), addMonths(FIRST_PAYMENT, 3)).month).toBe(4);
    expect(termOf(sub(), addMonths(FIRST_PAYMENT, 11)).month).toBe(12);
    const renewed = termOf(sub(), addMonths(FIRST_PAYMENT, 12));
    expect(renewed).toMatchObject({
      number: 2,
      month: 1,
      begins: at('2028-06-09T15:00:00Z'),
      ends: at('2029-06-09T15:00:00Z'),
    });
    const six = termOf(sub({}, '6'), addMonths(FIRST_PAYMENT, 6));
    expect(six).toMatchObject({ months: 6, number: 2, month: 1 });
  });
  it('counts invoices one month apart whatever billing day is chosen later', () => {
    const p = (k: number) => ({ start: addMonths(FIRST_PAYMENT, k), end: addMonths(FIRST_PAYMENT, k + 1) });
    expect(termOfInvoice(sub(), p(0)).month).toBe(1);
    expect(termOfInvoice(sub(), p(3)).month).toBe(4);
    expect(termOfInvoice(sub(), p(12))).toMatchObject({ number: 2, month: 1 });
    // Moved to the 1st of each month: a short first period to July 1, then whole months.
    const first = (m: string) => at(`${m}T15:00:00Z`);
    const months = ['2027-07-01', '2027-08-01', '2027-09-01', '2027-10-01'];
    const counted = [FIRST_PAYMENT, ...months.map(first)]
      .slice(0, -1)
      .map((s, i) => termOfInvoice(sub(), { start: s, end: first(months[i]) }).month);
    expect(counted).toEqual([1, 2, 3, 4]);
    expect(termOfInvoice(sub(), { start: first('2027-07-01'), end: first('2027-08-01') }).ends).toBe(
      at('2028-06-09T15:00:00Z'),
    );
  });
  it('has no term without a 6 or 12 month term on the order', () => {
    expect(termOf(sub({}, ''), FIRST_PAYMENT)).toBeNull();
    expect(termOf(sub({}, '3'), FIRST_PAYMENT)).toBeNull();
  });
});

describe('the term on each monthly invoice', () => {
  it('says the month, the months left, the end date and the notice date', () => {
    const text = invoiceTermText(termOf(sub(), addMonths(FIRST_PAYMENT, 3)));
    expect(text.fields).toEqual([
      ['Term', 'Month 4 of 12'],
      ['Term ends', 'June 9, 2028'],
    ]);
    expect(text.description).toBe(
      'This is month 4 of your 12-month term. 8 months left after this one. The term ends on June 9, 2028 and renews automatically for another 12 months unless you tell us by May 10, 2028. To tell us, email support@bergeronmaps.com.',
    );
    expect(invoiceTermText(termOf(sub(), addMonths(FIRST_PAYMENT, 11))).description).toContain(
      'This is the last month of the term.',
    );
  });
  it('says when the service ends once the customer gave notice', () => {
    const stopping = sub({ cancel_at: at('2028-06-09T15:00:00Z') });
    const text = invoiceTermText(termOf(stopping, addMonths(FIRST_PAYMENT, 10)));
    expect(text.fields).toEqual([
      ['Term', 'Month 11 of 12'],
      ['Service ends', 'June 9, 2028'],
    ]);
    expect(text.description).toMatch(/not to renew it, so your service ends on June 9, 2028/);
  });
  it('writes it on a monthly draft invoice and leaves other invoices alone', async () => {
    const invoice = {
      id: 'in_1',
      status: 'draft',
      billing_reason: 'subscription_cycle',
      created: addMonths(FIRST_PAYMENT, 3),
      parent: { subscription_details: { subscription: 'sub_1' } },
      lines: { data: [{ period: { start: addMonths(FIRST_PAYMENT, 3), end: addMonths(FIRST_PAYMENT, 4) } }] },
    };
    const send = fake({ '/subscriptions/sub_1': sub() });
    expect(await addTermToInvoice(env, send, invoice)).toBe(true);
    const [url, init] = calls(send)[1];
    expect(url).toBe('https://api.stripe.com/v1/invoices/in_1');
    const form = new URLSearchParams(String(init.body));
    expect(form.get('custom_fields[0][value]')).toBe('Month 4 of 12');
    expect(form.get('custom_fields[1][name]')).toBe('Term ends');
    expect(form.get('description')).toMatch(/^This is month 4 of your 12-month term/);

    const other = fake({});
    expect(await addTermToInvoice(env, other, { ...invoice, billing_reason: 'subscription_create' })).toBe(false);
    expect(await addTermToInvoice(env, other, { ...invoice, status: 'open' })).toBe(false);
    expect(other).not.toHaveBeenCalled();
  });
  it('a Stripe failure never holds up the invoice: the webhook still answers 200', async () => {
    const NOW = 1_800_000_000_000;
    const raw = JSON.stringify({
      type: 'invoice.created',
      data: {
        object: {
          id: 'in_1',
          status: 'draft',
          billing_reason: 'subscription_cycle',
          parent: { subscription_details: { subscription: 'sub_1' } },
        },
      },
    });
    const sig = await hmacHex('whsec_test', `${NOW / 1000}.${raw}`);
    const req = new Request('https://bergeronmaps.com/api/stripe-webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${NOW / 1000},v1=${sig}` },
      body: raw,
    });
    const send = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'down' } }), { status: 500 }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await stripeWebhook(req, env, send, NOW)).status).toBe(200);
    expect(calls(send).some(([u]) => u.includes('resend'))).toBe(false);
  });
});

describe('term reminder emails', () => {
  const ends = at('2028-06-09T15:00:00Z');
  const on = (seconds: number) => seconds * 1000;
  it('60 days before the end: when it ends, that it renews at the same price, and the notice date', () => {
    const due = termNoticeFor(sub(), on(ends - 60 * DAY));
    expect(due.key).toBe('heads-up 2028-06-09');
    expect(due.message.to).toEqual(['lead@example.com']);
    expect(due.message.bcc).toEqual(['bergeronmaps@gmail.com']);
    expect(due.message.subject).toBe('Your Bergeron Maps term ends on June 9, 2028');
    expect(due.message.text).toContain(
      'renews automatically for another 12 months at the same price, $1,000.00 a month',
    );
    expect(due.message.text).toContain('tell us by May 10, 2028');
    expect(due.message.html).not.toMatch(/·|&middot;|—|–/);
  });
  it('one week before the notice deadline: the last reminder', () => {
    const due = termNoticeFor(sub(), on(ends - 37 * DAY));
    expect(due.key).toBe('last-call 2028-06-09');
    expect(due.message.subject).toBe('Last reminder: your Bergeron Maps term renews on June 9, 2028');
    expect(due.message.text).toContain('tell us by May 10, 2028, 7 days from now');
  });
  it('on the day the term renews: a short "renewed" note, not copied to the inbox', () => {
    const due = termNoticeFor(sub(), on(ends + 60));
    expect(due.key).toBe('renewed 2028-06-09');
    expect(due.message.subject).toBe('Your Bergeron Maps term has renewed');
    expect(due.message.text).toContain('It ends on June 9, 2029');
    expect(due.message.bcc).toBeUndefined();
  });
  it('sends each email once, and none mid-term, after notice, or for an overdue account', () => {
    expect(
      termNoticeFor(sub({ metadata: { ...sub().metadata, term_notice: 'heads-up 2028-06-09' } }), on(ends - 59 * DAY)),
    ).toBeNull();
    expect(termNoticeFor(sub(), on(ends - 100 * DAY))).toBeNull();
    expect(termNoticeFor(sub(), on(ends - 20 * DAY))).toBeNull();
    expect(termNoticeFor(sub({ cancel_at: ends }), on(ends - 60 * DAY))).toBeNull();
    expect(termNoticeFor(sub({ status: 'past_due' }), on(ends - 60 * DAY))).toBeNull();
    // The first term starting is not a renewal.
    expect(termNoticeFor(sub(), on(FIRST_PAYMENT + 60))).toBeNull();
  });
  it('the daily run sends what is due and records it on the subscription', async () => {
    const send = fake({
      '/subscriptions?status=active': {
        data: [sub(), sub({ id: 'sub_2', metadata: { term_months: '12' } })],
        has_more: false,
      },
    });
    expect(await sendTermNotices(env, send, on(ends - 60 * DAY))).toBe(2);
    const marks = calls(send).filter(([u, i]) => i.method === 'POST' && u.includes('/subscriptions/'));
    expect(marks.map(([u]) => u)).toEqual([
      'https://api.stripe.com/v1/subscriptions/sub_1',
      'https://api.stripe.com/v1/subscriptions/sub_2',
    ]);
    expect(new URLSearchParams(String(marks[0][1].body)).get('metadata[term_notice]')).toBe('heads-up 2028-06-09');
    expect(await sendTermNotices({ ...env, RESEND_API_KEY: '' }, send, on(ends))).toBe(0);
  });
});
