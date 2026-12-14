// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JS module run by the Cloudflare Worker
import { readSketch, SKETCH_DAILY_LIMIT, SKETCH_SCHEMA } from '../../worker/sketch.js';

const env = {
  ANTHROPIC_API_KEY: 'sk-ant-test',
  SUPABASE_URL: 'https://db.example',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_abc',
};
const READING = { floors: [{ name: 'F1', page_box: [0, 0, 1, 1], rows: [], lanes: [], features: [], unsure: [] }] };

/** A fake Supabase and Claude. `role` decides what the caller may do; `underLimit` the daily counter's answer. */
function services({
  member = true,
  admin = false,
  underLimit = true,
  answer = JSON.stringify(READING),
  stop = 'end_turn',
} = {}) {
  return vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const json = (b: unknown, status = 200) =>
      new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
    if (url.endsWith('/auth/v1/user')) return json({ id: '11111111-1111-1111-1111-111111111111' });
    if (url.includes('/rest/v1/memberships')) return json(member ? [{ user_id: 'u' }] : []);
    if (url.includes('/rpc/is_platform_admin')) return json(admin);
    if (url.includes('/rpc/take_form_send')) return json(underLimit);
    if (url.includes('api.anthropic.com'))
      return json({
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-5',
        content: [{ type: 'text', text: answer }],
        stop_reason: stop,
        usage: { input_tokens: 2000, output_tokens: 1500 },
      });
    return json({}, 404);
  });
}
const post = (
  body: unknown = { image: 'AAAA', mediaType: 'image/jpeg' },
  headers: Record<string, string> = { authorization: 'Bearer t' },
) =>
  new Request('https://bergeronmaps.com/api/sketch', {
    method: 'POST',
    headers: { origin: 'https://bergeronmaps.com', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const read = async (r: Response) => ({ status: r.status, body: await r.json() });
const urls = (send: ReturnType<typeof vi.fn>) => send.mock.calls.map(([u]) => String(u instanceof Request ? u.url : u));

describe('reading a sketch photo (worker/sketch.js)', () => {
  it('sends the photo to Claude and answers the reading', async () => {
    const send = services();
    const { status, body } = await read(await readSketch(post(), env, send));
    expect(status).toBe(200);
    expect(body).toEqual({ success: true, reading: READING });
    const call = send.mock.calls.find(([u]) => String(u).includes('api.anthropic.com'))!;
    const sent = JSON.parse(String((call[1] as RequestInit).body));
    expect(sent.model).toBe('claude-opus-5-5');
    expect(sent.messages[0].content[0]).toMatchObject({
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' },
    });
    expect(sent.output_config.format).toEqual({ type: 'json_schema', schema: SKETCH_SCHEMA });
  });

  it('says whether it is set up, so the app can hide the option', async () => {
    expect((await read(await readSketch(new Request('https://bergeronmaps.com/api/sketch'), env))).body).toEqual({
      on: true,
    });
    const off = { ...env, ANTHROPIC_API_KEY: '' };
    expect((await read(await readSketch(new Request('https://bergeronmaps.com/api/sketch'), off))).body).toEqual({
      on: false,
    });
    expect((await readSketch(post(), off, services())).status).toBe(503);
  });

  it('turns away other sites, signed-out people and employees, before any cost', async () => {
    const send = services({ member: false });
    expect((await readSketch(post(undefined, { origin: 'https://evil.example' }), env, send)).status).toBe(403);
    expect((await readSketch(post(undefined, {}), env, send)).status).toBe(401);
    expect((await readSketch(post(), env, send)).status).toBe(403);
    expect(urls(send).some((u) => u.includes('anthropic'))).toBe(false);
  });

  it('counts only memberships in companies that are not paused', async () => {
    const send = services();
    await readSketch(post(), env, send);
    const member = urls(send).find((u) => u.includes('/rest/v1/memberships'));
    expect(member).toContain('companies!inner(paused_at)');
    expect(member).toContain('companies.paused_at=is.null');
  });
  it('lets a Bergeron Maps admin in without a membership', async () => {
    expect((await readSketch(post(), env, services({ member: false, admin: true }))).status).toBe(200);
  });

  it('stops at the daily ceiling, per person and for everyone', async () => {
    const send = services({ underLimit: false });
    const { status, body } = await read(await readSketch(post(), env, send));
    expect(status).toBe(429);
    expect(body.error).toMatch(/most photos allowed today/);
    const counted = send.mock.calls
      .filter(([u]) => String(u).includes('take_form_send'))
      .map(([, i]) => JSON.parse(String((i as RequestInit).body)));
    expect(counted).toEqual([
      { p_form: 'sk:11111111-1111-1111-1111-111111111111', p_daily_limit: SKETCH_DAILY_LIMIT.person },
      { p_form: 'sketch', p_daily_limit: SKETCH_DAILY_LIMIT.everyone },
    ]);
    expect(counted[0].p_form.length).toBeLessThanOrEqual(40);
    expect(urls(send).some((u) => u.includes('anthropic'))).toBe(false);
  });

  it('refuses malformed photos', async () => {
    const send = services();
    expect((await readSketch(post('not json'), env, send)).status).toBe(400);
    expect((await readSketch(post({ image: 'AAAA', mediaType: 'image/heic' }), env, send)).status).toBe(400);
    expect((await readSketch(post({ image: '<script>', mediaType: 'image/jpeg' }), env, send)).status).toBe(400);
    expect((await readSketch(post({ image: 'A'.repeat(5_100_000), mediaType: 'image/jpeg' }), env, send)).status).toBe(
      413,
    );
  });

  it('answers plainly when Claude declines or answers nonsense', async () => {
    expect((await readSketch(post(), env, services({ stop: 'refusal', answer: '' }))).status).toBe(422);
    expect((await readSketch(post(), env, services({ answer: 'not json' }))).status).toBe(502);
  });
});
