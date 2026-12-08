import { useEffect, useState } from 'react';
import { AppHeader } from '../home/AppHeader';
import { useLanguageInfo, useT } from '../i18n/useLanguage';
import { deviceTimeZone, EULA_VERSION, needsToAgree } from '../model/eula';
import { LanguagePicker } from '../ui/LanguagePicker';
import { signOutHere } from './AccountMenu';
import { supabase } from './client';
import { reportError } from '../errors/report';

/** 'checking' until the database answers; 'new' or 'changed' when the person still has to agree. */
export type EulaState = 'checking' | 'agreed' | 'new' | 'changed';

/**
 * Whether the signed-in person has agreed to the current End User License Agreement (model/eula.ts).
 * If the check itself fails (offline for a moment), the app opens anyway and asks again next time:
 * a lost connection must not lock someone out of their maps.
 */
export function useEula(userId: string | null): { state: EulaState; agreed: () => void } {
  const [state, setState] = useState<EulaState>('checking');
  useEffect(() => {
    if (!userId || !supabase) return setState('agreed');
    let alive = true;
    setState('checking');
    void supabase
      .from('eula_acceptances')
      .select('version')
      .eq('user_id', userId)
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) {
          reportError(error, 'eula', { step: 'check' });
          return setState('agreed');
        }
        const versions = ((data ?? []) as { version: string }[]).map((r) => r.version);
        setState(!needsToAgree(versions) ? 'agreed' : versions.length ? 'changed' : 'new');
      });
    return () => {
      alive = false;
    };
  }, [userId]);
  return { state, agreed: () => setState('agreed') };
}

/**
 * The one-time "I agree" screen after signing in, before anything else in the app. It keeps only
 * what the EULA's acceptance record asks for (migration 20261208030000): who, when and in which time
 * zone, which version, the company and site they were opening, and that they pressed the button.
 */
export function EulaGate({
  state,
  companyId,
  siteId,
  onAgreed,
}: {
  state: 'new' | 'changed';
  companyId: string | null;
  siteId: string | null;
  onAgreed: () => void;
}) {
  const t = useT();
  const lang = useLanguageInfo();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const agree = async () => {
    setBusy(true);
    setFailed(false);
    const { error } = await supabase!.rpc('accept_eula', {
      p_version: EULA_VERSION,
      p_time_zone: deviceTimeZone(),
      p_company: companyId,
      p_site: siteId,
    });
    setBusy(false);
    if (error) {
      reportError(error, 'eula', { step: 'accept' });
      return setFailed(true);
    }
    onAgreed();
  };

  return (
    <div className="home">
      <AppHeader homeLabel={t.homeLabel} lang={lang.htmlLang} />
      <main className="signin" lang={lang.htmlLang}>
        <div className="signin-card" data-testid="eula-gate">
          <div className="signin-head">
            <h2>{t.eulaTitle}</h2>
            <p>{state === 'changed' ? t.eulaChanged : t.eulaIntro}</p>
          </div>
          <p className="eula-read">
            <a className="link" href="#/eula" target="_blank" rel="noopener" data-testid="eula-read">
              {t.eulaRead}
            </a>
            {lang.code !== 'en' && <span className="muted"> {t.eulaEnglishOnly}</span>}
          </p>
          {failed && (
            <p className="error-text" role="alert">
              {t.eulaFailed}
            </p>
          )}
          <div className="signin-actions">
            <button className="btn primary" disabled={busy} onClick={() => void agree()} data-testid="eula-agree">
              {t.eulaAgree}
            </button>
            <button className="btn" onClick={() => void signOutHere()} data-testid="eula-sign-out">
              {t.signOut}
            </button>
          </div>
        </div>
        <div className="lang-row">
          <LanguagePicker />
        </div>
      </main>
    </div>
  );
}
