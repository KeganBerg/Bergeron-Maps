/**
 * The address this browser last asked a sign-in email for, so "Check your email" survives the page
 * reloading. On a phone, leaving the browser to copy the code from the mail app often reloads the
 * page when the person comes back (the phone frees memory), and a new app version can reload it too.
 * Without this, the page came back on the empty email box and the person felt thrown out.
 *
 * It is kept in localStorage, not sessionStorage, because a phone that reloads a tab does not always
 * bring sessionStorage back. It lasts as long as the code does: Supabase's email codes expire after
 * an hour (Authentication > Email > Email OTP expiration).
 */
const KEY = 'bm.signinSent';
export const SENT_KEEP_MS = 60 * 60 * 1000;

interface Sent {
  email: string;
  at: number;
}

export function rememberSentEmail(email: string, now = Date.now()) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ email, at: now } satisfies Sent));
  } catch {
    /* storage blocked: the code screen just doesn't survive a reload */
  }
}

/** The address a sign-in email went to in the last hour, or null. */
export function sentEmail(now = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Sent>;
    if (typeof s.email === 'string' && typeof s.at === 'number' && now - s.at >= 0 && now - s.at < SENT_KEEP_MS)
      return s.email;
    localStorage.removeItem(KEY);
  } catch {
    /* unreadable: start over */
  }
  return null;
}

/** Signed in, or the person chose another address: the code screen is done. */
export function forgetSentEmail() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing stored */
  }
}
