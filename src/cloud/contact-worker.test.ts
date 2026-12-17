import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import worker, { contact } from '../../worker/index.js';

const form = {
  Name: 'Pat',
  Company: 'Company',
  'Work email': 'pat@example.com',
  Industry: 'Valet',
  'Number of sites': '1',
  'Anything else': '<b>hi</b>',
  Page: 'https://bergeronmaps.com/',
};
const post = (body: unknown, origin = 'https://bergeronmaps.com') =>
  new Request('https://bergeronmaps.com/api/contact', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const ok = () => vi.fn(async () => new Response('{}', { status: 200 }));
const env = { RESEND_API_KEY: 're_test' };

describe('POST /api/contact', () => {
  it('emails the lead to the inbox through Resend, reply-to the visitor, with HTML escaped', async () => {
    const send = ok();
    const res = await contact(post(form), env, send);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer re_test');
    const mail = JSON.parse(String(init.body));
    expect(mail).toMatchObject({
      to: ['bergeronmaps@gmail.com'],
      reply_to: 'pat@example.com',
      subject: 'New map request: Company',
    });
    expect(mail.from).toContain('@bergeronmaps.com');
    expect(mail.html).toContain('&lt;b&gt;hi&lt;/b&gt;');
    expect(mail.html).not.toContain('<b>hi</b>');
  });
  it('lays the lead out like the other emails: logo, only the answers given, a Reply button, no middle dots', async () => {
    const send = ok();
    await contact(post({ ...form, Company: '', Industry: '', 'Anything else': '' }), env, send);
    const mail = JSON.parse(String((send.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(mail.subject).toBe('New map request: Pat');
    expect(mail.html).toContain('lockup.png');
    expect(mail.html).toContain('href="mailto:pat@example.com?subject=');
    expect(mail.html).toContain('Reply to Pat');
    expect(mail.html).not.toMatch(/Not given|\(nothing\)|Industry|·|&middot;/);
    expect(mail.html).toMatch(/Their note<\/p>\s*<p[^>]*>&nbsp;<\/p>/); // the note box stays, empty
    expect(mail.text).not.toContain('Not given');
  });
  it('treats the old placeholder words from cached pages as blank', async () => {
    const send = ok();
    await contact(post({ ...form, Company: 'Not given', 'Anything else': '(nothing)' }), env, send);
    const mail = JSON.parse(String((send.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(mail.html).not.toMatch(/Not given|\(nothing\)/);
    expect(mail.text).not.toMatch(/Not given|\(nothing\)/);
  });
  it('accepts the live and local addresses, and refuses pull request previews', async () => {
    for (const o of ['http://localhost:5173', 'https://www.bergeronmaps.com'])
      expect((await contact(post(form, o), env, ok())).status).toBe(200);
    expect((await contact(post(form, 'https://pr-7-bergeron-maps.bergeronmaps.workers.dev'), env, ok())).status).toBe(
      403,
    );
  });
  it('keeps every route shut on a preview address, which runs with the live secrets', async () => {
    const assets = { fetch: vi.fn(async () => new Response('page')) };
    const send = (path: string, host: string) =>
      worker.fetch(new Request(`https://${host}${path}`, { method: 'POST', body: '{}' }), { ...env, ASSETS: assets });
    for (const path of ['/api/checkout', '/api/stripe-webhook', '/api/access', '/api/sketch']) {
      const res = await send(path, 'pr-7-bergeron-maps.bergeronmaps.workers.dev');
      expect(res.status).toBe(403);
    }
    // Pages still load there, so a pull request can be looked at.
    expect(await (await send('/app/', 'pr-7-bergeron-maps.bergeronmaps.workers.dev')).text()).toBe('page');
    // On the live address the route runs (here it refuses a request with no Origin).
    expect((await send('/api/contact', 'bergeronmaps.com')).status).toBe(403);
    expect(await (await send('/api/contact', 'bergeronmaps.com')).json()).toEqual({
      success: false,
      error: 'Not allowed',
    });
  });
  it('refuses other sites, other methods, junk and missing details without sending', async () => {
    const send = ok();
    expect((await contact(post(form, 'https://evil.example'), env, send)).status).toBe(403);
    expect((await contact(post(form, 'https://bergeronmaps.com.evil.example'), env, send)).status).toBe(403);
    expect((await contact(new Request('https://bergeronmaps.com/api/contact'), env, send)).status).toBe(405);
    expect((await contact(post('not json'), env, send)).status).toBe(400);
    expect((await contact(post({ ...form, 'Work email': 'nope' }), env, send)).status).toBe(400);
    expect((await contact(post({ ...form, Name: '' }), env, send)).status).toBe(400);
    expect((await contact(post({ ...form, 'Anything else': 'x'.repeat(20000) }), env, send)).status).toBe(413);
    expect(send).not.toHaveBeenCalled();
  });
  it('quietly drops bots that fill the hidden field', async () => {
    const send = ok();
    const res = await contact(post({ ...form, _honey: 'x' }), env, send);
    expect(await res.json()).toEqual({ success: true });
    expect(send).not.toHaveBeenCalled();
  });
  it('says it failed when the key is missing or Resend refuses', async () => {
    expect((await contact(post(form), {}, ok())).status).toBe(503);
    expect(
      (
        await contact(
          post(form),
          env,
          vi.fn(async () => new Response('', { status: 422 })),
        )
      ).status,
    ).toBe(502);
  });
});

// @ts-expect-error plain JS module run by the Cloudflare Worker
import { access } from '../../worker/index.js';

describe('POST /api/access', () => {
  const company = '11111111-2222-3333-4444-555555555555';
  const site = { id: 'aaaaaaaa-0000-0000-0000-000000000001', name: 'Site Name', slug: 'site-name' };
  const other = { id: 'aaaaaaaa-0000-0000-0000-000000000002', name: 'Other Site', slug: 'other' };
  const aEnv = { RESEND_API_KEY: 're_test', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' };
  const req = (body: unknown, headers: Record<string, string> = { authorization: 'Bearer user-jwt' }) =>
    new Request('https://bergeronmaps.com/api/access', {
      method: 'POST',
      headers: { origin: 'https://bergeronmaps.com', ...headers },
      body: JSON.stringify(body),
    });
  /** A fake Supabase + Resend: list_members answers `members` (or refuses), and every call is recorded. */
  const fake = (members: unknown[] | null) => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fn = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
      if (url.endsWith('/rpc/list_members')) return members ? json(members) : json({ message: 'no' }, 403);
      if (url.endsWith('/auth/v1/user')) return json({ id: 'bbbbbbbb-0000-4000-8000-000000000001' });
      if (url.endsWith('/rpc/take_form_send')) return json(JSON.parse(String(init.body)).p_daily_limit > 0);
      if (url.includes('/companies?')) return json([{ name: 'Company' }]);
      if (url.includes('/facilities?')) return json([other, site]);
      if (url === 'https://api.resend.com/emails') return json({ id: 'e1' });
      return json({}, 404);
    });
    return { fn, calls };
  };

  it('checks with the manager’s own token, then emails the person their one site link', async () => {
    const { fn, calls } = fake([{ email: 'Pat@Example.com', role: 'manager', facility_ids: [site.id] }]);
    const res = await access(req({ company, email: 'pat@example.com' }), aEnv, fn);
    expect(res.status).toBe(200);
    const list = calls.find((c) => c.url.endsWith('/rpc/list_members'))!;
    expect((list.init.headers as Record<string, string>).authorization).toBe('Bearer user-jwt');
    const mail = JSON.parse(String(calls.find((c) => c.url.includes('resend'))!.init.body));
    expect(mail.to).toEqual(['pat@example.com']);
    expect(mail.subject).toBe('You now have access to Site Name on Bergeron Maps');
    expect(mail.text).toContain('https://bergeronmaps.com/app/#/site-name');
    expect(mail.html).toContain('lockup.png');
    expect(mail.text).not.toContain('Other Site');
  });
  it('links to this site even when a script sends another allowed Origin', async () => {
    const { fn, calls } = fake([{ email: 'pat@example.com', role: 'manager', facility_ids: [site.id] }]);
    const res = await access(
      req({ company, email: 'pat@example.com' }, { authorization: 'Bearer user-jwt', origin: 'http://localhost:5173' }),
      aEnv,
      fn,
    );
    expect(res.status).toBe(200);
    const mail = JSON.parse(String(calls.find((c) => c.url.includes('resend'))!.init.body));
    expect(mail.text).toContain('https://bergeronmaps.com/app/#/site-name');
    expect(mail.text).not.toContain('localhost');
  });
  it('a regional manager gets the company and the app link', async () => {
    const { fn, calls } = fake([{ email: 'r@example.com', role: 'manager', facility_ids: null }]);
    expect((await access(req({ company, email: 'r@example.com' }), aEnv, fn)).status).toBe(200);
    const mail = JSON.parse(String(calls.find((c) => c.url.includes('resend'))!.init.body));
    expect(mail.text).toContain('manage every site in Company');
    expect(mail.text).toContain('Open Bergeron Maps: https://bergeronmaps.com/app/\n');
  });
  it('writes the email in the language the manager picked, and the link opens the app in it', async () => {
    const { fn, calls } = fake([{ email: 'pat@example.com', role: 'employee', facility_ids: [site.id] }]);
    expect((await access(req({ company, email: 'pat@example.com', lang: 'es' }), aEnv, fn)).status).toBe(200);
    const mail = JSON.parse(String(calls.find((c) => c.url.includes('resend'))!.init.body));
    expect(mail.subject).toBe('Ya tiene acceso a Site Name en Bergeron Maps');
    expect(mail.text).toContain('Ahora puede ver los mapas de Site Name en Bergeron Maps.');
    expect(mail.text).toContain('https://bergeronmaps.com/app/?lang=es#/site-name');
    expect(mail.html).toContain('<html lang="es">');
    expect(mail.html).toContain('Estamos aquí para ayudarle');
    expect(mail.html).toContain('El equipo de Bergeron Maps');
    expect(mail.html).toContain('<strong>Site Name</strong>');
  });
  it('falls back to English for a language it doesn’t know', async () => {
    const { fn, calls } = fake([{ email: 'pat@example.com', role: 'manager', facility_ids: [site.id] }]);
    expect((await access(req({ company, email: 'pat@example.com', lang: '<b>' }), aEnv, fn)).status).toBe(200);
    const mail = JSON.parse(String(calls.find((c) => c.url.includes('resend'))!.init.body));
    expect(mail.subject).toBe('You now have access to Site Name on Bergeron Maps');
    expect(mail.text).toContain('https://bergeronmaps.com/app/#/site-name');
    expect(mail.html).not.toContain('<b>');
  });
  it('sends nothing for someone not on the manager’s team, or when the manager can’t list the team', async () => {
    for (const members of [[{ email: 'someone@else.com', role: 'employee', facility_ids: [site.id] }], null]) {
      const { fn, calls } = fake(members);
      const res = await access(req({ company, email: 'pat@example.com' }), aEnv, fn);
      expect([403, 404]).toContain(res.status);
      expect(calls.some((c) => c.url.includes('resend'))).toBe(false);
    }
  });
  it('stops a visitor who sends too many access emails at once, before any email goes out', async () => {
    const { fn, calls } = fake([{ email: 'pat@example.com', role: 'manager', facility_ids: [site.id] }]);
    const seen: string[] = [];
    const limited = {
      ...aEnv,
      API_LIMIT_PER_VISITOR: {
        limit: async ({ key }: { key: string }) => {
          seen.push(key);
          return { success: false };
        },
      },
    };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await access(req({ company, email: 'pat@example.com' }), limited, fn)).status).toBe(429);
    expect(seen[0]).toMatch(/^access:/);
    expect(calls).toEqual([]);
  });
  it('stops one manager after a day’s worth of access emails, counted by who they are', async () => {
    const { fn, calls } = fake([{ email: 'pat@example.com', role: 'manager', facility_ids: [site.id] }]);
    const counted = { ...aEnv, SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x' };
    expect((await access(req({ company, email: 'pat@example.com' }), counted, fn)).status).toBe(200);
    const take = calls.find((c) => c.url.endsWith('/rpc/take_form_send'))!;
    expect(JSON.parse(String(take.init.body))).toEqual({
      p_form: 'ac:bbbbbbbb-0000-4000-8000-000000000001',
      p_daily_limit: 40,
    });
    // The counter says today's ceiling is used up: nothing goes out.
    const full = vi.fn(async (url: string, init: RequestInit) =>
      url.endsWith('/rpc/take_form_send') ? new Response('false') : fn(url, init),
    );
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    calls.length = 0;
    expect((await access(req({ company, email: 'pat@example.com' }), counted, full)).status).toBe(429);
    expect(calls.some((c) => c.url.includes('resend'))).toBe(false);
  });
  it('refuses without a sign-in, from other sites, with bad input or when not set up', async () => {
    const { fn, calls } = fake([]);
    expect((await access(req({ company, email: 'p@e.co' }, {}), aEnv, fn)).status).toBe(401);
    expect(
      (
        await access(
          new Request('https://bergeronmaps.com/api/access', {
            method: 'POST',
            headers: { origin: 'https://evil.example', authorization: 'Bearer t' },
            body: '{}',
          }),
          aEnv,
          fn,
        )
      ).status,
    ).toBe(403);
    expect((await access(req({ company: 'not-a-uuid', email: 'p@e.co' }), aEnv, fn)).status).toBe(400);
    expect((await access(req({ company, email: 'nope' }), aEnv, fn)).status).toBe(400);
    expect((await access(req({ company, email: 'p@e.co' }), { ...aEnv, RESEND_API_KEY: '' }, fn)).status).toBe(503);
    expect(calls).toEqual([]);
  });

  describe('bot protection', () => {
    const limiter = (allow: boolean) => ({ limit: vi.fn(async () => ({ success: allow })) });
    const withIp = (ip: string) => {
      const r = post(form);
      r.headers.set('cf-connecting-ip', ip);
      return r;
    };
    const daily = (answer: unknown, status = 200) =>
      vi.fn(async (url: string) =>
        url.includes('take_form_send')
          ? new Response(JSON.stringify(answer), { status })
          : new Response('{}', { status: 200 }),
      );
    const dbEnv = { ...env, SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x' };

    it('counts each visitor by address and all visitors together, per minute', async () => {
      const perVisitor = limiter(true),
        all = limiter(true);
      expect(
        (
          await contact(
            withIp('203.0.113.9'),
            { ...env, FORM_LIMIT_PER_VISITOR: perVisitor, FORM_LIMIT_ALL: all },
            ok(),
          )
        ).status,
      ).toBe(200);
      expect(perVisitor.limit).toHaveBeenCalledWith({ key: 'contact:203.0.113.9' });
      expect(all.limit).toHaveBeenCalledWith({ key: 'contact' });
    });

    it('sends nothing when a visitor or everyone together is over the per-minute limit', async () => {
      for (const limits of [
        { FORM_LIMIT_PER_VISITOR: limiter(false), FORM_LIMIT_ALL: limiter(true) },
        { FORM_LIMIT_PER_VISITOR: limiter(true), FORM_LIMIT_ALL: limiter(false) },
      ]) {
        const send = ok();
        const res = await contact(withIp('203.0.113.9'), { ...env, ...limits }, send);
        expect(res.status).toBe(429);
        expect(await res.json()).toMatchObject({ success: false });
        expect(send).not.toHaveBeenCalled();
      }
    });

    it('counts the send in the database as the Worker and sends nothing once the day is used up', async () => {
      const send = daily(false);
      expect((await contact(post(form), dbEnv, send)).status).toBe(429);
      expect(send).toHaveBeenCalledTimes(1);
      const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe('https://db.example/rest/v1/rpc/take_form_send');
      expect((init.headers as Record<string, string>).apikey).toBe('sb_secret_x');
      expect(JSON.parse(String(init.body))).toEqual({ p_form: 'contact', p_daily_limit: 30 });
    });

    it('sends while the day still has room', async () => {
      const send = daily(true);
      expect((await contact(post(form), dbEnv, send)).status).toBe(200);
      expect(send.mock.calls.map((c) => (c as unknown as [string])[0])).toEqual([
        'https://db.example/rest/v1/rpc/take_form_send',
        'https://api.resend.com/emails',
      ]);
    });

    it('lets the lead through when the daily count cannot be checked', async () => {
      // Before the database step is run the function is missing (404); a lost lead costs more than one extra email.
      expect((await contact(post(form), dbEnv, daily({ message: 'not found' }, 404))).status).toBe(200);
      const broken = vi.fn(async (url: string) => {
        if (url.includes('take_form_send')) throw new Error('network');
        return new Response('{}', { status: 200 });
      });
      expect((await contact(post(form), dbEnv, broken)).status).toBe(200);
    });

    it('does not count bots caught by the hidden field', async () => {
      const perVisitor = limiter(true);
      await contact(post({ ...form, _honey: 'x' }), { ...env, FORM_LIMIT_PER_VISITOR: perVisitor }, ok());
      expect(perVisitor.limit).not.toHaveBeenCalled();
    });
  });
});
