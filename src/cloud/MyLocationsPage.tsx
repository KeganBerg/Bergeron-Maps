import { T } from '../i18n/T';
import { msg, useTr } from '../i18n/appText';
import { useEffect, useState, type ReactNode } from 'react';
import { Toast } from '../ui/Toast';
import { useMotion } from '../ui/motion';
import { AppHeader } from '../home/AppHeader';
import { navigate } from '../router';
import { ConfirmDialog, Dialog } from '../ui/Dialog';
import { courseLessons, courseMinutes, TRAINING_ROUTE } from '../model/lessons';
import { onlyMap } from '../model/myLocations';
import { doneCount } from '../model/trainingProgress';
import { useTrainingProgress } from './trainingStore';
import { friendly, supabase } from './client';
import type { Role } from './session';
import { withCounts } from './supabaseRepository';

interface Location {
  company_id: string;
  company_name: string;
  site_id: string;
  site_name: string;
  slug: string;
  address: string | null;
  role: Role;
  live_maps: number;
  request_status: 'pending' | 'approved' | 'denied' | null;
}
interface LiveMap {
  map_id: string;
  name: string;
  facility_id: string;
  published_at: string;
  floors: number;
}

/**
 * Opened straight onto the one map already in this visit: the map's Back button returns to this
 * page, which must then stay put rather than open the map again.
 */
let openedOnlyMap = false;

/** Codes are 6 letters and digits; people often type them with a space or dash (K7M-2QX). */
const cleanCode = (v: string) =>
  v
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);

const NO_MATCH = msg('That code didn’t match a site. Check it with your manager and try again.');

/**
 * My Locations: every site this person joined, in any company, with its
 * published maps. Employees add a site with its 6-character code. There is no
 * way to pick a role here: someone who should be a manager asks for it, and an
 * owner or regional manager approves it.
 */
