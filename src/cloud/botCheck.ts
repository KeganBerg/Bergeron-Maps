import { useEffect, useRef } from 'react';

/**
 * The bot check on the sign-in screen (Cloudflare Turnstile, free). Without it a script can ask for
 * sign-in emails to made-up addresses until the day's email allowance is gone (Resend's free plan:
 * 100 a day, shared by every email we send), and then nobody gets a sign-in link until tomorrow.
 * Supabase checks the token Turnstile gives the browser before it sends any sign-in email
 * (Authentication > Bot and Abuse Protection, docs/EMAIL.md section 7).
 *
 * Off until the build has a site key (VITE_TURNSTILE_SITE_KEY, the GitHub variable TURNSTILE_SITE_KEY):
 * then the sign-in screen sends no token, as before. Most people never see the check; Turnstile shows
 * a small box only when it is unsure.
 */
export const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || '';
export const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** The part of Turnstile's browser API the sign-in screen uses. */
interface Turnstile {
  render(
    el: HTMLElement,
    options: {
      sitekey: string;
      appearance: 'interaction-only';
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    },
  ): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | null = null;

/** Loads Turnstile's script once per page. */
function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TURNSTILE_SCRIPT;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not load')));
    s.onerror = () => {
      loading = null;
      reject(new Error('Turnstile did not load'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** How long a press of "Email me a link" waits for the check before sending anyway (Supabase then says no). */
const WAIT_MS = 15000;

/**
 * Puts the bot check in the element `box` points at, while `active` (that element is on screen). `token()` answers the check's token (waiting for
 * it while Turnstile is still deciding), or undefined when the check is off or didn't finish; each
 * token works once, so the check starts over after every use.
 */
export function useBotCheck(active: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const state = useRef<{ api?: Turnstile; id?: string; token?: string; waiting: ((t?: string) => void)[] }>({
    waiting: [],
  });

  useEffect(() => {
    const el = box.current;
    if (!TURNSTILE_SITE_KEY || !active || !el) return;
    const s = state.current;
    const settle = (token?: string) => {
      s.token = token;
      if (token) s.waiting.splice(0).forEach((done) => done(token));
    };
    let gone = false;
    loadTurnstile().then(
      (api) => {
        if (gone) return;
        s.api = api;
        s.id = api.render(el, {
          sitekey: TURNSTILE_SITE_KEY,
          appearance: 'interaction-only',
          callback: settle,
          'expired-callback': () => settle(undefined),
          'error-callback': () => settle(undefined),
        });
      },
      () => s.waiting.splice(0).forEach((done) => done(undefined)),
    );
    return () => {
      gone = true;
      if (s.api && s.id) s.api.remove(s.id);
      s.api = s.id = s.token = undefined;
    };
  }, [active]);

  const token = async (): Promise<string | undefined> => {
    if (!TURNSTILE_SITE_KEY) return undefined;
    const s = state.current;
    const t =
      s.token ??
      (await new Promise<string | undefined>((resolve) => {
        s.waiting.push(resolve);
        setTimeout(() => resolve(undefined), WAIT_MS);
      }));
    // Used up once sent: start a fresh check for the next press.
    s.token = undefined;
    if (s.api && s.id) s.api.reset(s.id);
    return t;
  };

  return { box, token };
}
