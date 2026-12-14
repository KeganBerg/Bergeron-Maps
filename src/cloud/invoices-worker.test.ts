import { describe, expect, it, vi } from 'vitest';
// prettier-ignore
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { invoicePaid, invoiceSubscriptionForm, readInvoice, sendInvoice, startMonthly } from '../../worker/invoices.js';
// prettier-ignore
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { accountChange, applyAccountChange } from '../../worker/accounts.js';
// prettier-ignore
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { describeEvent } from '../../worker/stripe.js';

const env = {
  STRIPE_SECRET_KEY: 'rk_test_abc',
  STRIPE_SETUP_PRICE: 'price_setup',
  STRIPE_MONTHLY_PRICE: 'price_monthly',
  SUPABASE_URL: 'https://db.example',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_abc',
  RESEND_API_KEY: 're_test',
};
const ORDER = {
  company: 'Company',
  name: 'Pat Lee',
  email: 'pat@example.com',
  locations: 3,
  term: 12,
  dueDays: 14,
  businessType: 'valet',
  requestId: 'req-1',
};
type Call = [string, RequestInit];
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

/** A fake Supabase and Stripe that answer by URL. */
function services({ admin = true, existing = null as string | null, failSend = false } = {}) {
  return vi.fn(async (url: string, init: RequestInit = {}) => {
    if (url.endsWith('/rpc/is_platform_admin')) return json(admin);
    if (url.includes('/v1/customers?email=')) return json({ data: existing ? [{ id: existing }] : [] });
    if (url.endsWith('/v1/customers')) return json({ id: 'cus_new' });
    if (url.endsWith('/v1/subscriptions'))
      return json({ id: 'sub_9', latest_invoice: { id: 'in_1', status: 'draft' } });
    if (url.endsWith('/v1/invoices/in_1/finalize')) return json({ id: 'in_1', status: 'open' });
    if (url.endsWith('/v1/invoices/in_1/send'))
      return failSend
        ? json({ error: { message: 'No email' } }, 400)
        : json({
            id: 'in_1',
            number: 'BM-0001',
            amount_due: 750000,
            hosted_invoice_url: 'https://invoice.stripe.com/i/1',
          });
    if (url.includes('/v1/subscriptions/sub_9') && init.method === 'DELETE') return json({ id: 'sub_9' });
    if (url.includes('/v1/subscriptions/sub_9')) return json({ id: 'sub_9' });
    return json({}, 404);
  });
}
const calls = (send: ReturnType<typeof vi.fn>) => send.mock.calls as Call[];
const form = (send: ReturnType<typeof vi.fn>, path: string) => {
  const call = calls(send).find(([u, i]) => u.endsWith(path) && i.method === 'POST');
  return new URLSearchParams(String(call?.[1].body ?? ''));
};
const post = (body: unknown, headers: Record<string, string> = { authorization: 'Bearer t' }) =>
  new Request('https://bergeronmaps.com/api/send-invoice', {
    method: 'POST',
    headers: { origin: 'https://bergeronmaps.com', ...headers },
    body: JSON.stringify(body),
  });

