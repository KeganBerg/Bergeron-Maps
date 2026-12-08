import { useTr } from '../i18n/appText';
import type { AdminCompany } from '../model/adminAccounts';
import { companyFacts, companyStatus, lastActiveText } from '../model/adminStatus';
import { navigate } from '../router';

/**
 * All accounts' companies, one row each: status, sites against the contract, people, live maps,
 * when anyone last signed in, and Open maps. A row opens the company in the side panel; its name
 * is the link, so keyboards and screen readers get a plain link to follow.
 */
export function AdminTable({
  companies,
  shownId,
  onOpenMaps,
  onPick,
}: {
  companies: AdminCompany[];
  shownId: string | null;
  onOpenMaps: (companyId: string) => void;
  onPick: () => void;
}) {
  const t = useTr();
  return (
    <div className="admin-table-wrap">
      <table className="admin-table" aria-label={t('Companies')}>
        <thead>
          <tr>
            <th scope="col">{t('Company')}</th>
            <th scope="col">{t('Status')}</th>
            <th scope="col" className="num">
              {t('Sites')}
            </th>
            <th scope="col" className="num">
              {t('People')}
            </th>
            <th scope="col" className="num">
              {t('Live maps')}
            </th>
            <th scope="col" className="col-last">
              {t('Last active')}
            </th>
            <th scope="col" className="row-actions">
              <span className="sr-only">{t('Actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {companies.map((c) => {
            const status = companyStatus(c);
            const facts = companyFacts(c);
            const on = shownId === c.id;
            const href = `#/admin?company=${c.id}`;
            return (
              <tr
                key={c.id}
                className={on ? 'on' : undefined}
                onClick={(e) => {
                  // The name link and the buttons handle their own clicks.
                  if ((e.target as HTMLElement).closest('a, button')) return;
                  onPick();
                  navigate(`/admin?company=${c.id}`);
                }}
              >
                <th scope="row">
                  <a
                    href={href}
                    onClick={onPick}
                    aria-current={on ? 'page' : undefined}
                    data-testid={`admin-pick-${c.name}`}
                  >
                    {c.name}
                  </a>
                  {!!c.requests?.length && (
                    <span
                      className="nav-count"
                      aria-label={t('{length} manager requests waiting', { length: c.requests.length })}
                    >
                      {c.requests.length}
                    </span>
                  )}
                </th>
                <td>
                  <span className={`status-tag ${status.tone}`} data-testid={`admin-status-${c.name}`}>
                    {status.label}
                  </span>
                </td>
                <td className="num">{facts.sites}</td>
                <td className="num">{facts.people}</td>
                <td className="num">{facts.liveMaps}</td>
                <td className="muted col-last">{lastActiveText(facts.lastActive)}</td>
                <td className="row-actions">
                  <button className="btn small" onClick={() => onOpenMaps(c.id)}>
                    {t('Open maps')}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
