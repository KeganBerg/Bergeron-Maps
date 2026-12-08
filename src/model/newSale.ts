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
  ['valet', 'Valet'],
  ['dealership', 'Dealership'],
  ['school', 'School'],
  ['warehouse', 'Warehouse'],
  ['office', 'Other'],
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
  if (!form.company.trim()) return 'Enter the company name.';
  if (!form.name.trim()) return 'Enter the contact’s name.';
  if (!EMAIL.test(form.email.trim())) return 'Enter the contact’s email.';
  const n = saleLocations(form);
  const max = way === 'checkout' ? MAX_CHECKOUT_LOCATIONS : MAX_INVOICE_LOCATIONS;
  if (n === null) return 'Enter how many locations.';
  if (n > max)
    return way === 'checkout'
      ? `The payment page takes up to ${MAX_CHECKOUT_LOCATIONS} locations. Email an invoice for more.`
      : `An invoice takes up to ${MAX_INVOICE_LOCATIONS} locations.`;
  // The attorney's rule for taking payment: an affirmative "I agree" first. An invoice is accepted by paying it.
  if (way === 'checkout' && !form.agreed)
    return 'Have the customer read the Customer Agreement and tick that they agree.';
  return null;
}

/** What the customer pays, in one sentence, for the form as it stands. */
export function saleSummary(form: SaleForm): string {
  const n = saleLocations(form);
  if (n === null) return '';
  const what = `${n} ${n === 1 ? 'location' : 'locations'} on a ${form.term}-month term`;
  return `${what}: ${money(n * SETUP_FEE_CENTS)} setup (non-refundable), then ${money(n * MONTHLY_FEE_CENTS)} a month starting 30 days after they pay.`;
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
  const amount = amountDue === null ? '' : ` for ${money(amountDue)}`;
  const which = number ? `Invoice ${number}` : 'The invoice';
  return `${which}${amount} is on its way to ${form.email.trim()}, due in ${form.dueDays} days. The account opens as soon as it’s paid, and the monthly charge starts 30 days after that.`;
}
