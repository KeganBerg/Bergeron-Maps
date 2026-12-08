import { tn, tr } from '../i18n/appText';
import { appDate, appLocale } from '../i18n/dates';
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
  return new Intl.NumberFormat(appLocale(), {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
}

export function day(seconds: number): string {
  return appDate(seconds * 1000, { month: 'long', day: 'numeric', year: 'numeric' });
}

/** One sentence on where the plan stands, and whether it needs the account lead. */
export function billingStatus(b: BillingFacts): { text: string; tone: BillingTone } {
  if (b.status === 'canceled' || b.status === 'incomplete_expired')
    return {
      text: b.ends ? tr('Your plan ended on {day}.', { day: day(b.ends) }) : tr('Your plan has ended.'),
      tone: 'attention',
    };
  if (b.status === 'past_due')
    return {
      text: tr('Your last payment didn’t go through. Update your card so your maps stay on.'),
      tone: 'attention',
    };
  if (b.status === 'unpaid')
    return {
      text: tr('Your maps are paused until the payment goes through. Update your card to turn them back on.'),
      tone: 'attention',
    };
  if (b.status === 'incomplete') return { text: tr('Your first payment is still being processed.'), tone: 'ok' };
  if (b.ends) return { text: tr('Your plan is cancelled and ends on {day}.', { day: day(b.ends) }), tone: 'attention' };
  if (b.status === 'trialing' && b.trialEnds)
    return {
      text: tr('Your first month is free. Monthly payments start on {day}.', { day: day(b.trialEnds) }),
      tone: 'ok',
    };
  return { text: tr('Your plan is active and paid up.'), tone: 'ok' };
}

/** The plan in a few labelled lines. */
export function billingRows(b: BillingFacts): BillingRow[] {
  const sites = tn(b.locations, '{n} location', '{n} locations');
  const rows: BillingRow[] = [
    {
      label: tr('Plan'),
      value:
        b.eachMonthly !== null && b.locations > 1
          ? tr('{locations}, {price} a month each', { locations: sites, price: money(b.eachMonthly, b.currency) })
          : sites,
    },
    { label: tr('Monthly total'), value: money(b.monthly, b.currency) },
  ];
  if (b.next) rows.push({ label: tr('Next payment'), value: day(b.next) });
  else if (b.ends) rows.push({ label: tr('Ends'), value: day(b.ends) });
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

/**
 * Prices for more locations bought on the Billing page, in cents: the same as the purchase page
 * (site/get-your-map/page.js) and the Stripe prices behind both. Stripe's own page shows the
 * final amounts before anyone pays; these only describe them.
 */
export const SETUP_FEE_CENTS = 250000;
export const MONTHLY_FEE_CENTS = 50000;
/** The most locations one purchase from the Billing page may add (MAX_LOCATIONS in worker/orders.js). */
export const MAX_MORE_LOCATIONS = 20;

/** Reads the number typed for more locations: a whole number from 1 to MAX_MORE_LOCATIONS, or null. */
export function readMoreLocations(text: string): number | null {
  const n = Number(text.trim());
  return Number.isInteger(n) && n >= 1 && n <= MAX_MORE_LOCATIONS ? n : null;
}

/** What buying `n` more locations costs, in one sentence. The monthly fee starts 30 days later. */
export function moreLocationsSummary(n: number, now = Date.now()): string {
  const starts = day(Math.floor(now / 1000) + 30 * 86400);
  return tn(
    n,
    '{n} more location: {setup} today for setup (non-refundable), then {monthly} a month from {starts}.',
    '{n} more locations: {setup} today for setup (non-refundable), then {monthly} a month from {starts}.',
    { setup: money(n * SETUP_FEE_CENTS), monthly: money(n * MONTHLY_FEE_CENTS), starts },
  );
}

/** The note after Stripe brings the account lead back from paying for more locations (?added=N). */
export function addedNote(added: string | null): string | null {
  const n = added === null ? null : readMoreLocations(added);
  if (n === null) return null;
  return tn(
    n,
    'Payment received. Room for {n} more location is added within a minute: open Sites and people to add it by name.',
    'Payment received. Room for {n} more locations is added within a minute: open Sites and people to add them by name.',
  );
}