describe('the invoice form', () => {
  it('cleans what the admin typed and refuses what Stripe should never see', () => {
    expect(readInvoice({ ...ORDER, email: ' PAT@example.com ' })).toEqual({ ...ORDER, email: 'pat@example.com' });
    expect(readInvoice({ ...ORDER, name: '' })).toMatch(/contact name/);
    expect(readInvoice({ ...ORDER, email: 'nope' })).toMatch(/email/);
    expect(readInvoice({ ...ORDER, locations: 0 })).toMatch(/Locations/);
    expect(readInvoice({ ...ORDER, locations: 201 })).toMatch(/Locations/);
    expect(readInvoice({ ...ORDER, term: 9 })).toMatch(/term/);
    expect(readInvoice({ ...ORDER, dueDays: 3 })).toMatch(/Due/);
    expect(readInvoice({ ...ORDER, businessType: 'bank' })).toMatchObject({ businessType: '' });
  });

  it('bills the setup fees now and the monthly fee per location later, by email', () => {
    const f = invoiceSubscriptionForm({
      customer: 'cus_1',
      setupPrice: 'price_s',
      monthlyPrice: 'price_m',
      order: ORDER,
      existing: null,
    });
    expect(f.get('items[0][price]')).toBe('price_m');
    expect(f.get('items[0][quantity]')).toBe('3');
    expect(f.get('add_invoice_items[0][price]')).toBe('price_s');
    expect(f.get('add_invoice_items[0][quantity]')).toBe('3');
    expect(f.get('collection_method')).toBe('send_invoice');
    expect(f.get('days_until_due')).toBe('14');
    expect(f.get('payment_settings[save_default_payment_method]')).toBe('on_subscription');
    // Past the due date plus Stripe's 30 days before canceling an unpaid one, plus the free month.
    expect(f.get('trial_period_days')).toBe('74');
    expect(f.get('metadata[source]')).toBe('admin-invoice');
    expect(f.get('metadata[order_kind]')).toBe('new');
    expect(f.get('metadata[contact_email]')).toBe('pat@example.com');
    // Paying the invoice is how the customer accepts the terms, so the invoice says so.
    expect(f.get('description')).toMatch(
      /renews automatically.*By paying this invoice you agree, for your company, to the Customer Agreement/,
    );
    expect(f.get('metadata[terms_accepted]')).toBe('by paying the invoice');
    const more = invoiceSubscriptionForm({
      customer: 'cus_1',
      setupPrice: 's',
      monthlyPrice: 'm',
      order: ORDER,
      existing: 'cus_1',
    });
    expect(more.get('metadata[order_kind]')).toBe('more_locations');
  });
});

describe('POST /api/send-invoice', () => {
  it('only lets a signed-in Bergeron Maps admin send one', async () => {
    expect((await sendInvoice(post(ORDER, {}), env, services())).status).toBe(401);
    const notAdmin = services({ admin: false });
    expect((await sendInvoice(post(ORDER), env, notAdmin)).status).toBe(403);
    expect(calls(notAdmin).some(([u]) => u.includes('stripe.com'))).toBe(false);
  });

  it('refuses a live key until live payments are on', async () => {
    const res = await sendInvoice(post(ORDER), { ...env, STRIPE_SECRET_KEY: 'rk_live_x' }, services());
    expect(res.status).toBe(503);
  });

  it('makes the customer and subscription, then finalizes and emails the invoice', async () => {
    const send = services();
    const res = await sendInvoice(post(ORDER), env, send);
    expect(await res.json()).toEqual({
      success: true,
      invoiceUrl: 'https://invoice.stripe.com/i/1',
      number: 'BM-0001',
      amountDue: 750000,
    });
    expect(form(send, '/v1/customers').get('email')).toBe('pat@example.com');
    expect(form(send, '/v1/subscriptions').get('customer')).toBe('cus_new');
    const keys = calls(send)
      .map(([, i]) => (i.headers as Record<string, string>)?.['idempotency-key'])
      .filter(Boolean);
    expect(keys).toEqual([
      'invoice-req-1-customer',
      'invoice-req-1-subscription',
      'invoice-req-1-finalize',
      'invoice-req-1-send',
    ]);
  });

  it('bills an existing customer as more locations for their account', async () => {
    const send = services({ existing: 'cus_old' });
    await sendInvoice(post(ORDER), env, send);
    expect(calls(send).some(([u]) => u.endsWith('/v1/customers'))).toBe(false);
    const sub = form(send, '/v1/subscriptions');
    expect(sub.get('customer')).toBe('cus_old');
    expect(sub.get('metadata[order_kind]')).toBe('more_locations');
  });

  it('removes the subscription again when Stripe cannot send the invoice', async () => {
    const send = services({ failSend: true });
    const res = await sendInvoice(post(ORDER), env, send);
    expect(res.status).toBe(502);
    expect((await res.json()).error).toMatch(/No email/);
    expect(calls(send).some(([u, i]) => u.endsWith('/v1/subscriptions/sub_9') && i.method === 'DELETE')).toBe(true);
  });
});

