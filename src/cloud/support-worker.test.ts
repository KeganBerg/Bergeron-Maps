import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { browserName, sentFrom, support } from '../../worker/support.js';

const id = '22222222-2222-4222-8222-222222222222';
const me = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NOW = Date.parse('2026-12-03T10:05:00Z');
const env = { RESEND_API_KEY: 're_test', SUPABASE_URL: 'https://db.example', SUPABASE_ANON_KEY: 'anon' };
const row = {
  id,
  number: '482193',
  company_id: '11111111-1111-1111-1111-111111111111',
  email: 'Pat@Example.com',
  topic: 'Something isn’t working',
  urgency: 'Urgent',
  subject: 'Map won’t open <b>',
  created_at: '2026-12-03T10:00:00Z',
  companies: { name: 'Company' },
  facilities: { name: 'Site Name' },
};
const first = {
  id: '33333333-3333-4333-8333-333333333333',
  from_support: false,
  author: me,
  body: 'The map spins forever on the phone.\nSince this morning.',
  created_at: '2026-12-03T10:00:00Z',
};
const req = (body: unknown, origin = 'https://bergeronmaps.com', token = 'user-jwt') =>
  new Request('https://bergeronmaps.com/api/support', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

/** A fake Supabase and Resend. `ticket` null is what the database answers someone who may not see it. */
function fake(ticket: unknown | null = row, last: unknown = first, files: { name: string }[] = [], dailyRoom = true) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/v1/user')) return json({ id: me, email: 'pat@example.com' });
    if (url.includes('/support_tickets?')) return json(ticket ? [ticket] : []);
    if (url.includes('/support_messages?')) return json(ticket ? [last] : []);
    if (url.includes('/support_files?message_id=eq.33333333-3333-4333-8333-333333333333&')) return json(files);
    if (url.endsWith('/rpc/list_members')) return json([{ email: 'pat@example.com', role: 'manager' }]);
    if (url.endsWith('/rpc/take_form_send')) return json(dailyRoom);
    if (url === 'https://api.resend.com/emails') return json({ id: 'e1' });
    return json({}, 404);
  });
  const mail = () => JSON.parse(String(calls.find((c) => c.url.includes('resend'))!.init.body));
  const sent = () => calls.some((c) => c.url.includes('resend'));
  return { fn, calls, mail, sent };
}
const run = (body: unknown, f: ReturnType<typeof fake>, e: object = env) => support(req(body), e, f.fn, NOW);

