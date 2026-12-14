import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { newReferralCode, readReferralCode } from '../../worker/referrals.js';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { abandonedMessage, abandonedReminder, sendAbandonedReminder } from '../../worker/abandoned.js';
// prettier-ignore
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { checkout, checkoutTestPage, stripeWebhook, verifySignature, hmacHex, readOrder, describeEvent, STRIPE_VERSION, ALREADY_A_CUSTOMER } from '../../worker/stripe.js';

const env = {
  STRIPE_SECRET_KEY: 'rk_test_abc',
  STRIPE_SETUP_PRICE: 'price_setup',
  STRIPE_MONTHLY_PRICE: 'price_monthly',
  STRIPE_WEBHOOK_SECRET: 'whsec_test',
  RESEND_API_KEY: 're_test',
};
const buyer = { company: 'Company', name: 'Pat Lee', email: 'Pat@Example.com', locations: 3, agreedToTerms: true };
const post = (body: unknown, origin = 'https://bergeronmaps.com') =>
  new Request('https://bergeronmaps.com/api/checkout', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
/** Stripe answering: no customer with that email yet (or `existing`), then the new Checkout page. */
const stripeOk = (existing: string | null = null) =>
  vi.fn(async (url: string, _init?: RequestInit) =>
    url.includes('/v1/customers?')
      ? new Response(JSON.stringify({ data: existing ? [{ id: existing }] : [] }), { status: 200 })
      : new Response(JSON.stringify({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' }), {
          status: 200,
        }),
  );
type Call = [string, RequestInit];
/** The call that made the Checkout page (the first one looks up the buyer's email). */
const checkoutCall = (send: ReturnType<typeof stripeOk>) =>
  send.mock.calls.find(([url]) => String(url).endsWith('/checkout/sessions')) as unknown as Call;

describe('POST /api/checkout', () => {
  it('starts one Checkout page: setup fee today and the monthly fee 30 days later, both per location', async () => {
    const send = stripeOk();
    const res = await checkout(post(buyer), env, send);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, url: 'https://checkout.stripe.com/c/pay/cs_test_1' });
    const [url, init] = checkoutCall(send);
    expect(url).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect(String(send.mock.calls[0][0])).toBe('https://api.stripe.com/v1/customers?email=pat%40example.com&limit=1');
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer rk_test_abc');
    expect(headers['stripe-version']).toBe(STRIPE_VERSION);
    const form = new URLSearchParams(String(init.body));
    expect(form.get('mode')).toBe('subscription');
    expect(form.get('line_items[0][price]')).toBe('price_setup');
    expect(form.get('line_items[0][quantity]')).toBe('3');
    expect(form.get('line_items[1][price]')).toBe('price_monthly');
    expect(form.get('line_items[1][quantity]')).toBe('3');
    expect(form.get('subscription_data[trial_period_days]')).toBe('30');
    expect(form.get('managed_payments[enabled]')).toBe('false');
    expect(form.get('customer_email')).toBe('pat@example.com');
    expect(form.get('metadata[company]')).toBe('Company');
    expect(form.get('subscription_data[metadata][locations]')).toBe('3');
    expect(form.get('metadata[term_months]')).toBe('12');
    expect(form.get('metadata[assisted_setup]')).toBe('no');
    expect(form.get('custom_text[submit][message]')).toMatch(
      /^12-month term, paid monthly, that renews automatically.*non-refundable/,
    );
    expect(form.get('metadata[terms_version]')).toBe('msa-2026-12-08-draft');
    expect(form.get('success_url')).toBe(
      'https://bergeronmaps.com/get-your-map/?checkout=done&session_id={CHECKOUT_SESSION_ID}',
    );
    // Stripe's guidance: let the Dashboard decide payment methods.
    expect([...form.keys()].some((k) => k.startsWith('payment_method_types'))).toBe(false);
    // The terms box only once the terms page exists.
    expect(form.has('consent_collection[terms_of_service]')).toBe(false);
  });
  it('stops a visitor who starts too many Checkout pages at once, without calling Stripe', async () => {
    const send = stripeOk();
    const limited = { ...env, API_LIMIT_PER_VISITOR: { limit: async () => ({ success: false }) } };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await checkout(post(buyer), limited, send)).status).toBe(429);
    expect(send).not.toHaveBeenCalled();
    const open = { ...env, API_LIMIT_PER_VISITOR: { limit: async () => ({ success: true }) } };
    expect((await checkout(post(buyer), open, stripeOk())).status).toBe(200);
  });
  it('ignores stray line breaks in pasted values and explains a product ID by mistake', async () => {
    const send = stripeOk();
    await checkout(
      post(buyer),
      { ...env, STRIPE_SETUP_PRICE: 'price_setup\n', STRIPE_SECRET_KEY: ' rk_test_abc ' },
      send,
    );
    const [, init] = checkoutCall(send);
    expect(new URLSearchParams(String(init.body)).get('line_items[0][price]')).toBe('price_setup');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer rk_test_abc');
    const res = await checkout(post(buyer), { ...env, STRIPE_SETUP_PRICE: 'prod_123' }, stripeOk());
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/price IDs/);
  });
  it('asks for agreement to the terms when turned on', async () => {
    const send = stripeOk();
    await checkout(post(buyer), { ...env, STRIPE_TERMS: 'required' }, send);
    const form = new URLSearchParams(String(checkoutCall(send)[1].body));
    expect(form.get('consent_collection[terms_of_service]')).toBe('required');
  });
  it('refuses live keys until sales are turned on', async () => {
    const live = { ...env, STRIPE_SECRET_KEY: 'rk_live_abc' };
    const send = stripeOk();
    expect((await checkout(post(buyer), live, send)).status).toBe(503);
    expect(send).not.toHaveBeenCalled();
    expect((await checkout(post(buyer), { ...live, CHECKOUT_LIVE: 'true' }, send)).status).toBe(200);
  });
  it('refuses other sites, missing setup, bad details and big orders without calling Stripe', async () => {
    const send = stripeOk();
    expect((await checkout(post(buyer, 'https://evil.example'), env, send)).status).toBe(403);
    expect((await checkout(new Request('https://bergeronmaps.com/api/checkout'), env, send)).status).toBe(405);
    const empty = await checkout(post(buyer), { ...env, STRIPE_MONTHLY_PRICE: '' }, send);
    expect(empty.status).toBe(503);
    expect((await empty.json()).error).toBe('Not set up: STRIPE_MONTHLY_PRICE is empty');
    expect((await checkout(post('nope'), env, send)).status).toBe(400);
    for (const bad of [
      { email: 'x' },
      { company: '' },
      { locations: 0 },
      { locations: 2.5 },
      { locations: 21 },
      { agreedToTerms: undefined },
      { agreedToTerms: 'yes' },
    ])
      expect((await checkout(post({ ...buyer, ...bad }), env, send)).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });
  it('says the payment service failed when Stripe refuses', async () => {
    const send = vi.fn(async (url: string) =>
      url.includes('/v1/customers?')
        ? new Response('{"data":[]}', { status: 200 })
        : new Response(JSON.stringify({ error: { message: 'No such price' } }), { status: 400 }),
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await checkout(post(buyer), env, send);
    expect(res.status).toBe(502);
    // Test keys show Stripe's reason; live keys never do.
    expect((await res.json()).error).toBe('Payment service failed: No such price');
    const live = await checkout(post(buyer), { ...env, STRIPE_SECRET_KEY: 'rk_live_x', CHECKOUT_LIVE: 'true' }, send);
    expect((await live.json()).error).toBe('Payment service failed');
  });
  it('says why the customer lookup failed with a test key, and never with a live one', async () => {
    const send = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ error: { message: 'The provided key does not have the required permissions' } }),
          {
            status: 403,
          },
        ),
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await checkout(post(buyer), env, send);
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe(
      'Payment service failed: The provided key does not have the required permissions',
    );
    const live = await checkout(post(buyer), { ...env, STRIPE_SECRET_KEY: 'rk_live_x', CHECKOUT_LIVE: 'true' }, send);
    expect((await live.json()).error).toBe('Payment service failed');
  });
  it('records the business type and where the buyer came from', async () => {
    const send = stripeOk();
    const source = {
      source: 'google',
      medium: 'cpc',
      campaign: 'valet-fl',
      referrer: 'www.google.com',
      landing: '/industries/valet/',
    };
    await checkout(post({ ...buyer, businessType: 'valet', source }), env, send);
    const form = new URLSearchParams(String(checkoutCall(send)[1].body));
    expect(form.get('metadata[business_type]')).toBe('valet');
    expect(form.get('subscription_data[metadata][business_type]')).toBe('valet');
    expect(form.get('metadata[lead_source]')).toBe(
      'campaign: google, cpc, valet-fl; came from www.google.com; first page /industries/valet/',
    );
    expect(form.get('metadata[order_kind]')).toBe('new');
    // Anything else is left off rather than stored.
    expect(readOrder({ ...buyer, businessType: '<script>' }).businessType).toBe('');
    expect(readOrder({ ...buyer, source: { direct: true } }).leadSource).toBe('direct visit');
    expect(readOrder({ ...buyer, source: 'nope' }).leadSource).toBe('');
  });
  it('sends a buyer whose email already has an account to Billing, without opening a Checkout page', async () => {
    // Anyone can type any email, and a Checkout page for an existing customer shows their saved card.
    const send = stripeOk('cus_known');
    const res = await checkout(post({ ...buyer, locations: 6 }), env, send);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe(ALREADY_A_CUSTOMER);
    expect(checkoutCall(send)).toBeUndefined();
  });
  it('a Bergeron Maps admin (New sale) may charge a customer who bought before, adding to their company', async () => {
    const adminEnv = { ...env, SUPABASE_URL: 'https://db.example', SUPABASE_ANON_KEY: 'anon' };
    const base = stripeOk('cus_known');
    const send = vi.fn(async (url: string, init?: RequestInit) =>
      url.endsWith('/rpc/is_platform_admin') ? new Response('true', { status: 200 }) : base(url, init),
    );
    const req = new Request('https://bergeronmaps.com/api/checkout', {
      method: 'POST',
      headers: { origin: 'https://bergeronmaps.com', authorization: 'Bearer admin-jwt' },
      body: JSON.stringify({ ...buyer, locations: 6 }),
    });
    expect((await checkout(req, adminEnv, send)).status).toBe(200);
    const form = new URLSearchParams(String(checkoutCall(base)[1].body));
    expect(form.get('customer')).toBe('cus_known');
    expect(form.has('customer_email')).toBe(false);
    expect(form.get('metadata[order_kind]')).toBe('more_locations');
    expect(form.get('metadata[assisted_setup]')).toBe('no');
  });
  it('only sends buyers back to a page on this site', () => {
    expect(readOrder({ ...buyer, returnPath: '/get-your-map/' }).returnPath).toBe('/get-your-map/');
    expect(readOrder(buyer).term).toBe(12);
    expect(readOrder({ ...buyer, term: 6 }).term).toBe(6);
    expect(readOrder({ ...buyer, term: '6' }).term).toBe(6);
    expect(readOrder({ ...buyer, term: 9 })).toBe('Choose a 6 or 12 month term');
    expect(readOrder({ ...buyer, returnPath: '//evil.example' }).returnPath).toBe('/get-your-map/');
    expect(readOrder({ ...buyer, returnPath: 'https://evil.example' }).returnPath).toBe('/get-your-map/');
  });
});

