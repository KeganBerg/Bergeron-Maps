import { useTr } from '../i18n/appText';
import { useState } from 'react';
import { MAX_MORE_LOCATIONS, moreLocationsSummary, readMoreLocations } from '../model/billing';
import { buyMoreLocations } from './billing';

/**
 * The account lead buys more locations from the Billing page: how many, what that costs, then
 * Stripe's own payment page. Once it's paid, the company's site limit goes up by that many
 * (worker/accounts.js) and they add each site by name under Sites and people.
 */
export function AddLocations({ companyId }: { companyId: string }) {
  const t = useTr();
  const [count, setCount] = useState('1');
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = readMoreLocations(count);

  const buy = async () => {
    if (n === null) return;
    setOpening(true);
    setError(null);
    const problem = await buyMoreLocations(companyId, n);
    // On success the browser is already leaving for Stripe; keep the button busy until it does.
    if (problem) {
      setError(problem);
      setOpening(false);
    }
  };

  return (
    <section className="panel-card billing-card" data-testid="add-locations">
      <h3>{t('Add locations')}</h3>
      <form
        className="billing-add"
        onSubmit={(e) => {
          e.preventDefault();
          void buy();
        }}
      >
        <label className="stack">
          {t('How many more locations?')}
          <input
            type="number"
            min={1}
            max={MAX_MORE_LOCATIONS}
            value={count}
            onChange={(e) => setCount(e.target.value)}
            aria-describedby="add-locations-price"
            data-testid="add-locations-count"
          />
        </label>
        <p className="muted" id="add-locations-price">
          {n === null
            ? t('Choose from 1 to {MAXMORELOCATIONS}. For more, call us.', { MAXMORELOCATIONS: MAX_MORE_LOCATIONS })
            : moreLocationsSummary(n)}
        </p>
        <button className="btn primary" disabled={n === null || opening} data-testid="add-locations-buy">
          {opening ? t('Opening…') : t('Continue to secure payment')}
        </button>
      </form>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
