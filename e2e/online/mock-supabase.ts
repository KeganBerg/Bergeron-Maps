import type { Page, Route } from '@playwright/test';
import { EULA_VERSION } from '../../src/model/eula';

/**
 * A stand-in for the Supabase server, so the online app's sign-in and access
 * screens can be tested in a browser. It mirrors what row-level security
 * returns for each person (tested for real against Postgres in
 * supabase/tests/rls.test.ts); here we test what the app does with it.
 */
export const MOCK_URL = 'https://mock.supabase.co';
const STORAGE_KEY = 'sb-mock-auth-token';

export type Role = 'owner' | 'manager' | 'employee';
interface Company {
  id: string;
  name: string;
  max_sites?: number | null;
  /** Set for a company opened by a Stripe order. */
  stripe_customer_id?: string | null;
  /** Picture space in MB (step 31); 100 unless set. */
  picture_space_mb?: number;
}
interface Site {
  id: string;
  company_id: string;
  name: string;
  slug: string;
  code: string;
  address?: string | null;
}
interface Member {
  user_id: string;
  email: string;
  company_id: string;
  role: Role;
  facility_ids: string[] | null;
}
export interface User {
  id: string;
  email: string;
  admin?: boolean;
}

export const COMPANY: Company = { id: 'c0000000-0000-4000-8000-000000000001', name: 'Company' };
export const OTHER_COMPANY: Company = { id: 'c0000000-0000-4000-8000-000000000002', name: 'Other Company' };
export const SITE_A: Site = {
  id: 'f0000000-0000-4000-8000-00000000000a',
  company_id: COMPANY.id,
  name: 'Site Name',
  slug: 'site-name',
  code: 'K7M2QX',
};
export const SITE_B: Site = {
  id: 'f0000000-0000-4000-8000-00000000000b',
  company_id: COMPANY.id,
  name: 'Second Site',
  slug: 'second-site',
  code: 'P4R8TZ',
};
export const SITE_C: Site = {
  id: 'f0000000-0000-4000-8000-00000000000c',
  company_id: OTHER_COMPANY.id,
  name: 'Other Site',
  slug: 'other-site',
  code: 'W3N6HJ',
};

export const USERS = {
  admin: { id: 'u0000000-0000-4000-8000-000000000001', email: 'admin@example.com', admin: true },
  owner: { id: 'u0000000-0000-4000-8000-000000000002', email: 'owner@example.com' },
  siteManager: { id: 'u0000000-0000-4000-8000-000000000003', email: 'manager@example.com' },
  employee: { id: 'u0000000-0000-4000-8000-000000000004', email: 'employee@example.com' },
  newcomer: { id: 'u0000000-0000-4000-8000-000000000005', email: 'new@example.com' },
} satisfies Record<string, User>;

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (u: User, exp: number) =>
  `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp })}.sig`;
const userJson = (u: User, meta: Record<string, unknown> = {}) => ({
  id: u.id,
  aud: 'authenticated',
  role: 'authenticated',
  email: u.email,
  email_confirmed_at: '2026-11-01T00:00:00Z',
  app_metadata: { provider: 'email' },
  user_metadata: meta,
  created_at: '2026-11-01T00:00:00Z',
});

export function sessionFor(u: User, expiresInSec = 3600) {
  const expires_at = Math.floor(Date.now() / 1000) + expiresInSec;
  return {
    access_token: jwt(u, expires_at),
    token_type: 'bearer',
    expires_in: expiresInSec,
    expires_at,
    refresh_token: `refresh-${u.id}`,
    user: userJson(u),
  };
}

export class MockSupabase {
  companies = [COMPANY, OTHER_COMPANY].map((c) => ({ ...c }));
  sites = [SITE_A, SITE_B, SITE_C].map((x) => ({ ...x }));
  /** Each person's sign-in metadata (training progress), by user id. */
  metadata = new Map<string, Record<string, unknown>>();
  /** Support tickets and their threads (migration 20261203000000). */
  tickets: {
    id: string;
    number: string;
    company_id: string;
    site_id: string | null;
    created_by: string;
    email: string;
    topic: string;
    urgency: string;
    subject: string;
    status: 'open' | 'answered' | 'closed';
    created_at: string;
    last_message_at: string;
    customer_seen_at: string;
    support_seen_at: string | null;
  }[] = [];
  ticketMessages: {
    id: string;
    ticket_id: string;
    from_support: boolean;
    author: string;
    body: string;
    created_at: string;
  }[] = [];
  /** Files on tickets (bucket ticket-files, table support_files: migration 20261212040000), by path. */
  ticketFiles = new Map<string, { type: string; body: Buffer; owner: string }>();
  attached: {
    id: string;
    ticket_id: string;
    message_id: string;
    path: string;
    name: string;
    size: number;
    type: string;
  }[] = [];
  /** Bytes a company already has in ticket files, to fill its 25 MB. */
  ticketFileBytes = new Map<string, number>();
  ticketFileSpace(company: string) {
    const files = [...this.ticketFiles].filter(([n]) => n.startsWith(`${company}/`));
    return {
      used_bytes: files.reduce((n, [, f]) => n + f.body.length, this.ticketFileBytes.get(company) ?? 0),
      limit_bytes: 25 * 1048576,
    };
  }
  /** Records the files named for a message, as attach_ticket_files does (owner and folder checked). */
  private attach(ticket: { id: string; company_id: string }, message: string, who: string, files: unknown) {
    for (const f of (files ?? []) as { path: string; name: string }[]) {
      const stored = this.ticketFiles.get(f.path);
      if (!stored || stored.owner !== who || !f.path.startsWith(`${ticket.company_id}/`)) return false;
      this.attached.push({
        id: `f${this.attached.length}`,
        ticket_id: ticket.id,
        message_id: message,
        path: f.path,
        name: f.name,
        size: stored.body.length,
        type: stored.type,
      });
    }
    return true;
  }
  /** A clock that moves a second each time it's read, so messages keep their order. */
  private tick = Date.parse('2026-12-03T14:00:00Z');
  now() {
    this.tick += 1000;
    return new Date(this.tick).toISOString();
  }
  members: Member[] = [
    { user_id: USERS.owner.id, email: USERS.owner.email, company_id: COMPANY.id, role: 'owner', facility_ids: null },
    {
      user_id: USERS.siteManager.id,
      email: USERS.siteManager.email,
      company_id: COMPANY.id,
      role: 'manager',
      facility_ids: [SITE_A.id],
    },
    {
      user_id: USERS.employee.id,
      email: USERS.employee.email,
      company_id: COMPANY.id,
      role: 'employee',
      facility_ids: [SITE_A.id],
    },
  ];
  /** What the refresh endpoint does: 'ok' issues a new session, 'revoked' refuses the refresh token. */
  refresh: 'ok' | 'revoked' = 'ok';
  /** Set to make every data request answer 401 "JWT expired", as Supabase does for a stale token. */
  expireTokens = false;
  wrongCodes = 0;
  /** Map rows as the maps table holds them (draft = the map document). */
  maps: {
    id: string;
    company_id: string;
    facility_id: string;
    name: string;
    draft: Record<string, unknown>;
    revision: number;
    slot: number;
  }[] = [];
  log: string[] = [];
  /** Manager requests (Request Manager Status). */
  requests: {
    id: string;
    company_id: string;
    facility_id: string;
    user_id: string;
    email: string;
    note: string | null;
    status: string;
    created_at: string;
  }[] = [];
  /** Published copies: map id → whether a manager made it public. */
  published = new Map<
    string,
    { isPublic: boolean; revision?: number; doc?: Record<string, unknown>; publishedAt?: string }
  >();
  /** Set to act like a database from before the floor/space counting columns (lighter map lists). */
  countsMissing = false;
  /** Users whose sessions were ended (removed from a company). */
  signedOut: string[] = [];
  /** Saved versions of maps. */
  versions: {
    id: string;
    map_id: string;
    created_at: string;
    reason: string;
    label: string;
    revision: number;
    doc: unknown;
  }[] = [];
  /** Companies sent to admin_restore_company, as received. */
  restoredPayloads: Record<string, unknown>[] = [];
  /** White-label branding by company id (table company_branding, migration 20261208010000). */
  branding = new Map<string, Record<string, unknown>>();
  /** Logos and icons in the public brand-assets bucket, by path. */
  brandFiles = new Map<string, { type: string; body: Buffer }>();
  /** Map pictures in file storage (bucket map-images), by path. */
  files = new Map<string, { type: string; body: Buffer }>();
  /** Set to act like a project where the step 16 SQL (the map-images bucket) hasn't been run. */
  storageMissing = false;
  /** Bytes a company already has stored besides the files uploaded in the test, to fill its picture space. */
  pictureBytes = new Map<string, number>();
  pictureSpace(company: string) {
    const files = [...this.files].filter(([n]) => n.startsWith(`${company}/`));
    const used = files.reduce((n, [, f]) => n + f.body.length, this.pictureBytes.get(company) ?? 0);
    const mb = this.companies.find((c) => c.id === company)?.picture_space_mb ?? 100;
    return { used_bytes: used, limit_bytes: mb * 1024 * 1024 };
  }
  /** Set to act like a project before the step 26 SQL: the bucket is still public. */
  publicBucket = false;
  /** "I agree" records from accept_eula. Until a test sets `eulaRequired`, everyone has already agreed. */
  eula: { user_id: string; version: string; time_zone: string; company_id: string | null; site_id: string | null }[] =
    [];
  eulaRequired = false;
  /** Scheduled maintenance windows (All accounts > Maintenance). */
  maintenance: { id: string; starts_at: string; ends_at: string }[] = [];
  private users = new Map<string, User>(Object.values(USERS).map((u) => [u.id, u]));

