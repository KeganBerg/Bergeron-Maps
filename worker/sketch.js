// POST /api/sketch: reads a phone photo of a hand-drawn parking sketch with Claude and answers
// what it found (floors, rows of spaces with their counts, drive lanes, ramps, stairs and so on),
// as fractions of the photo. The app turns that into a draft map the person checks before saving
// (src/model/sketchLayout.ts, src/home/SketchPhotoMode.tsx). Nothing is stored here: the photo
// goes to Claude and the answer goes back to the app.
//
// Each photo costs about 10 cents (Claude Opus 5.5, tested 2026-12-02 on three real sketches), so
// only signed-in account leads, managers and Bergeron Maps admins may use it, and there is a daily
// ceiling per person and for everyone together. The key is a Cloudflare secret, ANTHROPIC_API_KEY
// (Worker > Settings > Variables and Secrets). Without it the route answers 503 and the app hides
// the photo option. See docs/SKETCH_READING.md.

import Anthropic from '@anthropic-ai/sdk';
import { ORIGIN, reply, serviceHeaders } from './shared.js';
import { overVisitorLimit } from './limits.js';

/** Photos one person may read in a day (UTC), and all people together. */
export const SKETCH_DAILY_LIMIT = { person: 25, everyone: 200 };
/** Claude accepts images up to 5 MB; the app sends a JPEG about 1,568 px on its long side. */
const MAX_IMAGE_CHARS = 5_000_000;
const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const point = { type: 'array', items: { type: 'number' } };
const ROW = {
  type: 'object',
  additionalProperties: false,
  required: ['label', 'count', 'count_written', 'line', 'spaces_side', 'accessible', 'compact', 'ev'],
  properties: {
    label: { type: 'string' },
    count: { type: ['integer', 'null'] },
    count_written: { type: 'boolean' },
    line: point,
    spaces_side: { type: 'string', enum: ['up', 'down', 'left', 'right'] },
    accessible: { type: 'integer' },
    compact: { type: 'integer' },
    ev: { type: 'integer' },
  },
};
/** The shape Claude must answer in (structured outputs), so the app never gets loose text. */
export const SKETCH_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['floors'],
  properties: {
    floors: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'page_box', 'rows', 'lanes', 'features', 'unsure'],
        properties: {
          name: { type: 'string' },
          page_box: point,
          rows: { type: 'array', items: ROW },
          lanes: {
            type: 'array',
            items: { type: 'object', additionalProperties: false, required: ['line'], properties: { line: point } },
          },
          features: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['type', 'label', 'at'],
              properties: {
                type: {
                  type: 'string',
                  enum: ['entrance', 'exit', 'ramp_up', 'ramp_down', 'stairs', 'elevator', 'pay_station', 'gate', 'hvac', 'bike_rack', 'wall', 'other'],
                },
                label: { type: 'string' },
                at: point,
              },
            },
          },
          unsure: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
};

export const SKETCH_PROMPT = `This is a phone photo of a hand-drawn sketch of a parking garage or parking lot, usually in pencil.
A page may hold more than one floor (for example "F1" and "F2" drawn one above the other). Read every floor on the page.

For each floor give:
- name: the floor label as written ("F3", "Level 2", "Top floor"). If none is written, "Floor 1".
- page_box: [x0, y0, x1, y1], the part of the photo this floor's drawing takes up.
- rows: every row of parking spaces.
  - line: [x0, y0, x1, y1], along the FRONT edge of the row (the edge that faces the drive lane), from one end of the row to the other.
  - spaces_side: which way the stalls extend from that line in the photo: "up", "down", "left" or "right".
  - count: the number of spaces. Use the number written on the sketch when there is one ("23 spots"). Otherwise count the drawn stalls and set count_written to false. Use null only when you cannot tell at all.
  - label: a short plain name such as "north wall row" or "island, south face".
  - accessible, compact, ev: how many of the row's spaces are marked accessible (handicap), compact, or EV charging. 0 if none.
  - When a row is split by walls or columns into parts with separate counts ("7, wall, 8, wall, 7"), give one row per part.
- lanes: the drive lanes, each as a line [x0, y0, x1, y1] down the middle of the lane.
- features: entrances, exits, up and down ramps, stairs, elevators, pay stations, gates, HVAC, bike racks, walls, and anything else labeled. "at" is [x, y]. For a wall, give its middle point and describe it in label.
- unsure: short notes, in plain words, about anything you could not read or had to guess, so a person can check it.

All coordinates are fractions of the photo's width and height, from 0 to 1, measured from the top-left corner.
Do not invent rows or features you cannot see.`;

/**
 * Checks the caller is signed in and may build maps: an account lead or manager in a company that isn't paused,
 * or a Bergeron Maps admin. Answers the person's id, or a Response to send back.
 */
