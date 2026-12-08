import { appDate } from '../i18n/dates';
import { useTr } from '../i18n/appText';
import { useState } from 'react';
import { accessText, type AdminCompany, type AdminPerson, type AdminSite } from '../model/adminAccounts';
import { companyTodos } from '../model/adminStatus';
import { limitInMb, pictureSpaceLine } from '../model/pictureSpace';
import { Icon } from '../ui/icons';
import { useMotionGroup } from '../ui/motion';
import { MoreMenu } from '../ui/MoreMenu';
import { supabase } from './client';
import { RenameForm } from './rename';
import { WhiteLabelSwitch } from './WhiteLabelSwitch';
import { shortLink, siteLink } from './TeamPage';
import { openMapChoices, siteReview, type ReviewMap, type SiteReview } from '../model/siteReview';

export const when = (iso: string | null) =>
  iso ? appDate(iso, { month: 'short', day: 'numeric', year: 'numeric' }) : null;

/**
 * All accounts, detail pane: one company's contract, manager requests, sites
 * and people, with the admin's actions on each. Changes go through `act`,
 * which shows the result and reloads the page's data.
 */
export function AdminCompanyPane({
  company: c,
  maps,
  email,
  working,
  act,
  onRenamed,
  onOpen,
  onDownload,
  onDeleteSite,
  onDeleteCompany,
  onRemovePerson,
}: {
  company: AdminCompany;
  /** Every company's maps, for the map names and flags under each site and its Open map choices (model/siteReview.ts). */
  maps: (ReviewMap & { id: string })[];
  /** The signed-in admin, who can't remove themselves. */
  email: string;
  /** True while a backup or picture move runs; backup buttons wait for it. */
  working: boolean;
  act: (fn: () => PromiseLike<{ error: unknown }>, ok: string) => Promise<void>;
  onRenamed: (was: string, name: string) => void;
  onOpen: (companyId: string, to?: string) => void;
  onDownload: () => void;
  onDeleteSite: (site: AdminSite) => void;
  onDeleteCompany: () => void;
  onRemovePerson: (person: AdminPerson) => void;
}) {
  const t = useTr();
  const [editing, setEditing] = useState<{
    kind: 'limit' | 'address' | 'pictures';
    id: string;
    value: string;
  } | null>(null);
  const [renaming, setRenaming] = useState<{ kind: 'company' | 'site'; id: string } | null>(null);
  const [adding, setAdding] = useState<{ name: string; address: string } | null>(null);
  const lists = useMotionGroup();
  const renamed = (was: string, name: string) => {
    setRenaming(null);
    onRenamed(was, name);
  };
  const full = c.max_sites != null && c.sites.length >= c.max_sites;

  // What this company still needs, most pressing first (model/adminStatus.ts).
  const todos = companyTodos(c);
  return (
    <section className="admin-company" data-testid={`admin-company-${c.name}`} aria-label={c.name}>
      <div className="admin-company-head">
        {renaming?.kind === 'company' ? (
          <RenameForm
            kind="company"
            id={c.id}
            current={c.name}
            onDone={(n) => renamed(c.name, n)}
            onCancel={() => setRenaming(null)}
          />
        ) : (
          <h3>
            {c.name}{' '}
            <button
              className="link rename-link"
              onClick={() => setRenaming({ kind: 'company', id: c.id })}
              data-testid={`rename-company-${c.name}`}
            >
              {t('Rename')}
            </button>
          </h3>
        )}
        <span className="site-actions">
          <button className="btn small" onClick={() => onOpen(c.id, '/team')}>
            {t('Sites & people')}
          </button>
          <button className="btn small primary" onClick={() => onOpen(c.id)}>
            {t('Open maps')}
          </button>
        </span>
      </div>
      <p className="muted small admin-contract">
        {t('Set up {when},', { when: when(c.created_at) ?? '' })}{' '}
        {editing?.kind === 'limit' ? (
          <form
            className="link-edit"
            onSubmit={(e) => {
              e.preventDefault();
              setEditing(null);
              void act(
                () =>
                  supabase!.rpc('set_site_limit', {
                    p_company: c.id,
                    p_max_sites: editing.value.trim() ? Number(editing.value) : null,
                  }),
                t('Site limit for {name} saved.', { name: c.name }),
              );
            }}
          >
            {/* The number of sites (locations) the company paid for: it can't add more than this. Empty means no limit. */}
            <label className="limit-label">
              {t('Sites in contract')}
              <input
                type="number"
                min={1}
                autoFocus
                value={editing.value}
                onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                placeholder={t('No limit')}
                data-testid="limit-input"
              />
            </label>
            <button className="btn small primary">{t('Save')}</button>
            <button type="button" className="btn small" onClick={() => setEditing(null)}>
              {t('Cancel')}
            </button>
          </form>
        ) : (
          <>
            {c.max_sites == null
              ? t.n(c.sites.length, '{n} site, no site limit set', '{n} sites, no site limit set')
              : t('{length} of {maxsites} contracted sites', { length: c.sites.length, maxsites: c.max_sites })}{' '}
            <button
              className="link"
              onClick={() => setEditing({ kind: 'limit', id: c.id, value: c.max_sites?.toString() ?? '' })}
              data-testid={`edit-limit-${c.name}`}
            >
              {t('Change')}
            </button>
          </>
        )}
      </p>
      {c.picture_space && (
        <p className="muted small admin-contract" data-testid="picture-space">
          {editing?.kind === 'pictures' ? (
            <form
              className="link-edit"
              onSubmit={(e) => {
                e.preventDefault();
                setEditing(null);
                void act(
                  () => supabase!.rpc('set_picture_space', { p_company: c.id, p_mb: Number(editing.value) }),
                  t('Picture space for {name} saved.', { name: c.name }),
                );
              }}
            >
              {/* Storage for this company's map pictures. New pictures are refused once it is used up. */}
              <label className="limit-label">
                {t('Picture space in MB')}
                <input
                  type="number"
                  min={1}
                  max={10240}
                  required
                  autoFocus
                  value={editing.value}
                  onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                  data-testid="picture-space-input"
                />
              </label>
              <button className="btn small primary">{t('Save')}</button>
              <button type="button" className="btn small" onClick={() => setEditing(null)}>
                {t('Cancel')}
              </button>
            </form>
          ) : (
            <>
              {pictureSpaceLine(c.picture_space)}{' '}
              <button
                className="link"
                onClick={() => setEditing({ kind: 'pictures', id: c.id, value: String(limitInMb(c.picture_space!)) })}
                data-testid={`edit-picture-space-${c.name}`}
              >
                {t('Change')}
              </button>
            </>
          )}
        </p>
      )}
      <WhiteLabelSwitch key={c.id} companyId={c.id} companyName={c.name} act={act} />

      {todos.length > 0 && (
        <div className="panel-card admin-todos" data-testid="admin-todos">
          <h4>{t('To do')}</h4>
          <ul>
            {todos.map((t) => (
              <li key={t.key}>
                <Icon name="alert" size={16} />
                <span>
                  <strong>{t.title}</strong>
                  <span className="muted small">{t.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!!c.requests?.length && (
        <div className="panel-card">
          <h4>{t('Manager requests')}</h4>
          <ul className="people" ref={lists(`${c.id}-requests`)}>
            {c.requests.map((q) => (
              <li key={q.id}>
                <span>
                  <strong>{q.email}</strong>
                  <span className="muted small">
                    {c.sites.find((x) => x.id === q.facility_id)?.name ?? t('A site')}
                    {q.note ? `: “${q.note}”` : ''}
                  </span>
                </span>
                <span className="site-actions">
                  <button
                    className="btn small primary"
                    onClick={() =>
                      void act(
                        () => supabase!.rpc('decide_manager_request', { p_request: q.id, p_approve: true }),
                        t('{email} is now a site manager.', { email: q.email }),
                      )
                    }
                  >
                    {t('Approve')}
                  </button>
                  <button
                    className="btn small"
                    onClick={() =>
                      void act(
                        () => supabase!.rpc('decide_manager_request', { p_request: q.id, p_approve: false }),
                        t('Request from {email} denied.', { email: q.email }),
                      )
                    }
                  >
                    {t('Deny')}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="admin-company-cols">
        <div className="panel-card">
          <h4>{t('Sites')}</h4>
          <ul className="site-list" ref={lists(`${c.id}-sites`)}>
            {c.sites.map((s) => (
              <li key={s.id} data-testid={`admin-site-${s.name}`}>
                <span className="site-name">
                  {renaming?.kind === 'site' && renaming.id === s.id ? (
                    <RenameForm
                      kind="site"
                      id={s.id}
                      current={s.name}
                      others={c.sites.filter((x) => x.id !== s.id).map((x) => x.name)}
                      onDone={(n) => renamed(s.name, n)}
                      onCancel={() => setRenaming(null)}
                    />
                  ) : (
                    <strong>{s.name}</strong>
                  )}
                  {editing?.kind === 'address' && editing.id === s.id ? (
                    <form
                      className="link-edit"
                      onSubmit={(e) => {
                        e.preventDefault();
                        setEditing(null);
                        void act(
                          () => supabase!.rpc('set_site_address', { p_facility: s.id, p_address: editing.value }),
                          t('Address for {name} saved.', { name: s.name }),
                        );
                      }}
                    >
                      <input
                        autoFocus
                        value={editing.value}
                        maxLength={300}
                        onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                        aria-label={t('Site address')}
                        placeholder={t('Street, city, state')}
                      />
                      <button className="btn small primary">{t('Save')}</button>
                      <button type="button" className="btn small" onClick={() => setEditing(null)}>
                        {t('Cancel')}
                      </button>
                    </form>
                  ) : (
                    <span className="muted small">{s.address ?? t('No address yet')}</span>
                  )}
                  <span className="muted small site-url">{shortLink(siteLink(s.slug))}</span>
                  <span className="muted small">
                    {s.public
                      ? t('{maps}, {published} published, {public} public', {
                          maps: t.n(s.maps, '{n} map', '{n} maps'),
                          published: s.published,
                          public: s.public,
                        })
                      : t('{maps}, {published} published', {
                          maps: t.n(s.maps, '{n} map', '{n} maps'),
                          published: s.published,
                        })}
                  </span>
                  <SiteReviewLine review={siteReview(s, maps)} />
                </span>
                <span className="site-actions">
                  <MoreMenu
                    label={t('More for {name}', { name: s.name })}
                    testId={`more-site-${s.name}`}
                    items={[
                      ...openMapChoices(s.id, maps).map((m) => ({
                        label: m.label,
                        onClick: () => onOpen(c.id, `/edit/${m.mapId}`),
                        testId: `open-map-${s.name}-${m.mapId}`,
                      })),
                      {
                        label: t('Rename'),
                        onClick: () => setRenaming({ kind: 'site', id: s.id }),
                        testId: `rename-site-${s.name}`,
                      },
                      {
                        label: s.address ? t('Change address') : t('Add address'),
                        onClick: () => setEditing({ kind: 'address', id: s.id, value: s.address ?? '' }),
                        testId: `address-${s.name}`,
                      },
                      {
                        label: t('Delete site'),
                        danger: true,
                        onClick: () => onDeleteSite(s),
                        testId: `delete-site-${s.name}`,
                      },
                    ]}
                  />
                </span>
              </li>
            ))}
          </ul>
          {adding ? (
            <form
              className="inline-form admin-add-site"
              onSubmit={(e) => {
                e.preventDefault();
                const a = adding;
                setAdding(null);
                void act(
                  () =>
                    supabase!.rpc('add_contract_site', {
                      p_company: c.id,
                      p_name: a.name,
                      p_address: a.address.trim() || null,
                    }),
                  t('{name} added to {name2}.', { name: a.name.trim(), name2: c.name }),
                );
              }}
            >
              <input
                autoFocus
                value={adding.name}
                onChange={(e) => setAdding({ ...adding, name: e.target.value })}
                placeholder={t('Site Name')}
                maxLength={120}
                aria-label={t('Site name')}
              />
              <input
                value={adding.address}
                onChange={(e) => setAdding({ ...adding, address: e.target.value })}
                placeholder={t('Street, city, state')}
                maxLength={300}
                aria-label={t('Site address')}
              />
              <button className="btn small primary" disabled={!adding.name.trim()}>
                {t('Add site')}
              </button>
              <button type="button" className="btn small" onClick={() => setAdding(null)}>
                {t('Cancel')}
              </button>
            </form>
          ) : (
            <button
              className="btn small"
              onClick={() => setAdding({ name: '', address: '' })}
              disabled={full}
              title={full ? t('Every contracted site is set up. Raise the site limit first.') : undefined}
            >
              {t('Add contracted site')}
            </button>
          )}
        </div>

        <div className="panel-card">
          <h4>{t('People')}</h4>
          {c.people.length === 0 ? (
            <p className="muted small">{t('Nobody yet.')}</p>
          ) : (
            <ul className="people" ref={lists(`${c.id}-people`)}>
              {c.people.map((p) => (
                <li key={p.email}>
                  <span>
                    <strong>{p.email}</strong>
                    <span className="muted small">{accessText(p, c.sites)}</span>
                    <span className="muted small">
                      {p.pending
                        ? t('Hasn’t signed in yet')
                        : p.last_sign_in
                          ? t('Last signed in {when}', { when: when(p.last_sign_in) ?? '' })
                          : ''}
                    </span>
                  </span>
                  <span className="site-actions">
                    <MoreMenu
                      label={t('More for {email}', { email: p.email })}
                      testId={`more-${c.name}-${p.email}`}
                      items={
                        p.email.toLowerCase() === email.toLowerCase()
                          ? []
                          : [
                              {
                                label: t('Remove access'),
                                danger: true,
                                onClick: () => onRemovePerson(p),
                                testId: `remove-${c.name}-${p.email}`,
                              },
                            ]
                      }
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Account data: a backup sits beside Delete, the one time it matters most. */}
      <div className="admin-danger">
        <span className="muted small">
          {t('A backup holds the company’s sites, people and maps. Deleting erases all of them and everyone’s access.')}
        </span>
        <span className="site-actions">
          <button className="btn small" disabled={working} onClick={onDownload} data-testid={`backup-${c.name}`}>
            {t('Download backup')}
          </button>
          <button className="btn small danger-text" onClick={onDeleteCompany} data-testid={`delete-company-${c.name}`}>
            {t('Delete company')}
          </button>
        </span>
      </div>
    </section>
  );
}

/** Map names on a site, plus a flag when it might hold a second location (model/siteReview.ts). */
function SiteReviewLine({ review }: { review: SiteReview }) {
  const t = useTr();
  if (!review.mapNames.length && !review.flag) return null;
  return (
    <span className="small site-review">
      {review.flag && <strong className="warning-text">{review.flag}. </strong>}
      {review.mapNames.length > 0 && (
        <span className="muted">{t('Maps: {join}', { join: review.mapNames.join(', ') })}</span>
      )}
    </span>
  );
}