  constructor(private page: Page) {}

  async install(as?: User, opts: { expiresInSec?: number } = {}) {
    await this.page.route(`${MOCK_URL}/**`, (route) => this.handle(route));
    if (as) {
      const s = sessionFor(as, opts.expiresInSec ?? 3600);
      await this.page.addInitScript(
        ([k, v]) => {
          if (!sessionStorage.getItem('bm.mockSeeded')) {
            localStorage.setItem(k, v);
            sessionStorage.setItem('bm.mockSeeded', '1');
          }
        },
        [STORAGE_KEY, JSON.stringify(s)],
      );
    }
  }

  private who(route: Route): User | null {
    const auth = route.request().headers()['authorization'] ?? '';
    const token = auth.replace(/^Bearer /, '');
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    try {
      const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
      if (p.role !== 'authenticated') return null;
      return this.users.get(p.sub) ?? null;
    } catch {
      return null;
    }
  }

  private memberOf(u: User) {
    return this.members.filter((m) => m.user_id === u.id);
  }
  private canSee(u: User, s: Site) {
    return (
      !!u.admin ||
      this.memberOf(u).some(
        (m) => m.company_id === s.company_id && (m.facility_ids === null || m.facility_ids.includes(s.id)),
      )
    );
  }
  private canManage(u: User, s: Site) {
    return (
      !!u.admin ||
      this.memberOf(u).some(
        (m) =>
          m.company_id === s.company_id &&
          m.role !== 'employee' &&
          (m.facility_ids === null || m.facility_ids.includes(s.id)),
      )
    );
  }

