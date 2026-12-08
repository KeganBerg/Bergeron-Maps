/**
 * "2 of 3 contracted sites." under the site list, and at the limit, how to get room for another:
 * buy more locations on the Billing page (account leads, once live payments are on) or ask
 * Bergeron Maps.
 */
export function SiteLimit({ count, max, canBuy }: { count: number; max: number; canBuy: boolean }) {
  return (
    <p className="muted small" data-testid="site-limit">
      {count} of {max} contracted {max === 1 ? 'site' : 'sites'}.
      {count >= max &&
        (canBuy
          ? ' To add a site, buy more locations under Billing.'
          : ' To add a site, contact Bergeron Maps to update your contract.')}
    </p>
  );
}
