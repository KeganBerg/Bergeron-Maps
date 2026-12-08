import { msg, tn, tr, useTr } from '../i18n/appText';
import { useEffect, useState } from 'react';
import { checkWindow, describeWindow, nextRoutineWindow, type MaintenanceWindow } from '../model/maintenance';
import { languageOf } from '../i18n/languages';
import { MESSAGES, useLanguage } from '../i18n/useLanguage';
import { friendly, supabase } from './client';
import { refreshMaintenance } from './MaintenanceNotice';
import type { ToolStatus } from './AdminTools';

/** The window in the manager's language, as the notice on the maps shows it. */
const when = (w: MaintenanceWindow) => {
  const lang = languageOf(useLanguage.getState().code);
  const d = describeWindow(w, lang, MESSAGES[lang.code].easternTime);
  return tr('{day}, {from} to {to}', { day: d.day, from: d.from, to: d.to });
};

const PROBLEM = {
  incomplete: msg('Pick a date, a start time and an end time.'),
  past: msg('That time has already passed. Pick a time in the future.'),
  endsFirst: msg('The end time is the same as the start time.'),
  tooLong: msg('A maintenance window can be at most a day long.'),
};

/**
 * Asks the Worker to email account leads and managers about a window (worker/maintenance.js). It
 * sends only to people not told yet, at most 50 a day; the daily run sends the rest.
 */
async function emailAbout(id: string): Promise<{ sent: number; left: number } | { error: string }> {
  try {
    const { data } = await supabase!.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { error: tr('Sign in again first.') };
    const r = await fetch('/api/maintenance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ window: id }),
    });
    const body = await r.json().catch(() => ({}));
    if (r.ok && body?.success) return { sent: body.sent, left: body.left };
    return { error: body?.error || tr('The email service answered {status}.', { status: r.status }) };
  } catch {
    return { error: tr('The email service couldn’t be reached.') };
  }
}

const emailed = (r: { sent: number; left: number }) =>
  tn(r.sent, 'Emailed {n} person.', 'Emailed {n} people.') +
  (r.left ? ' ' + tr('{n} more go out tomorrow, to stay within the daily email limit.', { n: r.left }) : '');

/**
 * All accounts > Maintenance: schedule a maintenance window, as the SLA (section 4) describes. Starts
 * on the next Sunday, 1:00 to 4:00 AM Eastern Time, that is at least 48 hours away. Everyone signed
 * in sees a notice from a week before (MaintenanceNotice.tsx), and account leads and managers get an email.
 */