const NOW = 1_800_000_000_000;
async function signed(event: unknown, secret = 'whsec_test', t = NOW / 1000) {
  const raw = JSON.stringify(event);
  const sig = await hmacHex(secret, `${t}.${raw}`);
  return new Request('https://bergeronmaps.com/api/stripe-webhook', {
    method: 'POST',
    headers: { 'stripe-signature': `t=${t},v1=${sig}` },
    body: raw,
  });
}
const paid = {
  type: 'checkout.session.completed',
  livemode: false,
  data: {
    object: {
      payment_status: 'paid',
      amount_total: 750000,
      currency: 'usd',
      customer: 'cus_1',
      metadata: { company: 'Company <b>', locations: '3' },
      customer_details: { name: 'Pat Lee', email: 'pat@example.com' },
    },
  },
};

describe('POST /api/stripe-webhook', () => {
  it('emails the inbox about a paid order, escaped, with a link to the customer in Stripe', async () => {
    const send = vi.fn(async () => new Response('{}', { status: 200 }));
    const res = await stripeWebhook(await signed(paid), env, send, NOW);
    expect(res.status).toBe(200);
    const mail = JSON.parse(
      String(((send.mock.calls as unknown as Call[]).find((c) => c[0].includes('resend')) as Call)[1].body),
    );
    expect(mail.to).toEqual(['bergeronmaps@gmail.com']);
    expect(mail.subject).toBe('Test: New order paid: Company <b>');
    expect(mail.html).toContain('$7,500.00');
    expect(mail.html).toContain('Company &lt;b&gt;');
    expect(mail.html).toContain('https://dashboard.stripe.com/test/customers/cus_1');
    expect(mail.html).not.toMatch(/·|&middot;/);
  });
  it('refuses bad, wrong-secret and old signatures without emailing', async () => {
    const send = vi.fn(async () => new Response('{}', { status: 200 }));
    const forged = await signed(paid, 'whsec_other');
    expect((await stripeWebhook(forged, env, send, NOW)).status).toBe(400);
    const old = await signed(paid, 'whsec_test', NOW / 1000 - 600);
    expect((await stripeWebhook(old, env, send, NOW)).status).toBe(400);
    const none = new Request('https://bergeronmaps.com/api/stripe-webhook', {
      method: 'POST',
      body: JSON.stringify(paid),
    });
    expect((await stripeWebhook(none, env, send, NOW)).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });
  it('answers 500 when the email fails, so Stripe tries again', async () => {
    const send = vi.fn(async () => new Response('{}', { status: 500 }));
    expect((await stripeWebhook(await signed(paid), env, send, NOW)).status).toBe(500);
  });
  it('ignores events it does not act on', async () => {
    const send = vi.fn();
    expect(
      (await stripeWebhook(await signed({ type: 'customer.created', data: { object: {} } }), env, send, NOW)).status,
    ).toBe(200);
    expect(send).not.toHaveBeenCalled();
  });
  it('tells a pending bank payment apart from a paid order, and names the other events', () => {
    expect(
      describeEvent({ ...paid, data: { object: { ...paid.data.object, payment_status: 'unpaid' } } }).title,
    ).toMatch(/^Order placed, bank payment pending/);
    expect(
      describeEvent({
        type: 'invoice.payment_failed',
        data: { object: { id: 'in_1', customer_email: 'a@b.co', amount_due: 150000, currency: 'usd' } },
      }).title,
    ).toBe('Payment failed: a@b.co');
    expect(
      describeEvent({
        type: 'charge.dispute.created',
        livemode: true,
        data: { object: { id: 'dp_1', amount: 250000, currency: 'usd' } },
      }).link,
    ).toBe('https://dashboard.stripe.com/disputes/dp_1');
  });
  it('checks signatures the way Stripe signs them', async () => {
    const sig = await hmacHex('whsec_test', `${NOW / 1000}.body`);
    expect(await verifySignature('body', `t=${NOW / 1000},v1=bad,v1=${sig}`, 'whsec_test', NOW)).toBe(true);
    expect(await verifySignature('body2', `t=${NOW / 1000},v1=${sig}`, 'whsec_test', NOW)).toBe(false);
  });
});

describe('GET /api/checkout-test', () => {
  it('exists only with a test key', async () => {
    const get = new Request('https://bergeronmaps.com/api/checkout-test');
    const res = checkoutTestPage(get, env);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(checkoutTestPage(get, { ...env, STRIPE_SECRET_KEY: 'rk_live_abc' }).status).toBe(404);
    expect(checkoutTestPage(get, {}).status).toBe(404);
  });
  it('asks for the same "I agree" tick the real order needs', async () => {
    const html = await checkoutTestPage(new Request('https://bergeronmaps.com/api/checkout-test'), env).text();
    expect(html).toContain('id="agree"');
    expect(html).toContain("agreedToTerms: document.getElementById('agree').checked");
  });
});

/** A fake Stripe + Resend that answers by URL, and records every call. */
function fakeServices(answers: Record<string, unknown>) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const hit = Object.keys(answers).find(
      (k) => url.includes(k) && (!k.startsWith('POST ') || init?.method === 'POST'),
    );
    return new Response(JSON.stringify(hit ? answers[hit] : {}), { status: 200 });
  });
}

