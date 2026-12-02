import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { support } from '../../worker/support.js';

const company = '11111111-1111-1111-1111-111111111111';
const env = { RESEND_API_KEY: 're_test', SUPABASE_URL: 'https://db.example', SUPABASE_ANON_KEY: 'anon' };
const ticket = {
  company,
  number: 'BM-7K2Q9X',
  topic: 'Something isn’t working',
  urgency: 'Urgent',
  site: 'Site Name',
  subject: 'Map won’t open <b>',
  details: 'The map spins forever on the phone.\nSince this morning.',
  page: '#/team',
  browser: 'Safari on iPhone',
};
const req = (body: unknown, origin = 'https://bergeronmaps.com', token = 'user-jwt') =>
  new Request('https://bergeronmaps.com/api/support', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

/** A fake Supabase and Resend. `members` null means the caller may not list the team (an employee). */
function fake(members: unknown[] | null) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/v1/user')) return json({ email: 'Pat@Example.com' });
    if (url.endsWith('/rpc/list_members')) return members ? json(members) : json({ message: 'no' }, 403);
    if (url.includes('/companies?')) return json([{ name: 'Company' }]);
    if (url === 'https://api.resend.com/emails') return json({ id: 'e1' });
    return json({}, 404);
  });
  const mail = () => JSON.parse(String(calls.find((c) => c.url.includes('resend'))!.init.body));
  return { fn, calls, mail };
}

describe('POST /api/support', () => {
  it('emails a manager’s ticket to support, copied to the manager, who is the reply address', async () => {
    const { fn, mail } = fake([{ email: 'pat@example.com', role: 'manager', facility_ids: null }]);
    const res = await support(req(ticket), env, fn);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, number: 'BM-7K2Q9X' });
    const m = mail();
    expect(m).toMatchObject({ to: ['support@bergeronmaps.com'], cc: ['pat@example.com'], reply_to: 'pat@example.com' });
    expect(m.subject).toBe('[Urgent] BM-7K2Q9X: Map won’t open <b> (Company)');
    expect(m.html).toContain('lockup.png');
    expect(m.html).toContain('Map won’t open &lt;b&gt;');
    expect(m.html).not.toContain('<b>');
    expect(m.html).toContain('Manager');
    expect(m.text).toContain('Site: Site Name');
    expect(m.text).toContain('Since this morning.');
  });

  it('refuses employees: only managers can list the team', async () => {
    const { fn, calls } = fake(null);
    expect((await support(req(ticket), env, fn)).status).toBe(403);
    expect(calls.some((c) => c.url.includes('resend'))).toBe(false);
  });

  it('refuses without a sign-in, from other sites, with bad input or when not set up', async () => {
    const { fn, calls } = fake([]);
    expect((await support(req(ticket, 'https://bergeronmaps.com', ''), env, fn)).status).toBe(401);
    expect((await support(req(ticket, 'https://evil.example'), env, fn)).status).toBe(403);
    expect((await support(req({ ...ticket, details: 'short' }), env, fn)).status).toBe(400);
    expect((await support(req({ ...ticket, number: 'x' }), env, fn)).status).toBe(400);
    expect((await support(req(ticket), {}, fn)).status).toBe(503);
    expect(calls.some((c) => c.url.includes('resend'))).toBe(false);
  });

  it('stops a visitor sending many tickets at once', async () => {
    const { fn, calls } = fake([]);
    const limited = { ...env, API_LIMIT_PER_VISITOR: { limit: async () => ({ success: false }) } };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await support(req(ticket), limited, fn)).status).toBe(429);
    expect(calls).toEqual([]);
  });
});
