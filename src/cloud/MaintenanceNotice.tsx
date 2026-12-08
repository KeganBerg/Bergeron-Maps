import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { useLanguageInfo, useT } from '../i18n/useLanguage';
import { describeWindow, noticeFor, type MaintenanceWindow } from '../model/maintenance';
import { Icon } from '../ui/icons';
import { supabase } from './client';

/** The maintenance windows that haven't ended, for the notice under the top bar. */
export const useMaintenanceWindows = create<{ windows: MaintenanceWindow[] }>(() => ({ windows: [] }));

const HIDDEN_KEY = 'bm.maintenanceHidden';
const CHECK_MS = 10 * 60 * 1000;

/**
 * Keeps the list of upcoming maintenance windows fresh while someone is signed in: on sign-in, every
 * ten minutes, and whenever an admin schedules or cancels one (refreshMaintenance).
 */
export function useLoadMaintenance(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn || !supabase) return useMaintenanceWindows.setState({ windows: [] });
    void refreshMaintenance();
    const timer = window.setInterval(() => void refreshMaintenance(), CHECK_MS);
    return () => window.clearInterval(timer);
  }, [signedIn]);
}

export async function refreshMaintenance() {
  const { data, error } = await supabase!
    .from('maintenance_windows')
    .select('id, starts_at, ends_at')
    .gt('ends_at', new Date().toISOString())
    .order('starts_at');
  // Before the database has the table (or offline), there is simply no notice.
  if (!error) useMaintenanceWindows.setState({ windows: (data ?? []) as MaintenanceWindow[] });
}

const readHidden = () => {
  try {
    return localStorage.getItem(HIDDEN_KEY) ?? '';
  } catch {
    return '';
  }
};

/**
 * A quiet line under the top bar (home/AppHeader.tsx) about scheduled maintenance: from a week before
 * a window until it ends. Hiding it lasts on this device until the window begins, when it shows again.
 */
export function MaintenanceNotice() {
  const t = useT();
  const lang = useLanguageInfo();
  const windows = useMaintenanceWindows((s) => s.windows);
  const [now, setNow] = useState(() => new Date());
  const [hidden, setHidden] = useState(readHidden);
  useEffect(() => {
    if (!windows.length) return;
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, [windows.length]);

  const notice = noticeFor(windows, now);
  if (!notice) return null;
  const key = `${notice.window.id}:${notice.now ? 'now' : 'soon'}`;
  if (hidden === key) return null;
  const { day, from, to } = describeWindow(notice.window, lang, t.easternTime);
  const hide = () => {
    setHidden(key);
    try {
      localStorage.setItem(HIDDEN_KEY, key);
    } catch {
      /* private browsing: hidden until the page closes */
    }
  };
  return (
    <div className="maint-notice" role="status" lang={lang.htmlLang} data-testid="maintenance-notice">
      <Icon name="history" size={16} />
      <span>{notice.now ? t.maintenanceNow(to) : t.maintenanceSoon(day, from, to)}</span>
      <button type="button" className="link" onClick={hide}>
        {t.hideNotice}
      </button>
    </div>
  );
}
