import { expect, test } from '@playwright/test';
import { COMPANY, MockSupabase, OTHER_COMPANY, SITE_A, SITE_B, SITE_C, USERS } from './mock-supabase';

/** All accounts is a companies table with the chosen company or tool in a side panel beside it; phones show one at a time. */

test('a wide screen shows the companies table, with the chosen company in a side panel; search opens the company a hit is in', async ({
  page,
}) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.admin);
  await page.goto('/#/admin');
  await expect(page.getByTestId(`admin-pick-${COMPANY.name}`)).toBeVisible();
  await expect(page.getByTestId('admin-panel')).toHaveCount(0);

  // A click anywhere on the row opens it beside the table, and the row shows it is the open one.
  await page
    .getByRole('row', { name: new RegExp(`^${COMPANY.name} `) })
    .getByRole('cell')
    .first()
    .click();
  await expect(page.getByTestId(`admin-pick-${COMPANY.name}`)).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId(`admin-company-${COMPANY.name}`)).toBeVisible();

  await page.getByTestId(`admin-pick-${OTHER_COMPANY.name}`).click();
  await expect(page).toHaveURL(new RegExp(`#/admin\\?company=${OTHER_COMPANY.id}$`));
  await expect(page.getByTestId(`admin-company-${OTHER_COMPANY.name}`)).toContainText(SITE_C.name);
  await expect(page.getByTestId(`admin-company-${COMPANY.name}`)).toHaveCount(0);

  await page.getByTestId('admin-tool-backups').click();
  await expect(page.getByTestId('backups')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId(`admin-company-${OTHER_COMPANY.name}`)).toBeVisible();

  await page.getByTestId('admin-search').fill('second site');
  await page
    .getByTestId('admin-results')
    .getByRole('button', { name: /Second Site/ })
    .click();
  await expect(page.getByTestId(`admin-company-${COMPANY.name}`)).toBeVisible();
});

test('a phone shows the list first, then one company with a way back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const sb = new MockSupabase(page);
  await sb.install(USERS.admin);
  await page.goto('/#/admin');
  await expect(page.getByTestId(`admin-pick-${OTHER_COMPANY.name}`)).toBeVisible();
  await expect(page.getByTestId(`admin-company-${COMPANY.name}`)).toBeHidden();

  await page.getByTestId(`admin-pick-${OTHER_COMPANY.name}`).click();
  await expect(page.getByTestId(`admin-company-${OTHER_COMPANY.name}`)).toBeVisible();
  await expect(page.getByTestId(`admin-pick-${OTHER_COMPANY.name}`)).toBeHidden();
  await page.getByRole('link', { name: 'All companies' }).click();
  await expect(page.getByTestId(`admin-pick-${COMPANY.name}`)).toBeVisible();
  // Nothing on the page is wider than the phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('the companies list sorts A to Z by default, and the pick is remembered', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.admin);
  await page.goto('/#/admin');
  const picks = page.locator('.admin-table tbody th a');
  await expect(picks).toHaveText([COMPANY.name, OTHER_COMPANY.name]);
  await page.getByTestId('admin-sort').selectOption('za');
  await expect(picks).toHaveText([OTHER_COMPANY.name, COMPANY.name]);
  await page.reload();
  await expect(page.getByTestId('admin-sort')).toHaveValue('za');
  await expect(picks).toHaveText([OTHER_COMPANY.name, COMPANY.name]);

  // The contract limit says what the number is.
  await page.getByTestId(`admin-pick-${COMPANY.name}`).click();
  await page.getByTestId(`edit-limit-${COMPANY.name}`).click();
  await expect(page.getByLabel('Sites in contract')).toBeVisible();
});

test('search finds sites and maps by any of their words, says what it looks at, and Escape clears it', async ({
  page,
}) => {
  const sb = new MockSupabase(page);
  sb.maps.push({
    id: 'a1b2c3d4-0000-4000-8000-000000000099',
    company_id: COMPANY.id,
    facility_id: SITE_A.id,
    name: 'Level 2',
    draft: {},
    revision: 1,
    slot: 1,
  });
  await sb.install(USERS.admin);
  await page.goto('/#/admin');
  const search = page.getByTestId('admin-search');
  const results = page.getByTestId('admin-results');

  // A site, by its own name and its company's.
  await search.fill('other site');
  await expect(results.getByRole('button')).toHaveCount(1);
  await expect(results.getByRole('button')).toContainText(SITE_C.name);

  // A map, by its name plus the site it is on.
  await search.fill('site name level');
  await expect(results.getByRole('button')).toHaveCount(1);
  await expect(results.getByRole('button')).toContainText('Level 2');
  await expect(results.getByRole('button')).toContainText(`${COMPANY.name}, ${SITE_A.name}`);

  // Companies come first, whatever order the accounts load in, and emails are never searched (privacy).
  await search.fill('COMPANY');
  await expect(results.getByRole('button').first()).toContainText(COMPANY.name);
  await search.fill('manager@');
  await expect(results).toContainText('Nothing matches');

  await search.fill('nobody here');
  await expect(results).toContainText('Nothing matches “nobody here”. Search looks at company, site and map names');

  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(page.getByTestId('admin-sort')).toBeVisible();
});