async function builder(request, env, send) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return reply(401, { success: false, error: 'Sign in first' });
  const base = env.SUPABASE_URL.replace(/\/$/, '');
  const asUser = { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}` };
  const who = await send(`${base}/auth/v1/user`, { headers: asUser });
  const user = who.ok ? await who.json().catch(() => null) : null;
  if (!user?.id) return reply(401, { success: false, error: 'Sign in first' });
  const [member, admin] = await Promise.all([
    // Only companies that are open: a paused company (payment missing, or it left) can't run up photo costs.
    send(`${base}/rest/v1/memberships?user_id=eq.${user.id}&role=in.(owner,manager)&select=user_id,companies!inner(paused_at)&companies.paused_at=is.null&limit=1`, { headers: serviceHeaders(env) }),
    send(`${base}/rest/v1/rpc/is_platform_admin`, { method: 'POST', headers: { ...asUser, 'content-type': 'application/json' }, body: '{}' }),
  ]);
  const isMember = member.ok && ((await member.json().catch(() => [])) || []).length > 0;
  const isAdmin = admin.ok && (await admin.json().catch(() => false)) === true;
  if (!isMember && !isAdmin) return reply(403, { success: false, error: 'Only account leads and managers can build maps.' });
  return user.id;
}

/** Counts one photo toward today's ceilings and answers true when either is used up. */
async function overDailyLimit(env, userId, send) {
  const take = async (key, limit) => {
    const res = await send(`${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/take_form_send`, {
      method: 'POST',
      headers: serviceHeaders(env),
      body: JSON.stringify({ p_form: key, p_daily_limit: limit }),
    });
    // If the counter can't be reached, refuse: every photo costs money.
    return !res.ok || (await res.json()) === false;
  };
  // The counter's key is at most 40 characters: "sk:" and the 36-character person id.
  const [person, everyone] = await Promise.all([take(`sk:${userId}`, SKETCH_DAILY_LIMIT.person), take('sketch', SKETCH_DAILY_LIMIT.everyone)]);
  return person || everyone;
}

/** True when the route can work: Claude's key and the database key are both set. */
export const sketchOn = (env) =>
  !!(env.ANTHROPIC_API_KEY || '').trim() && !!(env.SUPABASE_SERVICE_ROLE_KEY || '').trim() && !!env.SUPABASE_URL && !!env.SUPABASE_ANON_KEY;

export async function readSketch(request, env, send = fetch) {
  if (request.method === 'GET') return reply(200, { on: sketchOn(env) });
  if (request.method !== 'POST') return reply(405, { success: false, error: 'POST only' });
  if (!ORIGIN.test(request.headers.get('origin') || '')) return reply(403, { success: false, error: 'Not allowed' });
  if (!sketchOn(env)) return reply(503, { success: false, error: 'Reading sketches is not set up yet.' });
  if (await overVisitorLimit(env, request, 'sketch')) return reply(429, { success: false, error: 'Too many photos at once. Wait a minute and try again.' });

  const text = await request.text();
  if (text.length > MAX_IMAGE_CHARS + 1000) return reply(413, { success: false, error: 'That photo is too large.' });
  let body;
  try { body = JSON.parse(text); } catch { return reply(400, { success: false, error: 'Bad request' }); }
  const image = typeof body?.image === 'string' ? body.image : '';
  const mediaType = String(body?.mediaType || '');
  if (!image || !MEDIA_TYPES.includes(mediaType) || !/^[A-Za-z0-9+/=]+$/.test(image.slice(0, 200))) {
    return reply(400, { success: false, error: 'Bad request' });
  }

  const userId = await builder(request, env, send);
  if (userId instanceof Response) return userId;
  if (await overDailyLimit(env, userId, send)) {
    return reply(429, { success: false, error: 'You have read the most photos allowed today. Try again tomorrow, or build the map by hand.' });
  }

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY.trim(), fetch: send, maxRetries: 1 });
  let res;
  try {
    res = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'high', format: { type: 'json_schema', schema: SKETCH_SCHEMA } },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
            { type: 'text', text: SKETCH_PROMPT },
          ],
        },
      ],
    });
  } catch (e) {
    console.error('Sketch reading failed', e?.status, e?.message);
    return reply(502, { success: false, error: 'The photo could not be read just now. Try again in a minute.' });
  }
  if (res.stop_reason === 'refusal') return reply(422, { success: false, error: 'This photo could not be read. Try another photo of the sketch.' });
  const out = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let reading;
  try { reading = JSON.parse(out); } catch { reading = null; }
  if (!reading || !Array.isArray(reading.floors)) return reply(502, { success: false, error: 'The photo could not be read just now. Try again in a minute.' });
  return reply(200, { success: true, reading });
}
