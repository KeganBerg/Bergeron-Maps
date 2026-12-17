// POST /api/support: the email for a support ticket kept in the app (migration 20261203000000).
// The app saves the ticket or reply in the database first, then asks for its email:
//   { kind: 'new', ticket }   a manager's new ticket, emailed to support@bergeronmaps.com.
//   { kind: 'reply', ticket } the latest reply: our team's goes to the customer, the customer's to us.
// Everything in the email is read from the database with the caller's own sign-in, so the database's
// rules decide what they may see, and only the newest message, written by the caller in the last ten
// minutes, can be emailed: an old or someone else's message can never be sent again from here.
import { ORIGIN, EMAIL, reply, esc, shell, button, takePersonSend } from './shared.js';
import { customerLanguage, letter, heading, para, small } from './emailParts.js';
import { overVisitorLimit } from './limits.js';
import { APP_URL } from './accounts.js';

export const SUPPORT = 'support@bergeronmaps.com';
const URGENCY_COLOR = { Normal: '#555555', Soon: '#8a5a00', Urgent: '#b42318' };
const FRESH_MS = 10 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const text = (v, max) =>
  String(v ?? '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .slice(0, max);
const line = (v, max) => text(v, max).replace(/\s+/g, ' ');

export async function support(request, env, send = fetch, now = Date.now()) {
  if (request.method !== 'POST') return reply(405, { success: false, error: 'POST only' });
  const origin = request.headers.get('origin') || '';
  if (!ORIGIN.test(origin)) return reply(403, { success: false, error: 'Not allowed' });
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return reply(401, { success: false, error: 'Sign in first' });
  if (await overVisitorLimit(env, request, 'support'))
    return reply(429, { success: false, error: 'Too many tickets at once. Wait a minute and try again.' });
  let body;
  try {
    body = JSON.parse((await request.text()).slice(0, 4000));
  } catch {
    return reply(400, { success: false, error: 'Bad request' });
  }
  const kind = body?.kind;
  const id = String(body?.ticket || '');
  if (!['new', 'reply'].includes(kind) || !UUID.test(id)) return reply(400, { success: false, error: 'Bad request' });
  if (!env.RESEND_API_KEY || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY)
    return reply(503, { success: false, error: 'Not set up' });

  const base = env.SUPABASE_URL.replace(/\/$/, '');
  const auth = { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const [user, tickets, messages] = await Promise.all([
    send(`${base}/auth/v1/user`, { headers: auth }),
    send(`${base}/rest/v1/support_tickets?id=eq.${id}&select=*,companies(name),facilities(name)`, { headers: auth }),
    send(
      `${base}/rest/v1/support_messages?ticket_id=eq.${id}&select=id,from_support,author,body,created_at&order=created_at.desc&limit=1`,
      { headers: auth },
    ),
  ]);
  if (!user.ok) return reply(401, { success: false, error: 'Sign in first' });
  const me = await user.json();
  const row = tickets.ok ? (await tickets.json())[0] : null;
  const last = messages.ok ? (await messages.json())[0] : null;
  // The database shows a ticket only to the person who opened it and to our team.
  if (!row || !last) return reply(404, { success: false, error: 'Ticket not found' });
  const stale = (iso) => !(now - Date.parse(iso) <= FRESH_MS);
  if (
    last.author !== me?.id ||
    stale(last.created_at) ||
    (kind === 'new' && (last.from_support || stale(row.created_at)))
  )
    return reply(409, { success: false, error: 'Nothing new to send' });
  // A daily ceiling per customer (PERSON_DAILY_LIMIT): the message itself is saved and shows in the app
  // either way, only its email notice stops. Our own team's answers always go out.
  if (!last.from_support && !(await takePersonSend(env, send, 'support', me.id)))
    return reply(429, { success: false, error: 'Too many ticket emails today. Your message is saved in the app.' });

  // Files sent with the message are named in the email; they open in the app, never as attachments.
  const files = await send(
    `${base}/rest/v1/support_files?message_id=eq.${last.id}&select=name&order=created_at`,
    { headers: auth },
  ).then(
    async (r) => (r.ok ? (await r.json()).map((f) => line(f.name, 120)) : []),
    () => [],
  );
  const t = {
    id,
    files,
    number: row.number,
    subject: line(row.subject, 120),
    topic: line(row.topic, 80),
    urgency: ['Normal', 'Soon', 'Urgent'].includes(row.urgency) ? row.urgency : 'Normal',
    company: row.companies?.name || 'Unknown company',
    site: row.facilities?.name || '',
    email: String(row.email || '').toLowerCase(),
    details: text(last.body, 4000),
    page: line(body?.page, 300),
    browser: line(body?.browser, 300),
  };
  if (!EMAIL.test(t.email)) return reply(400, { success: false, error: 'Bad request' });

  let message;
  if (kind === 'new') {
    const members = await send(`${base}/rest/v1/rpc/list_members`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ p_company: row.company_id }),
    });
    const list = members.ok ? (await members.json()) || [] : [];
    const m = list.find((x) => String(x.email || '').toLowerCase() === t.email);
    t.role = m ? ROLE[m.role] || m.role : 'Bergeron Maps admin';
    message = {
      to: [SUPPORT],
      reply_to: t.email,
      subject: ticketSubject(t),
      html: ticketEmail(t),
      text: ticketText(t),
    };
  } else if (last.from_support) {
    message = {
      to: [t.email],
      reply_to: SUPPORT,
      subject: `Re: Ticket #${t.number}: ${t.subject}`,
      ...customerReplyMessage(t),
    };
  } else {
    message = {
      to: [SUPPORT],
      reply_to: t.email,
      subject: `Re: ${ticketSubject(t)}`,
      html: replyEmail(t, 'support'),
      text: replyText(t, 'support'),
    };
  }
  const res = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: 'Bergeron Maps support <noreply@bergeronmaps.com>', ...message }),
  });
  if (!res.ok) return reply(502, { success: false, error: 'Email service failed' });
  return reply(200, { success: true, number: t.number });
}