describe('referrals', () => {
  it('reads codes the way people type them', () => {
    expect(readReferralCode(' bm-abc234 ')).toBe('BM-ABC234');
    expect(readReferralCode('bmabc234')).toBe('BM-ABC234');
    expect(readReferralCode('BM-ABC1O0')).toBe('');
    expect(newReferralCode()).toMatch(/^BM-[A-HJ-NP-Z2-9]{6}$/);
  });
  it('a valid code marks the order as referred; an unknown or own code is refused', async () => {
    const send = fakeServices({
      'customers/search': { data: [{ id: 'cus_ref', email: 'ref@example.com' }] },
      'checkout/sessions': { url: 'https://checkout.stripe.com/x' },
    });
    const res = await checkout(post({ ...buyer, referralCode: 'bm-abc234' }), env, send);
    expect(res.status).toBe(200);
    const create = send.mock.calls.find((c) => String(c[0]).includes('checkout/sessions')) as unknown as Call;
    const form = new URLSearchParams(String(create[1].body));
    expect(form.get('metadata[referred_by]')).toBe('cus_ref');
    expect(form.get('metadata[referral_code]')).toBe('BM-ABC234');
    const none = fakeServices({ 'customers/search': { data: [] } });
    expect((await checkout(post({ ...buyer, referralCode: 'BM-ABC234' }), env, none)).status).toBe(400);
    const own = fakeServices({ 'customers/search': { data: [{ id: 'cus_me', email: 'pat@example.com' }] } });
    expect((await checkout(post({ ...buyer, referralCode: 'BM-ABC234' }), env, own)).status).toBe(400);
    expect((await checkout(post({ ...buyer, referralCode: 'nonsense' }), env, fakeServices({}))).status).toBe(400);
  });
  it('a paid referred order gives the buyer a code and credits the referrer one month, once', async () => {
    const referred = {
      ...paid,
      data: {
        object: {
          ...paid.data.object,
          id: 'cs_9',
          metadata: { company: 'Company', referred_by: 'cus_ref', referral_code: 'BM-ABC234' },
        },
      },
    };
    const send = fakeServices({
      'customers/cus_1': { id: 'cus_1', metadata: {} },
      'subscriptions?customer=cus_ref': {
        data: [{ items: { data: [{ quantity: 2, price: { unit_amount: 50000, recurring: { interval: 'month' } } }] } }],
      },
    });
    const res = await stripeWebhook(await signed(referred), env, send, NOW);
    expect(res.status).toBe(200);
    const calls = send.mock.calls as unknown as Call[];
    const setCode = calls.find(([u, i]) => u.endsWith('/customers/cus_1') && i.method === 'POST');
    expect(new URLSearchParams(String(setCode?.[1].body)).get('metadata[referral_code]')).toMatch(/^BM-/);
    const credit = calls.find(([u, i]) => u.includes('/customers/cus_ref/balance_transactions') && i.method === 'POST');
    expect(new URLSearchParams(String(credit?.[1].body)).get('amount')).toBe('-100000');
    expect(new URLSearchParams(String(credit?.[1].body)).get('metadata[checkout_session]')).toBe('cs_9');
    expect((credit?.[1].headers as Record<string, string>)['idempotency-key']).toBe('referral-cs_9');
    const mail = JSON.parse(String(calls.find(([u]) => u.includes('resend'))?.[1].body));
    expect(mail.html).toContain('$1,000.00 credit');
    expect(mail.html).toContain('Their referral code');

    // Stripe sends the same event again days later (its idempotency keys last only 24 hours):
    // the credit already given for this Checkout page is not given twice.
    const again = fakeServices({
      'customers/cus_1': { id: 'cus_1', metadata: { referral_code: 'BM-KEEP22' } },
      'subscriptions?customer=cus_ref': {
        data: [{ items: { data: [{ quantity: 2, price: { unit_amount: 50000, recurring: { interval: 'month' } } }] } }],
      },
      'customers/cus_ref/balance_transactions': { data: [{ id: 'cbtxn_1', metadata: { checkout_session: 'cs_9' } }] },
    });
    expect((await stripeWebhook(await signed(referred), env, again, NOW)).status).toBe(200);
    const repeat = (again.mock.calls as unknown as Call[]).filter(
      ([u, i]) => u.includes('/balance_transactions') && i.method === 'POST',
    );
    expect(repeat).toEqual([]);
  });
  it('keeps an existing code and answers 500 without emailing when Stripe fails', async () => {
    const keep = fakeServices({ 'customers/cus_1': { id: 'cus_1', metadata: { referral_code: 'BM-KEEP22' } } });
    await stripeWebhook(await signed(paid), env, keep, NOW);
    expect(
      (keep.mock.calls as unknown as Call[]).some(([u, i]) => u.endsWith('/customers/cus_1') && i.method === 'POST'),
    ).toBe(false);
    const down = vi.fn(async () => new Response('{"error":{"message":"down"}}', { status: 500 }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await stripeWebhook(await signed(paid), env, down, NOW)).status).toBe(500);
    expect((down.mock.calls as unknown as Call[]).some((c) => c[0].includes('resend'))).toBe(false);
  });
});

