import { useEffect, useRef, useState } from 'react';
import { AppHeader } from '../home/AppHeader';
import { useLanguageInfo, useT } from '../i18n/useLanguage';
import { LanguagePicker } from '../ui/LanguagePicker';
import {
  setLocalMode,
  supabase,
  clearSignInProblem,
  takeSignInProblem,
  pendingEmailLink,
  finishEmailLink,
  forgetEmailLink,
  signInWithCode,
  signInWithEmailLink,
} from './client';
import { handLinkToWaitingTab, setHandoffState, useHandoffState, waitForEmailLink } from './linkHandoff';
import { sendProblem, type SignInProblem } from './signInProblem';
import { useBotCheck } from './botCheck';
import { forgetSentEmail, rememberSentEmail, sentEmail } from './sentEmail';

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
  // After a reload (common on phones when the person leaves to copy the code), it comes back on
  // "Check your email" for the address the email went to (sentEmail.ts).
  const [start] = useState(() => {
    const fromPurchase = new URLSearchParams(window.location.search).get('email')?.slice(0, 200) ?? '';
    const waiting = sentEmail();
    const sameAddress = !fromPurchase || fromPurchase.trim().toLowerCase() === waiting;
    return waiting && sameAddress ? { email: waiting, sent: true } : { email: fromPurchase, sent: false };
  });
  const [email, setEmail] = useState(start.email);
  const [sent, setSent] = useState(start.sent);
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
  const handoff = useHandoffState();
  // The bot check sits under the sign-in card, so it stays put while the card changes.
  const botCheck = useBotCheck(!link && handoff !== 'done');

  const send = async () => {
    if (!supabase || busy) return;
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
    // A first sign-in stores the language, so that first email is already in it (rememberLanguage.ts).
    const captchaToken = await botCheck.token();
    const { error: e } = await supabase.auth.signInWithOtp({
      email: address,
      options: { emailRedirectTo: base, data: { lang: lang.code }, captchaToken },
    });
    setBusy(false);
    if (e) setError(sendProblem(e));
    else {
      rememberSentEmail(address);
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

  // Opened from the email: sign in back in the tab that asked for the email, if it is still open in
  // this browser. If not, the welcome email's link (auto) signs in here at once; the sign-in email's
  // link waits for "Finish signing in" so an email scanner can't use it up.
  const handing = useRef(false);
  useEffect(() => {
    // Once per link, also when React runs this twice in development.
    if (!link || handing.current) return;
    handing.current = true;
    setHandoffState('asking');
    void handLinkToWaitingTab(link).then((result) => {
      if (result === 'nobody') {
        setHandoffState('idle');
        if (link.auto) void finish();
        return;
      }
      forgetEmailLink();
      if (result) {
        setHandoffState('idle');
        setError(result);
        setLink(null);
        return;
      }
      setHandoffState('done');
      // Only works where the browser allows it (a tab a script opened); otherwise the message says to close it.
      window.close();
    });
  }, []);

  // The tab that asked for the email: a tab opened from the email's Sign in button signs in here.
  // Only once this tab has sent an email, and only for that address (signInWithEmailLink).
  const waitingFor = sent ? email.trim().toLowerCase() : '';
  useEffect(() => {
    if (link || !waitingFor) return;
    return waitForEmailLink(async (l) => {
      setBusy(true);
      setError(null);
      const failed = await signInWithEmailLink(l, waitingFor);
      setBusy(false);
      if (failed) setError(failed);
      else window.focus();
      return failed;
    });
  }, [!!link, waitingFor]);

  const submitCode = async () => {
    if (busy) return;
    // Spaces, dashes or a full stop copied along with the code don't count.
    const digits = code.replace(/\D+/g, '');
    if (!/^\d{6,10}$/.test(digits)) return setError({ kind: 'enterCode' });
    setBusy(true);
    setError(null);
    const failed = await signInWithCode(email.trim().toLowerCase(), digits);
    setBusy(false);
    if (failed) setError(failed);
  };

  if (handoff === 'done') {
    return (
      <div className="home">
        <AppHeader homeLabel={t.homeLabel} lang={lang.htmlLang} />
        <main className="signin" lang={lang.htmlLang}>
          <div className="signin-card" data-testid="signin-elsewhere">
            <div className="signin-head">
              <h2>{t.signedInTitle}</h2>
              <p>{t.signedInElsewhere}</p>
            </div>
            <button className="btn" onClick={() => setHandoffState('idle')} data-testid="signin-continue-here">
              {t.continueHere}
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (link) {
    const waiting = busy || handoff !== 'idle';
    return (
      <div className="home">
        <AppHeader homeLabel={t.homeLabel} lang={lang.htmlLang} />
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
              disabled={waiting}
              onClick={() => void finish()}
              data-testid="signin-finish-btn"
            >
              {waiting ? t.signingIn : t.finishTitle}
            </button>
          </div>
        </main>
      </div>
    );
  }

  const address = email.trim().toLowerCase();
  return (
    <div className="home">
      <AppHeader homeLabel={t.homeLabel} lang={lang.htmlLang} />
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
                    forgetSentEmail();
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
        <div ref={botCheck.box} className="signin-bot-check" />
        <div className="lang-row">
          <LanguagePicker />
        </div>
      </main>
    </div>
  );
}
