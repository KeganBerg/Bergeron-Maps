import { useTr, tr, msg } from '../i18n/appText';
import { appDate } from '../i18n/dates';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMotion, useMotionGroup } from '../ui/motion';
import { newId } from '../model/ids';
import { MAP_FILE_EXTENSION, MAX_MAP_FILE_BYTES, parseMapFile } from '../storage/mapFile';
import {
  SITE_LIVE_MAPS,
  SITE_MAP_SLOTS,
  TRASH_RETENTION_DAYS,
  type MapRepository,
  type MapSummary,
} from '../storage/repository';
import { preloadEditor } from '../lazyPages';
import { navigate } from '../router';
import { friendly } from '../errors/friendly';
import { ConfirmDialog } from '../ui/Dialog';
import { NewMapDialog } from './NewMapDialog';
import { PublicLinkDialog } from './PublicLinkDialog';
import { FloorSignsDialog } from './FloorSignsDialog';
import { ACCESS_TEXT, mapAccess } from '../model/mapAccess';
import { MapThumb } from './MapThumb';
import { Icon } from '../ui/icons';
import { AppHeader } from './AppHeader';
import { GettingStarted } from './GettingStarted';
import { Welcome } from './Welcome';
import { FIRST_SITE_NAME } from '../model/gettingStarted';

const when = (iso: string) =>
  appDate(iso, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

function groupBySite(maps: MapSummary[], sites: string[] = []): [string, MapSummary[]][] {
  const by = new Map<string, MapSummary[]>(sites.map((s) => [s, []]));
  for (const m of maps) by.set(m.site, [...(by.get(m.site) ?? []), m]);
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b));
}

/**
 * A site's maps laid out in its numbered slots. Maps without a slot (only
 * possible for sites that had more than the limit before slots existed) come
 * after the slots.
 */
function slotLayout(list: MapSummary[]): { slots: (MapSummary | null)[]; extra: MapSummary[] } {
  const slots: (MapSummary | null)[] = Array.from({ length: SITE_MAP_SLOTS }, () => null);
  const extra: MapSummary[] = [];
  for (const m of list) {
    if (m.slot && m.slot <= SITE_MAP_SLOTS && !slots[m.slot - 1]) slots[m.slot - 1] = m;
    else extra.push(m);
  }
  return { slots, extra };
}

const slotsFull = () => tr('All {n} slots are in use. Delete a map to free a slot.', { n: SITE_MAP_SLOTS });

function publishStatus(m: MapSummary): { text: string; tone: string } {
  if (!m.publishedAt) return { text: msg('Draft'), tone: 'draft' };
  if (m.publishedRevision !== m.revision) return { text: msg('Unpublished changes'), tone: 'changes' };
  return { text: msg('Published'), tone: 'live' };
}

const LOCAL_BANNER = msg('Browser-only mode: maps are saved in this browser and nobody else can see them.');

/** What the page last showed for each company's maps, so coming back to Maps draws at once while it reloads. */
const lastSeen = new WeakMap<MapRepository, { maps: MapSummary[]; sites: string[]; trash: MapSummary[] }>();

/**
 * The manager's home: every site they can edit, each with its maps and their
 * publish status. `banner` and `headerExtra` let online mode add the company
 * name, team link and account menu.
 */
