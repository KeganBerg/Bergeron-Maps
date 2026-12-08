import { useTr } from '../i18n/appText';
import { T } from '../i18n/T';
import { useState } from 'react';
import {
  EMPTY_SALE,
  INVOICE_DUE_DAYS,
  SALE_BUSINESS_TYPES,
  invoiceSentNote,
  saleProblem,
  saleSummary,
  type SaleForm,
  type SaleWay,
} from '../model/newSale';
import type { ToolStatus } from './AdminTools';
import { emailInvoice, takePaymentNow } from './sale';

/**
 * New sale (All accounts): the order filled in once, then paid on this device on Stripe's page,
 * or invoiced by email. Nothing opens until the customer pays; the webhook then opens the account
 * (or adds the locations to the customer's existing one) and starts the monthly plan.
 */
export function NewSalePanel({ setNote, setError }: Pick<ToolStatus, 'setNote' | 'setError'>) {
  const t = useTr();
  const [form, setForm] = useState<SaleForm>(EMPTY_SALE);
  const [busy, setBusy] = useState<SaleWay | null>(null);
  const [sent, setSent] = useState<{ note: string; url: string } | null>(null);
  // One id per filled-in order, so a second tap on "Email an invoice" can't send a second invoice.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const set = (k: Exclude<keyof SaleForm, 'agreed'>) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setRequestId(crypto.randomUUID());
  };
  const summary = saleSummary(form);

  const go = async (way: SaleWay) => {
    const problem = saleProblem(form, way);
    if (problem) return setError(problem);
    setBusy(way);
    setError(null);
    setNote(null);
    setSent(null);
    if (way === 'checkout') {
      const failed = await takePaymentNow(form);
      // On success the browser is already leaving for Stripe; keep the button busy until it does.
      if (failed) {
        setError(failed);
        setBusy(null);
      }
      return;
    }
    const r = await emailInvoice(form, requestId);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    // Kept in the panel (not a passing toast), with the invoice link, so it can be read out or copied.
    setSent({ note: invoiceSentNote(form, r.number, r.amountDue), url: r.url });
  };

  return (
    <section className="panel-card" data-testid="new-sale">
      <h3>{t('New sale')}</h3>
      <p className="muted small">
        {t(
          'For a sale in person or over the phone. Take payment now on Stripe’s page, or email an invoice. Paying opens the account, or adds the locations if this email already has one, and starts the monthly fee 30 days later.',
        )}
      </p>
      <form
        className="setup-company"
        onSubmit={(e) => {
          e.preventDefault();
          void go('checkout');
        }}
      >
        <label className="stack">
          {t('Company name')}
          <input
            value={form.company}
            onChange={set('company')}
            placeholder={t('Company')}
            maxLength={120}
            data-testid="sale-company"
          />
        </label>
        <label className="stack">
          {t('Contact name')}
          <input value={form.name} onChange={set('name')} maxLength={200} data-testid="sale-name" />
        </label>
        <label className="stack">
          {t('Contact email')}
          <input
            type="email"
            value={form.email}
            onChange={set('email')}
            placeholder="lead@company.com"
            data-testid="sale-email"
          />
        </label>
        <label className="stack">
          {t('Locations')}
          <input
            type="number"
            min={1}
            value={form.locations}
            onChange={set('locations')}
            data-testid="sale-locations"
          />
        </label>
        <label className="stack">
          {t('Term')}
          <select value={form.term} onChange={set('term')} data-testid="sale-term">
            <option value="12">{t('12 months')}</option>
            <option value="6">{t('6 months')}</option>
          </select>
        </label>
        <label className="stack">
          {t('Business type')}
          <select value={form.businessType} onChange={set('businessType')} data-testid="sale-type">
            <option value="">{t('Not given')}</option>
            {SALE_BUSINESS_TYPES.map(([key, label]) => (
              <option key={key} value={key}>
                {t(label)}
              </option>
            ))}
          </select>
        </label>
        <label className="stack">
          {t('Invoice due in')}
          <select value={form.dueDays} onChange={set('dueDays')} data-testid="sale-due">
            {INVOICE_DUE_DAYS.map((d) => (
              <option key={d} value={d}>
                {t.n(Number(d), '{n} day', '{n} days')}
              </option>
            ))}
          </select>
        </label>
        <label className="check" data-testid="sale-agree">
          <input
            type="checkbox"
            checked={form.agreed}
            onChange={(e) => setForm((f) => ({ ...f, agreed: e.target.checked }))}
          />
          <span>
            <T
              text="The customer read the {agreement} and agrees for their company, including the fixed term that renews automatically. Needed to take payment now; an invoice is accepted by paying it."
              agreement={
                <a href="/customer-agreement/" target="_blank" rel="noreferrer">
                  {t('Customer Agreement')}
                </a>
              }
            />
          </span>
        </label>
        {summary && (
          <p className="muted small" data-testid="sale-summary">
            {summary}
          </p>
        )}
        <div className="site-actions">
          <button className="btn primary" disabled={busy !== null} data-testid="sale-checkout">
            {busy === 'checkout' ? t('Opening…') : t('Take payment now')}
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy !== null}
            onClick={() => void go('invoice')}
            data-testid="sale-invoice"
          >
            {busy === 'invoice' ? t('Sending…') : t('Email an invoice')}
          </button>
        </div>
      </form>
      {sent && (
        <p className="small" role="status" data-testid="sale-sent">
          {sent.note}{' '}
          {sent.url && (
            <a href={sent.url} target="_blank" rel="noreferrer" data-testid="sale-invoice-link">
              {t('Open the invoice')}
            </a>
          )}
        </p>
      )}
    </section>
  );
}
