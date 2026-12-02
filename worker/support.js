// POST /api/support: a manager's support ticket, from Help and support in the app
// (src/cloud/SupportTicket.tsx, fields in src/model/supportTicket.ts). Emailed to the support
// address with the manager as the reply address and a copy to the manager, so either side can
// answer by replying. Only owners and managers of the company can send one: the database's
// list_members answers only them, so employees and strangers are refused.
import { ORIGIN, EMAIL, reply, esc, shell, button } from './shared.js';
import { overVisitorLimit } from './limits.js';

export const SUPPORT = 'support@bergeronmaps.com';
const URGENCY_COLOR = { Normal: '#555555', Soon: '#8a5a00', Urgent: '#b42318' };

const text = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const line = (v, max) => text(v, max).replace(/\s+/g, ' ');

export async function support(request, env, send = fetch) {
  if (request.method !== 'POST') return reply(405, { success: false, error: 'POST only' });
  const origin = request.headers.get('origin') || '';
  if (!ORIGIN.test(origin)) return reply(403, { success: false, error: 'Not allowed' });
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return reply(401, { success: false, error: 'Sign in first' });
  if (await overVisitorLimit(env, request, 'support'))
    return reply(429, { success: false, error: 'Too many tickets at once. Wait a minute and try again.' });
  let body;
  try {
    body = JSON.parse((await request.text()).slice(0, 12000));
  } catch {
    return reply(400, { success: false, error: 'Bad request' });
  }
  const company = String(body?.company || '');
  const ticket = {
    number: /^[1-9][0-9]{5}$/.test(body?.number) ? body.number : '',
    topic: line(body?.topic, 80),
    urgency: ['Normal', 'Soon', 'Urgent'].includes(body?.urgency) ? body.urgency : 'Normal',
    site: line(body?.site, 120),
    subject: line(body?.subject, 120),
    details: text(body?.details, 4000),
    page: line(body?.page, 300),
    browser: line(body?.browser, 300),
  };
  if (!/^[0-9a-f-]{36}$/i.test(company) || !ticket.number || !ticket.topic || !ticket.subject || ticket.details.length < 10)
    return reply(400, { success: false, error: 'Bad request' });
  if (!env.RESEND_API_KEY || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY)
    return reply(503, { success: false, error: 'Not set up' });

  const base = env.SUPABASE_URL.replace(/\/$/, '');
  const auth = { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const [user, members, co] = await Promise.all([
    send(`${base}/auth/v1/user`, { headers: auth }),
    send(`${base}/rest/v1/rpc/list_members`, { method: 'POST', headers: auth, body: JSON.stringify({ p_company: company }) }),
    send(`${base}/rest/v1/companies?id=eq.${company}&select=name`, { headers: auth }),
  ]);
  if (!user.ok) return reply(401, { success: false, error: 'Sign in first' });
  // Only owners and managers (and Bergeron Maps admins) get the member list back.
  if (!members.ok) return reply(403, { success: false, error: 'Only managers can open a ticket' });
  const email = String((await user.json())?.email || '').toLowerCase();
  if (!EMAIL.test(email)) return reply(401, { success: false, error: 'Sign in first' });
  const me = ((await members.json()) || []).find((m) => String(m.email || '').toLowerCase() === email);
  const role = me ? ROLE[me.role] || me.role : 'Bergeron Maps admin';
  const companyName = (co.ok && (await co.json())[0]?.name) || 'Unknown company';

  const t = { ...ticket, email, role, company: companyName };
  const res = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: 'Bergeron Maps support <noreply@bergeronmaps.com>',
      to: [SUPPORT],
      cc: [email],
      reply_to: email,
      subject: ticketSubject(t),
      html: ticketEmail(t),
      text: ticketText(t),
    }),
  });
  if (!res.ok) return reply(502, { success: false, error: 'Email service failed' });
  return reply(200, { success: true, number: ticket.number });
}

const ROLE = { owner: 'Account lead', manager: 'Manager' };

export const ticketSubject = (t) =>
  `${t.urgency === 'Normal' ? '' : `[${t.urgency}] `}Ticket #${t.number}: ${t.subject} (${t.company})`.replace(/[\r\n]+/g, ' ');

/** The ticket as a wrapped email: number and urgency, the title, who and where, then their words. */
export function ticketEmail(t) {
  const facts = [
    ['From', `<a href="mailto:${esc(t.email)}" style="color:#0b0b0b;">${esc(t.email)}</a><br><span style="color:#666666;font-size:13px;">${esc(t.role)}</span>`],
    ['Company', esc(t.company)],
    ['Site', esc(t.site || 'Whole company')],
    ['Topic', esc(t.topic)],
  ];
  const row = ([k, v]) =>
    `<tr><td style="padding:10px 16px 10px 0;border-top:1px solid #e6e6e1;font-size:14px;color:#666666;vertical-align:top;white-space:nowrap;width:96px;">${k}</td>` +
    `<td style="padding:10px 0;border-top:1px solid #e6e6e1;font-size:15px;color:#0b0b0b;">${v}</td></tr>`;
  const color = URGENCY_COLOR[t.urgency] || URGENCY_COLOR.Normal;
  const mailto = `mailto:${esc(t.email)}?subject=${encodeURIComponent(`Re: Ticket #${t.number}: ${t.subject}`)}`;
  const where = [t.page && `Page: ${esc(t.page)}`, t.browser && `Browser: ${esc(t.browser)}`].filter(Boolean).join('<br>');
  return shell(
    `<p style="margin:0 0 10px;font-size:13px;color:#666666;">Support ticket <strong style="color:#0b0b0b;">#${esc(t.number)}</strong>
<span style="display:inline-block;margin-left:8px;padding:2px 8px;border:1px solid ${color};color:${color};font-size:12px;font-weight:bold;">${esc(t.urgency)}</span></p>
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;">${esc(t.subject)}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;border-bottom:1px solid #e6e6e1;">${facts.map(row).join('')}</table>
<p style="margin:0 0 6px;font-size:14px;font-weight:bold;color:#0b0b0b;">What they wrote</p>
<p style="margin:0 0 24px;padding:12px 16px;background:#f7f7f4;border-left:3px solid #0b0b0b;font-size:15px;line-height:1.5;color:#333333;white-space:pre-wrap;">${esc(t.details)}</p>
${button(mailto, 'Reply to this ticket')}
<p style="margin:16px 0 24px;font-size:13px;line-height:1.5;color:#777777;">Or just hit Reply: it goes to ${esc(t.email)}, who has a copy of this ticket.</p>`,
    `${where ? `${where}<br>` : ''}Sent from Help and support in the Bergeron Maps app.`,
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
  ];
  if (t.page) lines.push(`Page: ${t.page}`);
  if (t.browser) lines.push(`Browser: ${t.browser}`);
  return lines.join('\n');
}