export function MaintenancePanel({ setNote, setError, working, setWorking }: ToolStatus) {
  const t = useTr();
  const [routine] = useState(() => nextRoutineWindow(new Date()));
  const [date, setDate] = useState(routine.starts.date);
  const [from, setFrom] = useState(routine.starts.time);
  const [to, setTo] = useState(routine.ends.time);
  const [list, setList] = useState<(MaintenanceWindow & { emailed: number })[] | null>(null);

  const load = async () => {
    const [w, e] = await Promise.all([
      supabase!
        .from('maintenance_windows')
        .select('id, starts_at, ends_at')
        .gt('ends_at', new Date().toISOString())
        .order('starts_at'),
      supabase!.from('maintenance_emails').select('window_id'),
    ]);
    if (w.error) return setError(friendly(w.error));
    const counts = new Map<string, number>();
    for (const r of (e.data ?? []) as { window_id: string }[])
      counts.set(r.window_id, (counts.get(r.window_id) ?? 0) + 1);
    setList(((w.data ?? []) as MaintenanceWindow[]).map((x) => ({ ...x, emailed: counts.get(x.id) ?? 0 })));
  };
  useEffect(() => {
    void load();
  }, []);

  const check = checkWindow({ date, time: from }, to, new Date());

  const schedule = async () => {
    if (!check.ok) return;
    setError(null);
    setWorking(t('Scheduling'));
    const { data: who } = await supabase!.auth.getUser();
    const { data, error } = await supabase!
      .from('maintenance_windows')
      .insert({ starts_at: check.starts.toISOString(), ends_at: check.ends.toISOString(), created_by: who.user?.id })
      .select('id, starts_at, ends_at')
      .single();
    if (error || !data) {
      setWorking(null);
      return setError(friendly(error));
    }
    setWorking(t('Emailing account leads and managers'));
    const r = await emailAbout(data.id);
    setWorking(null);
    const scheduled = t('Scheduled for {when}.', { when: when(data as MaintenanceWindow) });
    if ('error' in r)
      setError(
        t('{scheduled} The emails didn’t go out: {error} Use Send emails to try again.', { scheduled, error: r.error }),
      );
    else setNote(`${scheduled} ${emailed(r)}`);
    void load();
    void refreshMaintenance();
  };

  const resend = async (w: MaintenanceWindow) => {
    setError(null);
    setWorking(t('Emailing account leads and managers'));
    const r = await emailAbout(w.id);
    setWorking(null);
    if ('error' in r) setError(t('The emails didn’t go out: {error}', { error: r.error }));
    else setNote(r.sent || r.left ? emailed(r) : t('Everyone has already been emailed about this one.'));
    void load();
  };

  const cancel = async (w: MaintenanceWindow) => {
    setError(null);
    const { error } = await supabase!.from('maintenance_windows').delete().eq('id', w.id);
    if (error) return setError(friendly(error));
    setNote(
      t('Cancelled the maintenance on {when}. The notice is gone from the app; no email goes out about it.', {
        when: when(w),
      }),
    );
    void load();
    void refreshMaintenance();
  };

  return (
    <section className="panel-card maint-panel" data-testid="maintenance">
      <h3>{t('Scheduled maintenance')}</h3>
      <p className="muted small">
        {t(
          'Our agreement promises 48 hours’ notice, usually for Sundays, 1:00 to 4:00 AM Eastern Time. Everyone signed in sees a notice from a week before, and account leads and managers get an email in their language.',
        )}
      </p>
      <form
        className="setup-company"
        onSubmit={(e) => {
          e.preventDefault();
          void schedule();
        }}
      >
        <label className="stack">
          {t('Date')}
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} data-testid="maintenance-date" />
        </label>
        <label className="stack">
          {t('Starts (Eastern Time)')}
          <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="maintenance-from" />
        </label>
        <label className="stack">
          {t('Ends (Eastern Time)')}
          <input type="time" value={to} onChange={(e) => setTo(e.target.value)} data-testid="maintenance-to" />
        </label>
        {!check.ok && check.problem !== 'incomplete' && <p className="error-text">{t(PROBLEM[check.problem])}</p>}
        {check.ok && check.shortNotice && (
          <p className="warn-text" data-testid="maintenance-short">
            {t('This is less than 48 hours away. Use short notice only for urgent work.')}
          </p>
        )}
        {check.ok && check.outsideRoutine && (
          <p className="muted small">
            {t('This is outside the usual window, Sundays from 1:00 to 4:00 AM Eastern Time.')}
          </p>
        )}
        <button className="btn primary" disabled={working || !check.ok} data-testid="maintenance-schedule">
          {t('Schedule and email customers')}
        </button>
      </form>

      <h4>{t('Coming up')}</h4>
      {list === null ? (
        <p className="muted small">{t('Loading…')}</p>
      ) : list.length === 0 ? (
        <p className="muted small">{t('Nothing scheduled.')}</p>
      ) : (
        <ul className="maint-list">
          {list.map((w) => (
            <li key={w.id}>
              <span>
                {when(w)}
                <span className="muted small">{t('Emailed {emailed}.', { emailed: w.emailed })}</span>
              </span>
              <button className="btn small" disabled={working} onClick={() => void resend(w)}>
                {t('Send emails')}
              </button>
              <button className="btn small" disabled={working} onClick={() => void cancel(w)}>
                {t('Cancel')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
