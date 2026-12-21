import { msg, useTr } from '../i18n/appText';
import { T } from '../i18n/T';
import { useEffect, useState } from 'react';
import { AppHeader } from '../home/AppHeader';
import {
  COMPANY_ORDERS,
  sortCompanies,
  type CompanyOrder,
  adminPane,
  describeHit,
  hitTitle,
  searchAccounts,
  KIND_LABEL,
  type AdminCompany,
  type AdminMap,
  type AdminPerson,
  type AdminSite,
  type AdminTool,
  type Hit,
} from '../model/adminAccounts';
import { navigate, useRoute } from '../router';
import { ConfirmDialog, Dialog } from '../ui/Dialog';
import { Icon } from '../ui/icons';
import { useMotion } from '../ui/motion';
import { Toast } from '../ui/Toast';
import { COMPANY_FILTERS, filterCompanies, type CompanyFilter } from '../model/adminStatus';
import { canDeleteCompany } from '../model/billing';
import { AdminCompanyPane } from './AdminCompanyPane';
import { AdminTable } from './AdminTable';
import { lastSeen, loadAdminData, readOrder, saveOrder } from './adminData';
import { openQuickSwitcher } from './QuickSwitcher';
import { BackupsPanel, SetupCompanyPanel } from './AdminTools';
import { NewSalePanel } from './NewSalePanel';
import { StripeCancelStep, useStripeCustomer } from './StripeCancelStep';
import { MaintenancePanel } from './MaintenancePanel';
import { backupCompany, backupFileName, saveFile, serializeBackup } from './backup';
import { removeCompanyImages, runPictureMoveOnce, tidyPicturesDaily } from './mapImages';
import { removeCompanyTicketFiles, tidyTicketFilesDaily } from './ticketFiles';
import { friendly, supabase } from './client';
import { useScrollFade } from '../ui/useScrollFade';

const MAX_HITS = 50;
const TOOL_LABEL: Record<AdminTool, string> = {
  setup: msg('Set up a company'),
  sale: msg('New sale'),
  backups: msg('Backups'),
  maintenance: msg('Scheduled maintenance'),
};

/**
 * Bergeron Maps admins only: every company with its sites and people, and
 * the place to set up a new company. The database refuses this data to
 * anyone else, whatever the browser asks for.
 *
 * Laid out like a mail app: the companies list on the left, the chosen
 * company (or an admin tool) on the right. The choice lives in the link
 * (#/admin?company=<id>, #/admin?tool=backups), so Back works and phones,
 * which show one pane at a time, can go from the list to a company and back.
 */