/** Where each side reads and answers the thread in the app. */
export const ticketLink = (id, side) => `${APP_URL}#/${side === 'support' ? 'support' : 'tickets'}/${id}`;

const ROLE = { owner: 'Account lead', manager: 'Manager' };

export const ticketSubject = (t) =>
  `${t.urgency === 'Normal' ? '' : `[${t.urgency}] `}Ticket #${t.number}: ${t.subject} (${t.company})`.replace(
    /[\r\n]+/g,
    ' ',
  );

/** App pages by the first part of their address, as people know them. */
const PAGES = {
  '': 'Maps',
  team: 'Sites & people',
  admin: 'All accounts',
  billing: 'Billing',
  training: 'Training',
  support: 'Support tickets',
  locations: 'My Locations',
  edit: 'the map editor',
  view: 'a map',
};

/** "Safari on Mac": the browser and device in plain words, from the browser's long technical name. */
export function browserName(ua) {
  if (!ua) return '';
  const app = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\/|FxiOS/.test(ua)
      ? 'Firefox'
      : /Chrome\/|CriOS/.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'a browser';
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(ua)
            ? 'Mac'
            : '';
  return os ? `${app} on ${os}` : app;
}

/** One quiet line for the foot of the email: "Sent from All accounts, Safari on Mac." */
export function sentFrom(t) {
  const first = String(t.page || '')
    .replace(/^#?\/?/, '')
    .split(/[/?]/)[0];
  const page = PAGES[first];
  const parts = [page ? `Sent from ${page}` : 'Sent from the Bergeron Maps app', browserName(t.browser)];
  return `${parts.filter(Boolean).join(', ')}.`;
}

/** The ticket as a wrapped email: number and urgency, the title, who and where, then their words. */
export function ticketEmail(t) {
  const facts = [
    [
      'From',
      `<a href="mailto:${esc(t.email)}" style="color:#0b0b0b;">${esc(t.email)}</a><br><span style="color:#666666;font-size:13px;">${esc(t.role)}</span>`,
    ],
    ['Company', esc(t.company)],
    ['Site', esc(t.site || 'Whole company')],
    ['Topic', esc(t.topic)],
  ];
  const row = ([k, v]) =>
    `<tr><td style="padding:10px 16px 10px 0;border-top:1px solid #e6e6e1;font-size:14px;color:#666666;vertical-align:top;white-space:nowrap;width:96px;">${k}</td>` +
    `<td style="padding:10px 0;border-top:1px solid #e6e6e1;font-size:15px;color:#0b0b0b;">${v}</td></tr>`;
  const color = URGENCY_COLOR[t.urgency] || URGENCY_COLOR.Normal;
  return shell(
    `<p style="margin:0 0 10px;font-size:13px;color:#666666;">Support ticket <strong style="color:#0b0b0b;">#${esc(t.number)}</strong>
<span style="display:inline-block;margin-left:8px;padding:2px 8px;border:1px solid ${color};color:${color};font-size:12px;font-weight:bold;">${esc(t.urgency)}</span></p>
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;">${esc(t.subject)}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;border-bottom:1px solid #e6e6e1;">${facts.map(row).join('')}</table>
<p style="margin:0 0 6px;font-size:14px;font-weight:bold;color:#0b0b0b;">What they wrote</p>
<p style="margin:0 0 24px;padding:12px 16px;background:#f7f7f4;border-left:3px solid #0b0b0b;font-size:15px;line-height:1.5;color:#333333;white-space:pre-wrap;">${esc(t.details)}</p>
${filesHtml(t)}${button(ticketLink(t.id, 'support'), 'Reply in Bergeron Maps')}
<p style="margin:16px 0 24px;font-size:13px;line-height:1.5;color:#777777;">Reply in the app so they see it under My tickets.</p>`,
    esc(sentFrom(t)),
  );
}

export function ticketText(t) {
  const lines = [
    `Support ticket #${t.number} (${t.urgency})`,
    t.subject,
    '',
    `From: ${t.email} (${t.role})`,
    `Company: ${t.company}`,
    `Site: ${t.site || 'Whole company'}`,
    `Topic: ${t.topic}`,
    '',
    t.details,
    '',
    ...filesText(t),
  ];
  lines.push(sentFrom(t), '', `Reply in Bergeron Maps: ${ticketLink(t.id, 'support')}`);
  return lines.join('\n');
}

/** "2 files: screenshot.png, invoice.pdf. Open the ticket to see them." Nothing when there are none. */
export function filesLine(t) {
  const n = t.files?.length ?? 0;
  if (!n) return '';
  return `${n === 1 ? '1 file' : `${n} files`}: ${t.files.join(', ')}. Open the ticket to see ${n === 1 ? 'it' : 'them'}.`;
}
const filesHtml = (t) =>
  filesLine(t) ? `<p style="margin:-12px 0 24px;font-size:14px;color:#555555;">${esc(filesLine(t))}</p>\n` : '';
const filesText = (t) => (filesLine(t) ? [filesLine(t), ''] : []);

/** The block that quotes what someone wrote in a ticket. */
const quoted = (text) =>
  `<p style="margin:0 0 24px;padding:12px 16px;background:#f7f7f4;border-left:3px solid #0b0b0b;font-size:15px;line-height:1.5;color:#333333;white-space:pre-wrap;">${esc(text)}</p>`;

/**
 * Our team's reply, for the customer, as {html, text}: the same building blocks as every other
 * customer email (emailParts.js). In English, the language the team writes replies in.
 */
export function customerReplyMessage(t) {
  const body = `${heading('We replied to your support ticket')}
${para(`<strong>#${esc(t.number)}: ${esc(t.subject)}</strong>`)}
${quoted(t.details)}
${filesHtml(t)}${button(ticketLink(t.id, 'customer'), 'See the ticket and reply')}
${small('You can also find it in the app under Help and support, My tickets.')}`;
  return letter(customerLanguage('en'), { preview: `Ticket #${t.number}: ${t.subject}`, body });
}

/**
 * A reply in the thread. To the customer: our team's words and a button to the ticket in the app,
 * where they can answer. To our team: the customer's words and a button to the Support tickets page.
 */
export function replyEmail(t, to) {
  const intro =
    to === 'customer'
      ? `Bergeron Maps support replied to your ticket <strong>#${esc(t.number)}</strong>.`
      : `${esc(t.email)} replied to ticket <strong>#${esc(t.number)}</strong> (${esc(t.company)}).`;
  return shell(
    `<p style="margin:0 0 10px;font-size:14px;color:#666666;">${intro}</p>
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;">${esc(t.subject)}</h1>
<p style="margin:0 0 24px;padding:12px 16px;background:#f7f7f4;border-left:3px solid #0b0b0b;font-size:15px;line-height:1.5;color:#333333;white-space:pre-wrap;">${esc(t.details)}</p>
${filesHtml(t)}${button(ticketLink(t.id, to), to === 'customer' ? 'See the ticket and reply' : 'Reply in Bergeron Maps')}
<p style="margin:16px 0 24px;font-size:13px;line-height:1.5;color:#777777;">${
      to === 'customer'
        ? 'You can also find it in the app under Help and support, My tickets.'
        : 'Reply in the app so they see it under My tickets.'
    }</p>`,
    'Sent from Help and support in the Bergeron Maps app.',
  );
}

export function replyText(t, to) {
  return [
    to === 'customer'
      ? `Bergeron Maps support replied to your ticket #${t.number}.`
      : `${t.email} replied to ticket #${t.number} (${t.company}).`,
    t.subject,
    '',
    t.details,
    '',
    ...filesText(t),
    `${to === 'customer' ? 'See the ticket and reply' : 'Reply in Bergeron Maps'}: ${ticketLink(t.id, to)}`,
  ].join('\n');
}
