/**
 * EULA acceptance records and maintenance windows (migration 20261208000000): each person records only
 * their own "I agree", only admins schedule maintenance, everyone signed in reads the upcoming window,
 * and only the Worker (service role) lists who to email.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const ADMIN_URL = process.env.DATABASE_URL;
if (!ADMIN_URL) throw new Error('Set DATABASE_URL to a Postgres server to run the database tests (see README).');

const dbName = `bm_eula_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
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

/** Runs SQL as a signed-in person (or anon, or the Worker's service role) and rolls nothing back on success. */
async function as<T extends pg.QueryResultRow = Record<string, unknown>>(
  who: string | null | 'service',
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  await db.query('begin');
  try {
    const role = who === 'service' ? 'service_role' : who ? 'authenticated' : 'anon';
    await db.query(`set local role ${role}`);
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [who && who !== 'service' ? who : '']);
    const r = await db.query<T>(sql, params);
    await db.query('commit');
    return r.rows;
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}

let seq = 0;
async function user(name: string, lang?: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    'insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id',
    [`${name}${seq}@company.test`, lang ? { lang } : {}],
  );
  return r.rows[0].id;
}

let w: {
  staff: string;
  lead: string;
  manager: string;
  employee: string;
  outsider: string;
  company: string;
  site: string;
  other: string;
};

beforeEach(async () => {
  seq++;
  // Only this test's people are in the database's memberships, so recipient lists are exact.
  await db.query('delete from memberships');
  const staff = await user('staff');
  await db.query('insert into platform_admins (email) values ($1)', [`staff${seq}@company.test`]);
  const lead = await user('lead', 'es');
  const manager = await user('manager');
  const employee = await user('employee');
  const outsider = await user('outsider');
  const company = (await db.query<{ id: string }>(`insert into companies (name) values ('Company') returning id`))
    .rows[0].id;
  const other = (await db.query<{ id: string }>(`insert into companies (name) values ('Other') returning id`)).rows[0]
    .id;
  const site = (
    await db.query<{ id: string }>(`insert into facilities (company_id, name) values ($1, 'Site Name') returning id`, [
      company,
    ])
  ).rows[0].id;
  await db.query(
    `insert into memberships (company_id, user_id, role, facility_ids) values
     ($1, $2, 'owner', null), ($1, $3, 'manager', array[$5]::uuid[]), ($1, $4, 'employee', array[$5]::uuid[])`,
    [company, lead, manager, employee, site],
  );
  w = { staff, lead, manager, employee, outsider, company, site, other };
});

describe('EULA acceptance', () => {
  it('keeps who, when, the time zone, the version, the company and site, and how', async () => {
    await as(w.employee, `select public.accept_eula('2026-12-07', 'America/New_York', $1, $2)`, [w.company, w.site]);
    const rows = await as<{
      user_id: string;
      version: string;
      time_zone: string;
      company_id: string;
      site_id: string;
      method: string;
      accepted_at: Date;
    }>(w.employee, 'select * from eula_acceptances');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      user_id: w.employee,
      version: '2026-12-07',
      time_zone: 'America/New_York',
      company_id: w.company,
      site_id: w.site,
      method: 'app_button',
    });
    expect(Date.now() - rows[0].accepted_at.getTime()).toBeLessThan(60_000);
  });

  it('pressing twice keeps the first record; a new version is a new record', async () => {
    await as(w.lead, `select public.accept_eula('v1', 'UTC', null, null)`);
    await as(w.lead, `select public.accept_eula('v1', 'Europe/Paris', null, null)`);
    await as(w.lead, `select public.accept_eula('v2', 'UTC', null, null)`);
    const rows = await as<{ version: string; time_zone: string }>(
      w.lead,
      'select version, time_zone from eula_acceptances order by version',
    );
    expect(rows).toEqual([
      { version: 'v1', time_zone: 'UTC' },
      { version: 'v2', time_zone: 'UTC' },
    ]);
  });

  it('never records a company or site the person is not in', async () => {
    await as(w.outsider, `select public.accept_eula('v1', 'UTC', $1, $2)`, [w.company, w.site]);
    await as(w.lead, `select public.accept_eula('v1', 'UTC', $1, $2)`, [w.company, w.other]);
    const rows = await db.query(
      'select user_id, company_id, site_id from eula_acceptances where version = $1 and user_id in ($2, $3)',
      ['v1', w.outsider, w.lead],
    );
    const by = Object.fromEntries(rows.rows.map((r) => [r.user_id, r]));
    expect(by[w.outsider]).toMatchObject({ company_id: null, site_id: null });
    expect(by[w.lead]).toMatchObject({ company_id: w.company, site_id: null });
  });

  it('each person reads only their own record, admins read all, and nobody writes the table directly', async () => {
    await as(w.lead, `select public.accept_eula('v1', 'UTC', null, null)`);
    await as(w.manager, `select public.accept_eula('v1', 'UTC', null, null)`);
    expect(await as(w.manager, 'select user_id from eula_acceptances')).toEqual([{ user_id: w.manager }]);
    const all = await as<{ user_id: string }>(w.staff, 'select user_id from eula_acceptances');
    expect(all.map((r) => r.user_id)).toEqual(expect.arrayContaining([w.lead, w.manager]));
    await expect(
      as(
        w.lead,
        `insert into eula_acceptances (user_id, version, time_zone, method) values ($1, 'v9', 'UTC', 'app_button')`,
        [w.lead],
      ),
    ).rejects.toThrow();
    await expect(as(w.lead, `update eula_acceptances set version = 'v0'`)).rejects.toThrow();
    await expect(as(null, `select public.accept_eula('v1', 'UTC', null, null)`)).rejects.toThrow();
  });
});

