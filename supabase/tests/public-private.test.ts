/**
 * Public and private maps (audit 2026-12-04). A private map must never be seen by anyone who is
 * not signed in as a member of its site, and a map is public only while it is live and only
 * because a manager chose it (migration 20261204000000_public_only_while_live.sql).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const ADMIN_URL = process.env.DATABASE_URL;
if (!ADMIN_URL) throw new Error('Set DATABASE_URL to a Postgres server to run the database tests (see README).');

const dbName = `bm_pub_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
let admin: pg.Client;
let db: pg.Client;

const root = join(__dirname, '..');

beforeAll(async () => {
  admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`create database ${dbName}`);
  const url = new URL(ADMIN_URL);
  url.pathname = `/${dbName}`;
  db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  const files = readdirSync(join(root, 'migrations')).sort();
  for (const f of [join(root, 'tests', 'supabase-shim.sql'), ...files.map((f) => join(root, 'migrations', f))])
    await db.query(readFileSync(f, 'utf8'));
});

afterAll(async () => {
  await db?.end();
  await admin?.query(`drop database if exists ${dbName}`);
  await admin?.end();
});

/** Runs SQL as a signed-in user (or, with null, a visitor who isn't signed in) in one transaction. */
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

const doc = (name: string) => ({ id: 'local', name, floors: [], schemaVersion: 1 });

let seq = 0;
let manager: string;
let employee: string;
let outsider: string;
let siteA: string;
let siteB: string;
let slugA: string;
let map: string;

const isPublic = async () =>
  (await db.query<{ is_public: boolean }>('select is_public from maps where id = $1', [map])).rows[0].is_public;
const publicMap = () => as(null, 'select name from public.get_public_map($1)', [map]);
const publicSite = () => as(null, 'select name from public.get_public_site($1, $2)', [slugA, map]);

beforeEach(async () => {
  seq++;
  const owner = await user(`owner${seq}@acme.test`);
  manager = await user(`manager${seq}@acme.test`);
  employee = await user(`employee${seq}@acme.test`);
  outsider = await user(`outsider${seq}@other.test`);
  await db.query('insert into platform_admins (email) values ($1), ($2)', [
    `owner${seq}@acme.test`,
    `outsider${seq}@other.test`,
  ]);
  const [{ create_company: company }] = await as<{ create_company: string }>(
    owner,
    `select public.create_company('Company', 'Site Name ${seq}')`,
  );
  [{ id: siteA, slug: slugA }] = await as<{ id: string; slug: string }>(
    owner,
    'select id, slug from facilities where company_id = $1',
    [company],
  );
  [{ id: siteB }] = await as<{ id: string }>(
    owner,
    `insert into facilities (company_id, name) values ($1, 'Second Site ${seq}') returning id`,
    [company],
  );
  await as(owner, `select public.add_member($1, $2, 'manager')`, [company, `manager${seq}@acme.test`]);
  await as(owner, `select public.add_member($1, $2, 'employee')`, [company, `employee${seq}@acme.test`]);
  await as(outsider, `select public.create_company('Other Company', 'Other Site ${seq}')`);
  await db.query('delete from platform_admins where email in ($1, $2)', [
    `owner${seq}@acme.test`,
    `outsider${seq}@other.test`,
  ]);
  [{ id: map }] = await as<{ id: string }>(
    manager,
    `insert into maps (facility_id, name, draft) values ($1, 'Main Garage', $2) returning id`,
    [siteA, doc('v1')],
  );
});

