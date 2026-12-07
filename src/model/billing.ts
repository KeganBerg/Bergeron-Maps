/**
 * What the Billing page says about a company's plan, from the facts worker/billing.js reads off
 * its Stripe subscription. Kept here, not in the page, so every wording has a test.
 */
export interface BillingFacts {
  /** Stripe's subscription status: trialing, active, past_due, unpaid, canceled, … */
  status: string;
  locations: number;
  /** Cents a month for one location, when Stripe gives a single price. */
  eachMonthly: number | null;
  /** Cents a month for the whole company. */
  monthly: number;
  currency: string;
  /** Unix seconds. The end of the free first month, while it lasts. */
  trialEnds: number | null;
  /** Unix seconds. The next monthly payment. */
  next: number | null;
  /** Unix seconds. The plan stops (or stopped) on this day. */
  ends: number | null;
}

export interface BillingRow {
  label: string;
  value: string;
}

/** How sure the page is that everything is fine: a quiet note, or one that asks for the card. */
export type BillingTone = 'ok' | 'attention';

export function money(cents: number, currency = 'usd'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
}

export function day(seconds: number): string {
  return new Date(seconds * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

/** One sentence on where the plan stands, and whether it needs the account lead. */
export function billingStatus(b: BillingFacts): { text: string; tone: BillingTone } {
  if (b.status === 'canceled' || b.status === 'incomplete_expired')
    return { text: b.ends ? `Your plan ended on ${day(b.ends)}.` : 'Your plan has ended.', tone: 'attention' };
  if (b.status === 'past_due')
    return { text: 'Your last payment didn’t go through. Update your card so your maps stay on.', tone: 'attention' };
  if (b.status === 'unpaid')
    return {
      text: 'Your maps are paused until the payment goes through. Update your card to turn them back on.',
      tone: 'attention',
    };
  if (b.status === 'incomplete') return { text: 'Your first payment is still being processed.', tone: 'ok' };
  if (b.ends) return { text: `Your plan is cancelled and ends on ${day(b.ends)}.`, tone: 'attention' };
  if (b.status === 'trialing' && b.trialEnds)
    return { text: `Your first month is free. Monthly payments start on ${day(b.trialEnds)}.`, tone: 'ok' };
  return { text: 'Your plan is active and paid up.', tone: 'ok' };
}

/** The plan in a few labelled lines. */
export function billingRows(b: BillingFacts): BillingRow[] {
  const sites = `${b.locations} ${b.locations === 1 ? 'location' : 'locations'}`;
  const rows: BillingRow[] = [
    {
      label: 'Plan',
      value:
        b.eachMonthly !== null && b.locations > 1
          ? `${sites}, ${money(b.eachMonthly, b.currency)} a month each`
          : sites,
    },
    { label: 'Monthly total', value: money(b.monthly, b.currency) },
  ];
  if (b.next) rows.push({ label: 'Next payment', value: day(b.next) });
  else if (b.ends) rows.push({ label: 'Ends', value: day(b.ends) });
  return rows;
}

/**
 * The customer's page in the Stripe Dashboard, where an admin cancels their subscriptions before
 * deleting the company. Stripe opens test-mode customers from the same address once the
 * Dashboard is switched to the sandbox.
 */
export function stripeCustomerUrl(customerId: string): string {
  return `https://dashboard.stripe.com/customers/${encodeURIComponent(customerId)}`;
}

/** Delete Company may go ahead: the name is typed, and a paid company's Stripe billing is cancelled first. */
export function canDeleteCompany(typed: string, name: string, paid: boolean, cancelledInStripe: boolean): boolean {
  return typed.trim() === name && (!paid || cancelledInStripe);
}
