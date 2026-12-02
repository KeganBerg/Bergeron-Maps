/* Error-tracking addresses. No browser code here: the build config reads it too. */

/** Where a Sentry DSN (https://<key>@<host>/<project>) takes reports. */
export function sentryTarget(dsn: string): string | null {
  try {
    const u = new URL(dsn);
    const project = u.pathname.replace(/^\/+|\/+$/g, '');
    if (!u.username || !project) return null;
    return `${u.protocol}//${u.host}/api/${project}/envelope/?sentry_version=7&sentry_key=${u.username}`;
  } catch {
    return null;
  }
}

/** The error-tracking host, for the page's content security policy. */
export function sentryOrigin(dsn: string | undefined): string | null {
  if (!dsn) return null;
  try {
    return new URL(dsn).origin;
  } catch {
    return null;
  }
}

/**
 * The Supabase host for the page's content security policy: only our own project, so a script
 * slipped into a page couldn't send data to someone else's Supabase project. Falls back to any
 * Supabase host when the build has no project address (a local build without settings).
 */
export function supabaseOrigins(url: string | undefined): { https: string; wss: string } {
  try {
    const u = new URL(url || '');
    if (u.protocol === 'https:' && u.hostname.endsWith('.supabase.co'))
      return { https: u.origin, wss: `wss://${u.host}` };
  } catch {
    /* no address: fall back below */
  }
  return { https: 'https://*.supabase.co', wss: 'wss://*.supabase.co' };
}
