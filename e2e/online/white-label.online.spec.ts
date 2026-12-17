import { expect, test } from '@playwright/test';
import { createMap } from '../../src/model/factory';
import { COMPANY, MockSupabase, OTHER_COMPANY, SITE_A, SITE_B, USERS } from './mock-supabase';

/** White-label roles and site workflow, with a stand-in Supabase server. */

test('an employee joins with a code typed with a dash and sees My Locations', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.newcomer);
  await page.goto('/');
  await expect(page.getByTestId('no-locations')).toBeVisible();
  await page.getByTestId('join-code').fill('K7M-2QX');
  await expect(page.getByTestId('join-code')).toHaveValue('K7M2QX');
  await page.getByRole('button', { name: 'Join site' }).click();
  await expect(page.getByTestId(`location-${SITE_A.name}`)).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Site added');
});

test('Request Manager Status: the employee asks, the account lead approves in one tap', async ({ browser }) => {
  const employee = await browser.newPage();
  const sb = new MockSupabase(employee);
  await sb.install(USERS.employee);
  await employee.goto('/');
  await employee.getByTestId(`request-manager-${SITE_A.name}`).click();
  await employee.getByTestId('send-request').click();
  await expect(employee.getByTestId(`request-pending-${SITE_A.name}`)).toBeVisible();
  expect(sb.requests).toHaveLength(1);

  // The account lead sees it on Sites & people, with a count on the tab.
  const lead = await browser.newPage();
  const sb2 = new MockSupabase(lead);
  sb2.requests = sb.requests;
  await sb2.install(USERS.owner);
  await lead.goto('/');
  await expect(lead.getByTestId('nav-team')).toContainText('1');
  await lead.getByTestId('nav-team').click();
  await expect(lead.getByTestId('manager-requests')).toContainText(USERS.employee.email);
  await lead.getByTestId(`approve-${USERS.employee.email}`).click();
  await expect(lead.getByRole('status')).toContainText(
    `${USERS.employee.email} is now the site manager of ${SITE_A.name}`,
  );
  expect(sb2.members.find((m) => m.user_id === USERS.employee.id)).toMatchObject({
    role: 'manager',
    facility_ids: [SITE_A.id],
  });
  await expect(lead.getByTestId('manager-requests')).toHaveCount(0);
});

test('the account lead moves a site manager to another site', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.owner);
  await page.goto('/#/team');
  await page.getByTestId(`more-${USERS.siteManager.email}`).click();
  await page.getByTestId(`move-${USERS.siteManager.email}`).click();
  await page.getByTestId('move-to').selectOption(SITE_B.id);
  await page.getByTestId('move-confirm').click();
  await expect(page.getByRole('status')).toContainText(`moved from ${SITE_A.name} to ${SITE_B.name}`);
  expect(sb.members.find((m) => m.user_id === USERS.siteManager.id)?.facility_ids).toEqual([SITE_B.id]);
});

