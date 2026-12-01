/**
 * The daily limit on website form emails (migration 20261130000000): only the Worker (service role)
 * may count a send, and the answer turns to "no" once the day's limit is reached.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ADMIN_URL = process.env.DATABASE_URL;
if (!ADMIN_URL) throw new Error('Set DATABASE_URL to a Postgres server to run the database tests (see README).');

const dbName = `bm_forms_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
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

async function as(role: 'service_role' | 'authenticated' | 'anon', sql: string, params: unknown[] = []) {
  await db.query('begin');
  try {
    await db.query(`set local role ${role}`);
    const r = await db.query(sql, params);
    await db.query('commit');
    return r.rows;
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}

const take = (form: string, limit: number) =>
  as('service_role', 'select public.take_form_send($1, $2) as ok', [form, limit]).then((r) => r[0].ok as boolean);

describe('daily form limit', () => {
  it('allows sends up to the limit, then refuses the rest of the day', async () => {
    const answers = [];
    for (let i = 0; i < 5; i++) answers.push(await take('contact', 3));
    expect(answers).toEqual([true, true, true, false, false]);
  });

  it('counts each form on its own', async () => {
    expect(await take('quote', 1)).toBe(true);
    expect(await take('quote', 1)).toBe(false);
  });

  it('starts again the next day and clears days older than a month', async () => {
    await db.query("update public.form_sends set day = current_date - 40 where form = 'contact'");
    expect(await take('contact', 3)).toBe(true);
    const days = await db.query("select day from public.form_sends where form = 'contact'");
    expect(days.rows).toHaveLength(1);
  });

  it('only the Worker can count sends or read the counts', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      await expect(as(role, "select public.take_form_send('contact', 1000)")).rejects.toThrow(/permission denied/);
      await expect(as(role, 'select * from public.form_sends')).rejects.toThrow(/permission denied/);
    }
  });
});
