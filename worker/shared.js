// Pieces every route in the Worker shares: the company inbox, which pages may call the API,
// the JSON reply, and the email frame (logo bar, white card, small footer) that matches the
// sign-in emails in supabase/email-templates/.

export const INBOX = 'bergeronmaps@gmail.com';
export const FROM = 'Bergeron Maps website <noreply@bergeronmaps.com>';
// Customer emails come from plain "Bergeron Maps", and replies go to the public support address
// (it forwards to INBOX), so the company Gmail address never shows.
export const CUSTOMER_FROM = 'Bergeron Maps <noreply@bergeronmaps.com>';
export const SUPPORT_EMAIL = 'support@bergeronmaps.com';
// Pages allowed to call the API: the live site and local development. Not the workers.dev test and
// preview addresses: every preview runs with the live Worker's secrets (Stripe, Resend, the database's
// service key), so its API stays shut (API_HOST below).
export const ORIGIN = /^https:\/\/(www\.)?bergeronmaps\.com$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
// Addresses where the Worker's own routes (/api/*) answer. A pull request's preview copy
// (pr-<n>-bergeron-maps...workers.dev) runs code nobody has merged yet with the live secrets, so it
// serves the pages but not the routes that send email, take payments or use the service key.
export const API_HOST = /^((www\.)?bergeronmaps\.com|localhost|127\.0\.0\.1)$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const reply = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const FONT = 'font-family:Arial,Helvetica,sans-serif;';

/** Same frame as the sign-in emails in supabase/email-templates/: logo bar, white card, small footer. */
/** The footer: the site, then "Questions? Email support@..." in the email's language. */
export const footerWith = ([before, after]) =>
  `<a href="https://bergeronmaps.com" style="color:#777777;">bergeronmaps.com</a><br>${esc(before)}<a href="mailto:support@bergeronmaps.com" style="color:#777777;">support@bergeronmaps.com</a>${esc(after)}`;
const FOOTER = footerWith(['Questions? Email ', '']);

/**
 * `preview` is the grey line inboxes show beside the subject. Without it they show the first text
 * they find, which is the logo's alt text. Hidden in the email itself.
 */
export function shell(inner, footer = FOOTER, htmlLang = 'en', preview = '') {
  const hidden = preview
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${esc(preview)}</div>\n`
    : '';
  return `<!doctype html><html lang="${htmlLang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"></head>
<body style="margin:0;padding:0;background:#f2f2ef;">
${hidden}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f2f2ef;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border:1px solid #dcdcd6;">
<tr><td style="padding:24px 28px;background:#0b0b0b;"><img src="https://bergeronmaps.com/img/email/lockup.png" width="331" height="40" alt="Bergeron Maps" style="display:block;border:0;"></td></tr>
<tr><td style="padding:28px 28px 8px;${FONT}color:#0b0b0b;">
${inner}
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #e6e6e1;${FONT}font-size:12px;line-height:1.5;color:#777777;">
${footer}
</td></tr></table></td></tr></table></body></html>`;
}

export const button = (href, label) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#0b0b0b" style="background:#0b0b0b;">
<a href="${href}" style="display:inline-block;padding:14px 28px;${FONT}font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">${label}</a>
</td></tr></table>`;


export const para = (html) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;">${html}</p>`;

/**
 * Sends one email to a customer through Resend, with replies to the support address. A failure is logged, not thrown: the caller's real work already happened, and
 * retrying it would repeat other emails.
 */
export async function sendEmail(env, send, message) {
  if (!env.RESEND_API_KEY) return false;
  const res = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: CUSTOMER_FROM, reply_to: SUPPORT_EMAIL, ...message }),
  });
  if (!res.ok) console.error('Customer email failed', res.status);
  return res.ok;
}

/** Headers that call Supabase as the service role (Cloudflare secret SUPABASE_SERVICE_ROLE_KEY). */
export function serviceHeaders(env) {
  const key = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const headers = { apikey: key, 'content-type': 'application/json' };
  // Older keys are JWTs and also go in Authorization; the newer sb_secret_ keys go in apikey only.
  if (key.startsWith('eyJ')) headers.authorization = `Bearer ${key}`;
  return headers;
}

