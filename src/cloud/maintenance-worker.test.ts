import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { DAILY_EMAILS, maintenance, maintenanceEmail, sendMaintenanceEmails } from '../../worker/maintenance.js';

const id = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-08T15:00:00Z');
const env = {
  RESEND_API_KEY: 're_test',
  SUPABASE_URL: 'https://db.example',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x',
};
const win = { id, starts_at: '2026-12-13T06:00:00Z', ends_at: '2026-12-13T09:00:00Z' };
const person = (n: number, lang = 'en') => ({ user_id: `u${n}`, email: `person${n}@company.test`, lang });
const req = (body: unknown, token = 'admin-jwt', origin = 'https://bergeronmaps.com') =>
  new Request('https://bergeronmaps.com/api/maintenance', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

/** A fake Supabase and Resend: `sentToday` emails already went out today, `people` are still to tell. */
function fake({ admin = true, people = [person(1, 'es'), person(2)], sentToday = 0, window = win as unknown } = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    if (url.endsWith('/rpc/is_platform_admin')) return json(admin);
    if (url.includes('/maintenance_windows?')) return json(window ? [window] : []);
    if (url.includes('/maintenance_emails?'))
      return json(Array.from({ length: sentToday }, (_, i) => ({ user_id: `x${i}` })));
    if (url.endsWith('/rpc/maintenance_recipients')) return json(people);
    if (url.endsWith('/maintenance_emails')) return new Response(null, { status: 201 });
    if (url === 'https://api.resend.com/emails/batch') return json({ data: [] });
    return json({}, 404);
  });
  const batch = () => JSON.parse(String(calls.find((c) => c.url.includes('resend'))?.init.body ?? 'null'));
  const recorded = () =>
    JSON.parse(String(calls.find((c) => c.url.endsWith('/maintenance_emails'))?.init.body ?? 'null'));
  return { fn, calls, batch, recorded };
}

describe('POST /api/maintenance', () => {
  it('emails each account lead and manager once, in their language, and records who was told', async () => {
    const f = fake();
    const res = await maintenance(req({ window: id }), env, f.fn, NOW);
    expect(await res.json()).toEqual({ success: true, sent: 2, left: 0 });
    const [es, en] = f.batch();
    expect(es.to).toEqual(['person1@company.test']);
    expect(es.subject).toBe('Mantenimiento programado el domingo, 13 de diciembre');
    expect(en.subject).toBe('Scheduled maintenance on Sunday, December 13');
    expect(en.text.replace(/\s/g, ' ')).toContain('from 1:00 AM to 4:00 AM Eastern Time.');
    expect(en.html).toContain('<html lang="en">');
    expect(f.recorded()).toEqual([
      { window_id: id, user_id: 'u1' },
      { window_id: id, user_id: 'u2' },
    ]);
  });

  it('stays within the day’s email budget and leaves the rest for the daily run', async () => {
    const f = fake({ people: Array.from({ length: 30 }, (_, i) => person(i)), sentToday: DAILY_EMAILS - 10 });
    const res = await maintenance(req({ window: id }), env, f.fn, NOW);
    expect(await res.json()).toEqual({ success: true, sent: 10, left: 20 });
    expect(f.batch()).toHaveLength(10);
  });

  it('refuses anyone but a Bergeron Maps admin, and a window that has started or is gone', async () => {
    const notAdmin = fake({ admin: false });
    expect((await maintenance(req({ window: id }), env, notAdmin.fn, NOW)).status).toBe(403);
    expect(notAdmin.batch()).toBeNull();
    expect((await maintenance(req({ window: id }, ''), env, fake().fn, NOW)).status).toBe(401);
    expect((await maintenance(req({ window: id }, 'x', 'https://evil.test'), env, fake().fn, NOW)).status).toBe(403);
    expect((await maintenance(req({ window: 'nope' }), env, fake().fn, NOW)).status).toBe(400);
    const started = fake({ window: { ...win, starts_at: '2026-12-08T14:00:00Z' } });
    expect((await maintenance(req({ window: id }), env, started.fn, NOW)).status).toBe(409);
    expect((await maintenance(req({ window: id }), env, fake({ window: null }).fn, NOW)).status).toBe(404);
    expect(
      (await maintenance(req({ window: id }), { ...env, SUPABASE_SERVICE_ROLE_KEY: '' }, fake().fn, NOW)).status,
    ).toBe(503);
  });

  it('the daily run sends what is left for windows still to come', async () => {
    const f = fake();
    await sendMaintenanceEmails(env, f.fn, NOW);
    expect(f.calls[0].url).toContain('starts_at=gt.2026-12-08T15:00:00.000Z');
    expect(f.batch()).toHaveLength(2);
  });
});

describe('the maintenance email', () => {
  it('writes Haitian Creole dates with Haitian names and says the day in every language', () => {
    expect(maintenanceEmail(win, person(1, 'ht')).subject).toBe('Antretyen pwograme dimanch 13 desanm');
    expect(maintenanceEmail(win, person(1, 'xx')).subject).toBe('Scheduled maintenance on Sunday, December 13');
    expect(maintenanceEmail(win, person(1, 'zh')).html).toContain('lang="zh-Hans"');
  });
});
