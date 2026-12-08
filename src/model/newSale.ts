import { msg, tn, tr } from '../i18n/appText';
import { MONTHLY_FEE_CENTS, SETUP_FEE_CENTS, money } from './billing';

/**
 * New sale in All accounts: an admin selling in person or over the phone fills in the order once,
 * then either opens Stripe's payment page right there ("Take payment now", the same Checkout as
 * the purchase page) or has Stripe email the customer an invoice ("Email an invoice",
 * worker/invoices.js). Either way, paying opens the account and starts the normal monthly plan.
 */
export interface SaleForm {
  company: string;
  name: string;
  email: string;
  locations: string;
  term: '6' | '12';
  businessType: string;
  dueDays: string;
  /** The customer read the Customer Agreement and agreed (needed to take payment on this device). */
  agreed: boolean;
}

export type SaleWay = 'checkout' | 'invoice';

/** The purchase page's business types (worker/orders.js BUSINESS_TYPES), in the order it shows them. */
export const SALE_BUSINESS_TYPES: [string, string][] = [
  ['valet', msg('Valet')],
  ['dealership', msg('Dealership')],
  ['school', msg('School')],
  ['warehouse', msg('Warehouse')],
  ['office', msg('Other')],
];
/** Stripe's payment page sells up to this many at once (MAX_LOCATIONS in worker/orders.js). */
export const MAX_CHECKOUT_LOCATIONS = 20;
/** An invoice may be bigger (MAX_INVOICE_LOCATIONS in worker/invoices.js). */
export const MAX_INVOICE_LOCATIONS = 200;
/** Days the customer has to pay an invoice (DUE_DAYS in worker/invoices.js). */
export const INVOICE_DUE_DAYS = ['7', '14', '30'];

export const EMPTY_SALE: SaleForm = {
  company: '',
  name: '',
  email: '',
  locations: '1',
  term: '12',
  businessType: '',
  dueDays: '14',
  agreed: false,
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** The number of locations typed, or null when it isn't a whole number from 1 up. */
export function saleLocations(form: SaleForm): number | null {
  const n = Number(form.locations.trim());
  return Number.isInteger(n) && n >= 1 ? n : null;
}

/** What still keeps this sale from going through `way`, or null when it's ready. */
export function saleProblem(form: SaleForm, way: SaleWay): string | null {
  if (!form.company.trim()) return tr('Enter the company name.');
  if (!form.name.trim()) return tr('Enter the contact’s name.');
  if (!EMAIL.test(form.email.trim())) return tr('Enter the contact’s email.');
  const n = saleLocations(form);
  const max = way === 'checkout' ? MAX_CHECKOUT_LOCATIONS : MAX_INVOICE_LOCATIONS;
  if (n === null) return tr('Enter how many locations.');
  if (n > max)
    return way === 'checkout'
      ? tr('The payment page takes up to {max} locations. Email an invoice for more.', { max: MAX_CHECKOUT_LOCATIONS })
      : tr('An invoice takes up to {max} locations.', { max: MAX_INVOICE_LOCATIONS });
  // The attorney's rule for taking payment: an affirmative "I agree" first. An invoice is accepted by paying it.
  if (way === 'checkout' && !form.agreed)
    return tr('Have the customer read the Customer Agreement and tick that they agree.');
  return null;
}

/** What the customer pays, in one sentence, for the form as it stands. */
export function saleSummary(form: SaleForm): string {
  const n = saleLocations(form);
  if (n === null) return '';
  const what = tn(n, '{n} location on a {term}-month term', '{n} locations on a {term}-month term', {
    term: form.term,
  });
  return tr('{what}: {setup} setup (non-refundable), then {monthly} a month starting 30 days after they pay.', {
    what,
    setup: money(n * SETUP_FEE_CENTS),
    monthly: money(n * MONTHLY_FEE_CENTS),
  });
}

/** The body for POST /api/checkout. Stripe brings the customer back to the purchase page's thank-you. */
export function checkoutBody(form: SaleForm) {
  return {
    company: form.company.trim(),
    name: form.name.trim(),
    email: form.email.trim(),
    locations: saleLocations(form),
    term: Number(form.term),
    businessType: form.businessType,
    returnPath: '/get-your-map/',
    source: { source: 'in-person sale' },
    agreedToTerms: form.agreed,
  };
}

/** The body for POST /api/send-invoice. `requestId` keeps a double tap from sending two invoices. */
export function invoiceBody(form: SaleForm, requestId: string) {
  return {
    company: form.company.trim(),
    name: form.name.trim(),
    email: form.email.trim(),
    locations: saleLocations(form),
    term: Number(form.term),
    businessType: form.businessType,
    dueDays: Number(form.dueDays),
    requestId,
  };
}

/** The note once Stripe has emailed the invoice. */
export function invoiceSentNote(form: SaleForm, number: string, amountDue: number | null): string {
  const which = number ? tr('Invoice {number}', { number }) : tr('The invoice');
  const sent =
    amountDue === null
      ? tr('{which} is on its way to {email}', { which, email: form.email.trim() })
      : tr('{which} for {amount} is on its way to {email}', {
          which,
          amount: money(amountDue),
          email: form.email.trim(),
        });
  return tr(
    '{sent}, due in {days} days. The account opens as soon as it’s paid, and the monthly charge starts 30 days after that.',
    { sent, days: form.dueDays },
  );
}
