import { createDb, createScratchAuth, type Db } from './db';
import { IMAGE_BUCKET, storedImagePath } from './mapImages';
import { LINK_SECONDS, setPictureSigner } from '../model/pictureLinks';
import { verifyProblem, type SignInProblem } from './signInProblem';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;

const LINK_PROBLEM: SignInProblem = { kind: 'link' };
const AUTH_ERROR_KEYS = ['error', 'error_code', 'error_description'];

/**
 * A sign-in link that failed (expired, already used) comes back with the
 * error in the address. Read it once, before anything else looks at the
 * address, and remove it so the hash router doesn't mistake it for a site link.
 */
function takeLinkErrorFromUrl(): SignInProblem | null {
  if (typeof window === 'undefined') return null;
  const u = new URL(window.location.href);
  const hash = new URLSearchParams(u.hash.slice(1));
  const inQuery = AUTH_ERROR_KEYS.some((k) => u.searchParams.has(k));
  const inHash = AUTH_ERROR_KEYS.some((k) => hash.has(k));
  if (!inQuery && !inHash) return null;
  for (const k of AUTH_ERROR_KEYS) u.searchParams.delete(k);
  if (inHash) u.hash = '';
  window.history.replaceState(null, '', u.toString());
  return LINK_PROBLEM;
}
let linkProblem = takeLinkErrorFromUrl();

/** Sign-in email types Supabase puts in the link (`type=`). */
const EMAIL_LINK_TYPES = ['email', 'magiclink', 'signup', 'invite', 'email_change'] as const;
export type EmailLinkType = (typeof EMAIL_LINK_TYPES)[number];

/**
 * Our sign-in emails link to the app itself with `?token_hash=…&type=email`
 * (see supabase/email-templates). Nothing is used up until the person presses
 * “Finish signing in”, so a work email scanner that opens the link first
 * doesn't spend it, and it works in any browser (no PKCE code to match).
 * Read it once and take it out of the address.
 */
function takeEmailLinkFromUrl(): { tokenHash: string; type: EmailLinkType; auto: boolean } | null {
  if (typeof window === 'undefined') return null;
  const u = new URL(window.location.href);
  const tokenHash = u.searchParams.get('token_hash');
  const type = u.searchParams.get('type') as EmailLinkType | null;
  if (!tokenHash) return null;
  // auto=1: the "account is open" email right after payment (worker/accounts.js), where the
  // buyer expects to land signed in. If a scanner used the link first, the usual "link didn't
  // work" message offers a new one.
  const auto = u.searchParams.get('auto') === '1';
  for (const k of ['token_hash', 'type', 'auto']) u.searchParams.delete(k);
  window.history.replaceState(null, '', u.toString());
  return { tokenHash, type: type && EMAIL_LINK_TYPES.includes(type) ? type : 'email', auto };
}
let emailLink = takeEmailLinkFromUrl();

/** A sign-in link from our email that is waiting for the person to press Finish signing in. */
export const pendingEmailLink = () => emailLink;

/** The link was handed to another tab (cloud/linkHandoff.ts), which used it. */
export const forgetEmailLink = () => {
  emailLink = null;
};

/** Uses the sign-in link from the email. On success the session appears and the app moves on. */
export async function finishEmailLink(): Promise<SignInProblem | null> {
  if (!emailLink) return LINK_PROBLEM;
  const problem = await signInWithEmailLink(emailLink);
  // Offline: keep the link so Finish signing in can be pressed again.
  if (problem?.kind !== 'offline') emailLink = null;
  return problem;
}

/**
 * Signs in with a link's token, here or for a tab the email opened (cloud/linkHandoff.ts).
 * `expectEmail`: the address the waiting tab asked an email for. A handed-over link for any other
 * account is refused and that sign-in dropped, so a link someone else sends can't quietly sign this
 * browser into their account (login CSRF: the person would then save their work into it).
 */
export async function signInWithEmailLink(
  link: { tokenHash: string; type: string },
  expectEmail?: string,
): Promise<SignInProblem | null> {
  if (!supabase) return { kind: 'unavailable' };
  const type = EMAIL_LINK_TYPES.find((t) => t === link.type) ?? 'email';
  if (!expectEmail) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: link.tokenHash, type });
    return error ? verifyProblem(error, 'link') : null;
  }
  // Signed in on a side client first, so the wrong account never reaches this tab or any other.
  const scratch = createScratchAuth(url!, key!);
  const { data, error } = await scratch.verifyOtp({ token_hash: link.tokenHash, type });
  if (error || !data.session) return verifyProblem(error ?? {}, 'link');
  if (data.user?.email?.toLowerCase() !== expectEmail) {
    // Ends that sign-in on the server too, so the link's session isn't left open.
    await scratch.signOut({ scope: 'local' }).catch(() => undefined);
    return LINK_PROBLEM;
  }
  const { error: saveError } = await supabase.auth.setSession(data.session);
  return saveError ? verifyProblem(saveError, 'link') : null;
}

/** The code printed in the sign-in email, typed on the “Check your email” screen. */
export async function signInWithCode(email: string, code: string): Promise<SignInProblem | null> {
  if (!supabase) return { kind: 'unavailable' };
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
  return error ? verifyProblem(error, 'badCode') : null;
}

/**
 * Why the person is back on the sign-in page, if a sign-in link failed. Also
 * covers a link opened in another browser: the code in the address can only
 * be used by the browser that asked for it, so it is still there, unused.
 */
export function takeSignInProblem(): SignInProblem | null {
  const u = new URL(window.location.href);
  if (u.searchParams.has('code')) {
    u.searchParams.delete('code');
    window.history.replaceState(null, '', u.toString());
    linkProblem = LINK_PROBLEM;
  }
  return linkProblem;
}
/** Once a new link is on its way, the old link's problem no longer applies. */
export const clearSignInProblem = () => {
  linkProblem = null;
};
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/**
 * Online mode is on when the build has a Supabase URL and public (anon) key.
 * The anon key is safe in the browser: row-level security decides what each
 * signed-in person can read or change. Without them the app runs in browser-only mode.
 */
export const supabase: Db | null =
  url && key
    ? createDb(url, key, { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true })
    : null;

// Map pictures are private: they load through signed links that file storage gives only to people
// allowed to see them (model/pictureLinks.ts).
if (supabase) {
  const db = supabase;
  setPictureSigner((paths) => db.storage.signedUrls(IMAGE_BUCKET, paths, LINK_SECONDS), storedImagePath);
}

/** Lets someone try the editor without an account; maps then stay in this browser. */
const LOCAL_KEY = 'bm.localMode';
export const localModeChosen = () => {
  try {
    return localStorage.getItem(LOCAL_KEY) === '1';
  } catch {
    return false;
  }
};
export const setLocalMode = (on: boolean) => {
  try {
    if (on) localStorage.setItem(LOCAL_KEY, '1');
    else localStorage.removeItem(LOCAL_KEY);
  } catch {
    /* private mode: stays online */
  }
};

/** Postgres/PostgREST errors carry a friendly message from our SQL functions. */
export { friendly } from '../errors/friendly';
