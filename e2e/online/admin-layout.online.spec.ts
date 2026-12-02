import { expect, test } from '@playwright/test';
import { COMPANY, MockSupabase, OTHER_COMPANY, SITE_A, SITE_C, USERS } from './mock-supabase';

/** All accounts is a list and detail page: companies on the left, the chosen one on the right; phones show one at a time. */

test('a wide screen shows the companies list beside the chosen company; search opens the company a hit is in', async ({
  page,
}) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.admin);
  await page.goto('/#/admin');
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
  const picks = page.locator('.admin-companies[aria-label="Companies"] li strong');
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
