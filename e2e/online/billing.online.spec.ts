import { expect, test, type Page } from '@playwright/test';
import { MockSupabase, USERS } from './mock-supabase';

/**
 * The account lead's Billing page (worker/billing.js answers /api/billing from Stripe). Here the
 * Worker is stood in for, so the page can be checked without Stripe.
 */
const JAN_3 = Date.UTC(2027, 0, 3, 17) / 1000;
const PLAN = {
  status: 'trialing',
  locations: 3,
  eachMonthly: 50000,
  monthly: 150000,
  currency: 'usd',
  trialEnds: JAN_3,
  next: JAN_3,
  ends: null,
};

async function worker(page: Page, answer: unknown) {
  const asked: string[] = [];
  await page.route('**/api/billing', async (route) => {
    asked.push(JSON.parse(route.request().postData() || '{}').company);
    await route.fulfill({ json: answer });
  });
  await page.route('**/api/billing-portal', (route) =>
    route.fulfill({ json: { success: true, url: 'https://billing.stripe.com/p/session/test_1' } }),
  );
  await page.route('https://billing.stripe.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Stripe billing</h1>' }),
  );
  return asked;
}

test('the account lead sees the plan and opens Stripe to change the card', async ({ page }) => {
  await worker(page, { success: true, on: true, billing: PLAN });
  await new MockSupabase(page).install(USERS.owner);
  await page.goto('/');
  await page.getByTestId('nav-billing').click();
  await expect(page).toHaveURL(/#\/billing$/);
  await expect(page.getByTestId('billing-status')).toHaveText(
    'Your first month is free. Monthly payments start on January 3, 2027.',
  );
  await expect(page.getByTestId('billing-plan')).toHaveText('3 locations, $500 a month each');
  await expect(page.getByTestId('billing-monthly-total')).toHaveText('$1,500');
  await page.getByTestId('billing-portal').click();
  await expect(page.getByRole('heading', { name: 'Stripe billing' })).toBeVisible();
});

test('Billing stays out of the side bar until live payments are on', async ({ page }) => {
  const asked = await worker(page, { success: true, on: false });
  await new MockSupabase(page).install(USERS.owner);
  await page.goto('/');
  await expect(page.getByTestId('nav-team')).toBeVisible();
  await expect.poll(() => asked.length).toBe(1);
  await expect(page.getByTestId('nav-billing')).toHaveCount(0);
  // An old link to the page just opens the maps.
  await page.goto('/#/billing');
  await expect(page.getByTestId('billing-page')).toHaveCount(0);
});

test('managers never see Billing, and the app never asks for it', async ({ page }) => {
  const asked = await worker(page, { success: true, on: true, billing: PLAN });
  await new MockSupabase(page).install(USERS.siteManager);
  await page.goto('/');
  await expect(page.getByTestId('nav-team')).toBeVisible();
  await expect(page.getByTestId('nav-billing')).toHaveCount(0);
  expect(asked).toEqual([]);
});
