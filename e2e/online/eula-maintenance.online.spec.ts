import { expect, test } from '@playwright/test';
import { EULA_VERSION } from '../../src/model/eula';
import { COMPANY, MockSupabase, USERS } from './mock-supabase';

/**
 * The End User License Agreement's one-time "I agree" screen, and scheduled maintenance: the notice
 * under the top bar and scheduling a window from All accounts (docs/REQUIREMENTS.md K-11, K-12).
 */

test('a person who hasn’t agreed sees the agreement screen once, and the record keeps what the EULA asks', async ({
  page,
}) => {
  const sb = new MockSupabase(page);
  sb.eulaRequired = true;
  await sb.install(USERS.owner);
  await page.goto('/');
  const gate = page.getByTestId('eula-gate');
  await expect(gate).toBeVisible();
  await expect(gate.getByRole('heading', { name: 'Before you start' })).toBeVisible();

  // The agreement opens in a new tab, readable on its own.
  const [doc] = await Promise.all([page.waitForEvent('popup'), gate.getByTestId('eula-read').click()]);
  await expect(doc.getByTestId('eula-page')).toBeVisible();
  await expect(doc.getByRole('heading', { name: '1. Parties, acceptance, and scope' })).toBeVisible();
  await expect(doc.getByText(/waiting for our attorney/)).toBeVisible();
  await doc.close();

  await gate.getByTestId('eula-agree').click();
  await expect(gate).toBeHidden();
  await expect(page.getByRole('heading', { name: /sites/ })).toBeVisible();
  expect(sb.eula).toEqual([
    {
      user_id: USERS.owner.id,
      version: EULA_VERSION,
      time_zone: expect.any(String),
      company_id: COMPANY.id,
      site_id: null,
    },
  ]);

  // Agreed once: the next visit goes straight in.
  await page.reload();
  await expect(page.getByRole('heading', { name: /sites/ })).toBeVisible();
  await expect(page.getByTestId('eula-gate')).toBeHidden();
});

test('the agreement screen speaks the reader’s language and says the agreement is in English', async ({ page }) => {
  const sb = new MockSupabase(page);
  sb.eulaRequired = true;
  await sb.install(USERS.employee);
  await page.goto('/?lang=es');
  const gate = page.getByTestId('eula-gate');
  await expect(gate.getByRole('heading', { name: 'Antes de empezar' })).toBeVisible();
  await expect(gate.getByText('El acuerdo está en inglés.')).toBeVisible();
  await expect(gate.getByTestId('eula-agree')).toHaveText('Acepto');
});

test('everyone signed in sees upcoming maintenance under the top bar, and can hide it', async ({ page }) => {
  const sb = new MockSupabase(page);
  const day = 24 * 3600_000;
  sb.maintenance.push({
    id: 'm1',
    starts_at: new Date(Date.now() + 3 * day).toISOString(),
    ends_at: new Date(Date.now() + 3 * day + 3 * 3600_000).toISOString(),
  });
  await sb.install(USERS.owner);
  await page.goto('/');
  const notice = page.getByTestId('maintenance-notice');
  await expect(notice).toContainText('Scheduled maintenance:');
  await expect(notice).toContainText('Eastern Time');
  await notice.getByRole('button', { name: 'Hide this notice' }).click();
  await expect(notice).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: /sites/ })).toBeVisible();
  await expect(page.getByTestId('maintenance-notice')).toBeHidden();
});

test('an admin schedules maintenance on the next Sunday and account leads and managers are emailed', async ({
  page,
}) => {
  // A Monday: the next routine Sunday is then far enough off to schedule (48 hours) and near
  // enough for the notice to show (7 days). From Friday morning to Sunday it is neither, so
  // this test failed on those days with the real clock.
  await page.clock.setFixedTime(new Date('2026-12-07T15:00:00Z'));
  const sb = new MockSupabase(page);
  await sb.install(USERS.admin);
  const asked: unknown[] = [];
  await page.route('**/api/maintenance', async (route) => {
    asked.push(route.request().postDataJSON());
    await route.fulfill({ json: { success: true, sent: 3, left: 0 } });
  });
  await page.goto('/#/admin');
  await page.getByTestId('admin-tool-maintenance').click();
  const panel = page.getByTestId('maintenance');
  await expect(panel.getByText('Nothing scheduled.')).toBeVisible();
  // Starts on the routine window: Sunday, 1:00 to 4:00 AM Eastern Time.
  await expect(panel.getByTestId('maintenance-from')).toHaveValue('01:00');
  await expect(panel.getByTestId('maintenance-to')).toHaveValue('04:00');
  await panel.getByTestId('maintenance-schedule').click();
  await expect(page.getByText(/Scheduled for Sunday, .* Emailed 3 people\./)).toBeVisible();
  expect(sb.maintenance).toHaveLength(1);
  expect(asked).toEqual([{ window: sb.maintenance[0].id }]);
  await expect(panel.locator('.maint-list li')).toHaveCount(1);
  // The admin sees the notice too, like everyone signed in.
  await expect(page.getByTestId('maintenance-notice')).toBeVisible();

  await panel.locator('.maint-list li').getByRole('button', { name: 'Cancel' }).click();
  await expect(panel.getByText('Nothing scheduled.')).toBeVisible();
  await expect(page.getByTestId('maintenance-notice')).toBeHidden();
});
