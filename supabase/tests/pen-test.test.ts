/**
 * Penetration test fixes (migration 20261217000000): the site limit holds when several "add site"
 * requests arrive at once, and map_picture_unused tells a stranger nothing about another company.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ADMIN_URL = process.env.DATABASE_URL;
if (!ADMIN_URL) throw new Error('Set DATABASE_URL to a Postgres server to run the database tests (see README).');

const dbName = `bm_pen_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
let admin: pg.Client;
let db: pg.Client;
let dbUrl: string;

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
  dbUrl = url.toString();
  db = new pg.Client({ connectionString: dbUrl });
  await db.connect();
  for (const f of sqlFiles) await db.query(readFileSync(f, 'utf8'));
});

afterAll(async () => {
  await db?.end();
  await admin?.query(`drop database if exists ${dbName}`);
  await admin?.end();
});

async function as<T extends pg.QueryResultRow = Record<string, unknown>>(
  client: pg.Client,
  who: string,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  await client.query('begin');
  try {
    await client.query('set local role authenticated');
    await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [who]);
    const r = await client.query<T>(sql, params);
    await client.query('commit');
    return r.rows;
  } catch (e) {
    await client.query('rollback');
    throw e;
  }
}

async function user(email: string): Promise<string> {
  const r = await db.query<{ id: string }>('insert into auth.users (email) values ($1) returning id', [email]);
  return r.rows[0].id;
}

/** A company with one owner and one site, limited to `maxSites` sites. */
async function company(owner: string, maxSites: number): Promise<string> {
  const c = await db.query<{ id: string }>(
    'insert into public.companies (name, max_sites, created_by) values ($1, $2, $3) returning id',
    ['Company', maxSites, owner],
  );
  const id = c.rows[0].id;
  await db.query(`insert into public.memberships (company_id, user_id, role) values ($1, $2, 'owner')`, [id, owner]);
  await db.query(`insert into public.facilities (company_id, name) values ($1, 'Site Name')`, [id]);
  return id;
}

describe('site limit under parallel requests', () => {
  it('keeps a company at its paid number of sites when five requests arrive at once', async () => {
    const owner = await user('lead@company.test');
    const co = await company(owner, 2);
    const clients = await Promise.all(
      Array.from({ length: 5 }, async () => {
        const c = new pg.Client({ connectionString: dbUrl });
        await c.connect();
        return c;
      }),
    );
    try {
      // Each request holds its transaction open a moment after inserting, like a slow network round trip.
      const tries = clients.map(async (c, i) => {
        await c.query('begin');
        try {
          await c.query('set local role authenticated');
          await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [owner]);
          await c.query('insert into public.facilities (company_id, name) values ($1, $2)', [co, `Extra ${i}`]);
          await c.query('select pg_sleep(0.2)');
          await c.query('commit');
          return 'added';
        } catch {
          await c.query('rollback');
          return 'refused';
        }
      });
      const results = await Promise.all(tries);
      expect(results.filter((r) => r === 'added')).toHaveLength(1);
    } finally {
      await Promise.all(clients.map((c) => c.end()));
    }
    const n = await db.query('select count(*)::int as n from public.facilities where company_id = $1', [co]);
    expect(n.rows[0].n).toBe(2);
  });
});

describe('map_picture_unused', () => {
  it('answers false to someone outside the company, and checks the picture for its own managers', async () => {
    const owner = await user('owner-a@company.test');
    const stranger = await user('owner-b@company.test');
    const co = await company(owner, 5);
    await company(stranger, 5);
    const file = `${co}/${'a'.repeat(64)}.png`;
    const old = new Date(Date.now() - 3 * 86400000).toISOString();
    const ask = (who: string) =>
      as<{ unused: boolean }>(db, who, 'select public.map_picture_unused($1, $2) as unused', [file, old]);
    expect((await ask(stranger))[0].unused).toBe(false);
    expect((await ask(owner))[0].unused).toBe(true);
  });
});

describe('public links', () => {
  it('open a public map only with its random id, never with the site name alone', async () => {
    const owner = await user('owner-public@company.test');
    const co = await company(owner, 5);
    const other = await company(await user('owner-other@company.test'), 5);
    const [site] = (await db.query('select id, slug from public.facilities where company_id = $1', [co])).rows;
    const [otherSite] = (await db.query('select slug from public.facilities where company_id = $1', [other])).rows;
    const [{ id: map }] = await as<{ id: string }>(
      db,
      owner,
      `insert into public.maps (facility_id, name, draft) values ($1, 'Visitor map', '{}'::jsonb) returning id`,
      [site.id],
    );
    await as(db, owner, 'select public.publish_map($1)', [map]);
    await as(db, owner, 'update public.maps set is_public = true where id = $1', [map]);

    const anon = async (sql: string, params: unknown[]) => {
      await db.query('begin');
      try {
        await db.query('set local role anon');
        return (await db.query(sql, params)).rows;
      } finally {
        await db.query('rollback');
      }
    };
    expect(await anon('select name from public.get_public_site($1, $2)', [site.slug, map])).toEqual([
      { name: 'Visitor map' },
    ]);
    // The old site-only link no longer exists.
    await expect(anon('select name from public.get_public_site($1)', [site.slug])).rejects.toThrow(/does not exist/);
    // A wrong id, or the right id with another site's name, finds nothing.
    expect(await anon('select name from public.get_public_site($1, gen_random_uuid())', [site.slug])).toEqual([]);
    expect(await anon('select name from public.get_public_site($1, $2)', [otherSite.slug, map])).toEqual([]);
  });
});