export function MyLocationsPage({
  email,
  account,
  nav,
  accessKey = '',
  onChanged,
  openOnlyMap = false,
}: {
  email: string;
  account: ReactNode;
  nav?: ReactNode;
  /** Changes when this person's access changes (joined, removed, moved), so the list reloads. */
  accessKey?: string;
  onChanged: () => void;
  /** Opens the map at once for someone with one site and one published map (model/myLocations.ts). */
  openOnlyMap?: boolean;
}) {
  const t = useTr();
  const [locations, setLocations] = useState<Location[] | null>(null);
  const motion = useMotion();
  const [maps, setMaps] = useState<LiveMap[]>([]);
  const [code, setCode] = useState('');
  const [askManager, setAskManager] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [requesting, setRequesting] = useState<Location | null>(null);
  const [requestNote, setRequestNote] = useState('');
  const [leaving, setLeaving] = useState<Location | null>(null);
  const [paused, setPaused] = useState<string[]>([]);

  const load = async () => {
    const db = supabase!;
    const [l, p] = await Promise.all([
      db.rpc('my_locations'),
      // The database counts the levels (level_count), so the maps themselves aren't downloaded.
      withCounts((light) =>
        db
          .from('published_maps')
          .select(`map_id, name, facility_id, published_at, ${light ? 'level_count' : 'doc->floors'}`)
          .order('name'),
      ).then(
        (data) => ({ data }),
        () => ({ data: null }),
      ),
    ]);
    if (l.error) {
      setError(friendly(l.error));
      setLocations([]);
      return;
    }
    const list = l.data as Location[];
    setLocations(list);
    const rows = (p.data ?? []) as unknown as {
      map_id: string;
      name: string;
      facility_id: string;
      published_at: string;
      level_count?: number;
      floors?: unknown[] | null;
    }[];
    setMaps(
      rows.map(({ level_count, ...r }) => ({
        ...r,
        floors: level_count ?? (Array.isArray(r.floors) ? r.floors.length : 1),
      })),
    );
    const only =
      openOnlyMap && !openedOnlyMap
        ? onlyMap(
            list.map((x) => x.site_id),
            rows,
          )
        : null;
    if (only) {
      openedOnlyMap = true;
      navigate(`/view/${only}`);
    }
  };
  useEffect(() => {
    void load();
  }, [accessKey]);
  // Companies paused for an unpaid bill: their sites drop out of the list above, so say why.
  // Before the paid-accounts database step runs this call fails, and nothing is shown.
  useEffect(() => {
    void supabase!
      .rpc('my_paused_accounts')
      .then((r) => setPaused(r.error ? [] : ((r.data ?? []) as { company_name: string }[]).map((c) => c.company_name)));
  }, [accessKey]);

  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const msg = await fn();
      if (msg) setNote(msg);
    } catch (e) {
      setError(friendly(e));
    }
    setBusy(false);
    await load();
  };

  const join = () =>
    run(async () => {
      const r = await supabase!.rpc('join_site', { p_code: code });
      if (r.error) throw r.error;
      // No match comes back as null, so the database can count wrong tries.
      if (!r.data) throw new Error(t(NO_MATCH));
      setCode('');
      let done = t('Site added. Its published maps are below.');
      if (askManager) {
        const q = await supabase!.rpc('request_manager_access', { p_facility: r.data, p_note: null });
        done = q.error
          ? t('Site added, but the manager request didn’t go through: {reason}', { reason: friendly(q.error) })
          : t('Site added. Your manager request was sent for approval.');
        setAskManager(false);
      }
      onChanged();
      return done;
    });

  const request = (l: Location) =>
    run(async () => {
      setRequesting(null);
      const r = await supabase!.rpc('request_manager_access', {
        p_facility: l.site_id,
        p_note: requestNote.trim() || null,
      });
      if (r.error) throw r.error;
      setRequestNote('');
      return t('Request sent. You’ll get manager access to {sitename} as soon as it’s approved.', {
        sitename: l.site_name,
      });
    });

  const leave = (l: Location) =>
    run(async () => {
      setLeaving(null);
      const r = await supabase!.rpc('leave_site', { p_facility: l.site_id });
      if (r.error) throw r.error;
      onChanged();
      return t('You left {sitename}.', { sitename: l.site_name });
    });

  const companies = [...new Set((locations ?? []).map((l) => l.company_id))];

  return (
    <div className="home">
      <AppHeader nav={nav}>{account}</AppHeader>
      <main className="home-main locations" ref={motion}>
        <div className="page-head loc-page-head">
          <h2>{t('My Locations')}</h2>
          <p className="muted small" data-testid="locations-intro">
            <T
              text="Every {site} you belong to, grouped by the {company} that owns it. Open a published map, or join another site with its code."
              site={<strong>{t('site')}</strong>}
              company={<strong>{t('company')}</strong>}
            />
          </p>
        </div>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <Toast note={note} onClose={() => setNote(null)} />
        {paused.map((name) => (
          <p key={name} className="error-text" role="status" data-testid="paused-account">
            <T
              text="{company}’s Bergeron Maps service is paused because a payment didn’t go through. Its maps come back as soon as it’s paid. Questions? Email {email}."
              company={name}
              email={<a href="mailto:support@bergeronmaps.com">support@bergeronmaps.com</a>}
            />
          </p>
        ))}

        {locations === null ? (
          <p className="muted">{t('Loading…')}</p>
        ) : locations.length === 0 ? (
          <div className="empty-state" data-testid="no-locations">
            <p>{t('You haven’t joined a site yet. Enter the 6-character site code from your manager below.')}</p>
            <p className="muted small">
              <T
                text="Signed in as {email}. If you’re a manager, ask your admin to add this email to your site."
                email={<strong>{email}</strong>}
              />
            </p>
          </div>
        ) : (
          companies.map((cid) => {
            const list = locations.filter((l) => l.company_id === cid);
            return (
              <section key={cid} className="loc-company">
                <h3 className="loc-company-name" data-testid={`company-${list[0].company_name}`}>
                  <span className="kind-tag">{t('Company')}</span> {list[0].company_name}
                </h3>
                {list.map((l) => {
                  const siteMaps = maps.filter((m) => m.facility_id === l.site_id);
                  return (
                    <article key={l.site_id} className="panel-card loc-site" data-testid={`location-${l.site_name}`}>
                      <header className="loc-head">
                        <span>
                          {/* The small tag sits beside the name, not above it, so it never reads as an eyebrow. */}
                          <span className="loc-title">
                            <span className="kind-tag">{t('Site')}</span>
                            <strong className="loc-name">{l.site_name}</strong>
                          </span>
                          {l.address && <span className="muted small loc-address">{l.address}</span>}
                        </span>
                        {l.role !== 'employee' && (
                          <span className="muted small">
                            {t('Your role: {role}', { role: l.role === 'owner' ? t('Account lead') : t('Manager') })}
                          </span>
                        )}
                      </header>
                      {siteMaps.length === 0 ? (
                        <p className="muted small">{t('No maps are published here yet.')}</p>
                      ) : (
                        <ul
                          className="loc-maps"
                          aria-label={t('Published maps at {sitename}', { sitename: l.site_name })}
                        >
                          {siteMaps.map((m) => (
                            <li key={m.map_id}>
                              <button
                                className="loc-map"
                                onClick={() => navigate(`/view/${m.map_id}`)}
                                data-testid={`view-${m.name}`}
                              >
                                <strong>{m.name}</strong>
                                <span className="muted small">
                                  {m.floors} {m.floors === 1 ? 'floor' : 'floors'}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      {l.role === 'employee' && (
                        <footer className="loc-foot">
                          {l.request_status === 'pending' ? (
                            <span className="muted small" data-testid={`request-pending-${l.site_name}`}>
                              {t('Manager request sent. Waiting for approval.')}
                            </span>
                          ) : (
                            <span className="muted small">
                              {t('Need Site Manager access for this location?')}{' '}
                              <button
                                className="link"
                                onClick={() => setRequesting(l)}
                                data-testid={`request-manager-${l.site_name}`}
                              >
                                {t('Request Manager Status')}
                              </button>
                              {l.request_status === 'denied' && t(' Your last request wasn’t approved.')}
                            </span>
                          )}
                          <button className="link small muted-link" onClick={() => setLeaving(l)}>
                            {t('Leave this site')}
                          </button>
                        </footer>
                      )}
                    </article>
                  );
                })}
              </section>
            );
          })
        )}

        <form
          className="panel-card loc-join"
          onSubmit={(e) => {
            e.preventDefault();
            void join();
          }}
        >
          <h3>{locations?.length ? t('Add another site') : t('Join a site')}</h3>
          <label className="stack">
            {t('Site code')}
            <span className="muted small">
              {t('The 6-character code your manager gave you for that site, such as K7M2QX.')}
            </span>
            {/* No placeholder: a gray sample code in the box looked like a code already typed in. */}
            <input
              value={code}
              onChange={(e) => setCode(cleanCode(e.target.value))}
              autoCapitalize="characters"
              autoComplete="off"
              className="code-input"
              data-testid="join-code"
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={askManager}
              onChange={(e) => setAskManager(e.target.checked)}
              data-testid="join-ask-manager"
            />
            <span>{t('I’m the site manager here. Ask for manager access too.')}</span>
          </label>
          <button className="btn primary" disabled={busy || code.trim().length < 6}>
            {t('Join site')}
          </button>
        </form>
        {/* Managers have Training in their side bar; employees have no side bar, so it is here. */}
        {locations?.every((l) => l.role === 'employee') && <TrainingCard />}
      </main>

      {requesting && (
        <Dialog
          title={t('Request manager access to {sitename}?', { sitename: requesting.site_name })}
          onClose={() => setRequesting(null)}
          footer={
            <>
              <button className="btn" onClick={() => setRequesting(null)}>
                {t('Cancel')}
              </button>
              <button className="btn primary" onClick={() => void request(requesting)} data-testid="send-request">
                {t('Send request')}
              </button>
            </>
          }
        >
          <p>
            {t('Your regional manager or Bergeron Maps will approve or deny it. Until then you keep view-only access.')}
          </p>
          <label className="stack">
            {t('Note (optional)')}
            <input
              value={requestNote}
              onChange={(e) => setRequestNote(e.target.value)}
              maxLength={300}
              placeholder={t('e.g. I started as site manager this week')}
            />
          </label>
        </Dialog>
      )}
      {leaving && (
        <ConfirmDialog
          title={t('Leave {site}?', { site: leaving.site_name })}
          confirmLabel={t('Leave site')}
          danger
          onCancel={() => setLeaving(null)}
          onConfirm={() => void leave(leaving)}
          message={<p>{t('Its maps disappear from My Locations. You can join again with the site code.')}</p>}
        />
      )}
    </div>
  );
}

/** The employees' course: what it covers, how far along this person is, and the way in. */
function TrainingCard() {
  const t = useTr();
  const lessons = courseLessons('employees');
  const done = doneCount(useTrainingProgress(), lessons);
  return (
    <section className="panel-card loc-training" data-testid="locations-training">
      <h3>{t('Learn the map')}</h3>
      <p className="muted small">
        {t(
          '{n} short videos, about {minutes} minutes in all: joining your site, finding a space, getting directions and changing the language.',
          { n: lessons.length, minutes: courseMinutes('employees') },
        )}
        {done > 0 && ' ' + t('{done} of {n} done.', { done, n: lessons.length })}
      </p>
      <a className="btn" href={`#${TRAINING_ROUTE}`} data-testid="locations-training-open">
        {done === 0
          ? t('Start training')
          : done === lessons.length
            ? t('See your certificate')
            : t('Continue training')}
      </a>
    </section>
  );
}
