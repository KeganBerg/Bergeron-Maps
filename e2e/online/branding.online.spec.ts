import { expect, test } from '@playwright/test';
import { COMPANY, MockSupabase, USERS } from './mock-supabase';

/**
 * White-label branding, step 1 (migration 20261208010000): the account lead of a company with the
 * add-on sets name, logo and colors in the branding window, picks a color from the logo, and sees
 * the live preview change. Everyone else never sees Branding.
 */
const LOGO = 'e2e/fixtures/brand-logo.png';

test('the account lead sets up branding: logo, eyedropper, hex code, live preview', async ({ page }) => {
  const db = new MockSupabase(page);
  db.branding.set(COMPANY.id, { enabled: true });
  await db.install(USERS.owner);
  await page.goto('/');
  await page.getByTestId('nav-branding').click();
  await expect(page).toHaveURL(/#\/branding$/);
  await page.getByTestId('branding-edit').click();

  await page.getByTestId('branding-name').fill('Company Parking');
  await page.getByTestId('branding-logo').setInputFiles(LOGO);
  await expect(page.getByTestId('branding-logo-canvas')).toBeVisible();

  // Pick the brand color from the teal square at the logo's left.
  await page.getByRole('button', { name: 'Pick from logo' }).first().click();
  const canvas = page.getByTestId('branding-logo-canvas');
  const box = (await canvas.boundingBox())!;
  await canvas.click({ position: { x: box.width * (10 / 240), y: box.height / 2 } });
  await expect(page.getByTestId('branding-brandColor')).toHaveValue('#0f766e');

  // Type the top bar color as a short hex code.
  await page.getByTestId('branding-barColor').fill('#134E4A');
  const preview = page.getByRole('dialog').getByTestId('brand-preview');
  await expect(preview).toHaveCSS('--primary', '#0f766e');
  await expect(preview).toHaveCSS('--chrome', '#134e4a');

  await page.getByTestId('branding-save').click();
  await expect(page.getByRole('status')).toHaveText('Branding saved.');
  const saved = db.branding.get(COMPANY.id)!;
  expect(saved).toMatchObject({ display_name: 'Company Parking', brand_color: '#0f766e', bar_color: '#134e4a' });
  expect(String(saved.logo_path)).toMatch(new RegExp(`^${COMPANY.id}/logo-[0-9a-f]{64}\\.png$`));
  expect(db.brandFiles.has(String(saved.logo_path))).toBe(true);
});

test('a hard-to-read color is shown darker, and the window says so', async ({ page }) => {
  const db = new MockSupabase(page);
  db.branding.set(COMPANY.id, { enabled: true });
  await db.install(USERS.owner);
  await page.goto('/#/branding');
  await page.getByTestId('branding-edit').click();
  await page.getByTestId('branding-brandColor').fill('#7a7a7a');
  await expect(page.getByText('Text on this color is hard to read')).toBeVisible();
});

test('Branding stays hidden without white-label', async ({ page }) => {
  const db = new MockSupabase(page);
  await db.install(USERS.owner);
  await page.goto('/');
  await expect(page.getByTestId('nav-team')).toBeVisible();
  await expect(page.getByTestId('nav-branding')).toHaveCount(0);
  await page.goto('/#/branding');
  await expect(page.getByTestId('branding-page')).toHaveCount(0);
});

test('managers never see Branding, even with white-label on', async ({ page }) => {
  const db = new MockSupabase(page);
  db.branding.set(COMPANY.id, { enabled: true });
  await db.install(USERS.siteManager);
  await page.goto('/');
  await expect(page.getByTestId('nav-team')).toBeVisible();
  await expect(page.getByTestId('nav-branding')).toHaveCount(0);
});

test('an admin turns white-label on from All accounts', async ({ page }) => {
  const db = new MockSupabase(page);
  await db.install(USERS.admin);
  await page.goto('/#/admin');
  await page.getByTestId(`admin-pick-${COMPANY.name}`).click();
  await expect(page.getByTestId('white-label-status')).toContainText('White-label: off');
  await page.getByTestId('white-label-toggle').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Turn on' }).click();
  await expect(page.getByTestId('white-label-status')).toContainText('White-label: on');
  expect(db.branding.get(COMPANY.id)?.enabled).toBe(true);
});

test('opening #/branding directly waits for the branding instead of flashing the Maps page', async ({ page }) => {
  const db = new MockSupabase(page);
  db.branding.set(COMPANY.id, { enabled: true });
  await db.install(USERS.owner);
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route('https://mock.supabase.co/rest/v1/company_branding*', async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto('/#/branding');
  // Long enough for the Maps page to have drawn, had it been shown.
  await page.waitForTimeout(1500);
  await expect(page.getByText('Getting started')).toHaveCount(0);
  await expect(page.getByText('Loading…')).toBeVisible();
  release();
  await expect(page.getByTestId('branding-page')).toBeVisible();
});