describe('POST /api/support', () => {
  it('stops a customer’s ticket emails after a day’s worth, counted by who they are, but never our replies', async () => {
    const counted = { ...env, SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x' };
    const full = fake(row, first, [], false);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await run({ kind: 'new', ticket: id }, full, counted)).status).toBe(429);
    expect(full.sent()).toBe(false);
    const take = full.calls.find((c) => c.url.endsWith('/rpc/take_form_send'))!;
    expect(JSON.parse(String(take.init.body))).toEqual({ p_form: `su:${me}`, p_daily_limit: 30 });
    const ours = fake(row, { ...first, from_support: true }, [], false);
    expect((await run({ kind: 'reply', ticket: id }, ours, counted)).status).toBe(200);
    expect(ours.sent()).toBe(true);
  });
  it('emails a new ticket to support, with the manager as the reply address and a link to answer in the app', async () => {
    const f = fake();
    const res = await run(
      {
        kind: 'new',
        ticket: id,
        page: '#/team',
        browser:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      },
      f,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, number: '482193' });
    const m = f.mail();
    expect(m).toMatchObject({ to: ['support@bergeronmaps.com'], reply_to: 'pat@example.com' });
    expect(m.cc).toBeUndefined();
    expect(m.subject).toBe('[Urgent] Ticket #482193: Map won’t open <b> (Company)');
    expect(m.html).toContain('Map won’t open &lt;b&gt;');
    expect(m.html).not.toContain('<b>');
    expect(m.html).toContain('Manager');
    expect(m.html).toContain(`https://bergeronmaps.com/app/#/support/${id}`);
    expect(m.text).toContain('Site: Site Name');
    expect(m.text).toContain('Since this morning.');
    // Where it was sent from, in plain words: no raw addresses or browser strings.
    expect(m.html).toContain('Sent from Sites &amp; people, Safari on iPhone.');
    expect(m.html).not.toContain('#/team');
  });

  it('names the files sent with the message; they open in the app, never as attachments', async () => {
    const f = fake(row, first, [{ name: 'screenshot.png' }, { name: 'invoice <1>.pdf' }]);
    expect((await run({ kind: 'new', ticket: id }, f)).status).toBe(200);
    const m = f.mail();
    expect(m.text).toContain('2 files: screenshot.png, invoice <1>.pdf. Open the ticket to see them.');
    expect(m.html).toContain('2 files: screenshot.png, invoice &lt;1&gt;.pdf.');
    expect(m.attachments).toBeUndefined();
    const none = fake();
    await run({ kind: 'new', ticket: id }, none);
    expect(none.mail().text).not.toContain('Open the ticket to see');
  });

  it('names the page and browser in plain words', () => {
    const mac =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6 Safari/605.1.15';
    const win =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0';
    expect(browserName(mac)).toBe('Safari on Mac');
    expect(browserName(win)).toBe('Edge on Windows');
    expect(sentFrom({ page: '#/admin?company=ff1f6134-886c-449f-9a27-29bdb402c5cc', browser: mac })).toBe(
      'Sent from All accounts, Safari on Mac.',
    );
    expect(sentFrom({ page: '#/edit/123', browser: '' })).toBe('Sent from the map editor.');
    expect(sentFrom({ page: '#/somewhere-new', browser: '' })).toBe('Sent from the Bergeron Maps app.');
  });

  it('emails our reply to the customer, with a link to the ticket in the app', async () => {
    const f = fake(row, {
      from_support: true,
      author: me,
      body: 'Fixed. Try again.',
      created_at: '2026-12-03T10:04:00Z',
    });
    expect((await run({ kind: 'reply', ticket: id }, f)).status).toBe(200);
    const m = f.mail();
    expect(m).toMatchObject({ to: ['pat@example.com'], reply_to: 'support@bergeronmaps.com' });
    expect(m.subject).toBe('Re: Ticket #482193: Map won’t open <b>');
    expect(m.html).toContain('Fixed. Try again.');
    expect(m.html).toContain(`https://bergeronmaps.com/app/#/tickets/${id}`);
  });

  it('emails the customer’s reply to support', async () => {
    const f = fake(row, { from_support: false, author: me, body: 'Still broken.', created_at: '2026-12-03T10:04:00Z' });
    expect((await run({ kind: 'reply', ticket: id }, f)).status).toBe(200);
    expect(f.mail()).toMatchObject({ to: ['support@bergeronmaps.com'], reply_to: 'pat@example.com' });
    expect(f.mail().html).toContain('Still broken.');
  });

  it('sends nothing for a ticket the caller can’t see, or a message that isn’t theirs or isn’t new', async () => {
    const hidden = fake(null);
    expect((await run({ kind: 'reply', ticket: id }, hidden)).status).toBe(404);
    const theirs = fake(row, { ...first, author: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' });
    expect((await run({ kind: 'reply', ticket: id }, theirs)).status).toBe(409);
    const old = fake(row, { ...first, created_at: '2026-12-03T09:00:00Z' });
    expect((await run({ kind: 'reply', ticket: id }, old)).status).toBe(409);
    // "new" can't send a later reply as if it were a new ticket.
    const later = fake(row, { ...first, from_support: true, created_at: '2026-12-03T10:04:00Z' });
    expect((await run({ kind: 'new', ticket: id }, later)).status).toBe(409);
    for (const f of [hidden, theirs, old, later]) expect(f.sent()).toBe(false);
  });

  it('refuses without a sign-in, from other sites, with bad input or when not set up', async () => {
    const f = fake();
    const ok = { kind: 'new', ticket: id };
    expect((await support(req(ok, 'https://bergeronmaps.com', ''), env, f.fn, NOW)).status).toBe(401);
    expect((await support(req(ok, 'https://evil.example'), env, f.fn, NOW)).status).toBe(403);
    expect((await run({ kind: 'spam', ticket: id }, f)).status).toBe(400);
    expect((await run({ kind: 'new', ticket: 'x' }, f)).status).toBe(400);
    expect((await run(ok, f, {})).status).toBe(503);
    expect(f.sent()).toBe(false);
  });

  it('stops a visitor sending many at once', async () => {
    const f = fake();
    const limited = { ...env, API_LIMIT_PER_VISITOR: { limit: async () => ({ success: false }) } };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await run({ kind: 'new', ticket: id }, f, limited)).status).toBe(429);
    expect(f.calls).toEqual([]);
  });
});
