import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { billing, billingOn, billingPortal, readSubscription } from '../../worker/billing.js';

const COMPANY = '11111111-1111-1111-1111-111111111111';
const env = {
  STRIPE_SECRET_KEY: 'rk_test_abc',
  SUPABASE_URL: 'https://db.example',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_abc',
};
type Call = [string, RequestInit];
const SUB = {
  id: 'sub_1',
  status: 'trialing',
  trial_end: 1798934400,
  cancel_at: null,
  cancel_at_period_end: false,
  items: {
    data: [
      {
        quantity: 2,
        current_period_end: 1798934400,
        price: { unit_amount: 50000, currency: 'usd', recurring: { interval: 'month' } },
      },
    ],
  },
};

/** A fake Supabase and Stripe that answer by URL. `lead` decides whether the caller is the account lead. */
function services({ lead = true, customer = 'cus_1' as string | null } = {}) {
  return vi.fn(async (url: string) => {
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (url.endsWith('/auth/v1/user')) return json({ id: 'user-1' });
    if (url.includes('/rest/v1/memberships')) return json(lead ? [{ user_id: 'user-1' }] : []);
    if (url.includes('/rest/v1/companies'))
      return json([{ stripe_customer_id: customer, stripe_subscription_id: customer && 'sub_1' }]);
    if (url.includes('/v1/subscriptions/sub_1')) return json(SUB);
    if (url.includes('/v1/billing_portal/sessions'))
      return json({ url: 'https://billing.stripe.com/p/session/test_1' });
    return json({}, 404);
  });
}
const post = (
  path: string,
  headers: Record<string, string> = { authorization: 'Bearer t' },
  origin = 'https://bergeronmaps.com',
) =>
  new Request(`https://bergeronmaps.com${path}`, {
    method: 'POST',
    headers: { origin, ...headers },
    body: JSON.stringify({ company: COMPANY }),
  });

describe('POST /api/billing', () => {
  it('stays hidden until live payments are on, except with a test key', () => {
    expect(billingOn(env)).toBe(true);
    expect(billingOn({ ...env, STRIPE_SECRET_KEY: 'rk_live_abc' })).toBe(false);
    expect(billingOn({ ...env, STRIPE_SECRET_KEY: 'rk_live_abc', CHECKOUT_LIVE: 'true' })).toBe(true);
    expect(billingOn({ ...env, STRIPE_SECRET_KEY: '' })).toBe(false);
  });

  it('answers off, without asking anyone, while payments are not live', async () => {
    const send = services();
    const res = await billing(post('/api/billing'), { ...env, STRIPE_SECRET_KEY: 'rk_live_abc' }, send);
    expect(await res.json()).toEqual({ success: true, on: false });
    expect(send).not.toHaveBeenCalled();
  });

  it('gives the account lead their plan, straight from Stripe', async () => {
    const send = services();
    const res = await billing(post('/api/billing'), env, send);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      on: true,
      billing: {
        status: 'trialing',
        locations: 2,
        eachMonthly: 50000,
        monthly: 100000,
        currency: 'usd',
        trialEnds: 1798934400,
        next: 1798934400,
        ends: null,
      },
    });
    // The sign-in token is checked by Supabase; the lead check and the Stripe IDs use the service role.
    const calls = send.mock.calls as unknown as Call[];
    expect((calls[0][1].headers as Record<string, string>).authorization).toBe('Bearer t');
    expect(calls[1][0]).toContain(`company_id=eq.${COMPANY}&user_id=eq.user-1&role=eq.owner`);
    expect((calls[1][1].headers as Record<string, string>).apikey).toBe('sb_secret_abc');
  });

  it('refuses managers, strangers and other websites', async () => {
    expect((await billing(post('/api/billing'), env, services({ lead: false }))).status).toBe(403);
    expect((await billing(post('/api/billing', {}), env, services())).status).toBe(401);
    expect(
      (await billing(post('/api/billing', { authorization: 'Bearer t' }, 'https://evil.example'), env, services()))
        .status,
    ).toBe(403);
  });

  it('stays off for a company that was not opened by an order', async () => {
    expect(await (await billing(post('/api/billing'), env, services({ customer: null }))).json()).toEqual({
      success: true,
      on: false,
    });
  });
});

describe('POST /api/billing-portal', () => {
  it("opens Stripe's customer page for the company and comes back to Billing", async () => {
    const send = services();
    const res = await billingPortal(post('/api/billing-portal'), env, send);
    expect(await res.json()).toEqual({ success: true, url: 'https://billing.stripe.com/p/session/test_1' });
    const [, init] = (send.mock.calls as unknown as Call[]).find(([u]) => u.includes('billing_portal'))!;
    const form = new URLSearchParams(String(init.body));
    expect(form.get('customer')).toBe('cus_1');
    expect(form.get('return_url')).toBe('https://bergeronmaps.com/app/#/billing');
  });

  it('opens nothing for someone who is not the account lead', async () => {
    const send = services({ lead: false });
    expect((await billingPortal(post('/api/billing-portal'), env, send)).status).toBe(403);
    expect((send.mock.calls as unknown as Call[]).some(([u]) => u.includes('api.stripe.com'))).toBe(false);
  });
});

describe('reading a Stripe subscription', () => {
  it('reads a cancelled plan as ending, with no next payment', () => {
    const facts = readSubscription({ ...SUB, status: 'active', cancel_at_period_end: true });
    expect(facts).toMatchObject({ next: null, ends: 1798934400, trialEnds: null });
  });
  it('leaves out the one-time setup fee', () => {
    const facts = readSubscription({
      ...SUB,
      items: { data: [...SUB.items.data, { quantity: 2, price: { unit_amount: 250000, recurring: null } }] },
    });
    expect(facts.monthly).toBe(100000);
  });
});
