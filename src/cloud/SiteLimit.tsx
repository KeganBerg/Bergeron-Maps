import { useTr } from '../i18n/appText';
/**
 * "2 of 3 contracted sites." under the site list, and at the limit, how to get room for another:
 * buy more locations on the Billing page (account leads, once live payments are on) or ask
 * Bergeron Maps.
 */
export function SiteLimit({ count, max, canBuy }: { count: number; max: number; canBuy: boolean }) {
  const t = useTr();
  return (
    <p className="muted small" data-testid="site-limit">
      {t.n(max, '{count} of {n} contracted site.', '{count} of {n} contracted sites.', { count })}
      {count >= max &&
        ' ' +
          (canBuy
            ? t('To add a site, buy more locations under Billing.')
            : t('To add a site, contact Bergeron Maps to update your contract.'))}
    </p>
  );
}
