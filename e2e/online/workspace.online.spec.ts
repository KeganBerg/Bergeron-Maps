import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createQuickLot } from '../../src/model/quickLot';
import { COMPANY, MockSupabase, SITE_A, USERS } from './mock-supabase';

/**
 * The customer workspace after buying (docs/REQUIREMENTS.md K-6): set up, straight on to the
 * first map, the editor beside the side bar, and training and help everywhere.
 */

/** Any small real PNG stands in for a phone photo of a paper sketch. */
const SKETCH = readFileSync('site/favicon-32.png');

function newPaidCompany(page: import('@playwright/test').Page) {
  const sb = new MockSupabase(page);
  // What worker/accounts.js opens for an online order: one placeholder site, no address yet.
  sb.sites = [{ ...SITE_A, name: 'First location', slug: 'first-location', address: null }];
  sb.companies[0].max_sites = 1;
  return sb;
}

test('a new buyer sets up the company, then goes straight to building the first map from a sketch photo', async ({
  page,
}) => {
  const sb = newPaidCompany(page);
  await sb.install(USERS.owner);
  await page.goto('/');
  await page.getByTestId('setup-company').fill('Harbor Parking');
  await page.getByTestId('setup-name-0').fill('North Garage');
  await page.getByPlaceholder('Street, city, state').fill('1 Main St, Springfield, MA');
  await page.getByTestId('setup-save').click();

  // New map opens for the site at once, with three ways to start.
  const dialog = page.getByRole('dialog', { name: 'New map at North Garage' });
  await expect(dialog).toBeVisible();
  // The placeholder's link ("first-location") is made again from the real name, so public links and QR signs read well.
  expect(sb.sites[0].slug).toBe('north-garage');
  for (const m of ['quick', 'photo', 'blank']) await expect(page.getByTestId(`mode-${m}`)).toBeVisible();
  await page.getByTestId('mode-photo').click();
  await expect(page.getByTestId('create-map')).toBeDisabled();
  // A photo the editor can't use is refused in plain words, before anything is made.
  await page.getByTestId('photo-file').setInputFiles({ name: 'sketch.heic', mimeType: 'image/heic', buffer: SKETCH });
  await expect(dialog.getByRole('alert')).toContainText('JPG, PNG or WebP');
  await page.getByTestId('photo-file').setInputFiles({ name: 'sketch.png', mimeType: 'image/png', buffer: SKETCH });
  await expect(page.getByTestId('photo-name')).toHaveText('sketch.png');
  await page.getByTestId('map-name-input').fill('Level 1');
  await page.getByTestId('create-map').click();

  // The editor opens with the photo already under the map.
  await expect(page.getByText('Draw one row along your sketch')).toBeVisible();
  await expect(page.getByTestId('workspace-rail')).toBeVisible();
});