describe('private maps stay private', () => {
  it('visitors who are not signed in can read no table at all', async () => {
    const { rows } = await db.query<{ t: string }>(
      `select format('%I.%I', schemaname, tablename) t from pg_tables
       where schemaname in ('public', 'auth') and has_table_privilege('anon', format('%I.%I', schemaname, tablename), 'select')`,
    );
    expect(rows.map((r) => r.t)).toEqual([]);
  });

  it('visitors who are not signed in can call only the public link functions', async () => {
    const { rows } = await db.query<{ f: string }>(
      `select p.proname f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
         and p.prorettype <> 'trigger'::regtype order by 1`,
    );
    // Trigger functions are left out: Postgres refuses to call them directly.
    // can_view_map_image only answers yes for pictures in a public live map (see map-images tests).
    expect(rows.map((r) => r.f)).toEqual(['can_view_map_image', 'get_public_map', 'get_public_site']);
  });

  it('a published private map shows on no public link, even with its id', async () => {
    await as(manager, 'select public.publish_map($1)', [map]);
    expect(await publicMap()).toEqual([]);
    expect(await publicSite()).toEqual([]);
  });

  it('signed-in people from another company cannot see it', async () => {
    await as(manager, 'select public.publish_map($1)', [map]);
    expect(await as(outsider, 'select id from maps where id = $1', [map])).toEqual([]);
    expect(await as(outsider, 'select map_id from published_maps where map_id = $1', [map])).toEqual([]);
    expect(await as(outsider, 'select name from public.get_public_map($1)', [map])).toEqual([]);
  });

  it('employees of the site see only the published copy, never the draft', async () => {
    expect(await as(employee, 'select map_id from published_maps where map_id = $1', [map])).toEqual([]);
    await as(manager, 'select public.publish_map($1)', [map]);
    expect(await as(employee, 'select name from published_maps where map_id = $1', [map])).toHaveLength(1);
  });

  it('a public map shows on the public link until it is made private', async () => {
    await as(manager, 'select public.publish_map($1)', [map]);
    await as(manager, 'update maps set is_public = true where id = $1', [map]);
    expect(await publicSite()).toEqual([{ name: 'Main Garage' }]);
    await as(manager, 'update maps set is_public = false where id = $1', [map]);
    expect(await publicSite()).toEqual([]);
    expect(await publicMap()).toEqual([]);
  });

  it('employees cannot make a map public', async () => {
    await as(manager, 'select public.publish_map($1)', [map]);
    await expect(as(employee, 'update maps set is_public = true where id = $1', [map])).resolves.toEqual([]);
    expect(await isPublic()).toBe(false);
  });
});

describe('a map is public only while it is live', () => {
  const makePublic = async () => {
    await as(manager, 'select public.publish_map($1)', [map]);
    await as(manager, 'update maps set is_public = true where id = $1', [map]);
    expect(await isPublic()).toBe(true);
  };

  it('a draft that was never published cannot be made public', async () => {
    await expect(as(manager, 'update maps set is_public = true where id = $1', [map])).rejects.toThrow(
      /Publish this map before making it public/,
    );
  });

  it('unpublishing makes it private, and publishing again keeps it private', async () => {
    await makePublic();
    await as(manager, 'select public.unpublish_map($1)', [map]);
    expect(await isPublic()).toBe(false);
    await as(manager, 'select public.publish_map($1)', [map]);
    expect(await isPublic()).toBe(false);
    expect(await publicMap()).toEqual([]);
  });

  it('publishing changes to a public map keeps it public', async () => {
    await makePublic();
    await as(manager, 'update maps set draft = $1 where id = $2', [doc('v2'), map]);
    await as(manager, 'select public.publish_map($1)', [map]);
    expect(await isPublic()).toBe(true);
  });

  it('moving it to the trash makes it private, and restoring keeps it private', async () => {
    await makePublic();
    await as(manager, 'update maps set deleted_at = now() where id = $1', [map]);
    expect(await isPublic()).toBe(false);
    await as(manager, 'update maps set deleted_at = null where id = $1', [map]);
    expect(await isPublic()).toBe(false);
    expect(await publicMap()).toEqual([]);
  });

  it('moving it to another site makes it private', async () => {
    await makePublic();
    await as(manager, 'select public.unpublish_map($1)', [map]);
    await as(manager, 'update maps set facility_id = $1 where id = $2', [siteB, map]);
    expect(await isPublic()).toBe(false);
  });

  it('every change is in the activity log', async () => {
    await makePublic();
    await as(manager, 'select public.unpublish_map($1)', [map]);
    const { rows } = await db.query<{ action: string }>(
      `select action from audit_log where target = $1 and action like 'map.made_%' order by created_at, id`,
      [map],
    );
    expect(rows.map((r) => r.action)).toEqual(['map.made_public', 'map.made_private']);
  });
});