describe('grace period emails', () => {
  const update = (from: string, to: string) => ({
    type: 'customer.subscription.updated',
    data: {
      object: { id: 'sub_1', status: to, metadata: { company: 'Company' } },
      previous_attributes: { status: from },
    },
  });
  it('names overdue, unpaid and recovered subscriptions, and ignores the rest', () => {
    expect(describeEvent(update('active', 'past_due'))?.title).toMatch(/grace period started/);
    expect(describeEvent(update('past_due', 'unpaid'))?.title).toMatch(/^Grace period over/);
    expect(describeEvent(update('past_due', 'active'))?.title).toMatch(/active again/);
    expect(describeEvent(update('trialing', 'active'))).toBeNull();
    expect(describeEvent({ type: 'customer.subscription.updated', data: { object: { status: 'active' } } })).toBeNull();
  });
});

describe('checkout not finished', () => {
  const expired = (extra: Record<string, unknown> = {}, meta: Record<string, string> = {}) => ({
    type: 'checkout.session.expired',
    livemode: false,
    data: {
      object: {
        id: 'cs_old',
        status: 'expired',
        payment_status: 'unpaid',
        customer: null,
        customer_email: 'pat@example.com',
        amount_total: 750000,
        currency: 'usd',
        metadata: {
          company: 'Company',
          locations: '3',
          term_months: '6',
          business_type: 'valet',
          source: 'get-your-map-now',
          order_kind: 'new',
          ...meta,
        },
        ...extra,
      },
    },
  });

  it('tells the inbox about the lead, with the email and what they nearly paid', () => {
    const note = describeEvent(expired());
    expect(note.title).toBe('Checkout not finished: Company');
    expect(note.rows).toContainEqual(['Email', 'pat@example.com']);
    expect(note.rows).toContainEqual(['Not paid', '$7,500.00']);
    expect(note.rows).toContainEqual(['Business type', 'Valet']);
  });

  it('sends the buyer one reminder that reopens the order with their choices', async () => {
    const r = abandonedReminder(expired().data.object);
    expect(r).toEqual({
      to: 'pat@example.com',
      company: 'Company',
      name: '',
      lang: '',
      link: 'https://bergeronmaps.com/get-your-map/?n=3&term=6&site=valet',
    });
    const send = vi.fn(async () => new Response('{}', { status: 200 }));
    expect(await sendAbandonedReminder({ RESEND_API_KEY: 're_test' }, send, r)).toBe(true);
    const mail = JSON.parse(String((send.mock.calls[0] as unknown as Call)[1].body));
    expect(mail.to).toEqual(['pat@example.com']);
    expect(mail.html).toContain('only reminder');
    expect(mail.subject).toBe('Your Bergeron Maps order isn’t finished');
    expect(mail.text).toContain('Finish your order: https://bergeronmaps.com/get-your-map/?n=3&term=6&site=valet');
    expect(mail.html).toContain('West Palm Beach, FL 33407');
  });
  it('writes the reminder in the language of the pages the buyer read', () => {
    const m = abandonedMessage({
      to: 'p@example.com',
      company: 'Company',
      name: 'Pat Lee',
      lang: 'es',
      link: 'https://x',
    });
    expect(m.subject).toBe('Su pedido de Bergeron Maps no está terminado');
    expect(m.html).toContain('Hola, Pat:');
    expect(m.html).toContain('<html lang="es">');
  });

  it('stops emailing about closed Checkout pages once the day has had its share', async () => {
    // A script can open pages for any email; each unpaid one would send two emails a day later.
    const dbEnv = { ...env, SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x' };
    const answer = (dailyRoom: boolean) =>
      vi.fn(async (url: string) =>
        url.endsWith('/rpc/take_form_send')
          ? new Response(JSON.stringify(dailyRoom), { status: 200 })
          : new Response('{}', { status: 200 }),
      );
    const full = answer(false);
    const res = await stripeWebhook(await signed(expired()), dbEnv, full, NOW);
    expect(await res.json()).toEqual({ received: true, emailed: false });
    expect((full.mock.calls as unknown as Call[]).some(([u]) => u.includes('resend.com'))).toBe(false);
    const room = answer(true);
    await stripeWebhook(await signed(expired()), dbEnv, room, NOW);
    const count = (room.mock.calls as unknown as Call[]).find(([u]) => u.endsWith('/rpc/take_form_send'));
    expect(JSON.parse(String(count?.[1].body))).toEqual({ p_form: 'checkout-expired', p_daily_limit: 20 });
    expect((room.mock.calls as unknown as Call[]).filter(([u]) => u.includes('resend.com'))).toHaveLength(2);
  });

  it('no reminder for an existing customer, an order from the app, a paid page, or no email', () => {
    expect(abandonedReminder(expired({ customer: 'cus_1' }).data.object)).toBeNull();
    expect(abandonedReminder(expired({}, { source: 'app-billing' }).data.object)).toBeNull();
    expect(abandonedReminder(expired({}, { order_kind: 'more_locations' }).data.object)).toBeNull();
    expect(abandonedReminder(expired({ payment_status: 'paid' }).data.object)).toBeNull();
    expect(abandonedReminder(expired({ customer_email: null }).data.object)).toBeNull();
  });
});
