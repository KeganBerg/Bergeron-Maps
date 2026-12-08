// Scheduled maintenance emails (SLA section 4.2: at least 48 hours' notice). A Bergeron Maps admin
// schedules a window in All accounts (src/cloud/MaintenancePanel.tsx), which then calls
//   POST /api/maintenance {window}   with the admin's Supabase token,
// and every account lead and manager gets one email about it, in the language they use the app in.
//
// Resend's free plan sends 100 emails a day in all, sign-in emails included, so this sends at most
// DAILY_EMAILS a day and the daily cron (worker/index.js "scheduled") sends the rest the next day.
// Who was emailed is kept in maintenance_emails (migration 20261208030000), so nobody gets two.
import { ORIGIN, reply, esc, shell, para, footerWith, serviceHeaders } from './shared.js';
import { emailWords } from '../src/i18n/emails.ts';
import { languageOf, matchLanguage } from '../src/i18n/languages.ts';
import { describeWindow } from '../src/model/maintenance.ts';

/** Leaves about half of the day's 100 emails for sign-in, access and billing emails. */
export const DAILY_EMAILS = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function maintenance(request, env, send = fetch, now = new Date()) {
  if (request.method !== 'POST') return reply(405, { success: false, error: 'POST only' });
  if (!ORIGIN.test(request.headers.get('origin') || '')) return reply(403, { success: false, error: 'Not allowed' });
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return reply(401, { success: false, error: 'Sign in first' });
  let body;
  try {
    body = JSON.parse((await request.text()).slice(0, 500));
  } catch {
    return reply(400, { success: false, error: 'Bad request' });
  }
  const id = String(body?.window || '');
  if (!UUID.test(id)) return reply(400, { success: false, error: 'Bad request' });
  if (!ready(env)) return reply(503, { success: false, error: 'Emails are not set up' });

  const base = env.SUPABASE_URL.replace(/\/$/, '');
  const admin = await send(`${base}/rest/v1/rpc/is_platform_admin`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: '{}',
  });
  if (!admin.ok || (await admin.json()) !== true) return reply(403, { success: false, error: 'Not allowed' });

  const result = await emailWindow(env, send, id, now);
  if (result.error) return reply(result.status ?? 502, { success: false, error: result.error });
  return reply(200, { success: true, sent: result.sent, left: result.left });
}

/** The daily cron: the rest of the emails for every window that hasn't started yet. */
export async function sendMaintenanceEmails(env, send = fetch, now = new Date()) {
  if (!ready(env)) return;
  const res = await send(
    `${base(env)}/rest/v1/maintenance_windows?starts_at=gt.${now.toISOString()}&select=id&order=starts_at`,
    { headers: serviceHeaders(env) },
  );
  if (!res.ok) return console.error('Maintenance windows could not be read', res.status);
  for (const w of await res.json()) {
    const r = await emailWindow(env, send, w.id, now);
    if (r.error) console.error('Maintenance emails failed', r.error);
  }
}

const ready = (env) =>
  !!(env.RESEND_API_KEY && env.SUPABASE_URL && env.SUPABASE_ANON_KEY && (env.SUPABASE_SERVICE_ROLE_KEY || '').trim());
const base = (env) => env.SUPABASE_URL.replace(/\/$/, '');

/** Emails the people not yet told about one window, as many as today's budget allows. */
async function emailWindow(env, send, id, now) {
  const db = (path, init = {}) =>
    send(`${base(env)}/rest/v1/${path}`, { ...init, headers: { ...serviceHeaders(env), ...(init.headers || {}) } });
  const [win, today, people] = await Promise.all([
    db(`maintenance_windows?id=eq.${id}&select=id,starts_at,ends_at`),
    db(`maintenance_emails?sent_at=gte.${now.toISOString().slice(0, 10)}T00:00:00Z&select=user_id`),
    db('rpc/maintenance_recipients', { method: 'POST', body: JSON.stringify({ p_window: id }) }),
  ]);
  if (!win.ok || !today.ok || !people.ok) return { error: 'The database could not be read' };
  const w = (await win.json())[0];
  if (!w) return { status: 404, error: 'That maintenance window no longer exists' };
  if (Date.parse(w.starts_at) <= now.getTime()) return { status: 409, error: 'That maintenance window has started' };
  const all = await people.json();
  const budget = Math.max(0, DAILY_EMAILS - (await today.json()).length);
  const batch = all.slice(0, budget);
  if (batch.length) {
    // Resend's batch call takes up to 100 emails at once, one per person, so no one sees the others' addresses.
    const res = await send('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify(batch.map((p) => maintenanceEmail(w, p))),
    });
    if (!res.ok) return { error: 'The email service failed' };
    const saved = await db('maintenance_emails', {
      method: 'POST',
      headers: { prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify(batch.map((p) => ({ window_id: id, user_id: p.user_id }))),
    });
    if (!saved.ok) console.error('Maintenance emails sent but not recorded', saved.status);
  }
  return { sent: batch.length, left: all.length - batch.length };
}

/** One person's email about a window, as a Resend message, in their language. */
export function maintenanceEmail(w, person) {
  const code = matchLanguage(person.lang) ?? 'en';
  const words = emailWords(code);
  const m = words.maintenance;
  const lang = languageOf(code);
  const { day, from, to } = describeWindow(w, lang, m.zone);
  const html = shell(
    `<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;">${esc(m.heading)}</h1>
${para(esc(m.when(day, from, to)))}
${para(esc(m.during))}`,
    footerWith(words.questions),
    lang.htmlLang,
  );
  const text = `${m.when(day, from, to)}\n\n${m.during}\n\n${words.questions.join('support@bergeronmaps.com')}\n\nBergeron Maps, bergeronmaps.com`;
  return {
    from: 'Bergeron Maps <noreply@bergeronmaps.com>',
    reply_to: 'support@bergeronmaps.com',
    to: [person.email],
    subject: m.subject(day).replace(/[\r\n]+/g, ' '),
    html,
    text,
  };
}
