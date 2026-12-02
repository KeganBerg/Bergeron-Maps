/**
 * Support tickets in the app (migration 20261203000000): a manager opens one and follows the thread,
 * our team (Bergeron Maps admins) answers it, and nobody else, not even the rest of the company, reads it.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const ADMIN_URL = process.env.DATABASE_URL;
if (!ADMIN_URL) throw new Error('Set DATABASE_URL to a Postgres server to run the database tests (see README).');

const dbName = `bm_support_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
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
  // Stand-in for Supabase's sign-in sessions table.
  await db.query('create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null)');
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
let w: {
  staff: string;
  lead: string;
  regional: string;
  siteManager: string;
  employee: string;
  outsider: string;
  company: string;
  siteA: string;
  siteB: string;
  siteC: string;
  slugA: string;
  leadEmail: string;
  employeeEmail: string;
  managerEmail: string;
};

beforeEach(async () => {
  seq++;
  const staff = await user(`staff${seq}@bergeronmaps.test`);
  await db.query('insert into platform_admins (email) values ($1)', [`staff${seq}@bergeronmaps.test`]);
  const leadEmail = `lead${seq}@company.test`;
  const lead = await user(leadEmail);
  const regional = await user(`regional${seq}@company.test`);
  const managerEmail = `sitemgr${seq}@company.test`;
  const siteManager = await user(managerEmail);
  const employeeEmail = `valet${seq}@personal.test`;
  const employee = await user(employeeEmail);
  const outsider = await user(`outsider${seq}@other.test`);

  const [{ setup_company: company }] = await as<{ setup_company: string }>(
    staff,
    `select public.setup_company('Company ${seq}', 'Site A', '100 Main St', $1, 3)`,
    [leadEmail],
  );
  const [{ id: siteA, slug: slugA }] = await as<{ id: string; slug: string }>(
    staff,
    'select id, slug from facilities where company_id = $1',
    [company],
  );
  const [{ add_contract_site: siteB }] = await as<{ add_contract_site: string }>(
    staff,
    `select public.add_contract_site($1, 'Site B', '200 Main St')`,
    [company],
  );
  const [{ add_contract_site: siteC }] = await as<{ add_contract_site: string }>(
    staff,
    `select public.add_contract_site($1, 'Site C', '300 Main St')`,
    [company],
  );
  await as(lead, `select public.add_member($1, $2, 'manager')`, [company, `regional${seq}@company.test`]);
  await as(lead, `select public.add_member($1, $2, 'manager', array[$3]::uuid[])`, [company, managerEmail, siteA]);
  const [{ join_code: code }] = await db
    .query<{ join_code: string }>('select join_code from facilities where id = $1', [siteA])
    .then((r) => r.rows);
  await as(employee, 'select public.join_site($1)', [code]);

  w = {
    staff,
    lead,
    regional,
    siteManager,
    employee,
    outsider,
    company,
    siteA,
    siteB,
    siteC,
    slugA,
    leadEmail,
    employeeEmail,
    managerEmail,
  };
});

const open = (who: string, company = w.company, site: string | null = null) =>
  as<{ id: string; number: string }>(
    who,
    `select * from public.open_support_ticket($1, $2, 'Something isn''t working', 'Urgent', 'Map will not load', 'It spins forever on every phone.')`,
    [company, site],
  ).then((r) => r[0]);
const unread = (who: string) =>
  as<{ replies: number; waiting: number }>(who, 'select * from public.support_unread()').then((r) => r[0]);

describe('support tickets', () => {
  it('a manager opens a ticket with a six-digit number and its first message', async () => {
    const t = await open(w.siteManager, w.company, w.siteA);
    expect(t.number).toMatch(/^[1-9][0-9]{5}$/);
    const [row] = await as(w.siteManager, 'select status, urgency, email, site_id from support_tickets where id = $1', [
      t.id,
    ]);
    expect(row).toMatchObject({ status: 'open', urgency: 'Urgent', email: w.managerEmail, site_id: w.siteA });
    const msgs = await as(w.siteManager, 'select from_support, body from support_messages where ticket_id = $1', [
      t.id,
    ]);
    expect(msgs).toEqual([{ from_support: false, body: 'It spins forever on every phone.' }]);
  });

  it('employees and strangers cannot open one, and a site from another company is refused', async () => {
    await expect(open(w.employee)).rejects.toThrow(/Only managers/);
    await expect(open(w.outsider)).rejects.toThrow(/Only managers/);
    const [{ setup_company: other }] = await as<{ setup_company: string }>(
      w.staff,
      `select public.setup_company('Other ${seq}', 'Lot', null, 'other${seq}@x.test', 1)`,
    );
    const [{ id: otherSite }] = (await db.query('select id from facilities where company_id = $1', [other])).rows;
    await expect(open(w.lead, w.company, otherSite)).rejects.toThrow(/not in this company/);
  });

  it('only the person who opened it and our team can read it, not the rest of the company', async () => {
    const t = await open(w.siteManager);
    for (const who of [w.lead, w.regional, w.employee, w.outsider]) {
      expect(await as(who, 'select 1 from support_tickets where id = $1', [t.id])).toHaveLength(0);
      expect(await as(who, 'select 1 from support_messages where ticket_id = $1', [t.id])).toHaveLength(0);
      await expect(as(who, 'select public.reply_support_ticket($1, $2)', [t.id, 'hi'])).rejects.toThrow(/not found/);
    }
    expect(await as(w.staff, 'select email from support_tickets where id = $1', [t.id])).toEqual([
      { email: w.managerEmail },
    ]);
    await expect(as(null, 'select 1 from support_tickets')).rejects.toThrow(/permission denied/);
  });

  it('the app cannot write the tables directly', async () => {
    const t = await open(w.lead);
    await expect(
      as(w.lead, `insert into support_messages (ticket_id, from_support, body) values ($1, true, 'fake reply')`, [
        t.id,
      ]),
    ).rejects.toThrow(/permission denied/);
    await expect(as(w.lead, `update support_tickets set status = 'closed' where id = $1`, [t.id])).rejects.toThrow(
      /permission denied/,
    );
  });

  it('a reply from our team counts as unread for the customer until they open the thread', async () => {
    // Other tests' tickets wait on our team too, so count from what is waiting now.
    const before = (await unread(w.staff)).waiting;
    const t = await open(w.lead);
    expect(await unread(w.staff)).toMatchObject({ waiting: before + 1 });
    expect(await as(w.staff, 'select public.reply_support_ticket($1, $2) as s', [t.id, 'Fixed, try again.'])).toEqual([
      { s: true },
    ]);
    expect(await unread(w.staff)).toMatchObject({ waiting: before });
    expect(await unread(w.lead)).toEqual({ replies: 1, waiting: 0 });
    const [row] = await as(w.lead, 'select status from support_tickets where id = $1', [t.id]);
    expect(row.status).toBe('answered');
    await as(w.lead, 'select public.mark_support_ticket_seen($1)', [t.id]);
    expect(await unread(w.lead)).toEqual({ replies: 0, waiting: 0 });

    // The customer answers back: it waits on our team again, and a closed ticket opens again.
    await as(w.lead, 'select public.close_support_ticket($1)', [t.id]);
    expect(await as(w.lead, 'select public.reply_support_ticket($1, $2) as s', [t.id, 'Still broken.'])).toEqual([
      { s: false },
    ]);
    const [again] = await as(w.lead, 'select status from support_tickets where id = $1', [t.id]);
    expect(again.status).toBe('open');
    expect(await unread(w.staff)).toMatchObject({ waiting: before + 1 });
    const thread = await as(
      w.lead,
      'select from_support, body from support_messages where ticket_id = $1 order by created_at',
      [t.id],
    );
    expect(thread.map((m) => m.from_support)).toEqual([false, true, false]);
  });
});
