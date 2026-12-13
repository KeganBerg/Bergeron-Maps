import { T } from '../i18n/T';
import { useTr } from '../i18n/appText';
import { useState, type ReactNode } from 'react';
import { AppHeader } from '../home/AppHeader';
import { addedNote, billingRows, billingStatus } from '../model/billing';
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_TEL } from '../support';
import { AddLocations } from './AddLocations';
import { openBillingPortal, type BillingState } from './billing';

/**
 * The account lead's plan: locations, monthly total and next payment, read from Stripe each time
 * (worker/billing.js). Card changes, invoices and cancelling happen on Stripe's own page, so card
 * details never pass through Bergeron Maps.
 */
export function BillingPage({
  companyId,
  companyName,
  state,
  nav,
  account,
  added = null,
}: {
  companyId: string;
  companyName: string;
  state: BillingState & { reload: () => void };
  /** ?added=N on the way back from paying for more locations. */
  added?: string | null;
  nav?: ReactNode;
  account?: ReactNode;
}) {
  const t = useTr();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    setOpening(true);
    setError(null);
    const problem = await openBillingPortal(companyId);
    // On success the browser is already leaving for Stripe; keep the button busy until it does.
    if (problem) {
      setError(problem);
      setOpening(false);
    }
  };
  const b = state.kind === 'on' ? state.billing : null;
  const status = b && billingStatus(b);
  const note = addedNote(added);
  // More locations only while the plan is in good standing: not overdue, paused or ending.
  const canAdd = Boolean(b && status?.tone === 'ok' && b.status !== 'incomplete');

  return (
    <div className="home">
      <AppHeader nav={nav}>{account}</AppHeader>
      <main className="home-main billing" data-testid="billing-page">
        <div className="page-head">
          <h2>
            {t('Billing')} <span className="page-sub">{companyName}</span>
          </h2>
        </div>
        {note && (
          <p className="billing-added" role="status" data-testid="billing-added">
            {note}
          </p>
        )}
        <section className="panel-card billing-card">
          {state.kind === 'loading' && <p className="muted">{t('Loading…')}</p>}
          {state.kind === 'failed' && (
            <>
              <p className="error-text" role="alert">
                {state.error}
              </p>
              <button className="btn" onClick={state.reload}>
                {t('Try again')}
              </button>
            </>
          )}
          {state.kind === 'on' && !b && (
            <p className="muted">{t('Your plan details aren’t ready yet. Check back in a few minutes.')}</p>
          )}
          {b && status && (
            <>
              <p
                className={status.tone === 'attention' ? 'billing-status attention' : 'billing-status'}
                data-testid="billing-status"
              >
                {status.text}
              </p>
              <dl className="billing-rows">
                {billingRows(b).map((r) => (
                  <div key={r.label}>
                    <dt>{r.label}</dt>
                    <dd data-testid={`billing-${r.label.toLowerCase().replace(/\s+/g, '-')}`}>{r.value}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          {(state.kind === 'on' || state.kind === 'failed') && (
            <div className="billing-actions">
              <button
                className="btn primary"
                onClick={() => void open()}
                disabled={opening}
                data-testid="billing-portal"
              >
                {opening ? t('Opening…') : t('Change card or see invoices')}
              </button>
              <p className="muted small">
                {t(
                  'Opens Stripe, our payment company, where you can also download receipts. To end your plan, contact support.',
                )}
              </p>
              {error && (
                <p className="error-text" role="alert">
                  {error}
                </p>
              )}
            </div>
          )}
        </section>
        {canAdd && <AddLocations companyId={companyId} />}
        <p className="muted small billing-help">
          <T
            text="Questions about a payment? Call {phone} or email {email}."
            phone={<a href={`tel:${SUPPORT_TEL}`}>{SUPPORT_PHONE}</a>}
            email={<a href={`mailto:${SUPPORT_EMAIL}?subject=Billing%20question`}>{SUPPORT_EMAIL}</a>}
          />
        </p>
      </main>
    </div>
  );
}