describe('maintenance windows', () => {
  const later = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString();

  it('only admins schedule and cancel; everyone signed in reads the upcoming one', async () => {
    const add = `insert into maintenance_windows (starts_at, ends_at, created_by) values ($1, $2, $3) returning id`;
    await expect(as(w.lead, add, [later(72), later(75), w.lead])).rejects.toThrow();
    const [{ id }] = await as<{ id: string }>(w.staff, add, [later(72), later(75), w.staff]);
    expect(await as(w.employee, 'select id from maintenance_windows where id = $1', [id])).toEqual([{ id }]);
    expect(await as(null, 'select id from maintenance_windows').catch(() => 'refused')).toBe('refused');
    await as(w.lead, 'delete from maintenance_windows where id = $1', [id]);
    expect(await as(w.employee, 'select id from maintenance_windows where id = $1', [id])).toEqual([{ id }]);
    await as(w.staff, 'delete from maintenance_windows where id = $1', [id]);
    expect(await as(w.employee, 'select id from maintenance_windows where id = $1', [id])).toEqual([]);
  });

  it('refuses a window in the past, one that ends before it starts, or one longer than a day', async () => {
    const add = `insert into maintenance_windows (starts_at, ends_at, created_by) values ($1, $2, $3)`;
    await expect(as(w.staff, add, [later(-2), later(1), w.staff])).rejects.toThrow();
    await expect(as(w.staff, add, [later(50), later(49), w.staff])).rejects.toThrow();
    await expect(as(w.staff, add, [later(50), later(80), w.staff])).rejects.toThrow();
  });

  it('a finished window is hidden from everyone but admins', async () => {
    const [{ id }] = (
      await db.query<{ id: string }>(
        `insert into maintenance_windows (starts_at, ends_at) values (now() - interval '3 hours', now() - interval '1 hour') returning id`,
      )
    ).rows;
    expect(await as(w.lead, 'select id from maintenance_windows where id = $1', [id])).toEqual([]);
    expect(await as(w.staff, 'select id from maintenance_windows where id = $1', [id])).toEqual([{ id }]);
  });

  it('the Worker lists account leads and managers not yet emailed, with their language', async () => {
    const [{ id }] = (
      await db.query<{ id: string }>(
        `insert into maintenance_windows (starts_at, ends_at) values (now() + interval '3 days', now() + interval '3 days 3 hours') returning id`,
      )
    ).rows;
    const list = await as<{ user_id: string; email: string; lang: string }>(
      'service',
      'select * from public.maintenance_recipients($1)',
      [id],
    );
    expect(list.map((r) => r.user_id).sort()).toEqual([w.lead, w.manager].sort());
    expect(list.find((r) => r.user_id === w.lead)?.lang).toBe('es');
    expect(list.find((r) => r.user_id === w.manager)?.lang).toBe('en');
    await db.query('insert into maintenance_emails (window_id, user_id) values ($1, $2)', [id, w.lead]);
    const rest = await as<{ user_id: string }>('service', 'select user_id from public.maintenance_recipients($1)', [
      id,
    ]);
    expect(rest).toEqual([{ user_id: w.manager }]);
    await expect(as(w.staff, 'select * from public.maintenance_recipients($1)', [id])).rejects.toThrow();
    await expect(as(w.lead, 'select * from maintenance_emails')).resolves.toEqual([]);
  });
});