test('each row says what the company needs, the filters narrow the table, and the panel lists the To do items', async ({
  page,
}) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.admin);
  await page.goto('/#/admin');
  await expect(page.getByTestId(`admin-status-${COMPANY.name}`)).toHaveText('Sites need an address');
  await expect(page.getByTestId('admin-filter-attention')).toContainText('2');
  await page.getByTestId('admin-filter-setup').click();
  await expect(page.getByTestId('admin-filter-empty')).toBeVisible();
  await page.getByTestId('admin-filter-all').click();
  await page.getByTestId(`admin-pick-${COMPANY.name}`).click();
  await expect(page.getByTestId('admin-todos')).toContainText('2 sites have no address');
  await expect(page.getByTestId('admin-todos')).toContainText(`${SITE_A.name} and ${SITE_B.name}.`);
  // Close puts the table back on its own.
  await page.getByRole('link', { name: 'Close' }).click();
  await expect(page.getByTestId('admin-panel')).toHaveCount(0);
});

test('Ctrl K jumps to a company, site or map from any page, and can start a new company', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.admin);
  await page.goto('/#/training');
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
  await page.keyboard.press('Control+k');
  const input = page.getByTestId('switcher-input');
  await expect(input).toBeFocused();
  await input.fill('other');
  await expect(page.getByTestId('switcher-list').getByRole('option').first()).toContainText(OTHER_COMPANY.name);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`#/admin\\?company=${OTHER_COMPANY.id}$`));
  await expect(page.getByTestId(`admin-company-${OTHER_COMPANY.name}`)).toBeVisible();

  await page.keyboard.press('Control+k');
  await input.fill('set up');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('setup-company')).toBeVisible();

  // Escape closes it and leaves the page as it was.
  await page.keyboard.press('Control+k');
  await page.keyboard.press('Escape');
  await expect(input).toHaveCount(0);
});

test('a phone folds the sections behind Menu, and the company panel fits the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const sb = new MockSupabase(page);
  await sb.install(USERS.admin);
  await page.goto(`/#/admin?company=${COMPANY.id}`);
  await expect(page.getByTestId(`admin-company-${COMPANY.name}`)).toBeVisible();
  // No tab row cut off at the edge: the sections open from Menu and close once one is picked.
  await expect(page.getByTestId('nav-team')).toBeHidden();
  await page.getByTestId('nav-menu').click();
  await expect(page.getByTestId('nav-menu')).toHaveAttribute('aria-expanded', 'true');
  await page.getByTestId('nav-team').click();
  await expect(page).toHaveURL(/#\/team$/);
  await expect(page.getByTestId('nav-team')).toBeHidden();
  await page.goBack();
  // The top bar stays at the top as the panel scrolls, so nothing runs under the phone's status bar.
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.locator('.home-header').evaluate((e) => e.getBoundingClientRect().top)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // The same sentence is never repeated under each To do item.
  const details = await page.locator('.admin-todos li .muted').allTextContents();
  expect(new Set(details).size).toBe(details.length);
});

test('on the smallest phone the sites count and the company name in the top bar are not cut off', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const sb = new MockSupabase(page);
  sb.companies[0].max_sites = 12;
  sb.companies[1].name = 'Test Company 1';
  await sb.install(USERS.admin);
  await page.goto('/#/admin');
  await expect(page.getByTestId(`admin-pick-${COMPANY.name}`)).toBeVisible();
  // "2 of 12" fits its column, inside the table's edge.
  const cell = page
    .getByRole('row', { name: new RegExp(`^${COMPANY.name} `) })
    .locator('td.num')
    .first();
  await expect(cell).toHaveText('2 of 12');
  const fits = await cell.evaluate((td) => {
    const wrap = td.closest('.admin-table-wrap')!.getBoundingClientRect();
    return td.scrollWidth <= td.clientWidth && td.getBoundingClientRect().right <= wrap.right;
  });
  expect(fits).toBe(true);
  // The header shows the whole company name when there is room for it.
  const name = page.locator('.account-name');
  expect(await name.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
});