/** Emails each public form may send in a day (UTC), all visitors together. */
// A quote sends two emails (the customer's and our copy), so it gets a smaller count.
// 'checkout-expired' counts Checkout pages that closed unpaid (stripe.js), each a lead email and a reminder.
export const FORM_DAILY_LIMIT = { contact: 30, quote: 20, 'checkout-expired': 20 };

/**
 * Emails one signed-in person may set off in a day (UTC), counted per person: "you've been given
 * access" emails (/api/access) and support ticket notices (/api/support). Every email uses the same
 * Resend allowance as the sign-in emails (about 100 a day on the free plan), so without a ceiling
 * one manager's account, or a script using its sign-in, could stop everyone's sign-in emails for the
 * day. The per-minute limit alone (limits.js) still allowed thousands a day. Each prefix plus the
 * 36-character person id stays inside the counter's 40-character key.
 */
export const PERSON_DAILY_LIMIT = { access: { prefix: 'ac:', limit: 40 }, support: { prefix: 'su:', limit: 30 } };

/** Counts one email toward this person's PERSON_DAILY_LIMIT[kind]; false once today's ceiling is used up. */
export const takePersonSend = (env, send, kind, userId) =>
  takeDailySend(env, send, PERSON_DAILY_LIMIT[kind].prefix + userId, PERSON_DAILY_LIMIT[kind].limit);

/**
 * Bot protection for the public forms, which anyone can post without signing in. Every email
 * they send uses the same Resend allowance as the order, welcome and sign-in emails (about 100 a
 * day on the free plan), so a script posting a form over and over could stop those for a day.
 * Answers true when this request must not send its email. The checks, cheapest first:
 *   - two Cloudflare rate limits (wrangler.jsonc "ratelimits", free): per visitor (by IP
 *     address) and for all visitors together, each per minute. Cloudflare counts roughly and per
 *     data center, which is enough to slow a script down;
 *   - the daily ceiling FORM_DAILY_LIMIT, counted in the database (take_form_send in
 *     supabase/migrations/20261130000000_form_daily_limit.sql), so even a slow script can't use
 *     up the day's allowance.
 * When a check can't run (local development, the tests, the database not answering) the request
 * is let through: a lost lead costs more than an occasional extra email.
 */
export async function overFormLimit(env, request, form, send = fetch) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const checks = [
    env.FORM_LIMIT_PER_VISITOR?.limit({ key: `${form}:${ip}` }),
    env.FORM_LIMIT_ALL?.limit({ key: form }),
  ].filter(Boolean);
  const minute = await Promise.all(checks);
  if (minute.some((r) => !r.success)) {
    console.warn(`Form limit reached (per minute): ${form}`);
    return true;
  }
  return !(await takeDailySend(env, send, form));
}

/**
 * Counts one email toward today's FORM_DAILY_LIMIT[form], or `limit` (take_form_send, migration
 * 20261130000000) and answers false once the day's ceiling is used up. When the count can't be taken
 * (local development, the tests, the database not answering) it answers true: a lost lead costs more
 * than an occasional extra email.
 */
export async function takeDailySend(env, send, form, limit = FORM_DAILY_LIMIT[form]) {
  if (!(env.SUPABASE_SERVICE_ROLE_KEY || '').trim() || !env.SUPABASE_URL) return true;
  try {
    const res = await send(`${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/take_form_send`, {
      method: 'POST', headers: serviceHeaders(env), body: JSON.stringify({ p_form: form, p_daily_limit: limit }),
    });
    if (!res.ok) {
      console.error('Daily email limit check failed', res.status);
      return true;
    }
    if ((await res.json()) === false) {
      console.warn(`Daily email limit reached: ${form}`);
      return false;
    }
  } catch (e) {
    console.error('Daily email limit check failed', e.message);
  }
  return true;
}
