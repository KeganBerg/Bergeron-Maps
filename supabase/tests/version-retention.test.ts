/**
 * Old map versions are deleted by age (migration 20261202000000): autosaves after 30 days, copies made
 * on publish, restore or a conflict after 90 days, and named versions never.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ADMIN_URL = process.env.DATABASE_URL;
if (!ADMIN_URL) throw new Error('Set DATABASE_URL to a Postgres server to run the database tests (see README).');

const dbName = `bm_versions_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
let admin: pg.Client;
let db: pg.Client;
let mapId: string;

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
  const company = await db.query<{ id: string }>(`insert into companies (name) values ('Company') returning id`);
  const site = await db.query<{ id: string }>(
    `insert into facilities (company_id, name) values ($1, 'Site Name') returning id`,
    [company.rows[0].id],
  );
  const map = await db.query<{ id: string }>(
    `insert into maps (company_id, facility_id, name, draft) values ($1, $2, 'Garage', '{}') returning id`,
    [company.rows[0].id, site.rows[0].id],
  );
  mapId = map.rows[0].id;
});

afterAll(async () => {
  await db?.end();
  await admin?.query(`drop database if exists ${dbName}`);
  await admin?.end();
});

const addVersion = (reason: string, daysOld: number) =>
  db.query(
    `insert into map_versions (map_id, reason, label, revision, doc, created_at)
     values ($1, $2, $3, 1, '{}', now() - make_interval(days => $4))`,
    [mapId, reason, `${reason} ${daysOld}`, daysOld],
  );

describe('version history clean-up by age', () => {
  it('deletes autosaves after 30 days, other automatic copies after 90, and never named versions', async () => {
    for (const reason of ['auto', 'publish', 'before-restore', 'conflict', 'manual']) {
      for (const days of [1, 31, 91, 400]) await addVersion(reason, days);
    }
    const [{ purge_old_versions: removed }] = (await db.query('select public.purge_old_versions()')).rows;
    const left = await db.query<{ label: string }>('select label from map_versions where map_id = $1 order by label', [
      mapId,
    ]);
    expect(left.rows.map((r) => r.label)).toEqual([
      'auto 1',
      'before-restore 1',
      'before-restore 31',
      'conflict 1',
      'conflict 31',
      'manual 1',
      'manual 31',
      'manual 400',
      'manual 91',
      'publish 1',
      'publish 31',
    ]);
    expect(removed).toBe(9);
  });

  it('only the database itself can run it', async () => {
    for (const role of ['anon', 'authenticated']) {
      await db.query('begin');
      await db.query(`set local role ${role}`);
      await expect(db.query('select public.purge_old_versions()')).rejects.toThrow(/permission denied/);
      await db.query('rollback');
    }
  });
});