test('a Bergeron Maps admin starts on All accounts, and is never sent to Company setup', async ({ page }) => {
  const sb = newPaidCompany(page);
  // A test purchase made with an admin email: the admin is the account lead of the new company.
  sb.members.push({
    user_id: USERS.admin.id,
    email: USERS.admin.email,
    company_id: COMPANY.id,
    role: 'owner',
    facility_ids: null,
  });
  await sb.install(USERS.admin);
  // Signing in opens All accounts, the admin's dashboard.
  await page.goto('/');
  await expect(page).toHaveURL(/#\/admin$/);
  await expect(page.getByTestId('nav-admin')).toHaveAttribute('aria-current', 'page');
  // Their own company opens on its maps, not on Company setup.
  await page.getByTestId('nav-maps').click();
  await expect(page.getByTestId('nav-maps')).toHaveText(/Maps/);
  await expect(page.getByTestId('company-setup')).toHaveCount(0);
});

test('the editor sits inside the workspace: the side bar becomes an icon rail beside it', async ({ page }) => {
  const sb = new MockSupabase(page);
  const doc = createQuickLot('Main garage', { floors: 1, rows: 2, spacesPerRow: 6, accessible: 0 });
  sb.maps.push({
    id: doc.id,
    company_id: COMPANY.id,
    facility_id: SITE_A.id,
    name: doc.name,
    draft: doc as unknown as Record<string, unknown>,
    revision: 1,
    slot: 1,
  });
  await sb.install(USERS.owner);
  await page.goto(`/#/edit/${doc.id}`);
  await expect(page.getByTestId('rail-maps')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('rail-training')).toBeVisible();
  await page.getByTestId('rail-team').click();
  await expect(page).toHaveURL(/#\/team$/);
  await expect(page.getByTestId('nav-team')).toHaveAttribute('aria-current', 'page');
});

test('training and help are in the side bar and the editor, with the videos for the page', async ({ page }) => {
  const sb = new MockSupabase(page);
  const doc = createQuickLot('Main garage', { floors: 1, rows: 2, spacesPerRow: 6, accessible: 0 });
  sb.maps.push({
    id: doc.id,
    company_id: COMPANY.id,
    facility_id: SITE_A.id,
    name: doc.name,
    draft: doc as unknown as Record<string, unknown>,
    revision: 1,
    slot: 1,
  });
  const lessonCount = (JSON.parse(readFileSync('src/model/lessons.json', 'utf8')) as unknown[]).length;
  // Two videos already watched: Training shows the rest as a red count.
  sb.metadata.set(USERS.owner.id, {
    training: { done: { 'sign-in-and-find-your-site': '2026-12-01', 'get-your-team-on-the-map': '2026-12-01' } },
  });
  await sb.install(USERS.owner);
  await page.goto('/');
  await expect(page.getByTestId('nav-training')).toHaveAttribute('href', '#/training');
  await expect(page.getByTestId('nav-training-left')).toHaveText(String(lessonCount - 2));
  await page.getByTestId('nav-help').click();
  const help = page.getByTestId('help-dialog');
  await expect(help).toContainText('(802) 635-5329');
  // A video opens right inside Help, under its row.
  await help.getByTestId('lesson-get-your-team-on-the-map').click();
  await expect(help.getByTestId('lesson-video-get-your-team-on-the-map')).toHaveAttribute(
    'src',
    'training/get-your-team-on-the-map.mp4',
  );
  await help.getByTestId('help-questions').click();
  await expect(help.getByTestId('help-question-list')).toContainText('Do I need a password?');
  await page.keyboard.press('Escape');

  await page.goto(`/#/edit/${doc.id}`);
  await page.getByTestId('help').click();
  await expect(help).toContainText('Videos for this page');
  await expect(help.getByTestId('lesson-build-a-lot-in-four-answers')).toBeVisible();
  await expect(help.getByTestId('lesson-get-your-team-on-the-map')).toHaveCount(0);
  await help.getByTestId('help-all-videos').click();
  await expect(help.getByTestId('lesson-get-your-team-on-the-map')).toBeVisible();
  await help.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(page.getByRole('dialog', { name: /shortcuts/i })).toBeVisible();
});

test('the account lead starts with two ways in, and every step links its video', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.owner);
  await page.goto('/');
  await expect(page.getByTestId('welcome-learn')).toHaveAttribute('href', '#/training/sign-in-and-find-your-site');
  await expect(page.getByTestId('watch-build')).toHaveText(/Watch how, 2 min/);
  await expect(page.getByTestId('watch-publish')).toHaveText(/Watch how, 1 min/);
  await page.getByTestId('welcome-build').click();
  await expect(page.getByRole('dialog', { name: `New map at ${SITE_A.name}` })).toBeVisible();
});

test('the checklist stays after the map is live, until QR signs are printed and the team has access', async ({
  page,
}) => {
  const sb = new MockSupabase(page);
  const doc = createQuickLot('Main garage', { floors: 1, rows: 2, spacesPerRow: 6, accessible: 0 });
  sb.maps.push({
    id: doc.id,
    company_id: COMPANY.id,
    facility_id: SITE_A.id,
    name: doc.name,
    draft: doc as unknown as Record<string, unknown>,
    revision: 1,
    slot: 1,
  });
  sb.published.set(doc.id, { isPublic: false, revision: 1, doc: doc as unknown as Record<string, unknown> });
  // Only the account lead has access so far.
  sb.members = sb.members.filter((m) => m.user_id === USERS.owner.id);
  await sb.install(USERS.owner);
  await page.goto('/');
  const list = page.getByTestId('getting-started');
  await expect(list.getByTestId('gs-publish')).toHaveClass(/done/);
  await expect(list.getByTestId('gs-sign')).not.toHaveClass(/done/);
  await expect(list.getByTestId('gs-team')).not.toHaveClass(/done/);
  // The step opens the QR signs window for the live map; printing ticks it.
  await list.getByTestId('gs-sign').getByRole('button', { name: 'QR signs' }).click();
  const [signs] = await Promise.all([page.waitForEvent('popup'), page.getByTestId('floor-signs-print').click()]);
  await signs.evaluate(() => (window.print = () => undefined));
  await signs.close();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.goto('/');
  await expect(list.getByTestId('gs-sign')).toHaveClass(/done/);
  sb.members.push({ ...sb.members[0], user_id: USERS.siteManager.id, email: USERS.siteManager.email, role: 'manager' });
  await page.reload();
  await expect(page.getByTestId('map-list')).toBeVisible();
  await expect(list).toHaveCount(0);
});

