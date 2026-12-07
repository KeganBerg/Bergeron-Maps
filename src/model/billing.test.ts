import { describe, expect, it } from 'vitest';
import {
  billingRows,
  billingStatus,
  canDeleteCompany,
  day,
  money,
  stripeCustomerUrl,
  type BillingFacts,
} from './billing';

const JAN_3 = Date.UTC(2027, 0, 3, 17) / 1000;
const plan = (over: Partial<BillingFacts> = {}): BillingFacts => ({
  status: 'active',
  locations: 3,
  eachMonthly: 50000,
  monthly: 150000,
  currency: 'usd',
  trialEnds: null,
  next: JAN_3,
  ends: null,
  ...over,
});

describe('billing page wording', () => {
  it('writes money and dates the way people read them', () => {
    expect(money(150000)).toBe('$1,500');
    expect(money(49950)).toBe('$499.50');
    expect(day(JAN_3)).toBe('January 3, 2027');
  });

  it('lists the plan, the monthly total and the next payment', () => {
    expect(billingRows(plan())).toEqual([
      { label: 'Plan', value: '3 locations, $500 a month each' },
      { label: 'Monthly total', value: '$1,500' },
      { label: 'Next payment', value: 'January 3, 2027' },
    ]);
    expect(billingRows(plan({ locations: 1, monthly: 50000 }))[0].value).toBe('1 location');
  });

  it('says when the free first month ends, quietly', () => {
    expect(billingStatus(plan({ status: 'trialing', trialEnds: JAN_3 }))).toEqual({
      text: 'Your first month is free. Monthly payments start on January 3, 2027.',
      tone: 'ok',
    });
    expect(billingStatus(plan()).tone).toBe('ok');
  });

  it('asks for the card when a payment failed, and names the end date of a cancelled plan', () => {
    expect(billingStatus(plan({ status: 'past_due' }))).toMatchObject({
      tone: 'attention',
      text: expect.stringContaining('Update your card'),
    });
    expect(billingStatus(plan({ status: 'unpaid' })).text).toContain('paused');
    const cancelled = plan({ next: null, ends: JAN_3 });
    expect(billingStatus(cancelled).text).toBe('Your plan is cancelled and ends on January 3, 2027.');
    expect(billingRows(cancelled)[2]).toEqual({ label: 'Ends', value: 'January 3, 2027' });
    expect(billingStatus(plan({ status: 'canceled', next: null, ends: JAN_3 })).text).toBe(
      'Your plan ended on January 3, 2027.',
    );
  });
});

describe('deleting a paid company', () => {
  it('links to the customer in Stripe', () => {
    expect(stripeCustomerUrl('cus_123')).toBe('https://dashboard.stripe.com/customers/cus_123');
  });

  it('needs the Stripe cancellation ticked for a paid company, and the name either way', () => {
    expect(canDeleteCompany('Company', 'Company', true, false)).toBe(false);
    expect(canDeleteCompany('Company', 'Company', true, true)).toBe(true);
    expect(canDeleteCompany('Company', 'Company', false, false)).toBe(true);
    expect(canDeleteCompany('Compan', 'Company', true, true)).toBe(false);
  });
});
