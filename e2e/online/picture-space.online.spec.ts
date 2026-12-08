import { expect, test } from '@playwright/test';
import { createMap } from '../../src/model/factory';
import { COMPANY, MockSupabase, SITE_A, USERS } from './mock-supabase';

/**
 * Picture space per company (2026-12-08): account leads see a quiet line on Sites & people, admins
 * see and change it on All accounts, and a full company gets a plain message instead of a picture.
 */

const MB = 1024 * 1024;
const PNG = {
  name: 'site-plan.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEJMDIwMDAwAAA8ZwX7wqCyGQAAAABJRU5ErkJggg==',
    'base64',
  ),
};

test('the account lead sees how much picture space is used', async ({ page }) => {
  const sb = new MockSupabase(page);
  sb.pictureBytes.set(COMPANY.id, 34 * MB);
  await sb.install(USERS.owner);
  await page.goto('/#/team');
  await expect(page.getByTestId('picture-space')).toHaveText('Map pictures use 34 MB of 100 MB.');
});

test('admins see each company’s picture space, are warned when it is nearly full, and can give more', async ({
  page,
}) => {
  const sb = new MockSupabase(page);
  sb.pictureBytes.set(COMPANY.id, 95 * MB);
  await sb.install(USERS.admin);
  await page.goto(`/#/admin?company=${COMPANY.id}`);
  const pane = page.getByTestId(`admin-company-${COMPANY.name}`);
  await expect(pane.getByTestId('picture-space')).toContainText('Map pictures use 95 MB of 100 MB.');
  await expect(pane.getByTestId('admin-todos')).toContainText('Picture space is almost full');
  await pane.getByTestId(`edit-picture-space-${COMPANY.name}`).click();
  await pane.getByTestId('picture-space-input').fill('250');
  await pane.getByRole('button', { name: 'Save' }).click();
  await expect(pane.getByTestId('picture-space')).toContainText('Map pictures use 95 MB of 250 MB.');
  await expect(pane).not.toContainText('Picture space is almost full');
});

test('when the picture space is full, adding a picture says so and the map is unchanged', async ({ page }) => {
  const sb = new MockSupabase(page);
  const doc = createMap('Level 1 garage');
  sb.maps.push({
    id: doc.id,
    company_id: COMPANY.id,
    facility_id: SITE_A.id,
    name: doc.name,
    draft: doc as unknown as Record<string, unknown>,
    revision: 1,
    slot: 1,
  });
  sb.pictureBytes.set(COMPANY.id, 100 * MB);
  await sb.install(USERS.siteManager);
  await page.goto(`/#/edit/${doc.id}`);
  await expect(page.getByTestId('save-status')).toHaveText(/Saved/);
  await page.getByTestId('library-bg-file').setInputFiles(PNG);
  await expect(page.getByTestId('notice').first()).toContainText(
    'Your company has used all 100 MB of its space for map pictures',
  );
  expect(sb.files.size).toBe(0);
  expect((sb.maps[0].draft as { floors: { background?: unknown }[] }).floors[0].background).toBeUndefined();
});