export function AdminPage({
  nav,
  account,
  email,
  onOpen,
  onCreated,
}: {
  nav?: React.ReactNode;
  account: React.ReactNode;
  email: string;
  onOpen: (companyId: string, to?: string) => void;
  onCreated: () => void;
}) {
  const t = useTr();
  const { query } = useRoute();
  const [data, setData] = useState<AdminCompany[] | null>(() => lastSeen.get(email)?.data ?? null);
  const [maps, setMaps] = useState<AdminMap[]>(() => lastSeen.get(email)?.maps ?? []);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [order, setOrder] = useState<CompanyOrder>(readOrder);
  const [companyFilter, setCompanyFilter] = useState<CompanyFilter>('all');
  const filterRow = useScrollFade<HTMLDivElement>();
  const changeOrder = (o: CompanyOrder) => {
    setOrder(o);
    saveOrder(o);
  };
  const [deletingSite, setDeletingSite] = useState<{ company: AdminCompany; site: AdminSite } | null>(null);
  const [deletingCompany, setDeletingCompany] = useState<AdminCompany | null>(null);
  const stripeCustomer = useStripeCustomer(deletingCompany?.id ?? null);
  const [stripeCancelled, setStripeCancelled] = useState(false);
  const [confirmName, setConfirmName] = useState('');
  const [removing, setRemoving] = useState<{ company: AdminCompany; person: AdminPerson } | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [backedUp, setBackedUp] = useState<Set<string>>(new Set());

  /** Downloads a backup of the given companies (one file). */
  const download = async (companies: AdminCompany[]) => {
    if (working || !companies.length) return;
    setError(null);
    setNote(null);
    try {
      const out = [];
      for (const c of companies) out.push(await backupCompany(supabase!, c, setWorking));
      saveFile(backupFileName(out), serializeBackup(out, email));
      setBackedUp((b) => new Set([...b, ...companies.map((c) => c.id)]));
      setNote(
        companies.length === 1
          ? t('Backup of {name} downloaded. Keep the file somewhere safe; Restore from backup brings it back.', {
              name: companies[0].name,
            })
          : t(
              'Backup of all {length} companies downloaded. Keep the file somewhere safe; Restore from backup brings any of them back.',
              { length: companies.length },
            ),
      );
    } catch (e) {
      setError(t('The backup couldn’t be made: {reason}', { reason: friendly(e) }));
    } finally {
      setWorking(null);
    }
  };

  /** Runs one change, shows its result, and reloads the overview. */
  const act = async (fn: () => PromiseLike<{ error: unknown }>, ok: string) => {
    setError(null);
    setNote(null);
    const r = await fn();
    if (r.error) return setError(friendly(r.error));
    setNote(ok);
    onCreated();
    await load();
  };

  /** After a rename: say so, update the header and menus, and reload the overview. */
  const renamed = async (was: string, name: string) => {
    setError(null);
    setNote(t('{was} is now called {name}.', { was, name }));
    onCreated();
    await load();
  };

  const load = async () => {
    const r = await loadAdminData(email);
    if ('error' in r) return setError(friendly(r.error));
    setData(r.data);
    setMaps(r.maps);
  };
  useEffect(() => {
    void load();
    // Pictures in maps saved before file storage existed move out on their own, in the background, then pictures
    // no map uses are cleared once a day so they stop counting against each company's space (cloud/mapImages.ts).
    void runPictureMoveOnce(supabase!).then(() => tidyPicturesDaily(supabase!));
    void tidyTicketFilesDaily(supabase!); // files on tickets closed 90 days ago (cloud/ticketFiles.ts)
  }, []);

  const q = filter.trim();
  const hits = q && data ? searchAccounts(q, data, maps) : [];
  // The side panel opens only for a company or tool the link names; nothing chosen shows the table alone.
  const picked = data ? adminPane(data, query) : null;
  const pane = picked?.chosen ? picked : null;
  const shownId = pane?.kind === 'company' ? pane.company.id : null;
  const shownTool = pane?.kind === 'tool' ? pane.tool : null;
  const panelTitle = pane?.kind === 'company' ? pane.company.name : shownTool ? t(TOOL_LABEL[shownTool]) : '';
  const status = { working: !!working, setWorking, setNote, setError };
  // A map opens in the editor; anything else opens its company here.
  const go = (h: Hit) => {
    if (h.kind === 'map') return onOpen(h.company.id, h.map.deleted_at ? '/' : `/edit/${h.map.id}`);
    navigate(`/admin?company=${h.company.id}`);
  };
  const motion = useMotion();
  const shown = data ? filterCompanies(sortCompanies(data, order), companyFilter) : [];
  // Moving to another company or tool clears the last result, so it isn't read as being about the new one.
  const clear = () => {
    setNote(null);
    setError(null);
  };

  return (
    <div className="home">
      <AppHeader nav={nav}>{account}</AppHeader>
      <main className={`home-main team admin${pane ? ' has-panel' : ''}`} ref={motion}>
        <div className="page-head admin-head">
          <h2>{t('All accounts')}</h2>
          <a
            href="#/admin?tool=maintenance"
            className={`btn${shownTool === 'maintenance' ? ' on' : ''}`}
            onClick={clear}
            data-testid="admin-tool-maintenance"
          >
            <Icon name="alert" size={16} /> {t('Maintenance')}
          </a>
          <a
            href="#/admin?tool=backups"
            className={`btn${shownTool === 'backups' ? ' on' : ''}`}
            onClick={clear}
            data-testid="admin-tool-backups"
          >
            <Icon name="history" size={16} /> {t('Backups')}
          </a>
          <a
            href="#/admin?tool=sale"
            className={`btn${shownTool === 'sale' ? ' on' : ''}`}
            onClick={clear}
            data-testid="admin-tool-sale"
          >
            <Icon name="card" size={16} /> {t('New sale')}
          </a>
          <a href="#/admin?tool=setup" className="btn primary" onClick={clear} data-testid="admin-tool-setup">
            <Icon name="plus" size={16} /> {t('Set up a company')}
          </a>
        </div>

        <div className="admin-layout">
          <div className="admin-body">
            <div className="admin-bar">
              <div className="admin-search">
                <Icon name="search" size={16} />
                <input
                  type="search"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  onKeyDown={(e) => e.key === 'Escape' && setFilter('')}
                  placeholder={t('Search accounts')}
                  aria-label={t('Search all accounts')}
                  data-testid="admin-search"
                />
                <button
                  type="button"
                  className="kbd-hint"
                  onClick={openQuickSwitcher}
                  title={t('Jump to anything from any page')}
                >
                  <kbd>{t('Ctrl K')}</kbd>
                </button>
              </div>
              {!q && (
                <div className="admin-filters" ref={filterRow} role="group" aria-label={t('Show')}>
                  {COMPANY_FILTERS.map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      className={companyFilter === f.key ? 'on' : undefined}
                      aria-pressed={companyFilter === f.key}
                      onClick={() => setCompanyFilter(f.key)}
                      data-testid={`admin-filter-${f.key}`}
                    >
                      {t(f.label)} <span className="muted">{data ? filterCompanies(data, f.key).length : ''}</span>
                    </button>
                  ))}
                </div>
              )}
              {!q && (
                <select
                  value={order}
                  onChange={(e) => changeOrder(e.target.value as CompanyOrder)}
                  aria-label={t('Sort companies')}
                  data-testid="admin-sort"
                >
                  {COMPANY_ORDERS.map((o) => (
                    <option key={o.key} value={o.key}>
                      {t(o.label)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!pane && error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            <Toast note={note} onClose={() => setNote(null)} />
            {data === null && !error && <p className="muted">{t('Loading…')}</p>}
            {q && data ? (
              <div
                className="search-results"
                role="region"
                aria-label={t('Search results')}
                data-testid="admin-results"
              >
                {hits.length === 0 ? (
                  <p className="muted small">
                    {t('Nothing matches “{q}”. Search looks at company, site and map names and site addresses.', { q })}
                  </p>
                ) : (
                  <ul>
                    {hits.slice(0, MAX_HITS).map((h) => (
                      <li key={h.key}>
                        <button
                          onClick={() => {
                            clear();
                            go(h);
                          }}
                        >
                          <span className={`hit-kind ${h.kind}`}>{t(KIND_LABEL[h.kind])}</span>
                          <span className="hit-text">
                            <strong>{hitTitle(h)}</strong>
                            <span className="muted small">{describeHit(h)}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {hits.length > MAX_HITS && (
                  <p className="muted small">
                    {t('Showing the first {MAXHITS} of {length}. Add more of the name to narrow it down.', {
                      MAXHITS: MAX_HITS,
                      length: hits.length,
                    })}
                  </p>
                )}
              </div>
            ) : (
              data && (
                <>
                  {data.length === 0 && <p className="muted">{t('No companies yet. Set up the first one.')}</p>}
                  {data.length > 0 && shown.length === 0 && (
                    <p className="muted" data-testid="admin-filter-empty">
                      {t('Nothing here. Every company is up and running.')}
                    </p>
                  )}
                  {shown.length > 0 && (
                    <AdminTable companies={shown} shownId={shownId} onOpenMaps={(id) => onOpen(id)} onPick={clear} />
                  )}
                </>
              )
            )}
          </div>
          {pane && data && (
            <aside className="admin-panel" aria-label={panelTitle} data-testid="admin-panel">
              <div className="admin-panel-top">
                <a href="#/admin" className="link back-link admin-back" onClick={clear}>
                  <Icon name="back" size={16} /> {t('All companies')}
                </a>
                <a href="#/admin" className="icon-btn admin-close" aria-label={t('Close')} onClick={clear}>
                  <Icon name="close" size={18} />
                </a>
              </div>
              {error && (
                <p className="error-text" role="alert">
                  {error}
                </p>
              )}
              {working && (
                <p className="muted small" role="status" data-testid="backup-working">
                  {working}…
                </p>
              )}
              {pane.kind === 'company' && (
                <AdminCompanyPane
                  key={pane.company.id}
                  company={pane.company}
                  maps={maps}
                  email={email}
                  working={!!working}
                  act={act}
                  onRenamed={(was, name) => void renamed(was, name)}
                  onOpen={onOpen}
                  onDownload={() => void download([pane.company])}
                  onDeleteSite={(site) => setDeletingSite({ company: pane.company, site })}
                  onDeleteCompany={() => {
                    setConfirmName('');
                    setStripeCancelled(false);
                    setDeletingCompany(pane.company);
                  }}
                  onRemovePerson={(person) => setRemoving({ company: pane.company, person })}
                />
              )}
              {shownTool === 'setup' && (
                <SetupCompanyPanel
                  setNote={setNote}
                  setError={setError}
                  onCreated={async (id) => {
                    onCreated();
                    await load();
                    if (id) navigate(`/admin?company=${id}`);
                  }}
                />
              )}
              {shownTool === 'sale' && <NewSalePanel setNote={setNote} setError={setError} />}
              {shownTool === 'maintenance' && <MaintenancePanel {...status} />}
              {shownTool === 'backups' && (
                <BackupsPanel
                  {...status}
                  data={data}
                  onDownloadAll={() => void download(data)}
                  onRestored={async () => {
                    onCreated();
                    await load();
                  }}
                />
              )}
            </aside>
          )}
        </div>
      </main>

      {deletingSite &&
        (() => {
          const { company: c, site: s } = deletingSite;
          const held = s.maps + (s.trashed ?? 0);
          return held > 0 ? (
            <Dialog
              title={t('{name} still has maps', { name: s.name })}
              onClose={() => setDeletingSite(null)}
              footer={
                <>
                  <button className="btn" onClick={() => setDeletingSite(null)}>
                    {t('Close')}
                  </button>
                  <button
                    className="btn primary"
                    onClick={() => {
                      setDeletingSite(null);
                      onOpen(c.id, `/${s.slug}`);
                    }}
                  >
                    {t('Open its maps')}
                  </button>
                </>
              }
            >
              <p>
                {s.trashed
                  ? t.n(
                      s.maps,
                      'A site can’t be deleted while it holds maps, because deleting it would erase them and their history for good. It has {n} map and {trashed} in Recently deleted.',
                      'A site can’t be deleted while it holds maps, because deleting it would erase them and their history for good. It has {n} maps and {trashed} in Recently deleted.',
                      { trashed: s.trashed },
                    )
                  : t.n(
                      s.maps,
                      'A site can’t be deleted while it holds maps, because deleting it would erase them and their history for good. It has {n} map.',
                      'A site can’t be deleted while it holds maps, because deleting it would erase them and their history for good. It has {n} maps.',
                    )}
              </p>
              <p>
                {t(
                  'Open its maps, then move each one to another site or delete it (and empty it from Recently deleted). Then delete the site.',
                )}
              </p>
            </Dialog>
          ) : (
            <ConfirmDialog
              title={t('Delete {name}?', { name: s.name })}
              confirmLabel={t('Delete site')}
              danger
              onCancel={() => setDeletingSite(null)}
              onConfirm={() => {
                setDeletingSite(null);
                void act(() => supabase!.rpc('admin_delete_site', { p_facility: s.id }), `${s.name} deleted.`);
              }}
              message={
                <p>
                  {t(
                    'Its site link and join code stop working, and it’s taken out of everyone’s access. People who only had this site lose access to {name}.',
                    { name: c.name },
                  )}
                </p>
              }
            />
          );
        })()}

      {deletingCompany && (
        <Dialog
          title={t('Delete {name}?', { name: deletingCompany.name })}
          onClose={() => setDeletingCompany(null)}
          footer={
            <>
              <button className="btn" onClick={() => setDeletingCompany(null)}>
                {t('Cancel')}
              </button>
              <button
                className="btn danger"
                disabled={
                  stripeCustomer === undefined ||
                  !canDeleteCompany(confirmName, deletingCompany.name, stripeCustomer !== null, stripeCancelled)
                }
                data-testid="delete-company-confirm"
                onClick={() => {
                  const c = deletingCompany;
                  setDeletingCompany(null);
                  void act(async () => {
                    const r = await supabase!.rpc('admin_delete_company', {
                      p_company: c.id,
                      p_confirm_name: confirmName,
                    });
                    // Its map pictures and ticket files go too. A backup file keeps its own copy of them.
                    if (!r.error) await removeCompanyImages(supabase!, c.id).catch(() => {});
                    if (!r.error) await removeCompanyTicketFiles(supabase!, c.id).catch(() => {});
                    return r;
                  }, `${c.name} deleted.`);
                }}
              >
                {t('Delete for good')}
              </button>
            </>
          }
        >
          <p>
            {t(
              'This erases {sites}, {maps} with all their versions, every site link and join code, and the access of {people}, who are signed out right away. It can’t be undone except from a backup file.',
              {
                sites: t.n(deletingCompany.sites.length, '{n} site', '{n} sites'),
                maps: t.n(
                  deletingCompany.sites.reduce((sum, s) => sum + s.maps + (s.trashed ?? 0), 0),
                  '{n} map',
                  '{n} maps',
                ),
                people: t.n(deletingCompany.people.length, '{n} person', '{n} people'),
              },
            )}
          </p>
          <p className="backup-before-delete">
            {backedUp.has(deletingCompany.id) ? (
              <span className="ok-inline" data-testid="delete-company-backed-up">
                {t('Backup downloaded. Restore from backup can bring {name} back.', { name: deletingCompany.name })}
              </span>
            ) : (
              <span className="muted small">
                {t('No backup of {name} downloaded yet.', { name: deletingCompany.name })}
              </span>
            )}{' '}
            <button
              className="btn small"
              disabled={!!working}
              onClick={() => void download([deletingCompany])}
              data-testid="delete-company-backup"
            >
              {working
                ? t('Preparing…')
                : backedUp.has(deletingCompany.id)
                  ? t('Download again')
                  : t('Download backup')}
            </button>
          </p>
          {stripeCustomer && (
            <StripeCancelStep
              customer={stripeCustomer}
              companyName={deletingCompany.name}
              done={stripeCancelled}
              onDone={setStripeCancelled}
            />
          )}
          <label className="stack">
            <span>
              <T text="Type {name} to confirm" name={<strong>{deletingCompany.name}</strong>} />
            </span>
            <input
              value={confirmName}
              disabled={stripeCustomer === undefined || (stripeCustomer !== null && !stripeCancelled)}
              onChange={(e) => setConfirmName(e.target.value)}
              autoComplete="off"
              data-testid="delete-company-name"
            />
          </label>
        </Dialog>
      )}

      {removing && (
        <ConfirmDialog
          title={t('Remove {email} from {name}?', { email: removing.person.email, name: removing.company.name })}
          confirmLabel={t('Remove access')}
          danger
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            const { company: c, person: p } = removing;
            setRemoving(null);
            void act(
              () =>
                p.pending || !p.user_id
                  ? supabase!.rpc('cancel_invitation', { p_company: c.id, p_email: p.email })
                  : supabase!.rpc('remove_member', { p_company: c.id, p_user: p.user_id }),
              t('{email} removed from {name}.', { email: p.email, name: c.name }),
            );
          }}
          message={
            <p>
              {t(
                'They lose access right away and are signed out on every device. Their sign-in email isn’t deleted. Access to any other company stays, though they’ll have to sign in again.',
              )}
            </p>
          }
        />
      )}
    </div>
  );
}
