/**
 * White-label branding (migration 20261208000000): only admins turn white-label on, only the
 * account lead (or an admin) changes branding and only while it's on, everyone in the company can
 * read it, and logo files can only go into the company's own folder.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const ADMIN_URL = process.env.DATABASE_URL;
if (!ADMIN_URL) throw new Error('Set DATABASE_URL to a Postgres server to run the database tests (see README).');

const dbName = `bm_brand_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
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

const HASH = 'a'.repeat(64);
const save = (who: string, company: string, logo: string | null = null, brand: string | null = '#0F766E') =>
  as(who, `select public.set_company_branding($1, 'Company', $2, null, $3, '#134e4a')`, [company, logo, brand]);
const addFile = (who: string, name: string) =>
  as(who, `insert into storage.objects (bucket_id, name) values ('brand-assets', $1)`, [name]);

let seq = 0;
let w: { staff: string; lead: string; regional: string; employee: string; outsider: string; company: string };

beforeEach(async () => {
  seq++;
  const staff = await user(`staff${seq}@bergeronmaps.test`);
  await db.query('insert into platform_admins (email) values ($1)', [`staff${seq}@bergeronmaps.test`]);
  const leadEmail = `lead${seq}@company.test`;
  const lead = await user(leadEmail);
  const regional = await user(`regional${seq}@company.test`);
  const employee = await user(`valet${seq}@company.test`);
  const outsider = await user(`outsider${seq}@other.test`);
  const [{ setup_company: company }] = await as<{ setup_company: string }>(
    staff,
    `select public.setup_company('Company ${seq}', 'Site A', '100 Main St', $1, 3)`,
    [leadEmail],
  );
  await as(lead, `select public.add_member($1, $2, 'manager')`, [company, `regional${seq}@company.test`]);
  await as(lead, `select public.add_member($1, $2, 'employee')`, [company, `valet${seq}@company.test`]);
  w = { staff, lead, regional, employee, outsider, company };
});

describe('turning white-label on', () => {
  it('only an admin can turn it on or off', async () => {
    await expect(as(w.lead, 'select public.admin_set_white_label($1, true)', [w.company])).rejects.toThrow(
      /Only Bergeron Maps/,
    );
    await as(w.staff, 'select public.admin_set_white_label($1, true)', [w.company]);
    const rows = await as<{ enabled: boolean }>(w.lead, 'select enabled from company_branding where company_id = $1', [
      w.company,
    ]);
    expect(rows).toEqual([{ enabled: true }]);
  });

  it('nobody can write the table directly', async () => {
    await expect(
      as(w.lead, 'insert into company_branding (company_id, enabled) values ($1, true)', [w.company]),
    ).rejects.toThrow();
    await as(w.staff, 'select public.admin_set_white_label($1, false)', [w.company]);
    await expect(
      as(w.lead, 'update company_branding set enabled = true where company_id = $1', [w.company]),
    ).rejects.toThrow();
  });
});

describe('saving branding', () => {
  it('is refused before white-label is on, even for the account lead', async () => {
    await expect(save(w.lead, w.company)).rejects.toThrow(/account lead/);
  });

  it('the account lead saves it once on, and colors are stored in lower case', async () => {
    await as(w.staff, 'select public.admin_set_white_label($1, true)', [w.company]);
    await save(w.lead, w.company, `${w.company}/logo-${HASH}.png`);
    const [row] = await as<{ display_name: string; brand_color: string; logo_path: string }>(
      w.employee,
      'select display_name, brand_color, logo_path from company_branding where company_id = $1',
      [w.company],
    );
    expect(row).toEqual({
      display_name: 'Company',
      brand_color: '#0f766e',
      logo_path: `${w.company}/logo-${HASH}.png`,
    });
  });

  it('regional managers, employees and outsiders cannot change it', async () => {
    await as(w.staff, 'select public.admin_set_white_label($1, true)', [w.company]);
    for (const who of [w.regional, w.employee, w.outsider]) await expect(save(who, w.company)).rejects.toThrow();
  });

  it('outsiders cannot read another company’s branding', async () => {
    await as(w.staff, 'select public.admin_set_white_label($1, true)', [w.company]);
    expect(await as(w.outsider, 'select * from company_branding where company_id = $1', [w.company])).toEqual([]);
  });

  it('refuses a bad color or a logo from another folder', async () => {
    await as(w.staff, 'select public.admin_set_white_label($1, true)', [w.company]);
    await expect(save(w.lead, w.company, null, 'blue')).rejects.toThrow(/hex codes/);
    await expect(save(w.lead, w.company, `00000000-0000-0000-0000-000000000000/logo-${HASH}.png`)).rejects.toThrow(
      /isn't one of this company's/,
    );
  });

  it('switching white-label off locks branding but keeps it', async () => {
    await as(w.staff, 'select public.admin_set_white_label($1, true)', [w.company]);
    await save(w.lead, w.company);
    await as(w.staff, 'select public.admin_set_white_label($1, false)', [w.company]);
    await expect(save(w.lead, w.company)).rejects.toThrow();
    const [row] = await as<{ brand_color: string }>(
      w.lead,
      'select brand_color from company_branding where company_id = $1',
      [w.company],
    );
    expect(row.brand_color).toBe('#0f766e');
  });
});

describe('logo files', () => {
  it('the account lead can add logos to their own folder only, once white-label is on', async () => {
    const own = `${w.company}/logo-${HASH}.png`;
    await expect(addFile(w.lead, own)).rejects.toThrow();
    await as(w.staff, 'select public.admin_set_white_label($1, true)', [w.company]);
    await addFile(w.lead, own);
    await expect(addFile(w.lead, `${w.company}/other-${HASH}.png`)).rejects.toThrow();
    await expect(addFile(w.lead, `${w.company}/logo-${HASH}.svg`)).rejects.toThrow();
    await expect(addFile(w.regional, `${w.company}/icon-${HASH}.png`)).rejects.toThrow();
    await expect(addFile(w.lead, `00000000-0000-0000-0000-000000000000/logo-${HASH}.png`)).rejects.toThrow();
  });
});

describe('the Branding page address', () => {
  it('can’t be taken as a site link name', async () => {
    const [{ add_contract_site: site }] = await as<{ add_contract_site: string }>(
      w.staff,
      `select public.add_contract_site($1, 'Branding', '1 Main St')`,
      [w.company],
    );
    const [{ slug }] = await as<{ slug: string }>(w.staff, 'select slug from facilities where id = $1', [site]);
    expect(slug).toBe('branding-site');
  });
});