export function HomePage({
  repo,
  banner = LOCAL_BANNER,
  headerExtra,
  nav,
  title = msg('Your sites'),
  canAddSite = true,
  gettingStarted = false,
  people = null,
  startNewMap = false,
  company,
}: {
  repo: MapRepository;
  banner?: ReactNode;
  headerExtra?: ReactNode;
  nav?: ReactNode;
  title?: string;
  canAddSite?: boolean;
  /** The account lead's first-steps checklist (online, owners only). */
  gettingStarted?: boolean;
  /** How many people have access to the company, for the checklist's team step. */
  people?: number | null;
  /** Just finished Company setup: open New map for the first site straight away (how to build it is the next question). */
  startNewMap?: boolean;
  /** Online: the company's name, printed on QR signs. */
  company?: string;
}) {
  const t = useTr();
  const [seen] = useState(() => lastSeen.get(repo));
  const [sites, setSites] = useState<string[]>(seen?.sites ?? []);
  const [maps, setMaps] = useState<MapSummary[] | null>(seen?.maps ?? null);
  const motion = useMotion();
  const sitesMotion = useMotion();
  const grids = useMotionGroup();
  const [trash, setTrash] = useState<MapSummary[]>(seen?.trash ?? []);
  const [creating, setCreating] = useState<false | { site?: string; slot?: number }>(false);
  const [trashing, setTrashing] = useState<MapSummary | null>(null);
  const [unpublishing, setUnpublishing] = useState<MapSummary | null>(null);
  const [purging, setPurging] = useState<MapSummary | null>(null);
  const [sharing, setSharing] = useState<MapSummary | null>(null);
  const [signing, setSigning] = useState<MapSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  /** Runs a change, shows what went wrong if it failed, and reloads the list either way. */
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(friendly(e, tr('That didn’t go through. Try again.')));
    }
    await refresh();
  };

  const refresh = async () => {
    try {
      await repo.purgeExpiredTrash();
      // One round trip's wait instead of three: the lists don't depend on each other.
      const [maps, sites, trash] = await Promise.all([repo.listMaps(), repo.listSites?.(), repo.listTrash()]);
      setMaps(maps);
      if (sites) setSites(sites);
      setTrash(trash);
      lastSeen.set(repo, { maps, sites: sites ?? [], trash });
    } catch (e) {
      setError(tr('Your maps couldn’t be loaded. {reason}', { reason: friendly(e, '') }).trim());
      setMaps([]);
    }
  };
  useEffect(() => {
    void refresh();
    // The editor is a separate download: fetch it while the page sits idle, so Edit opens at once.
    if ('requestIdleCallback' in window) window.requestIdleCallback(preloadEditor);
    else setTimeout(preloadEditor, 1500);
    // refresh only on mount
  }, []);

  // The link keeps asking (?start=map) until the dialog is closed, so the page reloading its data
  // right after setup can't lose it. The list remembered from before setup still says
  // FIRST_SITE_NAME, so wait for the fresh one and open New map on the name just saved.
  const firstSite = sites.includes(FIRST_SITE_NAME) ? undefined : sites[0];
  useEffect(() => {
    if (startNewMap && maps?.length === 0 && firstSite) setCreating((c) => c || { site: firstSite });
  }, [startNewMap, maps?.length, firstSite]);

  const copying = useRef(false);
  const copyMap = async (m: MapSummary) => {
    // A double-click on Copy must not make two copies.
    if (copying.current) return;
    copying.current = true;
    try {
      await copyOnce(m);
    } finally {
      copying.current = false;
    }
  };
  const copyOnce = async (m: MapSummary) => {
    setError(null);
    const src = await repo.getMap(m.id).catch(() => null);
    if (!src) {
      setError(
        tr('“{name}” couldn’t be copied. It may have been deleted. Refresh the page and try again.', { name: m.name }),
      );
      return;
    }
    const now = new Date().toISOString();
    const copy = {
      ...structuredClone(src),
      id: newId('map'),
      name: tr('{name} (copy)', { name: src.name }),
      createdAt: now,
      updatedAt: now,
      revision: 0,
    };
    try {
      await repo.createMap(copy, m.site);
    } catch (e) {
      setError(friendly(e));
    }
    await refresh();
  };

  const importing = useRef(false);
  const importFile = async (file: File | undefined) => {
    if (!file || importing.current) return;
    importing.current = true;
    setError(null);
    try {
      if (file.size > MAX_MAP_FILE_BYTES) throw new Error(tr('This file is too large to be a map file.'));
      const doc = parseMapFile(await file.text());
      const stored = await repo.createMap(doc);
      navigate(`/edit/${stored.id}`);
    } catch (e) {
      setError(
        tr('“{name}” couldn’t be imported. {reason}', {
          name: file.name,
          reason: e instanceof Error ? e.message : '',
        }).trim(),
      );
    } finally {
      importing.current = false;
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  return (
    <div className="home">
      <AppHeader nav={nav}>{headerExtra}</AppHeader>

      <main className="home-main" ref={motion}>
        {banner && <div className="notice-banner">{typeof banner === 'string' ? t(banner) : banner}</div>}
        {error && <p className="error-text">{error}</p>}
        <div className="page-head">
          <h2>{t(title)}</h2>
          {canAddSite && (
            <div className="page-actions">
              <button
                className="btn"
                onClick={() => fileInput.current?.click()}
                title={t('Open a map file downloaded from Bergeron Maps')}
                data-testid="import-map"
              >
                {t('Import map file')}
              </button>
              <input
                ref={fileInput}
                type="file"
                accept={`${MAP_FILE_EXTENSION},.json,application/json`}
                hidden
                onChange={(e) => void importFile(e.target.files?.[0])}
                data-testid="import-map-input"
              />
              <button className="btn primary" onClick={() => setCreating({})} data-testid="new-map">
                <Icon name="plus" size={16} /> {t('New site')}
              </button>
            </div>
          )}
        </div>
        {gettingStarted && maps !== null && (
          <Welcome hasMaps={maps.length > 0} onBuild={() => setCreating({ site: sites[0] })} />
        )}
        {gettingStarted && maps !== null && (
          <GettingStarted
            sites={sites}
            maps={maps}
            people={people}
            onBuild={() => setCreating({ site: sites[0] })}
            onSigns={(id) => setSigning(maps.find((m) => m.id === id) ?? null)}
          />
        )}
        {maps === null ? (
          <p className="muted">{t('Loading…')}</p>
        ) : maps.length === 0 && sites.length === 0 ? (
          <div className="empty-state">
            <p>{t('No maps yet. Create your first site map to get started. It takes about a minute.')}</p>
            <button className="btn primary" onClick={() => setCreating({})}>
              {t('Create a map')}
            </button>
          </div>
        ) : (
          <div className="sites" data-testid="map-list" ref={sitesMotion}>
            {groupBySite(maps, sites).map(([site, list]) => {
              const { slots, extra } = slotLayout(list);
              const full = list.length >= SITE_MAP_SLOTS;
              const freeSlot = full ? 0 : slots.findIndex((m) => !m) + 1;
              const live = list.filter((m) => m.publishedAt).length;
              const spaces = list.reduce((n, m) => n + m.spaceCount, 0);
              const card = (m: MapSummary, label: string) => {
                const st = publishStatus(m);
                return (
                  <li key={m.id} className="map-card map-card-filled" data-testid={`slot-${site}-${m.slot ?? 'extra'}`}>
                    <button
                      className="map-open"
                      onClick={() => navigate(`/edit/${m.id}`)}
                      data-testid={`open-${m.name}`}
                    >
                      <MapThumb repo={repo} id={m.id} revision={m.revision} />
                      <span className="card-top">
                        <span className="slot-num">{label}</span>
                        <span className={`pub-pill ${st.tone}`}>{t(st.text)}</span>
                      </span>
                      <strong>{m.name}</strong>
                      <span className="map-meta">
                        {t.n(m.floorCount, '{n} floor', '{n} floors')}, {t.n(m.spaceCount, '{n} space', '{n} spaces')}
                      </span>
                      {repo.setMapPublic && (
                        <span
                          className={`map-access ${mapAccess(m)}`}
                          title={t(ACCESS_TEXT[mapAccess(m)].detail)}
                          data-testid={`access-${m.name}`}
                        >
                          <Icon name={m.isPublic && m.publishedAt ? 'share' : 'lock'} />
                          {t(ACCESS_TEXT[mapAccess(m)].label)}
                        </span>
                      )}
                      <span className="map-edited">{t('Edited {when}', { when: when(m.updatedAt) })}</span>
                    </button>
                    <div className="card-actions">
                      <button
                        className="btn small"
                        onClick={() => navigate(m.publishedAt ? `/view/${m.id}` : `/view/${m.id}?preview=1`)}
                      >
                        {m.publishedAt ? t('Employee view') : t('Preview')}
                      </button>
                      <button
                        className="btn small"
                        onClick={() => copyMap(m)}
                        disabled={full}
                        title={full ? slotsFull() : t('Use as a starting point for another map at this site')}
                      >
                        {t('Copy')}
                      </button>
                      {m.publishedAt && repo.setMapPublic && m.siteSlug && (
                        <button
                          className={`btn small${m.isPublic ? ' is-public' : ''}`}
                          onClick={() => setSharing(m)}
                          data-testid={`public-${m.name}`}
                          title={
                            m.isPublic
                              ? t('Anyone with the site’s public link can see this map')
                              : t('Let anyone see this map without signing in')
                          }
                        >
                          {m.isPublic ? t('Public link') : t('Make public')}
                        </button>
                      )}
                      {m.publishedAt && (
                        <button
                          className="btn small"
                          onClick={() => setSigning(m)}
                          data-testid={`signs-${m.name}`}
                          title={t('Print a “You are here” QR sign for each floor')}
                        >
                          {t('QR signs')}
                        </button>
                      )}
                      {m.publishedAt && (
                        <button
                          className="btn small"
                          onClick={() => setUnpublishing(m)}
                          data-testid={`unpublish-${m.name}`}
                          title={t('Stop showing this map to employees. The map itself is kept.')}
                        >
                          {t('Unpublish')}
                        </button>
                      )}
                      <button
                        className="btn small card-delete"
                        onClick={() => setTrashing(m)}
                        data-testid={`delete-${m.name}`}
                      >
                        {t('Delete')}
                      </button>
                    </div>
                  </li>
                );
              };
              return (
                <section key={site} className="site" data-testid={`site-${site}`}>
                  <header className="site-head">
                    <span className="kind-tag">{t('Site')}</span>
                    <h3>{site}</h3>
                    <span className="site-meta" data-testid={`site-meta-${site}`}>
                      {t('{used} of {slots} slots used, {live} of {most} published, {spaces}', {
                        used: list.length,
                        slots: SITE_MAP_SLOTS,
                        live,
                        most: SITE_LIVE_MAPS,
                        spaces: t.n(spaces, '{n} space', '{n} spaces'),
                      })}
                    </span>
                    <button
                      className="btn small"
                      onClick={() => setCreating({ site })}
                      disabled={full}
                      title={full ? slotsFull() : undefined}
                      data-testid={`add-map-${site}`}
                    >
                      <Icon name="plus" size={14} /> {t('Add map')}
                    </button>
                  </header>
                  {full && (
                    <p className="site-note" data-testid={`slots-full-${site}`}>
                      {slotsFull()}
                    </p>
                  )}
                  <ul className="map-grid slot-grid" ref={grids(site)}>
                    {slots.map((m, i) => m && card(m, t('Slot {n}', { n: i + 1 })))}
                    {/* One tile for adding, in the first free slot, instead of a dashed box for every empty slot. */}
                    {freeSlot > 0 && (
                      <li className="map-card map-card-empty" data-testid={`slot-${site}-${freeSlot}`}>
                        <button className="map-add" onClick={() => setCreating({ site, slot: freeSlot })}>
                          <Icon name="plus" size={18} />
                          <strong>{list.length === 0 ? t('Add the first map') : t('Add a map')}</strong>
                          <span>
                            {list.length === 0
                              ? t('Build one from a few numbers in about a minute.')
                              : t.n(SITE_MAP_SLOTS - list.length, '{n} slot free', '{n} slots free')}
                          </span>
                          <span className="sr-only"> ({site})</span>
                        </button>
                      </li>
                    )}
                    {extra.map((m) => card(m, t('No slot')))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}

        {trash.length > 0 && (
          <section className="trash">
            <h2>{t('Recently deleted')}</h2>
            <p className="muted">
              {t('Deleted maps can be restored for {n} days, then they are removed permanently.', {
                n: TRASH_RETENTION_DAYS,
              })}
            </p>
            <ul className="trash-list" data-testid="trash-list">
              {trash.map((m) => (
                <li key={m.id}>
                  <span>
                    <strong>{m.name}</strong>{' '}
                    <span className="muted small">{t('deleted {when}', { when: when(m.deletedAt!) })}</span>
                  </span>
                  <span className="btn-row">
                    <button
                      className="btn small"
                      onClick={() => void act(() => repo.restoreMap(m.id))}
                      data-testid={`restore-${m.name}`}
                    >
                      <Icon name="restore" size={14} /> {t('Restore')}
                    </button>
                    <button className="btn small danger-text" onClick={() => setPurging(m)}>
                      {t('Delete forever')}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      {creating && (
        <NewMapDialog
          site={creating.site}
          onClose={() => {
            setCreating(false);
            if (startNewMap) navigate('/');
          }}
          onCreate={async (doc, site) => {
            try {
              const stored = await repo.createMap(doc, site, creating.slot);
              navigate(`/edit/${stored.id}`);
            } catch (e) {
              setCreating(false);
              setError(friendly(e));
            }
          }}
        />
      )}
      {trashing && (
        <ConfirmDialog
          title={t('Delete “{name}”?', { name: trashing.name })}
          confirmLabel={t('Move to Recently deleted')}
          danger
          onCancel={() => setTrashing(null)}
          onConfirm={async () => {
            setTrashing(null);
            await act(() => repo.trashMap(trashing.id));
          }}
          message={
            <p>
              {t('You can restore it from “Recently deleted” for {n} days.', { n: TRASH_RETENTION_DAYS })}
              {trashing.isPublic && ' ' + t('It also becomes private: the public link stops showing it.')}
            </p>
          }
        />
      )}
      {unpublishing && (
        <ConfirmDialog
          title={t('Unpublish “{name}”?', { name: unpublishing.name })}
          confirmLabel={t('Unpublish')}
          onCancel={() => setUnpublishing(null)}
          onConfirm={async () => {
            setUnpublishing(null);
            await act(() => repo.unpublishMap(unpublishing.id));
          }}
          message={
            <>
              <p>
                {t(
                  'Employees will stop seeing this map. It stays in its slot, and you can publish it again any time. Each site can have one published map at once.',
                )}
              </p>
              {unpublishing.isPublic && (
                <p>
                  {t('This map is public now. Unpublishing also makes it private: the public link stops showing it.')}
                </p>
              )}
            </>
          }
        />
      )}
      {sharing && (
        <PublicLinkDialog
          map={sharing}
          link={`${window.location.origin}${window.location.pathname}#/view/${sharing.siteSlug}`}
          onClose={() => setSharing(null)}
          onChange={async (on) => {
            let saved = true;
            try {
              await repo.setMapPublic!(sharing.id, on);
            } catch (e) {
              saved = false;
              setSharing(null);
              setError(friendly(e, tr('That didn’t go through. Try again.')));
            }
            await refresh();
            return saved;
          }}
        />
      )}
      {signing && (
        <FloorSignsDialog
          repo={repo}
          map={signing}
          company={company}
          onClose={() => setSigning(null)}
          onMakePublic={
            repo.setMapPublic
              ? () => {
                  setSharing(signing);
                  setSigning(null);
                }
              : undefined
          }
        />
      )}
      {purging && (
        <ConfirmDialog
          title={t('Permanently delete “{name}”?', { name: purging.name })}
          confirmLabel={t('Delete forever')}
          danger
          onCancel={() => setPurging(null)}
          onConfirm={async () => {
            setPurging(null);
            await act(() => repo.purgeMap(purging.id));
          }}
          message={<p>{t('This removes the map and all of its versions. It can’t be undone.')}</p>}
        />
      )}
    </div>
  );
}
