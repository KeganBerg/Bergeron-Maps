/**
 * Files on support tickets (migration 20261212040000): who may add them, the limits, who can read them,
 * and the daily clean-up of old ones.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const ADMIN_URL = process.env.DATABASE_URL;
if (!ADMIN_URL) throw new Error('Set DATABASE_URL to a Postgres server to run the database tests (see README).');

const dbName = `bm_ticket_files_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
let admin: pg.Client;
let db: pg.Client;

const root = join(__dirname, '..');
const sqlFiles = [
  join(root, 'tests', 'supabase-shim.sql'),
  ...readdirSync(join(root, 'migrations'))
    .sort()
    .map((f) => join(root, 'migrations', f)),
];

beforeAll(async () => {
  admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`create database ${dbName}`);
  const url = new URL(ADMIN_URL);
  url.pathname = `/${dbName}`;
  db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  for (const f of sqlFiles) await db.query(readFileSync(f, 'utf8'));
});

afterAll(async () => {
  await db?.end();
  await admin?.query(`drop database if exists ${dbName}`);
  await admin?.end();
});

async function as<T extends pg.QueryResultRow = Record<string, unknown>>(
  who: string | null,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  await db.query('begin');
  try {
    await db.query(`set local role ${who ? 'authenticated' : 'anon'}`);
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [who ?? '']);
    const r = await db.query<T>(sql, params);
    await db.query('commit');
    return r.rows;
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}

async function user(email: string): Promise<string> {
  const r = await db.query<{ id: string }>('insert into auth.users (email) values ($1) returning id', [email]);
  return r.rows[0].id;
}

let seq = 0;
let w: { staff: string; lead: string; regional: string; employee: string; outsider: string; company: string };

beforeEach(async () => {
  seq++;
  const staff = await user(`staff${seq}@bergeronmaps.test`);
  await db.query('insert into platform_admins (email) values ($1)', [`staff${seq}@bergeronmaps.test`]);
  const lead = await user(`lead${seq}@company.test`);
  const regional = await user(`regional${seq}@company.test`);
  const employee = await user(`valet${seq}@company.test`);
  const outsider = await user(`outsider${seq}@other.test`);
  const [{ setup_company: company }] = await as<{ setup_company: string }>(
    staff,
    `select public.setup_company('Company ${seq}', 'Site A', '100 Main St', $1, 3)`,
    [`lead${seq}@company.test`],
  );
  await as(lead, `select public.add_member($1, $2, 'manager')`, [company, `regional${seq}@company.test`]);
  const [{ join_code: code }] = (await db.query('select join_code from facilities where company_id = $1', [company]))
    .rows;
  await as(employee, 'select public.join_site($1)', [code]);
  w = { staff, lead, regional, employee, outsider, company };
});

/** Uploads a file the way Storage does: a row in storage.objects, checked by the insert rule. */
const upload = async (who: string, opts: { company?: string; ext?: string; size?: number; type?: string } = {}) => {
  const path = `${opts.company ?? w.company}/${randomUUID()}.${opts.ext ?? 'png'}`;
  await as(who, `insert into storage.objects (bucket_id, name, metadata) values ('ticket-files', $1, $2)`, [
    path,
    { size: opts.size ?? 1000, mimetype: opts.type ?? 'image/png' },
  ]);
  return path;
};
const files = (...paths: string[]) => JSON.stringify(paths.map((path, i) => ({ path, name: `shot ${i + 1}.png` })));
const open = (who: string, list = '[]') =>
  as<{ id: string; number: string }>(
    who,
    `select * from public.open_support_ticket($1, null, 'Something else', 'Normal', 'Map', 'It spins forever on phones.', $2::jsonb)`,
    [w.company, list],
  ).then((r) => r[0]);
const reply = (who: string, ticket: string, list = '[]') =>
  as(who, `select public.reply_support_ticket($1, 'See this', $2::jsonb)`, [ticket, list]);
const readable = (who: string, path: string) =>
  as(who, `select 1 from storage.objects where bucket_id = 'ticket-files' and name = $1`, [path]).then(
    (r) => r.length === 1,
  );

