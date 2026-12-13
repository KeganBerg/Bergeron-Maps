import { tr } from '../i18n/appText';
import { checkoutBody, invoiceBody, type SaleForm } from '../model/newSale';
import { supabase } from './client';

/**
 * The two ways New sale goes through (src/model/newSale.ts). Each answers an error to show, or
 * what happened.
 */

/** Opens Stripe's payment page for the customer, on this device. */
export async function takePaymentNow(form: SaleForm): Promise<string | null> {
  try {
    // The admin's sign-in lets the page charge a customer who bought before (worker/stripe.js checkout).
    const { data } = await supabase!.auth.getSession();
    const token = data.session?.access_token;
    const r = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(checkoutBody(form)),
    });
    const body = ((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    if (!r.ok || typeof body.url !== 'string') return String(body.error || tr('The payment page could not be opened.'));
    window.location.assign(body.url);
    return null;
  } catch {
    return tr('The payment page could not be opened. Check your connection.');
  }
}

export type InvoiceResult =
  | { ok: true; number: string; amountDue: number | null; url: string }
  | { ok: false; error: string };

/** Has Stripe email the customer an invoice (worker/invoices.js), signed in as this admin. */
export async function emailInvoice(form: SaleForm, requestId: string): Promise<InvoiceResult> {
  try {
    const { data } = await supabase!.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { ok: false, error: tr('Sign in again first.') };
    const r = await fetch('/api/send-invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(invoiceBody(form, requestId)),
    });
    const body = ((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    if (!r.ok || body.success !== true)
      return { ok: false, error: String(body.error || tr('The invoice could not be sent.')) };
    return {
      ok: true,
      number: String(body.number || ''),
      amountDue: typeof body.amountDue === 'number' ? body.amountDue : null,
      url: String(body.invoiceUrl || ''),
    };
  } catch {
    return { ok: false, error: tr('The invoice could not be sent. Check your connection.') };
  }
}