test('a public map opens from its link with no sign-in; private maps do not', async ({ page }) => {
  const sb = new MockSupabase(page);
  const pub = createMap('Visitor map');
  const priv = createMap('Staff map');
  sb.maps.push(
    {
      id: 'a0000000-0000-4000-8000-000000000001',
      company_id: COMPANY.id,
      facility_id: SITE_A.id,
      name: 'Visitor map',
      draft: pub as never,
      revision: 1,
      slot: 1,
    },
    {
      id: 'a0000000-0000-4000-8000-000000000002',
      company_id: COMPANY.id,
      facility_id: SITE_A.id,
      name: 'Staff map',
      draft: priv as never,
      revision: 1,
      slot: 2,
    },
  );
  sb.published.set('a0000000-0000-4000-8000-000000000001', { isPublic: true });
  sb.published.set('a0000000-0000-4000-8000-000000000002', { isPublic: false });
  await sb.install();
  await page.goto(`/#/view/${SITE_A.slug}/a0000000-0000-4000-8000-000000000001`);
  await expect(page.getByTestId('viewer-facility')).toHaveText('Visitor map');
  await expect(page.getByRole('button', { name: 'All maps' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
  // The private map's id opens nothing, and neither does the public map under another site's name.
  await page.goto(`/#/view/${SITE_A.slug}/a0000000-0000-4000-8000-000000000002`);
  await expect(page.getByTestId('public-none')).toBeVisible();
  await page.goto(`/#/view/${SITE_B.slug}/a0000000-0000-4000-8000-000000000001`);
  await expect(page.getByTestId('public-none')).toBeVisible();
});

test('a manager makes a published map public, gets its link, and makes it private again', async ({ page }) => {
  const sb = new MockSupabase(page);
  sb.maps.push({
    id: 'a0000000-0000-4000-8000-000000000003',
    company_id: COMPANY.id,
    facility_id: SITE_A.id,
    name: 'Garage',
    draft: createMap('Garage') as never,
    revision: 1,
    slot: 1,
  });
  sb.published.set('a0000000-0000-4000-8000-000000000003', { isPublic: false });
  await sb.install(USERS.siteManager);
  await page.goto('/');
  await expect(page.getByTestId('access-Garage')).toHaveText('Private: signed-in staff only');
  await page.getByTestId('public-Garage').click();
  // Making a map public needs the manager to say they understand who will see it.
  await expect(page.getByTestId('make-public')).toBeDisabled();
  await page.getByTestId('public-understood').check();
  await page.getByTestId('make-public').click();
  await expect(page.getByTestId('public-link')).toHaveValue(
    new RegExp(`#/view/${SITE_A.slug}/a0000000-0000-4000-8000-000000000003$`),
  );
  expect(sb.published.get('a0000000-0000-4000-8000-000000000003')?.isPublic).toBe(true);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('access-Garage')).toHaveText('Public: anyone with the link');

  await page.getByTestId('public-Garage').click();
  await page.getByTestId('make-private').click();
  await expect(page.getByTestId('now-private')).toContainText('Only signed-in staff');
  expect(sb.published.get('a0000000-0000-4000-8000-000000000003')?.isPublic).toBe(false);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('access-Garage')).toHaveText('Private: signed-in staff only');
});

test('an admin sets up a company from a contract and deletes one by typing its name', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.admin);
  await page.goto('/#/admin');
  await page.getByTestId('admin-tool-setup').click();
  await page.getByTestId('setup-name').fill('New Company');
  await page.getByTestId('setup-lead').fill('Lead@Company.example');
  await page.getByTestId('setup-limit').fill('3');
  await page.getByTestId('setup-site').fill('Site Name 2');
  await page.getByRole('button', { name: 'Create company' }).click();
  await expect(page.getByRole('status')).toContainText('lead@company.example is its account lead');
  await expect(page.getByTestId('admin-company-New Company')).toContainText('1 of 3 contracted sites');

  await page.getByTestId('delete-company-New Company').click();
  const confirm = page.getByTestId('delete-company-confirm');
  await expect(confirm).toBeDisabled();
  await page.getByTestId('delete-company-name').fill('new company');
  await expect(confirm).toBeDisabled();
  await page.getByTestId('delete-company-name').fill('New Company');
  await confirm.click();
  await expect(page.getByTestId('admin-company-New Company')).toHaveCount(0);
  expect(sb.companies.some((c) => c.name === 'New Company')).toBe(false);
});

test('a company that pays through Stripe can only be deleted once its billing is cancelled there', async ({ page }) => {
  const sb = new MockSupabase(page);
  sb.companies.find((c) => c.id === COMPANY.id)!.stripe_customer_id = 'cus_paid1';
  await sb.install(USERS.admin);
  await page.goto(`/#/admin?company=${COMPANY.id}`);
  await page.getByTestId(`delete-company-${COMPANY.name}`).click();
  await expect(page.getByTestId('delete-company-stripe-link')).toHaveAttribute(
    'href',
    'https://dashboard.stripe.com/customers/cus_paid1',
  );
  const name = page.getByTestId('delete-company-name');
  await expect(name).toBeDisabled();
  await page.getByTestId('delete-company-stripe-done').check();
  await name.fill(COMPANY.name);
  await page.getByTestId('delete-company-confirm').click();
  await expect(page.getByTestId(`admin-company-${COMPANY.name}`)).toHaveCount(0);
});

test('a site that still has maps cannot be deleted; the admin is told how to clear it', async ({ page }) => {
  const sb = new MockSupabase(page);
  sb.maps.push({
    id: 'a0000000-0000-4000-8000-000000000004',
    company_id: COMPANY.id,
    facility_id: SITE_A.id,
    name: 'Garage',
    draft: createMap('Garage') as never,
    revision: 1,
    slot: 1,
  });
  await sb.install(USERS.admin);
  await page.goto(`/#/admin?company=${COMPANY.id}`);
  await page.getByTestId(`more-site-${SITE_A.name}`).click();
  await page.getByTestId(`delete-site-${SITE_A.name}`).click();
  await expect(page.getByRole('dialog')).toContainText('can’t be deleted while it holds maps');
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByTestId(`more-site-${SITE_B.name}`).click();
  await page.getByTestId(`delete-site-${SITE_B.name}`).click();
  await page.getByRole('button', { name: 'Delete site' }).click();
  await expect(page.getByTestId(`admin-site-${SITE_B.name}`)).toHaveCount(0);
});

