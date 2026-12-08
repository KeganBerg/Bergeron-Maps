/**
 * Picture space per company (migration 20261208000000): new pictures are refused once a company's
 * stored pictures reach its allowance, who can see and change the allowance, and tidying up
 * pictures no map uses any more.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const ADMIN_URL = process.env.DATABASE_URL;
if (!ADMIN_URL) throw new Error('Set DATABASE_URL to a Postgres server to run the database tests (see README).');

const dbName = `bm_space_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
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

const MB = 1024 * 1024;
const name = (company: string) => `${company}/${createHash('sha256').update(String(Math.random())).digest('hex')}.png`;
const urlOf = (file: string) => `https://abcd.supabase.co/storage/v1/object/public/map-images/${file}`;
const mapWith = (file: string) => ({
  id: 'local',
  name: 'Garage',
  schemaVersion: 1,
  floors: [
    { id: 'f1', name: 'Level 1', layers: [{ id: 'l1' }], rows: {}, objects: [], background: { src: urlOf(file) } },
  ],
});

/** A picture as Storage leaves it once the upload is done: its size in the metadata. */
const stored = (file: string, bytes: number, daysOld = 0) =>
  db.query(
    `insert into storage.objects (bucket_id, name, metadata, created_at)
     values ('map-images', $1, jsonb_build_object('size', $2::bigint), now() - make_interval(days => $3))`,
    [file, bytes, daysOld],
  );
/** An upload by someone: the row Storage adds, under that person's permissions. */
const upload = (who: string, file: string) =>
  as(who, `insert into storage.objects (bucket_id, name) values ('map-images', $1)`, [file]);

let seq = 0;
let w: {
  staff: string;
  lead: string;
  siteLead: string;
  employee: string;
  outsider: string;
  company: string;
  other: string;
  site: string;
};

beforeEach(async () => {
  seq++;
  const staff = await user(`staff${seq}@bergeronmaps.test`);
  await db.query('insert into platform_admins (email) values ($1)', [`staff${seq}@bergeronmaps.test`]);
  const lead = await user(`lead${seq}@company.test`);
  const siteLead = await user(`site${seq}@company.test`);
  const employee = await user(`valet${seq}@company.test`);
  const outsider = await user(`other${seq}@other.test`);
  const [{ setup_company: company }] = await as<{ setup_company: string }>(
    staff,
    `select public.setup_company('Company ${seq}', 'Site A', '100 Main St', $1, 4)`,
    [`lead${seq}@company.test`],
  );
  const [{ setup_company: other }] = await as<{ setup_company: string }>(
    staff,
    `select public.setup_company('Other ${seq}', 'Site Z', '9 Side St', $1, 4)`,
    [`other${seq}@other.test`],
  );
  const [{ id: site }] = await as<{ id: string }>(staff, 'select id from facilities where company_id = $1', [company]);
  await as(lead, `select public.add_member($1, $2, 'manager', array[$3]::uuid[])`, [
    company,
    `site${seq}@company.test`,
    site,
  ]);
  await as(lead, `select public.add_member($1, $2, 'employee', array[$3]::uuid[])`, [
    company,
    `valet${seq}@company.test`,
    site,
  ]);
  w = { staff, lead, siteLead, employee, outsider, company, other, site };
});