test('Training plays the videos inside the app, with the common questions and the words to read along', async ({
  page,
}) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.owner);
  await page.goto('/');
  await page.getByTestId('nav-training').click();
  await expect(page).toHaveURL(/#\/training$/);
  await expect(page.getByTestId('nav-training')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Common questions' })).toBeVisible();
  await expect(page.getByTestId('course-progress')).toHaveText('0 of 7 videos done');
  await page.getByTestId('training-start').click();
  const lesson = page.getByTestId('lesson-view');
  await expect(lesson.getByRole('heading', { name: 'Sign in and find your site' })).toBeVisible();
  await expect(lesson.locator('video')).toHaveAttribute('src', 'training/sign-in-and-find-your-site.mp4');
  // The video's words, read from its captions, for people who read along or translate the page.
  await lesson.getByText('Read what the video says').click();
  await expect(lesson).toContainText('bergeronmaps.com');

  // The quick check: each answer says at once if it is right; finishing it counts the video as done.
  const check = page.getByTestId('quick-check');
  await check.getByRole('button', { name: 'With a password you set up' }).click();
  await expect(check).toContainText('Not quite.');
  await check.getByRole('button', { name: 'One hour' }).click();
  await check.getByRole('button', { name: 'Every site in your company' }).click();
  await expect(page.getByTestId('check-result')).toContainText('You got 2 of 3 right.');
  await expect(page.getByTestId('course-progress')).toHaveText('1 of 7 videos done');
  // Saved on the person's own sign-in, so it follows them to another device.
  await expect
    .poll(() => (sb.metadata.get(USERS.owner.id)?.training as { checks?: object } | undefined)?.checks)
    .toEqual({ 'sign-in-and-find-your-site': 2 });
  await page.getByTestId('lesson-next').click();
  await expect(page).toHaveURL(/#\/training\/build-a-lot-in-four-answers$/);

  await page.goto('/#/training');
  await expect(page.getByTestId('training-next')).toContainText('Build a lot in four answersVideo 2 of 7');
  await expect(page.getByTestId('training-sign-in-and-find-your-site')).toContainText('2 of 3 right');
});

test('a person who has watched every video gets a certificate with their name', async ({ page }) => {
  const sb = new MockSupabase(page);
  const slugs = [
    'sign-in-and-find-your-site',
    'build-a-lot-in-four-answers',
    'trace-your-sketch-or-site-plan',
    'publish-and-preview',
    'get-your-team-on-the-map',
    'find-any-object-with-search',
    'choose-who-can-see-your-map',
  ];
  sb.metadata.set(USERS.owner.id, { training: { done: Object.fromEntries(slugs.map((x) => [x, '2026-12-02'])) } });
  await sb.install(USERS.owner);
  await page.goto('/#/training');
  const cert = page.getByTestId('certificate');
  await expect(cert).toContainText(USERS.owner.email);
  await expect(cert).toContainText('December 2, 2026');
  await page.getByTestId('certificate-name').fill('Jordan Rivera');
  await expect(cert).toContainText('Jordan Rivera');
  await page.getByTestId('certificate-name').blur();
  await expect
    .poll(() => (sb.metadata.get(USERS.owner.id)?.training as { name?: string } | undefined)?.name)
    .toBe('Jordan Rivera');
});

test('an employee gets only the employees course, from My Locations and the account menu', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.employee);
  await page.goto('/#/locations');
  const card = page.getByTestId('locations-training');
  await expect(card).toContainText('4 short videos');
  await card.getByTestId('locations-training-open').click();
  await expect(page).toHaveURL(/#\/training$/);
  // Their own course only: no tab for the managers' one, and its first video is joining a site.
  await expect(page.getByTestId('course-tab-managers')).toHaveCount(0);
  await expect(page.getByTestId('training-next')).toContainText('Join your siteVideo 1 of 4');
  await expect(page.getByTestId('training-join-your-site')).toBeVisible();
  await expect(page.getByTestId('training-build-a-lot-in-four-answers')).toHaveCount(0);
  await expect(page.getByText('Do I need to save?')).toHaveCount(0);
  await expect(page.getByText('Where do I get the site code?')).toBeVisible();
  // An old link to a manager's video shows their course instead.
  await page.goto('/#/training/publish-and-preview');
  await expect(page.getByTestId('lesson-view')).toHaveCount(0);
  await expect(page.getByTestId('training-next')).toContainText('Join your site');
  // A lesson leads on through the employees' course only.
  await page.goto('/#/training/get-directions');
  await expect(page.getByTestId('lesson-view')).toContainText('Video 3 of 4');
  await expect(page.locator('.lesson-course li')).toHaveCount(4);
  // The account menu has Training too, since employees have no side bar.
  await page.goto('/#/locations');
  await page.getByTestId('account-menu').click();
  await page.getByTestId('menu-training').click();
  await expect(page).toHaveURL(/#\/training$/);
});

test('an employee who watched every video gets the employees certificate', async ({ page }) => {
  const sb = new MockSupabase(page);
  const slugs = ['join-your-site', 'find-a-space', 'get-directions', 'your-sites-and-your-language'];
  sb.metadata.set(USERS.employee.id, { training: { done: Object.fromEntries(slugs.map((x) => [x, '2026-12-02'])) } });
  await sb.install(USERS.employee);
  await page.goto('/#/training');
  await expect(page.getByTestId('certificate')).toContainText('employees course: 4 videos on finding spaces');
});

test('a manager sees both courses and can open the employees one', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.owner);
  await page.goto('/#/training');
  await expect(page.getByTestId('course-tab-managers')).toHaveAttribute('aria-current', 'page');
  await page.getByTestId('course-tab-employees').click();
  await expect(page).toHaveURL(/#\/training\/employees$/);
  await expect(page.getByTestId('course-for-team')).toBeVisible();
  await expect(page.getByTestId('training-next')).toContainText('Join your siteVideo 1 of 4');
  await expect(page.getByTestId('nav-training')).toHaveAttribute('aria-current', 'page');
});