const PAID = {
  type: 'invoice.paid',
  livemode: false,
  data: {
    object: {
      id: 'in_1',
      number: 'BM-0001',
      customer: 'cus_new',
      customer_email: 'billing@example.com',
      billing_reason: 'subscription_create',
      amount_paid: 750000,
      currency: 'usd',
      status_transitions: { paid_at: 1800000000 },
      parent: {
        subscription_details: {
          subscription: 'sub_9',
          metadata: {
            source: 'admin-invoice',
            company: 'Company',
            contact_name: 'Pat Lee',
            contact_email: 'pat@example.com',
            locations: '3',
            term_months: '12',
            business_type: 'valet',
            order_kind: 'new',
          },
        },
      },
    },
  },
};

describe('a paid invoice', () => {
  it('is only news for the first invoice an admin sent', () => {
    expect(invoicePaid(PAID.data.object)).toMatchObject({ subscription: 'sub_9', paidAt: 1800000000 });
    const monthly = { ...PAID.data.object, billing_reason: 'subscription_cycle' };
    expect(invoicePaid(monthly)).toBeNull();
    const checkout = {
      ...PAID.data.object,
      parent: { subscription_details: { metadata: { source: 'get-your-map-now' } } },
    };
    expect(invoicePaid(checkout)).toBeNull();
    expect(accountChange({ type: 'invoice.paid', data: { object: monthly } })).toBeNull();
    expect(describeEvent({ type: 'invoice.paid', data: { object: monthly } })).toBeNull();
  });

  it('opens the account like a paid order and tells the inbox', () => {
    const change = accountChange(PAID);
    expect(change.open).toEqual({
      session: 'in_1',
      customer: 'cus_new',
      subscription: 'sub_9',
      company: 'Company',
      name: 'Pat Lee',
      lang: '',
      email: 'pat@example.com',
      locations: 3,
      term: 12,
      businessType: 'valet',
      leadSource: 'invoice',
    });
    expect(change.startMonthly).toEqual({ subscription: 'sub_9', paidAt: 1800000000 });
    const note = describeEvent(PAID);
    expect(note.title).toBe('Invoice paid: Company');
    expect(note.link).toBe('https://dashboard.stripe.com/test/invoices/in_1');
  });

  it('moves the first monthly charge to 30 days after payment, then charges automatically', async () => {
    const send = services();
    const line = await startMonthly(env, send, { subscription: 'sub_9', paidAt: 1800000000 });
    expect(line).toMatch(/^First monthly charge .*, then automatic$/);
    const [first, second] = calls(send).map(([, i]) => new URLSearchParams(String(i.body)));
    expect(first.get('trial_end')).toBe(String(1800000000 + 30 * 86400));
    expect(second.get('collection_method')).toBe('charge_automatically');
  });

  it('opens the account and starts the monthly plan in one go from the webhook', async () => {
    const send = vi.fn(async (url: string) => {
      if (url.endsWith('/rpc/provision_paid_order')) return json([{ company_id: 'co_1', created: true, added: false }]);
      if (url.includes('generate_link')) return json({}, 400);
      if (url.includes('api.resend.com')) return json({ id: 'e1' });
      if (url.includes('/v1/subscriptions/sub_9')) return json({ id: 'sub_9' });
      return json({}, 404);
    });
    const line = await applyAccountChange(env, send, accountChange(PAID));
    expect(line).toMatch(/^Opened, pat@example.com is the owner and got a welcome email\. First monthly charge/);
    const provision = calls(send).find(([u]) => u.endsWith('/rpc/provision_paid_order'));
    expect(JSON.parse(String(provision?.[1].body))).toMatchObject({ p_session: 'in_1', p_lead_source: 'invoice' });
  });
});
