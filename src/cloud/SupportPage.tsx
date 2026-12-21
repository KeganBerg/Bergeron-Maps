import { useTr, msg } from '../i18n/appText';
import { useEffect, useState, type ReactNode } from 'react';
import { AppHeader } from '../home/AppHeader';
import type { TicketStatus } from '../model/supportTicket';
import { navigate } from '../router';
import { allTickets, type TicketWithCompany } from './supportInbox';
import { TicketRow, TicketThread } from './SupportThreads';
import { useScrollFade } from '../ui/useScrollFade';

/** The lists on the page: the ones waiting on us first, since that is the work. */
const FILTERS: { key: 'waiting' | 'all' | TicketStatus; label: string }[] = [
  { key: 'waiting', label: msg('Needs a reply') },
  { key: 'answered', label: msg('Waiting on the customer') },
  { key: 'closed', label: msg('Closed') },
  { key: 'all', label: msg('All') },
];
type Filter = (typeof FILTERS)[number]['key'];

const matches = (t: TicketWithCompany, f: Filter) =>
  f === 'all' ? true : f === 'waiting' ? t.status === 'open' : t.status === f;

/**
 * Support tickets, for Bergeron Maps admins: every ticket a customer sent from Help and support, as a
 * list beside the open thread (#/support/<ticket id>, so the link in the ticket email opens it). A reply
 * here shows in the customer's My tickets with a red count and is emailed to them (worker/support.js).
 * There is no search box on purpose: customers' emails must never be searchable.
 */
export function SupportPage({ nav, account, ticket }: { nav?: ReactNode; account?: ReactNode; ticket?: string }) {
  const t = useTr();
  const [tickets, setTickets] = useState<TicketWithCompany[] | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<Filter>('waiting');
  const filterRow = useScrollFade<HTMLDivElement>();
  const load = () =>
    allTickets()
      .then((t) => {
        setTickets(t);
        setError(false);
      })
      .catch(() => setError(true));
  useEffect(() => {
    void load();
  }, []);

  const shown = tickets?.find((t) => t.id === ticket);
  const list = (tickets ?? []).filter((t) => matches(t, filter) || t.id === ticket);
  const where = (t: TicketWithCompany) => [t.company_name, t.site_name].filter(Boolean).join(', ');

  return (
    <div className="home">
      <AppHeader nav={nav}>{account}</AppHeader>
      <main className={`home-main support-page${shown ? ' has-thread' : ''}`} data-testid="support-page">
        <div className="page-head">
          <h2>{t('Support tickets')}</h2>
        </div>
        <div className="support-layout">
          <section className="support-list" aria-label={t('Tickets')}>
            <div className="admin-filters" ref={filterRow} role="group" aria-label={t('Show')}>
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={filter === f.key ? 'on' : undefined}
                  aria-pressed={filter === f.key}
                  onClick={() => setFilter(f.key)}
                  data-testid={`support-filter-${f.key}`}
                >
                  {t(f.label)}{' '}
                  <span className="muted">{tickets ? tickets.filter((t) => matches(t, f.key)).length : ''}</span>
                </button>
              ))}
            </div>
            {error && (
              <p className="error-text" role="alert">
                {t('The tickets couldn’t be loaded. Check your connection and try again.')}
              </p>
            )}
            {tickets === null && !error && <p className="muted">{t('Loading…')}</p>}
            {tickets && list.length === 0 && (
              <p className="muted" data-testid="support-empty">
                {filter === 'waiting' ? t('Nothing waiting. Every ticket has a reply.') : t('No tickets here.')}
              </p>
            )}
            <div className="ticket-list">
              {list.map((t) => (
                <TicketRow
                  key={t.id}
                  ticket={t}
                  side="support"
                  extra={`${t.urgency === 'Normal' ? '' : `${t.urgency}, `}${where(t)}`}
                  current={t.id === ticket}
                  onOpen={() => navigate(`/support/${t.id}`)}
                />
              ))}
            </div>
          </section>
          {shown && (
            <section className="panel-card support-thread" aria-label={t('Ticket #{number}', { number: shown.number })}>
              <a href="#/support" className="link back-link support-back">
                {t('All tickets')}
              </a>
              <TicketThread
                ticket={shown}
                side="support"
                meta={`${where(shown)}, ${shown.email}, ${shown.topic}${shown.urgency === 'Normal' ? '' : `, ${shown.urgency}`}`}
                onChanged={() => void load()}
              />
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