  private async handle(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(body),
      });
    if (req.method() === 'OPTIONS')
      return route.fulfill({
        status: 200,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': '*',
        },
      });
    this.log.push(`${req.method()} ${path}${url.search}`);

    // ---- auth
    if (path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token') {
      const { refresh_token } = req.postDataJSON() as { refresh_token: string };
      const u = this.users.get(refresh_token.replace(/^refresh-/, ''));
      if (this.refresh === 'revoked' || !u)
        return json(
          { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' },
          400,
        );
      this.expireTokens = false;
      return json(sessionFor(u));
    }
    if (path === '/auth/v1/otp') return json({});
    // Sign-in email: ?token_hash=hash-<user id> from the link, or code 123456 typed with the email.
    if (path === '/auth/v1/verify' && req.method() === 'POST') {
      const b = req.postDataJSON() as { token_hash?: string; email?: string; token?: string; type?: string };
      const u = b.token_hash
        ? this.users.get(b.token_hash.replace(/^hash-/, ''))
        : b.token === '123456'
          ? [...this.users.values()].find((x) => x.email === b.email)
          : undefined;
      if (!u) return json({ code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' }, 403);
      return json(sessionFor(u));
    }
    if (path === '/auth/v1/logout')
      return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    if (path === '/auth/v1/user') {
      const u = this.who(route);
      if (!u) return json({ code: 401, msg: 'invalid JWT' }, 401);
      // updateUser({ data }) merges data into the person's metadata (training progress uses it).
      if (req.method() === 'PUT') {
        const data = (req.postDataJSON() as { data?: Record<string, unknown> }).data ?? {};
        this.metadata.set(u.id, { ...this.metadata.get(u.id), ...data });
      }
      return json(userJson(u, this.metadata.get(u.id)));
    }

    // ---- file storage: ticket files. Private: the uploader, the ticket's creator and admins may open one.
    if (path === '/storage/v1/object/sign/ticket-files' && req.method() === 'POST') {
      const who = this.who(route);
      const { paths } = (req.postDataJSON() ?? {}) as { paths: string[] };
      return json(
        paths.map((p) => {
          const f = this.ticketFiles.get(p);
          const t = this.tickets.find((x) => x.id === this.attached.find((a) => a.path === p)?.ticket_id);
          const may = who && f && (who.admin || f.owner === who.id || t?.created_by === who.id);
          return may
            ? { path: p, signedURL: `/object/sign/ticket-files/${p}?token=mock`, error: null }
            : { path: p, signedURL: null, error: 'Either the object does not exist or you do not have access to it' };
        }),
      );
    }
    const ticketGet = /^\/storage\/v1\/object\/sign\/ticket-files\/(.+)$/.exec(path);
    if (ticketGet && req.method() === 'GET') {
      const f = this.ticketFiles.get(decodeURIComponent(ticketGet[1]));
      if (!f) return json({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 404);
      return route.fulfill({ status: 200, contentType: f.type, body: f.body });
    }
    const ticketUp = /^\/storage\/v1\/object\/ticket-files\/(.+)$/.exec(path);
    if (ticketUp && req.method() === 'POST') {
      const who = this.who(route);
      const name = decodeURIComponent(ticketUp[1]);
      const company = name.split('/')[0];
      const may =
        who &&
        (who.admin ||
          ((this.memberOf(who).some((m) => m.company_id === company && m.role !== 'employee') ||
            this.tickets.some((t) => t.company_id === company && t.created_by === who.id)) &&
            this.ticketFileSpace(company).used_bytes < this.ticketFileSpace(company).limit_bytes));
      if (!may)
        return json(
          { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' },
          400,
        );
      const body = req.postDataBuffer() ?? Buffer.alloc(0);
      if (body.length > 5 * 1048576)
        return json(
          { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' },
          413,
        );
      this.ticketFiles.set(name, { type: req.headers()['content-type'] ?? '', body, owner: who!.id });
      return json({ Key: `ticket-files/${name}` });
    }

    // ---- file storage: map pictures. The bucket is private (step 26): pictures load through signed
    // links, given here to the company's people and admins (the real rules also cover public maps).
    if (path === '/storage/v1/object/sign/map-images' && req.method() === 'POST') {
      const who = this.who(route);
      const { paths } = (req.postDataJSON() ?? {}) as { paths: string[] };
      return json(
        paths.map((p) => {
          const may = who && (who.admin || this.memberOf(who).some((m) => m.company_id === p.split('/')[0]));
          return may && this.files.has(p)
            ? { path: p, signedURL: `/object/sign/map-images/${p}?token=mock`, error: null }
            : { path: p, signedURL: null, error: 'Either the object does not exist or you do not have access to it' };
        }),
      );
    }
    const pub =
      /^\/storage\/v1\/object\/sign\/map-images\/(.+)$/.exec(path) ??
      (this.publicBucket ? /^\/storage\/v1\/object\/public\/map-images\/(.+)$/.exec(path) : null);
    if (pub && req.method() === 'GET') {
      const f = this.files.get(decodeURIComponent(pub[1]));
      if (!f) return json({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 404);
      return route.fulfill({
        status: 200,
        contentType: f.type,
        headers: { 'access-control-allow-origin': '*' },
        body: f.body,
      });
    }
    const up = /^\/storage\/v1\/object\/map-images\/(.+)$/.exec(path);
    if (up && req.method() === 'POST') {
      const who = this.who(route);
      const name = decodeURIComponent(up[1]);
      if (this.storageMissing)
        return json({ statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }, 400);
      const company = name.split('/')[0];
      const may =
        who && (who.admin || this.memberOf(who).some((m) => m.company_id === company && m.role !== 'employee'));
      if (!may)
        return json(
          { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' },
          400,
        );
      const space = this.pictureSpace(company);
      if (!who?.admin && space.used_bytes >= space.limit_bytes)
        return json(
          { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' },
          400,
        );
      if (this.files.has(name))
        return json({ statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }, 409);
      this.files.set(name, {
        type: req.headers()['content-type'] ?? 'application/octet-stream',
        body: req.postDataBuffer() ?? Buffer.alloc(0),
      });
      return json({ Key: `map-images/${name}` });
    }

    // ---- file storage: logos and icons (public brand-assets bucket). Only the account lead of a
    // white-label company, or an admin, may add files to its folder.
    const brandFile = /^\/storage\/v1\/object\/(?:public\/)?brand-assets\/(.+)$/.exec(path);
    if (brandFile && req.method() === 'GET') {
      const f = this.brandFiles.get(decodeURIComponent(brandFile[1]));
      if (!f) return json({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 404);
      return route.fulfill({
        status: 200,
        contentType: f.type,
        headers: { 'access-control-allow-origin': '*' },
        body: f.body,
      });
    }
    if (brandFile && req.method() === 'POST') {
      const who = this.who(route);
      const name = decodeURIComponent(brandFile[1]);
      const company = name.split('/')[0];
      const on = this.branding.get(company)?.enabled === true;
      const may =
        who && (who.admin || (on && this.memberOf(who).some((m) => m.company_id === company && m.role === 'owner')));
      if (!may)
        return json(
          { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' },
          400,
        );
      this.brandFiles.set(name, {
        type: req.headers()['content-type'] ?? 'application/octet-stream',
        body: req.postDataBuffer() ?? Buffer.alloc(0),
      });
      return json({ Key: `brand-assets/${name}` });
    }

    // ---- the one thing visitors who aren't signed in can call
    if (path === '/rest/v1/rpc/get_public_site') {
      const ask = req.postDataJSON() ?? {};
      const site = this.sites.find((s) => s.slug === String(ask.p_slug));
      // The link must name the map as well as the site (migration 20261217010000).
      const list = site
        ? this.maps.filter((m) => m.id === ask.p_map && m.facility_id === site.id && this.published.get(m.id)?.isPublic)
        : [];
      const rows = list.map((m) => ({
        site_name: site!.name,
        map_id: m.id,
        name: m.name,
        doc: m.draft,
        published_at: this.published.get(m.id)?.publishedAt ?? '2026-11-12T00:00:00Z',
      }));
      // Like PostgREST, ?select= trims the function's rows to the columns asked for.
      const cols = url.searchParams
        .get('select')
        ?.split(',')
        .map((c) => c.trim());
      return json(
        cols ? rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => cols.includes(k)))) : rows,
      );
    }

    // ---- data: every request needs a signed-in, unexpired token
    const u = this.who(route);
    if (this.expireTokens) return json({ code: 'PGRST301', message: 'JWT expired', details: null, hint: null }, 401);
    if (!u) return json({ code: '42501', message: 'permission denied', details: null, hint: null }, 401);
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object');
    const rows = (list: unknown[]) =>
      single ? (list.length ? json(list[0]) : json({ code: 'PGRST116', message: 'no rows' }, 406)) : json(list);
    const eq = (k: string) => url.searchParams.get(k)?.replace(/^eq\./, '');

    if (path === '/rest/v1/company_branding') {
      const company = eq('company_id') ?? '';
      const row = this.branding.get(company);
      const may = u.admin || this.memberOf(u).some((m) => m.company_id === company);
      const full = {
        enabled: false,
        display_name: null,
        logo_path: null,
        icon_path: null,
        brand_color: null,
        bar_color: null,
        ...row,
      };
      return rows(row && may ? [full] : []);
    }
    if (path === '/rest/v1/support_tickets') {
      const select = url.searchParams.get('select') ?? '';
      const mine = this.tickets.filter((t) => t.created_by === u.id || u.admin);
      const list = mine
        .filter((t) => (!eq('id') || t.id === eq('id')) && (!eq('created_by') || t.created_by === eq('created_by')))
        .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
        .map((t) => ({
          ...t,
          ...(select.includes('companies(')
            ? { companies: { name: this.companies.find((c) => c.id === t.company_id)?.name } }
            : {}),
          ...(select.includes('facilities(')
            ? { facilities: t.site_id ? { name: this.sites.find((x) => x.id === t.site_id)?.name } : null }
            : {}),
        }));
      return rows(list);
    }
    if (path === '/rest/v1/support_files') {
      const t = this.tickets.find((x) => x.id === eq('ticket_id'));
      if (!t || !(t.created_by === u.id || u.admin)) return rows([]);
      return rows(this.attached.filter((f) => f.ticket_id === t.id));
    }
    if (path === '/rest/v1/support_messages') {
      const t = this.tickets.find((x) => x.id === eq('ticket_id'));
      if (!t || !(t.created_by === u.id || u.admin)) return rows([]);
      return rows(this.ticketMessages.filter((m) => m.ticket_id === t.id));
    }

    if (path === '/rest/v1/eula_acceptances') {
      if (!this.eulaRequired) return rows([{ version: EULA_VERSION }]);
      return rows(this.eula.filter((e) => e.user_id === u.id).map((e) => ({ version: e.version })));
    }
    if (path === '/rest/v1/maintenance_emails') return rows([]);
    if (path === '/rest/v1/maintenance_windows') {
      if (req.method() === 'GET') {
        // The page asks for windows that end after its own "now" (ends_at=gt.<time>). Use that time,
        // not this machine's clock: a test that sets the page's clock to a past Monday would
        // otherwise lose the window it just scheduled once that Sunday has passed for real.
        const after = Date.parse(url.searchParams.get('ends_at')?.replace(/^gt\./, '') ?? '') || Date.now();
        return rows(this.maintenance.filter((w) => Date.parse(w.ends_at) > after));
      }
      if (!u.admin) return json({ code: '42501', message: 'permission denied' }, 403);
      if (req.method() === 'DELETE') {
        this.maintenance = this.maintenance.filter((w) => w.id !== eq('id'));
        return json(null);
      }
      const b = req.postDataJSON() as { starts_at: string; ends_at: string };
      const row = { id: crypto.randomUUID(), starts_at: b.starts_at, ends_at: b.ends_at };
      this.maintenance.push(row);
      return rows([row]);
    }

    if (path === '/rest/v1/memberships') {
      return rows(
        this.memberOf(u).map((m) => ({
          company_id: m.company_id,
          role: m.role,
          facility_ids: m.facility_ids,
          companies: { name: this.companies.find((c) => c.id === m.company_id)!.name },
        })),
      );
    }
    // Renames: the account lead, regional managers and admins (companies_rename and facilities_update policies).
    // Anyone else changes no rows, which the app reads as "not allowed".
    const leads = (company: string) =>
      !!u.admin ||
      this.memberOf(u).some(
        (m) => m.company_id === company && (m.role === 'owner' || (m.role === 'manager' && m.facility_ids === null)),
      );
    if ((path === '/rest/v1/companies' || path === '/rest/v1/facilities') && req.method() === 'PATCH') {
      const { name, address, slug } = req.postDataJSON() as { name: string; address?: string; slug?: string };
      const list: { id: string; name: string; address?: string | null; slug?: string }[] =
        path === '/rest/v1/companies'
          ? this.companies.filter((c) => c.id === eq('id') && leads(c.id))
          : this.sites.filter((x) => x.id === eq('id') && leads(x.company_id));
      for (const row of list) {
        row.name = name;
        // Company setup also sets each site's address.
        if (address !== undefined && path === '/rest/v1/facilities') row.address = address;
        // An empty slug: the database makes the link again from the name (facilities_default_slug).
        if (slug === '' && path === '/rest/v1/facilities')
          row.slug = name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
      }
      this.log.push(`renamed ${list.map((r) => r.id).join(',')} to ${name}`);
      return json(list.map((r) => ({ id: r.id })));
    }
    if (path === '/rest/v1/companies') {
      const id = eq('id');
      return rows(
        this.companies
          .filter((c) => (u.admin || this.memberOf(u).some((m) => m.company_id === c.id)) && (!id || c.id === id))
          .map((c) => ({ ...c, max_sites: c.max_sites ?? null })),
      );
    }
    if (path === '/rest/v1/manager_requests') {
      const company = eq('company_id');
      const list = this.requests.filter(
        (q) =>
          (q.user_id === u.id ||
            u.admin ||
            this.memberOf(u).some(
              (m) =>
                m.company_id === q.company_id &&
                (m.role === 'owner' || (m.role === 'manager' && m.facility_ids === null)),
            )) &&
          (!company || q.company_id === company) &&
          q.status === 'pending',
      );
      if (req.method() === 'HEAD')
        return route.fulfill({
          status: 200,
          headers: {
            'access-control-allow-origin': '*',
            'access-control-expose-headers': 'content-range',
            'content-range': `*/${list.length}`,
          },
        });
      return rows(list);
    }
    if (path === '/rest/v1/facilities' && req.method() === 'GET') {
      let list = this.sites.filter((s) => this.canSee(u, s));
      const id = eq('id'),
        slug = eq('slug'),
        company = eq('company_id');
      if (id) list = list.filter((s) => s.id === id);
      if (slug) list = list.filter((s) => s.slug === slug);
      if (company) list = list.filter((s) => s.company_id === company);
      return rows(list.map(({ code: _c, ...s }) => ({ ...s, address: s.address ?? null })));
    }
    // Lists ask the database to count floors and spaces (computed columns) instead of downloading drawings.
    const select = url.searchParams.get('select') ?? '*';
    const wants = (col: string) => select === '*' || new RegExp(`(^|[ ,])${col}($|[ ,])`).test(select);
    const countsOf = (d: Record<string, unknown>) => {
      const floors = Array.isArray(d.floors)
        ? (d.floors as { interiorOf?: string; objects?: { kind: string }[] }[])
        : [];
      return {
        floor_count: floors.filter((f) => !f.interiorOf).length,
        space_count: floors.reduce((n, f) => n + (f.objects ?? []).filter((o) => o.kind === 'space').length, 0),
        level_count: Array.isArray(d.floors) ? floors.length : 1,
      };
    };
    if (
      (path === '/rest/v1/maps' || path === '/rest/v1/published_maps') &&
      /floor_count|space_count|level_count/.test(select) &&
      this.countsMissing
    )
      return json(
        {
          code: '42703',
          message: `column ${path.split('/').pop()}.${/level_count/.test(select) ? 'level_count' : 'floor_count'} does not exist`,
        },
        400,
      );
    if (path === '/rest/v1/maps' && req.method() === 'POST') {
      // A new map: the database fills company_id from the site and picks the first free slot.
      const b = req.postDataJSON() as {
        id: string;
        facility_id: string;
        name: string;
        draft: Record<string, unknown>;
        slot: number | null;
      };
      const site = this.sites.find((s) => s.id === b.facility_id);
      if (!site || !this.canManage(u, site))
        return json({ code: '42501', message: 'new row violates row-level security policy for table "maps"' }, 403);
      const used = this.maps.filter((m) => m.facility_id === site.id).map((m) => m.slot);
      const slot = b.slot && !used.includes(b.slot) ? b.slot : [1, 2, 3, 4, 5].find((n) => !used.includes(n));
      if (!slot) return json({ code: 'P0001', message: 'This site already has 5 maps.' }, 400);
      this.maps.push({
        id: b.id,
        company_id: site.company_id,
        facility_id: site.id,
        name: b.name,
        draft: b.draft,
        revision: 1,
        slot,
      });
      url.searchParams.set('id', `eq.${b.id}`);
    }
    if (path === '/rest/v1/maps') {
      let list = this.maps.filter((m) => this.canSee(u, this.sites.find((s) => s.id === m.facility_id)!));
      const id = eq('id'),
        mapCompany = eq('company_id');
      if (id) list = list.filter((m) => m.id === id);
      if (mapCompany) list = list.filter((m) => m.company_id === mapCompany);
      // No map here is ever deleted, so the Recently deleted list (deleted_at=not.is.null) is empty.
      if (url.searchParams.get('deleted_at') === 'not.is.null') list = [];
      if (req.method() === 'PATCH' && url.searchParams.has('revision')) {
        const rev = Number(eq('revision'));
        list = list.filter(
          (m) => m.revision === rev && this.canManage(u, this.sites.find((s) => s.id === m.facility_id)!),
        );
        const body = req.postDataJSON() as { name: string; draft: Record<string, unknown> };
        for (const m of list) Object.assign(m, body, { revision: m.revision + 1 });
      }
      const now = '2026-11-12T00:00:00Z';
      if (req.method() === 'PATCH' && !url.searchParams.has('revision')) {
        const body = req.postDataJSON() as { is_public?: boolean };
        list = list.filter((m) => this.canManage(u, this.sites.find((s) => s.id === m.facility_id)!));
        for (const m of list)
          if (body.is_public !== undefined && this.published.has(m.id))
            this.published.get(m.id)!.isPublic = body.is_public;
      }
      return rows(
        list.map((m) => {
          const site = this.sites.find((s) => s.id === m.facility_id)!;
          const pub = this.published.get(m.id);
          const { draft, ...row } = m;
          const c = countsOf(draft);
          return {
            ...row,
            ...(wants('draft') ? { draft } : {}),
            ...(wants('floor_count') ? { floor_count: c.floor_count } : {}),
            ...(wants('space_count') ? { space_count: c.space_count } : {}),
            created_at: now,
            updated_at: now,
            deleted_at: null,
            is_public: pub?.isPublic ?? false,
            facilities: { name: site.name, slug: site.slug },
            published_maps: pub ? { published_at: now, revision: pub.revision ?? m.revision } : null,
          };
        }),
      );
    }
    if (path === '/rest/v1/published_maps') {
      const id = eq('map_id'),
        pubCompany = eq('company_id');
      const list = this.maps.filter(
        (m) =>
          this.published.has(m.id) &&
          this.canSee(u, this.sites.find((s) => s.id === m.facility_id)!) &&
          (!id || m.id === id) &&
          (!pubCompany || m.company_id === pubCompany),
      );
      return rows(
        list.map((m) => {
          const c = countsOf(m.draft);
          const pub = this.published.get(m.id)!;
          return {
            map_id: m.id,
            name: m.name,
            facility_id: m.facility_id,
            published_at: '2026-11-12T00:00:00Z',
            revision: pub.revision ?? m.revision,
            ...(wants('doc') ? { doc: pub.doc ?? m.draft } : {}),
            ...(/doc->floors/.test(select)
              ? { floors: ((pub.doc ?? m.draft) as { floors?: unknown[] }).floors ?? null }
              : {}),
            ...Object.fromEntries(Object.entries(c).filter(([k]) => wants(k))),
          };
        }),
      );
    }
    if (path === '/rest/v1/map_versions' && req.method() === 'POST') {
      const v = req.postDataJSON() as { map_id: string; reason: string; label: string; revision: number; doc: unknown };
      const row = {
        id: `v${this.log.length}`,
        map_id: v.map_id,
        created_at: '2026-11-12T00:00:00Z',
        reason: v.reason,
        label: v.label,
        revision: v.revision,
      };
      this.versions.push({ ...row, doc: v.doc });
      return rows([row]);
    }
    if (path === '/rest/v1/map_versions') {
      const mapId = eq('map_id');
      const all = this.versions.filter((v) => !mapId || v.map_id === mapId);
      const range = req.headers()['range']?.match(/(\d+)-(\d+)/);
      return rows(range ? all.slice(Number(range[1]), Number(range[2]) + 1) : all);
    }

    const rpc = path.startsWith('/rest/v1/rpc/') ? path.slice('/rest/v1/rpc/'.length) : null;
    const args = (req.postDataJSON() ?? {}) as Record<string, string>;
    if (rpc === 'is_platform_admin') return json(!!u.admin);
    if (rpc === 'admin_set_white_label') {
      if (!u.admin) return json({ code: '42501', message: 'Only Bergeron Maps can turn white-label on or off.' }, 403);
      const company = String(args.p_company);
      this.branding.set(company, { ...this.branding.get(company), enabled: (args.p_on as unknown) === true });
      return json(null);
    }
    if (rpc === 'set_company_branding') {
      const company = String(args.p_company);
      const row = this.branding.get(company);
      const lead = this.memberOf(u).some((m) => m.company_id === company && m.role === 'owner');
      if (!row?.enabled || !(u.admin || lead))
        return json({ code: '42501', message: 'Only the account lead can change branding.' }, 403);
      const blank = (v: unknown) => (v === '' || v == null ? null : String(v));
      this.branding.set(company, {
        ...row,
        display_name: blank(args.p_display_name),
        logo_path: blank(args.p_logo_path),
        icon_path: blank(args.p_icon_path),
        brand_color: blank(args.p_brand_color)?.toLowerCase() ?? null,
        bar_color: blank(args.p_bar_color)?.toLowerCase() ?? null,
      });
      return json(null);
    }
    if (rpc === 'accept_eula') {
      if (!this.eula.some((e) => e.user_id === u.id && e.version === args.p_version))
        this.eula.push({
          user_id: u.id,
          version: args.p_version,
          time_zone: args.p_time_zone,
          company_id: args.p_company ?? null,
          site_id: args.p_site ?? null,
        });
      return json(null);
    }
    if (rpc === 'publish_map' || rpc === 'unpublish_map') {
      const m = this.maps.find((x) => x.id === String((req.postDataJSON() ?? {}).p_map));
      if (!m || !this.canManage(u, this.sites.find((s) => s.id === m.facility_id)!))
        return json({ code: '42501', message: 'permission denied' }, 403);
      if (rpc === 'unpublish_map') this.published.delete(m.id);
      // The published copy is a snapshot: later draft edits don't reach it until the next publish.
      else
        this.published.set(m.id, {
          isPublic: this.published.get(m.id)?.isPublic ?? false,
          revision: m.revision,
          doc: structuredClone(m.draft),
        });
      return json(null);
    }
    if (rpc === 'join_site') {
      if (u.admin && this.sites.some((s) => s.code === String(args.p_code ?? '').toUpperCase()))
        return json(
          {
            code: '22023',
            message:
              'You’re signed in as a Bergeron Maps admin, so you already have every site. To see what an employee sees, sign in with a different email.',
          },
          400,
        );
      if (this.wrongCodes >= 10)
        return json(
          {
            code: '54000',
            message: 'Too many wrong codes. Wait an hour, or ask your manager to add your email instead.',
          },
          400,
        );
      const site = this.sites.find(
        (s) =>
          s.code ===
          String(args.p_code ?? '')
            .trim()
            .replace(/ /g, '')
            .toUpperCase(),
      );
      if (!site) {
        this.wrongCodes++;
        return json(null);
      }
      if (!this.members.some((m) => m.user_id === u.id && m.company_id === site.company_id))
        this.members.push({
          user_id: u.id,
          email: u.email,
          company_id: site.company_id,
          role: 'employee',
          facility_ids: [site.id],
        });
      return json(site.id);
    }
    if (rpc === 'get_join_code') {
      const site = this.sites.find((s) => s.id === args.p_facility);
      return site && this.canManage(u, site)
        ? json(site.code)
        : json({ code: '42501', message: 'Only managers of this site can see its join code.' }, 403);
    }
    if (rpc === 'list_members') {
      const mine = this.memberOf(u).find((m) => m.company_id === args.p_company);
      if (!u.admin && (!mine || mine.role === 'employee'))
        return json({ code: '42501', message: 'Only owners and managers can see who has access.' }, 403);
      const scope = u.admin ? null : mine!.facility_ids;
      return json(
        this.members
          .filter(
            (m) =>
              m.company_id === args.p_company &&
              (scope === null ||
                m.user_id === u.id ||
                (m.facility_ids !== null && m.facility_ids.some((f) => scope.includes(f)))),
          )
          .map((m) => ({ ...m, pending: false })),
      );
    }
    if (rpc === 'add_member') {
      const a = req.postDataJSON() as {
        p_company: string;
        p_email: string;
        p_role: Role;
        p_facility_ids: string[] | null;
      };
      const mine = this.memberOf(u).find((m) => m.company_id === a.p_company);
      if (!u.admin && (!mine || mine.role === 'employee'))
        return json({ code: '42501', message: 'Only owners and managers can add people.' }, 403);
      const email = a.p_email.trim().toLowerCase();
      const known = [...this.users.values()].find((x) => x.email === email);
      this.log.push(`add_member ${email} ${a.p_role} ${JSON.stringify(a.p_facility_ids)}`);
      const m = this.members.find((x) => x.company_id === a.p_company && x.email === email);
      if (m) Object.assign(m, { role: a.p_role, facility_ids: a.p_facility_ids });
      else
        this.members.push({
          user_id: known?.id ?? `u-${email}`,
          email,
          company_id: a.p_company,
          role: a.p_role,
          facility_ids: a.p_facility_ids,
        });
      return json(known ? 'added' : 'invited');
    }
    if (rpc === 'admin_overview') {
      if (!u.admin) return json({ code: '42501', message: 'Only Bergeron Maps admins can see all accounts.' }, 403);
      return json(
        this.companies.map((c) => ({
          id: c.id,
          name: c.name,
          created_at: '2026-11-01T00:00:00Z',
          max_sites: c.max_sites ?? null,
          sites: this.sites
            .filter((s) => s.company_id === c.id)
            .map((s) => ({
              id: s.id,
              name: s.name,
              slug: s.slug,
              address: s.address ?? null,
              maps: this.maps.filter((m) => m.facility_id === s.id).length,
              trashed: 0,
              published: 0,
              public: 0,
            })),
          people: this.members
            .filter((m) => m.company_id === c.id)
            .map((m) => ({
              user_id: m.user_id,
              email: m.email,
              role: m.role,
              facility_ids: m.facility_ids,
              pending: false,
              last_sign_in: null,
            })),
          requests: this.requests.filter((q) => q.company_id === c.id && q.status === 'pending'),
        })),
      );
    }
    const isLead = (company: string) =>
      !!u.admin ||
      this.memberOf(u).some(
        (m) => m.company_id === company && (m.role === 'owner' || (m.role === 'manager' && m.facility_ids === null)),
      );
    const refuse = (message: string) => json({ code: '42501', message }, 403);
    if (rpc === 'my_locations') {
      return json(
        this.memberOf(u).flatMap((m) =>
          this.sites
            .filter((s) => s.company_id === m.company_id && (m.facility_ids === null || m.facility_ids.includes(s.id)))
            .map((s) => ({
              company_id: s.company_id,
              company_name: this.companies.find((c) => c.id === s.company_id)!.name,
              site_id: s.id,
              site_name: s.name,
              slug: s.slug,
              address: s.address ?? null,
              role: m.role,
              live_maps: 0,
              request_status:
                [...this.requests].reverse().find((q) => q.user_id === u.id && q.facility_id === s.id)?.status ?? null,
            })),
        ),
      );
    }
    if (rpc === 'request_manager_access') {
      const site = this.sites.find((s) => s.id === args.p_facility);
      if (!site || !this.canSee(u, site))
        return refuse('Join this site with its code first, then ask for manager access.');
      const id = `r${this.requests.length + 1}`;
      this.requests.push({
        id,
        company_id: site.company_id,
        facility_id: site.id,
        user_id: u.id,
        email: u.email,
        note: args.p_note ?? null,
        status: 'pending',
        created_at: '2026-11-12T00:00:00Z',
      });
      return json(id);
    }
    if (rpc === 'decide_manager_request') {
      const q = this.requests.find((r) => r.id === args.p_request);
      if (!q || !isLead(q.company_id)) return refuse('Only owners and regional managers can answer manager requests.');
      q.status = (args.p_approve as unknown) === true ? 'approved' : 'denied';
      if (q.status === 'approved') {
        const m = this.members.find((x) => x.user_id === q.user_id && x.company_id === q.company_id);
        if (m) Object.assign(m, { role: 'manager', facility_ids: [q.facility_id] });
      }
      return json(null);
    }
    if (rpc === 'move_member') {
      if (!isLead(args.p_company)) return refuse('Only owners and regional managers can move people between sites.');
      const m = this.members.find((x) => x.company_id === args.p_company && x.email === args.p_email);
      if (m?.facility_ids) m.facility_ids = m.facility_ids.map((f) => (f === args.p_from ? args.p_to : f));
      return json(null);
    }
    if (rpc === 'remove_member') {
      if (args.p_user === u.id) return refuse('You can’t remove yourself. Ask another owner or Bergeron Maps.');
      const mine = u.admin ? undefined : this.memberOf(u).find((m) => m.company_id === args.p_company);
      const them = this.members.find((x) => x.company_id === args.p_company && x.user_id === args.p_user);
      if (mine?.facility_ids && them) {
        // Site managers take away only their own sites (supabase/migrations/20261119010000).
        if (them.role !== 'employee' || !them.facility_ids?.some((f) => mine.facility_ids!.includes(f)))
          return refuse('You can only remove employees at sites you manage.');
        const keep = them.facility_ids.filter((f) => !mine.facility_ids!.includes(f));
        if (keep.length) {
          them.facility_ids = keep;
          return json(null);
        }
      }
      const i = this.members.findIndex((x) => x.company_id === args.p_company && x.user_id === args.p_user);
      if (i >= 0) {
        this.members.splice(i, 1);
        this.signedOut.push(args.p_user);
      }
      return json(null);
    }
    if (rpc === 'leave_site') {
      const m = this.members.find((x) => x.user_id === u.id && x.facility_ids?.includes(args.p_facility));
      if (m) m.facility_ids = m.facility_ids!.filter((f) => f !== args.p_facility);
      this.members = this.members.filter((x) => !(x.facility_ids && x.facility_ids.length === 0));
      return json(null);
    }
    if (rpc === 'setup_company') {
      if (!u.admin) return refuse('Only Bergeron Maps admins can set up a new company.');
      const a = args as unknown as {
        p_name: string;
        p_site_name: string;
        p_site_address: string | null;
        p_lead_email: string | null;
        p_max_sites: number | null;
      };
      const c = { id: `c-new-${this.companies.length}`, name: a.p_name, max_sites: a.p_max_sites };
      this.companies.push(c);
      this.sites.push({
        id: `f-new-${this.sites.length}`,
        company_id: c.id,
        name: a.p_site_name,
        slug: a.p_site_name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        code: 'NEWCDE',
        address: a.p_site_address,
      });
      if (a.p_lead_email)
        this.members.push({
          user_id: `u-lead-${c.id}`,
          email: a.p_lead_email.toLowerCase(),
          company_id: c.id,
          role: 'owner',
          facility_ids: null,
        });
      return json(c.id);
    }
    if (rpc === 'admin_stripe_customer') {
      const c = this.companies.find((x) => x.id === args.p_company);
      return json(u.admin ? (c?.stripe_customer_id ?? null) : null);
    }
    if (rpc === 'admin_delete_company') {
      if (!u.admin) return refuse('Only Bergeron Maps admins can delete a company.');
      const c = this.companies.find((x) => x.id === args.p_company);
      if (!c || args.p_confirm_name !== c.name)
        return json({ code: '22023', message: 'Type the company name exactly as shown to confirm.' }, 400);
      this.companies = this.companies.filter((x) => x !== c);
      this.sites = this.sites.filter((x) => x.company_id !== c.id);
      const gone = new Set(this.maps.filter((m) => m.company_id === c.id).map((m) => m.id));
      this.members = this.members.filter((x) => x.company_id !== c.id);
      this.maps = this.maps.filter((m) => !gone.has(m.id));
      this.versions = this.versions.filter((v) => !gone.has(v.map_id));
      return json(null);
    }
    if (rpc === 'admin_restore_company') {
      if (!u.admin) return refuse('Only Bergeron Maps admins can restore a company.');
      const b = (
        req.postDataJSON() as {
          p_backup: {
            id: string;
            name: string;
            max_sites: number | null;
            sites: { id: string; name: string; slug: string; address: string | null; join_code: string | null }[];
            people: { email: string; role: Role; facility_ids: string[] | null }[];
            maps: {
              id: string;
              facility_id: string;
              name: string;
              draft: Record<string, unknown>;
              revision: number;
              slot: number;
              is_public: boolean;
              published: unknown;
            }[];
          };
        }
      ).p_backup;
      this.restoredPayloads.push(b as unknown as Record<string, unknown>);
      if (this.companies.some((c) => c.id === b.id))
        return json(
          { code: '23505', message: `“${b.name}” is still in All accounts, so there is nothing to restore.` },
          409,
        );
      this.companies.push({ id: b.id, name: b.name, max_sites: b.max_sites });
      for (const x of b.sites)
        this.sites.push({
          id: x.id,
          company_id: b.id,
          name: x.name,
          slug: x.slug,
          code: x.join_code ?? 'NEWCDE',
          address: x.address,
        });
      const known = [...this.users.values()];
      let members = 0,
        invited = 0;
      for (const p of b.people) {
        const who = known.find((k) => k.email === p.email);
        if (who) {
          this.members.push({
            user_id: who.id,
            email: p.email,
            company_id: b.id,
            role: p.role,
            facility_ids: p.facility_ids,
          });
          members++;
        } else invited++;
      }
      for (const m of b.maps) {
        this.maps.push({
          id: m.id,
          company_id: b.id,
          facility_id: m.facility_id,
          name: m.name,
          draft: m.draft,
          revision: m.revision,
          slot: m.slot,
        });
        if (m.published) this.published.set(m.id, { isPublic: m.is_public });
      }
      return json({
        company: b.id,
        name: b.name,
        sites: b.sites.length,
        members,
        invited,
        maps: b.maps.length,
        published: b.maps.filter((m) => m.published).length,
        moved_to_trash: 0,
        slug_changes: [],
      });
    }
    if (rpc === 'admin_restore_missing') {
      if (!u.admin) return refuse('Only Bergeron Maps admins can restore from a backup.');
      const b = (
        req.postDataJSON() as {
          p_backup: {
            id: string;
            name: string;
            sites: { id: string; name: string; slug: string; address: string | null; join_code: string | null }[];
            maps: {
              id: string;
              facility_id: string;
              name: string;
              draft: Record<string, unknown>;
              revision: number;
              slot: number;
              is_public: boolean;
              published: unknown;
            }[];
          };
        }
      ).p_backup;
      this.restoredPayloads.push(b as unknown as Record<string, unknown>);
      const c = this.companies.find((x) => x.id === b.id);
      if (!c)
        return json(
          { code: '22023', message: 'That company isn’t in All accounts. Restore the whole company instead.' },
          400,
        );
      const sites = b.sites.filter((x) => !this.sites.some((s) => s.id === x.id));
      for (const x of sites)
        this.sites.push({
          id: x.id,
          company_id: b.id,
          name: x.name,
          slug: x.slug,
          code: x.join_code ?? 'NEWCDE',
          address: x.address,
        });
      const maps = b.maps.filter((m) => !this.maps.some((x) => x.id === m.id));
      for (const m of maps) {
        this.maps.push({
          id: m.id,
          company_id: b.id,
          facility_id: m.facility_id,
          name: m.name,
          draft: m.draft,
          revision: m.revision,
          slot: m.slot,
        });
        if (m.published) this.published.set(m.id, { isPublic: m.is_public });
      }
      return json({
        company: b.id,
        name: c.name,
        sites: sites.length,
        maps: maps.length,
        map_ids: maps.map((m) => m.id),
        access: 0,
        published: maps.filter((m) => m.published).length,
        moved_to_trash: 0,
        slug_changes: [],
      });
    }
    if (rpc === 'admin_restore_versions') {
      if (!u.admin) return refuse('Only Bergeron Maps admins can restore a company.');
      const a = req.postDataJSON() as { p_map: string; p_versions: { id: string }[] };
      let n = 0;
      for (const v of a.p_versions as never[])
        if (!this.versions.some((x) => x.id === (v as { id: string }).id)) {
          this.versions.push({ ...(v as object), map_id: a.p_map } as never);
          n++;
        }
      return json(n);
    }
    if (rpc === 'admin_delete_site') {
      if (!u.admin) return refuse('Only Bergeron Maps admins can delete sites here.');
      if (this.maps.some((m) => m.facility_id === args.p_facility))
        return json({ code: '23503', message: 'This site still has maps.' }, 409);
      this.sites = this.sites.filter((x) => x.id !== args.p_facility);
      return json(null);
    }
    if (rpc === 'open_support_ticket') {
      const m = this.members.find((x) => x.user_id === u.id && x.company_id === args.p_company);
      if (!u.admin && !(m && (m.role === 'owner' || m.role === 'manager')))
        return refuse('Only managers can open a support ticket');
      const at = this.now();
      const t = {
        id: `00000000-0000-4000-8000-${String(this.tickets.length + 1).padStart(12, '0')}`,
        number: String(482193 + this.tickets.length),
        company_id: args.p_company,
        site_id: args.p_site || null,
        created_by: u.id,
        email: u.email,
        topic: args.p_topic,
        urgency: args.p_urgency,
        subject: args.p_subject,
        status: 'open' as const,
        created_at: at,
        last_message_at: at,
        customer_seen_at: at,
        support_seen_at: null,
      };
      this.tickets.push(t);
      this.ticketMessages.push({
        id: `m${this.ticketMessages.length}`,
        ticket_id: t.id,
        from_support: false,
        author: u.id,
        body: args.p_body,
        created_at: at,
      });
      if (!this.attach(t, this.ticketMessages.at(-1)!.id, u.id, args.p_files)) {
        this.tickets.pop();
        this.ticketMessages.pop();
        return refuse("That file isn't one you just added");
      }
      return json([{ id: t.id, number: t.number }]);
    }
    if (rpc === 'reply_support_ticket') {
      const t = this.tickets.find((x) => x.id === args.p_ticket);
      if (!t || !(t.created_by === u.id || u.admin)) return refuse('Ticket not found');
      const fromSupport = !!u.admin && t.created_by !== u.id;
      const at = this.now();
      this.ticketMessages.push({
        id: `m${this.ticketMessages.length}`,
        ticket_id: t.id,
        from_support: fromSupport,
        author: u.id,
        body: args.p_body,
        created_at: at,
      });
      if (!this.attach(t, this.ticketMessages.at(-1)!.id, u.id, args.p_files)) {
        this.ticketMessages.pop();
        return refuse("That file isn't one you just added");
      }
      t.status = fromSupport ? 'answered' : 'open';
      t.last_message_at = at;
      if (fromSupport) t.support_seen_at = at;
      else t.customer_seen_at = at;
      return json(fromSupport);
    }
    if (rpc === 'ticket_file_space') {
      const space = this.ticketFileSpace(String(args.p_company));
      const today = [...this.ticketFiles.values()].filter((f) => f.owner === u.id).length;
      return json([{ ...space, added_today: today }]);
    }
    if (rpc === 'mark_support_ticket_seen') {
      const t = this.tickets.find((x) => x.id === args.p_ticket);
      if (t?.created_by === u.id) t.customer_seen_at = this.now();
      else if (t && u.admin) t.support_seen_at = this.now();
      return json(null);
    }
    if (rpc === 'close_support_ticket') {
      const t = this.tickets.find((x) => x.id === args.p_ticket);
      if (!t || !(t.created_by === u.id || u.admin)) return refuse('Ticket not found');
      t.status = 'closed';
      return json(null);
    }
    if (rpc === 'support_unread') {
      const replies = this.ticketMessages.filter((m) => {
        const t = this.tickets.find((x) => x.id === m.ticket_id)!;
        return t.created_by === u.id && m.from_support && m.created_at > t.customer_seen_at;
      }).length;
      const waiting = u.admin
        ? this.tickets.filter(
            (t) =>
              t.status === 'open' &&
              t.created_by !== u.id &&
              (!t.support_seen_at || t.last_message_at > t.support_seen_at),
          ).length
        : 0;
      return json([{ replies, waiting }]);
    }
    if (rpc === 'picture_space') {
      const company = String(args.p_company);
      const may = !!u.admin || this.memberOf(u).some((m) => m.company_id === company && m.role !== 'employee');
      if (!may) return refuse('Only the company’s owners and managers can see its picture space.');
      return json([this.pictureSpace(company)]);
    }
    if (rpc === 'unused_map_pictures') return json([]);
    if (rpc === 'admin_picture_space') {
      if (!u.admin) return refuse('Only Bergeron Maps admins can see every company’s picture space.');
      return json(this.companies.map((c) => ({ company_id: c.id, ...this.pictureSpace(c.id) })));
    }
    if (rpc === 'set_picture_space') {
      if (!u.admin) return refuse('Only Bergeron Maps admins can change picture space.');
      const c = this.companies.find((x) => x.id === args.p_company);
      if (c) c.picture_space_mb = Number(args.p_mb);
      return json(null);
    }
    if (rpc === 'set_site_limit') {
      if (!u.admin) return refuse('Only Bergeron Maps admins can change a contract.');
      const c = this.companies.find((x) => x.id === args.p_company);
      if (c) c.max_sites = args.p_max_sites as unknown as number | null;
      return json(null);
    }
    return json({ code: 'PGRST202', message: `mock: ${req.method()} ${path} not handled` }, 404);
  }
}
