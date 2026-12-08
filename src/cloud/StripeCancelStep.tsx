import { useTr } from '../i18n/appText';
import { useEffect, useState } from 'react';
import { stripeCustomerUrl } from '../model/billing';
import { supabase } from './client';

/**
 * The company's Stripe customer, for Delete Company: undefined while loading, null when the company
 * wasn't opened by an order (nothing to cancel), or the id (admin_stripe_customer, migration
 * 20261207010000). If the lookup fails the company is treated as paid, so the cancel step still shows.
 */
export function useStripeCustomer(companyId: string | null): string | null | undefined {
  const [customer, setCustomer] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    setCustomer(undefined);
    if (!companyId) return;
    let alive = true;
    void supabase!.rpc('admin_stripe_customer', { p_company: companyId }).then(({ data, error }) => {
      if (alive) setCustomer(error ? 'unknown' : typeof data === 'string' && data ? data : null);
    });
    return () => {
      alive = false;
    };
  }, [companyId]);
  return customer;
}

/**
 * Deleting a company erases it from Bergeron Maps only; Stripe keeps charging until its
 * subscription is cancelled there. So for a paid company the admin cancels in Stripe first and
 * ticks that they did (Kegan's rule, 2026-12-07) before the name can be typed.
 */
export function StripeCancelStep({
  customer,
  companyName,
  done,
  onDone,
}: {
  customer: string;
  companyName: string;
  done: boolean;
  onDone: (done: boolean) => void;
}) {
  const t = useTr();
  return (
    <div className="stripe-cancel-step" data-testid="delete-company-stripe">
      <p>
        <strong>{t('First, cancel their billing in Stripe.')}</strong>{' '}
        {t(
          'Deleting here doesn’t stop Stripe charging {company}. Open the customer, cancel each subscription (now, or at the end of the paid month) and refund anything that needs it.',
          { company: companyName },
        )}
      </p>
      {customer === 'unknown' ? (
        <p className="muted small">
          {t('Their Stripe customer couldn’t be looked up. Search for {companyName} in Stripe.', { companyName })}
        </p>
      ) : (
        <a
          className="btn small"
          href={stripeCustomerUrl(customer)}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="delete-company-stripe-link"
        >
          {t('Open {companyName} in Stripe', { companyName })}
        </a>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={done}
          onChange={(e) => onDone(e.target.checked)}
          data-testid="delete-company-stripe-done"
        />{' '}
        {t('I cancelled their subscription in Stripe')}
      </label>
    </div>
  );
}
