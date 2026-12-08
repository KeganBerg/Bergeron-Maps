import { describe, expect, it } from 'vitest';
import {
<<<<<<< HEAD
  billingRows,
  billingStatus,
  canDeleteCompany,
  day,
  money,
  stripeCustomerUrl,
=======
  addedNote,
  billingRows,
  billingStatus,
  day,
  money,
  moreLocationsSummary,
  readMoreLocations,
>>>>>>> origin/main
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

<<<<<<< HEAD
describe('deleting a paid company', () => {
  it('links to the customer in Stripe', () => {
    expect(stripeCustomerUrl('cus_123')).toBe('https://dashboard.stripe.com/customers/cus_123');
  });

  it('needs the Stripe cancellation ticked for a paid company, and the name either way', () => {
    expect(canDeleteCompany('Company', 'Company', true, false)).toBe(false);
    expect(canDeleteCompany('Company', 'Company', true, true)).toBe(true);
    expect(canDeleteCompany('Company', 'Company', false, false)).toBe(true);
    expect(canDeleteCompany('Compan', 'Company', true, true)).toBe(false);
=======
describe('buying more locations', () => {
  it('reads only a whole number from 1 to 20', () => {
    expect(readMoreLocations('3')).toBe(3);
    expect(readMoreLocations(' 20 ')).toBe(20);
    for (const bad of ['0', '21', '1.5', '', 'two']) expect(readMoreLocations(bad)).toBeNull();
  });

  it('says what it costs today and each month, and when the monthly fee starts', () => {
    const dec7 = Date.UTC(2026, 11, 7, 17);
    expect(moreLocationsSummary(2, dec7)).toBe(
      '2 more locations: $5,000 today for setup (non-refundable), then $1,000 a month from January 6, 2027.',
    );
    expect(moreLocationsSummary(1, dec7)).toMatch(/^1 more location: \$2,500 today/);
  });

  it('confirms the purchase on the way back from Stripe', () => {
    expect(addedNote('2')).toBe(
      'Payment received. Room for 2 more locations is added within a minute: open Sites and people to add them by name.',
    );
    expect(addedNote('1')).toMatch(/Room for 1 more location is added.*add it by name/);
    expect(addedNote(null)).toBeNull();
    expect(addedNote('lots')).toBeNull();
>>>>>>> origin/main
  });
});