describe('picture allowance', () => {
  it('is 100 MB to start, and owners, managers and admins can see what is used', async () => {
    await stored(name(w.company), 3 * MB);
    await stored(name(w.company), 2 * MB);
    await stored(name(w.other), 50 * MB);
    for (const who of [w.lead, w.siteLead, w.staff]) {
      expect(await as(who, 'select * from public.picture_space($1)', [w.company])).toEqual([
        { used_bytes: String(5 * MB), limit_bytes: String(100 * MB) },
      ]);
    }
    await expect(as(w.employee, 'select * from public.picture_space($1)', [w.company])).rejects.toThrow(
      /owners and managers/,
    );
    await expect(as(w.outsider, 'select * from public.picture_space($1)', [w.company])).rejects.toThrow(
      /owners and managers/,
    );
  });

  it('refuses new pictures once the allowance is used, except from admins', async () => {
    await upload(w.lead, name(w.company));
    await stored(name(w.company), 100 * MB);
    await expect(upload(w.lead, name(w.company))).rejects.toThrow(/row-level security/);
    await expect(upload(w.siteLead, name(w.company))).rejects.toThrow(/row-level security/);
    await upload(w.staff, name(w.company));
    // Another company's space is its own.
    await upload(w.outsider, name(w.other));
  });

  it('only admins change the allowance, and more space lets pictures in again', async () => {
    await stored(name(w.company), 100 * MB);
    await expect(as(w.lead, 'select public.set_picture_space($1, 500)', [w.company])).rejects.toThrow(
      /Only Bergeron Maps admins/,
    );
    await expect(as(w.staff, 'select public.set_picture_space($1, 0)', [w.company])).rejects.toThrow(/between 1 MB/);
    await as(w.staff, 'select public.set_picture_space($1, 200)', [w.company]);
    await upload(w.lead, name(w.company));
    const [{ action }] = await as<{ action: string }>(
      w.staff,
      `select action from audit_log where company_id = $1 and action = 'company.picture_space'`,
      [w.company],
    );
    expect(action).toBe('company.picture_space');
  });

  it('admins see every company’s space at once; nobody else can', async () => {
    await stored(name(w.company), 7 * MB);
    const rows = await as<{ company_id: string; used_bytes: string; limit_bytes: string }>(
      w.staff,
      'select * from public.admin_picture_space()',
    );
    expect(rows.find((r) => r.company_id === w.company)).toEqual({
      company_id: w.company,
      used_bytes: String(7 * MB),
      limit_bytes: String(100 * MB),
    });
    expect(rows.find((r) => r.company_id === w.other)?.used_bytes).toBe('0');
    await expect(as(w.lead, 'select * from public.admin_picture_space()')).rejects.toThrow(/Only Bergeron Maps admins/);
  });
});

describe('pictures no map uses', () => {
  async function setUp() {
    const inDraft = name(w.company);
    const inVersion = name(w.company);
    const inPublished = name(w.company);
    const inTrash = name(w.company);
    const unused = name(w.company);
    const fresh = name(w.company);
    for (const f of [inDraft, inVersion, inPublished, inTrash, unused]) await stored(f, MB, 3);
    await stored(fresh, MB, 0);
    const [{ id: map }] = await as<{ id: string }>(
      w.lead,
      `insert into maps (facility_id, name, draft) values ($1, 'Garage', $2) returning id`,
      [w.site, mapWith(inPublished)],
    );
    await as(w.lead, 'select public.publish_map($1)', [map]);
    await as(w.lead, 'update maps set draft = $2 where id = $1', [map, mapWith(inDraft)]);
    await as(
      w.lead,
      `insert into map_versions (map_id, reason, label, revision, doc) values ($1, 'manual', 'Old', 1, $2)`,
      [map, mapWith(inVersion)],
    );
    const [{ id: trashed }] = await as<{ id: string }>(
      w.lead,
      `insert into maps (facility_id, name, draft, slot) values ($1, 'Old lot', $2, 2) returning id`,
      [w.site, mapWith(inTrash)],
    );
    await as(w.lead, 'update maps set deleted_at = now() where id = $1', [trashed]);
    return { inDraft, inVersion, inPublished, inTrash, unused, fresh };
  }

  it('lists only pictures over a day old that no working, trashed, published or saved copy names', async () => {
    const p = await setUp();
    expect(await as(w.lead, 'select public.unused_map_pictures($1) as name', [w.company])).toEqual([
      { name: p.unused },
    ]);
    expect(await as(w.siteLead, 'select public.unused_map_pictures($1) as name', [w.company])).toHaveLength(1);
    await expect(as(w.employee, 'select public.unused_map_pictures($1)', [w.company])).rejects.toThrow(
      /owners and managers/,
    );
    await expect(as(w.outsider, 'select public.unused_map_pictures($1)', [w.company])).rejects.toThrow(
      /owners and managers/,
    );
  });

  it('lets owners and managers delete unused pictures, never ones in use, new ones or another company’s', async () => {
    const p = await setUp();
    const del = (who: string, file: string) =>
      as(who, `delete from storage.objects where bucket_id = 'map-images' and name = $1 returning name`, [file]);
    for (const f of [p.inDraft, p.inVersion, p.inPublished, p.inTrash, p.fresh])
      expect(await del(w.lead, f)).toEqual([]);
    expect(await del(w.outsider, p.unused)).toEqual([]);
    expect(await del(w.employee, p.unused)).toEqual([]);
    expect(await del(w.siteLead, p.unused)).toEqual([{ name: p.unused }]);
    expect(await as(w.lead, 'select public.unused_map_pictures($1) as name', [w.company])).toEqual([]);
  });
});
