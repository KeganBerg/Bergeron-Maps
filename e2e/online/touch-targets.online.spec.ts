import { expect, test } from '@playwright/test';
import { createQuickLot } from '../../src/model/quickLot';
import { COMPANY, MockSupabase, SITE_A, USERS } from './mock-supabase';

/** On a touch phone every button on the app pages is at least 44px tall, and a filter row that
 *  swipes sideways fades at the edge where more is out of view. */

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const ID = 'a0000000-0000-4000-8000-0000000000aa';

test('map card buttons and the top bar are a fingertip tall on a phone', async ({ page }) => {
  const sb = new MockSupabase(page);
  const doc = { ...createQuickLot('Garage', { floors: 2, rows: 2, spacesPerRow: 6, accessible: 0 }), id: ID };
  sb.maps.push({
    id: ID,
    company_id: COMPANY.id,
    facility_id: SITE_A.id,
    name: 'Garage',
    draft: doc as never,
    revision: 1,
    slot: 1,
  });
  sb.published.set(ID, { isPublic: false });
  await sb.install(USERS.owner);
  await page.goto('/#/');
  const buttons = page.locator('.card-actions .btn');
  await expect(buttons.first()).toBeVisible();
  for (const box of await buttons.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height)))
    expect(box).toBeGreaterThanOrEqual(44);
  for (const el of ['.nav-menu-btn', '.home-header .lang-picker']) {
    const box = await page.locator(el).boundingBox();
    expect(box?.height, el).toBeGreaterThanOrEqual(44);
  }
});

test('the Support tickets filters fade at the edge while more are out of view', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.admin);
  await page.goto('/#/support');
  const row = page.locator('.admin-filters');
  await expect(row.getByRole('button').first()).toBeVisible();
  for (const h of await row.getByRole('button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height)))
    expect(h).toBeGreaterThanOrEqual(44);
  await expect(row).toHaveAttribute('data-more', 'end');
  await row.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
  await expect(row).toHaveAttribute('data-more', 'start');
});
