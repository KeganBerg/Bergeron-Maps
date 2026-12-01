import { useEffect, useRef, useState } from 'react';
import { AppHeader } from '../home/HomePage';
import { useLanguageInfo, useT } from '../i18n/useLanguage';
import { LanguagePicker } from '../ui/LanguagePicker';
import {
  setLocalMode,
  supabase,
  clearSignInProblem,
  takeSignInProblem,
  pendingEmailLink,
  finishEmailLink,
  signInWithCode,
} from './client';
import { sendProblem, type SignInProblem } from './signInProblem';

const RETURN_KEY = 'bm.returnTo';

/** Where to go after the sign-in link brings the person back (e.g. a site link). */
export function takeReturnRoute(): string | null {
  try {
    const r = localStorage.getItem(RETURN_KEY);
    localStorage.removeItem(RETURN_KEY);
    return r;
  } catch {
    return null;
  }
}

/**
 * Email sign-in with a one-time link: no passwords to forget or share, and
 * no role to choose. What the person can reach is decided by the email an
 * admin or manager added.
 */
export function SignInPage({ siteLink }: { siteLink: boolean }) {
  // The purchase page sends new buyers here with ?email=, so the address they paid with is filled in.
  const t = useT();
  const lang = useLanguageInfo();
  const [email, setEmail] = useState(
    () => new URLSearchParams(window.location.search).get('email')?.slice(0, 200) ?? '',
  );
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setError] = useState<SignInProblem | null>(takeSignInProblem);
  const error = problem && t.signInProblem(problem);
  // The button that was pressed is gone once the email is sent: move focus to what replaced it, so a
  // screen reader says the email went out instead of going quiet.
  const sentCard = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (sent) sentCard.current?.focus();
  }, [sent]);
  const [link, setLink] = useState(pendingEmailLink);
  const [code, setCode] = useState('');

  const send = async () => {
    if (!supabase) return;
    const address = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) return setError({ kind: 'enterEmail' });
    setBusy(true);
    setError(null);
    clearSignInProblem();
    try {
      localStorage.setItem(RETURN_KEY, window.location.hash.slice(1) || '/');
    } catch {
      /* the link still signs you in; you just land on the home page */
    }
    const base = `${window.location.origin}${window.location.pathname}`;
    const { error: e } = await supabase.auth.signInWithOtp({ email: address, options: { emailRedirectTo: base } });
    setBusy(false);
    if (e) setError(sendProblem(e));
    else {
      setCode('');
      setSent(true);
    }
  };

  const finish = async () => {
    setBusy(true);
    setError(null);
    const failed = await finishEmailLink();
    setBusy(false);
    if (failed) {
      setError(failed);
      setLink(pendingEmailLink());
    }
  };

  // The welcome email's link signs in at once, without the "Finish signing in" press.
  useEffect(() => {
    if (link?.auto) void finish();
  }, []);

  const submitCode = async () => {
    const digits = code.replace(/\s+/g, '');
    if (!/^\d{6,10}$/.test(digits)) return setError({ kind: 'enterCode' });
    setBusy(true);
    setError(null);
    const failed = await signInWithCode(email.trim().toLowerCase(), digits);
    setBusy(false);
    if (failed) setError(failed);
  };

  if (link) {
    return (
      <div className="home">
        <AppHeader />
        <main className="signin" lang={lang.htmlLang}>
          <div className="signin-card" data-testid="signin-finish">
            <div className="signin-head">
              <h2>{t.finishTitle}</h2>
              <p>{t.finishText}</p>
            </div>
            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            <button
              className="btn primary"
              autoFocus
              disabled={busy}
              onClick={() => void finish()}
              data-testid="signin-finish-btn"
            >
              {busy ? t.signingIn : t.finishTitle}
            </button>
          </div>
        </main>
      </div>
    );
  }

  const address = email.trim().toLowerCase();
  return (
    <div className="home">
      <AppHeader />
      <main className="signin" lang={lang.htmlLang}>
        {sent ? (
          <div
            key="sent"
            className="signin-card"
            data-testid="signin-sent"
            ref={sentCard}
            tabIndex={-1}
            role="region"
            aria-label={t.checkEmail}
            aria-describedby="signin-sent-text"
          >
            <div className="signin-head">
              <h2>{t.checkEmail}</h2>
              <p id="signin-sent-text">
                {t.sentTo[0]}
                <strong>{address}</strong>
                {t.sentTo[1]}
              </p>
            </div>
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void submitCode();
              }}
            >
              <label className="signin-field">
                {t.code}
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9 ]*"
                  maxLength={12}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="123456"
                  data-testid="signin-code"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'signin-code-error' : undefined}
                />
                {error && (
                  <span className="error-text" role="alert" id="signin-code-error">
                    {error}
                  </span>
                )}
              </label>
              <div className="signin-actions">
                <button className="btn primary" disabled={busy} data-testid="signin-code-send">
                  {busy ? t.signingIn : t.signIn}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setSent(false);
                    setError(null);
                  }}
                >
                  {t.differentEmail}
                </button>
              </div>
            </form>
            <p className="signin-note">{t.notInInbox}</p>
          </div>
        ) : (
          <div key="email" className="signin-card">
            <div className="signin-head">
              <h2>{siteLink ? t.signInToSite : t.signIn}</h2>
              <p>{t.noPassword}</p>
            </div>
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <label className="signin-field">
                {t.workEmail}
                <input
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.emailExample}
                  data-testid="signin-email"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'signin-error' : undefined}
                />
                {error && (
                  <span className="error-text" role="alert" id="signin-error">
                    {error}
                  </span>
                )}
              </label>
              <button className="btn primary" disabled={busy} data-testid="signin-send">
                {busy ? t.sending : t.emailMeLink}
              </button>
            </form>
            {!siteLink && (
              <button
                type="button"
                className="link signin-alt"
                onClick={() => {
                  setLocalMode(true);
                  window.location.reload();
                }}
                data-testid="try-local"
              >
                {t.tryWithoutAccount}
              </button>
            )}
          </div>
        )}
        <div className="lang-row">
          <LanguagePicker />
        </div>
      </main>
    </div>
  );
}
