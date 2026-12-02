import { expect, test } from '@playwright/test';
import { createMap } from '../../src/model/factory';
import { COMPANY, MockSupabase, SITE_A, USERS } from './mock-supabase';

/** The account menu and the More menus close on a press anywhere else, and the site menu opens its maps. */

test('the account menu closes on a press outside it and on Escape', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.owner);
  await page.goto('/');
  const button = page.getByTestId('account-menu');
  await button.click();
  await expect(page.getByTestId('sign-out')).toBeVisible();
  await page.locator('main').click({ position: { x: 20, y: 300 } });
  await expect(page.getByTestId('sign-out')).toHaveCount(0);

  await button.click();
  await expect(page.getByTestId('sign-out')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('sign-out')).toHaveCount(0);
});

test('a site’s More menu on All accounts opens its map, and closes on a press elsewhere', async ({ page }) => {
  const sb = new MockSupabase(page);
  const id = 'a0000000-0000-4000-8000-000000000009';
  sb.maps.push({
    id,
    company_id: COMPANY.id,
    facility_id: SITE_A.id,
    name: 'Garage',
    draft: { ...createMap('Garage'), id } as unknown as Record<string, unknown>,
    revision: 1,
    slot: 1,
  });
  await sb.install(USERS.admin);
  await page.goto(`/#/admin?company=${COMPANY.id}`);
  const more = page.getByTestId(`more-site-${SITE_A.name}`);
  await more.click();
  await expect(page.getByTestId(`rename-site-${SITE_A.name}`)).toBeVisible();
  await page.getByRole('heading', { name: 'People' }).click();
  await expect(page.getByTestId(`rename-site-${SITE_A.name}`)).toHaveCount(0);

  await more.click();
  await page.getByTestId(`open-map-${SITE_A.name}-${id}`).click();
  await expect(page).toHaveURL(new RegExp(`/edit/${id}`));
});