describe('ticket files', () => {
  it('the bucket is private, 5 MB a file, pictures and PDF only', async () => {
    const [b] = (
      await db.query(
        `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'ticket-files'`,
      )
    ).rows;
    expect(b).toEqual({
      public: false,
      file_size_limit: '5242880',
      allowed_mime_types: ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'],
    });
  });

  it('a manager opens a ticket with files; size and type come from Storage', async () => {
    const a = await upload(w.regional, { size: 2048 });
    const b = await upload(w.regional, { ext: 'pdf', type: 'application/pdf', size: 4096 });
    const t = await open(w.regional, files(a, b));
    const rows = await as(
      w.regional,
      'select path, name, size, type from support_files where ticket_id = $1 order by size',
      [t.id],
    );
    expect(rows).toEqual([
      { path: a, name: 'shot 1.png', size: '2048', type: 'image/png' },
      { path: b, name: 'shot 2.png', size: '4096', type: 'application/pdf' },
    ]);
    // Calls without files still work, as before.
    expect((await open(w.lead)).number).toMatch(/^[1-9][0-9]{5}$/);
    await expect(as(w.lead, `select public.reply_support_ticket($1, 'ok')`, [t.id])).rejects.toThrow(/not found/);
    await expect(as(w.regional, `select public.reply_support_ticket($1, 'ok')`, [t.id])).resolves.toBeTruthy();
  });

  it('only the ticket creator, the uploader and our team can read a file', async () => {
    const a = await upload(w.regional);
    const t = await open(w.regional, files(a));
    expect(await readable(w.regional, a)).toBe(true);
    expect(await readable(w.staff, a)).toBe(true);
    for (const who of [w.lead, w.employee, w.outsider]) {
      expect(await readable(who, a)).toBe(false);
      expect(await as(who, 'select 1 from support_files where ticket_id = $1', [t.id])).toHaveLength(0);
    }
    expect(await as(null, `select 1 from storage.objects where bucket_id = 'ticket-files'`)).toHaveLength(0);
    // Our team's file on a reply: the customer reads it.
    const s = await upload(w.staff);
    await reply(w.staff, t.id, files(s));
    expect(await readable(w.regional, s)).toBe(true);
    expect(await readable(w.lead, s)).toBe(false);
  });

  it('employees, strangers and odd names cannot upload', async () => {
    await expect(upload(w.employee)).rejects.toThrow(/row-level security/);
    await expect(upload(w.outsider)).rejects.toThrow(/row-level security/);
    await expect(upload(w.lead, { ext: 'exe' })).rejects.toThrow(/row-level security/);
    await expect(
      as(w.lead, `insert into storage.objects (bucket_id, name) values ('ticket-files', $1)`, [
        `${w.company}/../x.png`,
      ]),
    ).rejects.toThrow(/row-level security/);
  });

  it('a file must be the caller’s own fresh upload in the ticket’s company, used once, 3 at most', async () => {
    const mine = await upload(w.lead);
    const theirs = await upload(w.regional);
    await expect(open(w.lead, files(theirs))).rejects.toThrow(/isn't one you just added/);
    await expect(open(w.lead, files(`${w.company}/${randomUUID()}.png`))).rejects.toThrow(/isn't one you just added/);
    const t = await open(w.lead, files(mine));
    await expect(reply(w.lead, t.id, files(mine))).rejects.toThrow(/already on a ticket/);
    const four = [await upload(w.lead), await upload(w.lead), await upload(w.lead), await upload(w.lead)];
    await expect(reply(w.lead, t.id, files(...four))).rejects.toThrow(/Up to 3/);
    const old = await upload(w.lead);
    await db.query(`update storage.objects set created_at = now() - interval '2 days' where name = $1`, [old]);
    await expect(reply(w.lead, t.id, files(old))).rejects.toThrow(/isn't one you just added/);
    // A failed reply adds nothing.
    expect(await as(w.lead, 'select count(*)::int as n from support_messages where ticket_id = $1', [t.id])).toEqual([
      { n: 1 },
    ]);
  });

  it('the creator can attach a reply file even after losing manager rights', async () => {
    const t = await open(w.regional);
    await db.query('delete from memberships where user_id = $1', [w.regional]);
    const p = await upload(w.regional);
    await reply(w.regional, t.id, files(p));
    expect(await as(w.regional, 'select count(*)::int as n from support_files where ticket_id = $1', [t.id])).toEqual([
      { n: 1 },
    ]);
  });

  it('a company is refused once it stores 25 MB, and a person after 20 files a day; admins never', async () => {
    await upload(w.lead, { size: 25 * 1048576 - 1 });
    await upload(w.lead); // still under: allowed, and now over
    await expect(upload(w.lead)).rejects.toThrow(/row-level security/);
    expect(
      await as(
        w.lead,
        'select used_bytes::bigint > limit_bytes::bigint as full, added_today from public.ticket_file_space($1)',
        [w.company],
      ),
    ).toEqual([{ full: true, added_today: 2 }]);
    await expect(upload(w.staff)).resolves.toBeTruthy();

    await db.query(`delete from storage.objects where bucket_id = 'ticket-files'`);
    for (let i = 0; i < 20; i++) await upload(w.regional);
    await expect(upload(w.regional)).rejects.toThrow(/row-level security/);
    await expect(upload(w.lead)).resolves.toBeTruthy();
    await db.query(`delete from storage.objects where bucket_id = 'ticket-files'`);
  });

  it('old_ticket_files lists unattached uploads and files of tickets closed 90 days, for admins only', async () => {
    const fresh = await upload(w.lead);
    const stray = await upload(w.lead);
    const kept = await upload(w.lead);
    const gone = await upload(w.lead);
    const t1 = await open(w.lead, files(kept));
    const t2 = await open(w.lead, files(gone));
    await db.query(
      `update storage.objects set created_at = now() - interval '2 days' where bucket_id = 'ticket-files'`,
    );
    await db.query(`update storage.objects set created_at = now() where name = $1`, [fresh]);
    await as(w.lead, 'select public.close_support_ticket($1)', [t2.id]);
    await db.query(`update support_tickets set last_message_at = now() - interval '91 days' where id = $1`, [t2.id]);

    await expect(as(w.lead, 'select * from public.old_ticket_files()')).rejects.toThrow(/Only Bergeron Maps admins/);
    const names = (await as<{ old_ticket_files: string }>(w.staff, 'select * from public.old_ticket_files()')).map(
      (r) => r.old_ticket_files,
    );
    expect(names.sort()).toEqual([gone, stray].sort());
    expect(await as(w.staff, 'select 1 from support_files where ticket_id = $1', [t2.id])).toHaveLength(0);
    expect(await as(w.staff, 'select 1 from support_files where ticket_id = $1', [t1.id])).toHaveLength(1);
    // Only admins may delete files.
    expect(
      await as(w.lead, `delete from storage.objects where bucket_id = 'ticket-files' and name = $1 returning name`, [
        stray,
      ]),
    ).toHaveLength(0);
    expect(
      await as(w.staff, `delete from storage.objects where bucket_id = 'ticket-files' and name = $1 returning name`, [
        stray,
      ]),
    ).toHaveLength(1);
    await db.query(`delete from storage.objects where bucket_id = 'ticket-files'`);
  });
});