test('an admin removes a person; they are signed out', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.admin);
  await page.goto(`/#/admin?company=${COMPANY.id}`);
  await page.getByTestId(`more-${COMPANY.name}-${USERS.employee.email}`).click();
  await page.getByTestId(`remove-${COMPANY.name}-${USERS.employee.email}`).click();
  await page.getByRole('button', { name: 'Remove access' }).click();
  await expect(page.getByRole('status')).toContainText(`${USERS.employee.email} removed`);
  expect(sb.signedOut).toEqual([USERS.employee.id]);
});

test('My Locations is for employees: a site manager has no menu item for it, but its link still works', async ({
  page,
}) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.siteManager);
  await page.goto('/');
  await page.getByTestId('account-menu').click();
  await expect(page.getByTestId('sign-out')).toBeVisible();
  await expect(page.getByTestId('menu-locations')).toHaveCount(0);
  await page.goto('/#/locations');
  await expect(page.getByRole('heading', { name: 'My Locations' })).toBeVisible();
  await expect(page.getByTestId(`location-${SITE_A.name}`)).toBeVisible();
  await expect(page.getByTestId('join-code')).toBeVisible();
});

test('the header button names the company, and My Locations labels which name is the company and which is a site', async ({
  page,
}) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.owner);
  await page.goto('/#/locations');
  // Just the name: no "Company" label above it.
  await expect(page.getByTestId('account-menu')).toHaveText(COMPANY.name);
  await expect(page.getByTestId(`company-${COMPANY.name}`)).toContainText('Company');
  await expect(page.getByTestId(`location-${SITE_A.name}`)).toContainText(`Site${SITE_A.name}`);
  await page.getByTestId('account-menu').click();
  // One company: nothing to switch, and managers have their sites on Maps.
  await expect(page.getByTestId('menu-companies')).toHaveCount(0);
  await expect(page.getByTestId('menu-locations')).toHaveCount(0);
});

test('an employee with one site and one published map opens straight onto it, and Back shows My Locations', async ({
  page,
}) => {
  const sb = new MockSupabase(page);
  const id = 'a0000000-0000-4000-8000-000000000007';
  sb.maps.push({
    id,
    company_id: COMPANY.id,
    facility_id: SITE_A.id,
    name: 'Main garage',
    draft: createMap('Main garage') as never,
    revision: 1,
    slot: 1,
  });
  sb.published.set(id, { isPublic: false });
  await sb.install(USERS.employee);
  await page.goto('/');
  await expect(page).toHaveURL(new RegExp(`#/view/${id}$`));
  await page.goto('/#/');
  await expect(page.getByRole('heading', { name: 'My Locations' })).toBeVisible();
  await page.getByTestId('account-menu').click();
  await expect(page.getByTestId('menu-locations')).toBeVisible();
});

test('with more than one company, the menu lists them A to Z with a check on the current one', async ({ page }) => {
  const sb = new MockSupabase(page);
  sb.members.push({
    user_id: USERS.owner.id,
    email: USERS.owner.email,
    company_id: OTHER_COMPANY.id,
    role: 'owner',
    facility_ids: null,
  });
  await sb.install(USERS.owner);
  await page.goto('/');
  await page.getByTestId('account-menu').click();
  const rows = page.getByTestId('menu-companies').getByRole('menuitem');
  await expect(rows).toHaveText([COMPANY.name, OTHER_COMPANY.name]);
  await expect(rows.first()).toHaveAttribute('aria-current', 'true');
  await rows.nth(1).click();
  await expect(page.getByTestId('account-menu')).toHaveText(OTHER_COMPANY.name);
});

test('with many companies, the menu shows the most used three and searches the rest', async ({ page }) => {
  const sb = new MockSupabase(page);
  const names = ['Airport Garage', 'Beach Deck', 'City Lots', 'Harbor Parking', 'Mall Garage', 'Uptown'];
  names.forEach((name, i) => {
    const id = `c0000000-0000-4000-8000-00000000010${i}`;
    sb.companies.push({ id, name } as typeof COMPANY);
    sb.members.push({
      user_id: USERS.owner.id,
      email: USERS.owner.email,
      company_id: id,
      role: 'owner',
      facility_ids: null,
    });
  });
  await sb.install(USERS.owner);
  await page.goto('/');
  await page.getByTestId('account-menu').click();
  const rows = page.getByTestId('menu-companies').getByRole('menuitem');
  await expect(rows).toHaveCount(3);
  await page.getByTestId('menu-company-search').fill('garage');
  await expect(rows).toHaveText(['Airport Garage', 'Mall Garage']);
  await rows.nth(1).click();
  await expect(page.getByTestId('account-menu')).toHaveText('Mall Garage');
  // Opened once, it now leads the most-used list.
  await page.getByTestId('account-menu').click();
  await expect(rows.first()).toHaveText('Mall Garage');
});
