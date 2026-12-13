import { expect, test, type Page } from '@playwright/test';
import { COMPANY, MockSupabase, USERS } from './mock-supabase';

/**
 * Support tickets kept in the app (docs/REQUIREMENTS.md K-7): a manager sends one from Help and
 * support and follows it under My tickets, our team answers on Support tickets, and a red count
 * shows replies not read yet.
 */

/** Catches the Worker calls that email a new ticket or reply. */
async function emails(page: Page) {
  const sent: Record<string, string>[] = [];
  await page.route('**/api/support', async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { success: true } });
  });
  return sent;
}

/** A ticket the owner sent, with our team's reply they haven't read yet. */
function seed(sb: MockSupabase, replied = true) {
  const at = (m: number) => `2026-12-03T1${m}:00:00Z`;
  const id = '00000000-0000-4000-8000-0000000000aa';
  sb.tickets.push({
    id,
    number: '731904',
    company_id: COMPANY.id,
    site_id: null,
    created_by: USERS.owner.id,
    email: USERS.owner.email,
    topic: 'Something isn’t working',
    urgency: 'Soon',
    subject: 'Floor 2 is missing on phones',
    status: replied ? 'answered' : 'open',
    created_at: at(0),
    last_message_at: replied ? at(2) : at(0),
    customer_seen_at: at(1),
    support_seen_at: replied ? at(2) : null,
  });
  sb.ticketMessages.push({
    id: 'm-a',
    ticket_id: id,
    from_support: false,
    author: USERS.owner.id,
    body: 'Phones only show floor 1.',
    created_at: at(0),
  });
  if (replied)
    sb.ticketMessages.push({
      id: 'm-b',
      ticket_id: id,
      from_support: true,
      author: USERS.admin.id,
      body: 'Thanks. Publish the map again and it will show.',
      created_at: at(2),
    });
  return id;
}

test('a manager sends a ticket from Help, and it is saved and emailed to our team', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.owner);
  const sent = await emails(page);
  await page.goto('/');
  await page.getByTestId('nav-help').click();
  await page.getByTestId('help-ticket').click();
  const form = page.getByTestId('ticket-form');
  await page.getByTestId('ticket-send').click();
  await expect(form.getByRole('alert')).toHaveText('Choose what this is about.');
  await page.getByTestId('ticket-topic-broken').click();
  await page.getByTestId('ticket-urgency-urgent').click();
  await expect(form).toContainText('(802) 635-5329');
  await page.getByTestId('ticket-subject').fill('Map will not open on phones');
  await page.getByTestId('ticket-details').fill('It spins forever on every phone since this morning.');
  await page.getByTestId('ticket-send').click();
  await expect(page.getByTestId('ticket-sent')).toContainText('Ticket #482193');
  expect(sb.tickets[0]).toMatchObject({
    company_id: COMPANY.id,
    topic: 'Something isn’t working',
    urgency: 'Urgent',
    subject: 'Map will not open on phones',
  });
  await expect.poll(() => sent).toEqual([expect.objectContaining({ kind: 'new', ticket: sb.tickets[0].id })]);

  // The ticket is there to follow, as a thread.
  await page.getByTestId('ticket-see').click();
  const thread = page.getByTestId('ticket-thread');
  await expect(thread).toContainText('Waiting for our team');
  await expect(thread.getByTestId('thread-message')).toHaveText([/You.*It spins forever/]);
});

test('a reply from our team shows a red count until the manager reads it, and they can answer', async ({ page }) => {
  const sb = new MockSupabase(page);
  seed(sb);
  await sb.install(USERS.owner);
  const sent = await emails(page);
  await page.goto('/');
  await expect(page.getByTestId('help-replies')).toHaveText('1');
  await page.getByTestId('nav-help').click();
  const mine = page.getByTestId('help-my-tickets');
  await expect(mine).toContainText('My tickets1');
  await mine.click();
  await expect(page.getByTestId('my-tickets')).toContainText('You have 1 new reply from our team.');
  await page.getByTestId('ticket-row-731904').click();

  const thread = page.getByTestId('ticket-thread');
  await expect(thread.getByTestId('thread-message')).toHaveText([
    /You.*Phones only show floor 1\./,
    /Bergeron Maps support.*Publish the map again/,
  ]);
  await expect(thread).toContainText('Ticket #731904, Replied');
  // Read now: the count goes.
  await expect(page.getByTestId('help-replies')).toHaveCount(0);

  await page.getByTestId('thread-reply').fill('Done, it shows now. Thank you.');
  await page.getByTestId('thread-send').click();
  await expect(thread.getByTestId('thread-message')).toHaveCount(3);
  await expect(thread).toContainText('Waiting for our team');
  await expect.poll(() => sent).toEqual([{ kind: 'reply', ticket: sb.tickets[0].id, page: '', browser: '' }]);
});

test('the link in a reply email opens the ticket', async ({ page }) => {
  const sb = new MockSupabase(page);
  const id = seed(sb);
  await sb.install(USERS.owner);
  await page.goto(`/#/tickets/${id}`);
  await expect(page.getByTestId('ticket-thread')).toContainText('Floor 2 is missing on phones');
  await expect(page).toHaveURL(/#\/$/);
});

test('employees have no tickets to open or follow', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.employee);
  await page.goto('/#/locations');
  await expect(page.getByTestId('nav-help')).toHaveCount(0);
  await expect(page.getByTestId('nav-support')).toHaveCount(0);
});

test('our team sees tickets waiting, answers one, and the count goes', async ({ page }) => {
  const sb = new MockSupabase(page);
  seed(sb, false);
  await sb.install(USERS.admin);
  const sent = await emails(page);
  await page.goto('/#/admin');
  await expect(page.getByTestId('nav-support')).toContainText('Support tickets1');
  await page.getByTestId('nav-support').click();
  await expect(page.getByTestId('support-page')).toBeVisible();
  await page.getByTestId('ticket-row-731904').click();
  await expect(page).toHaveURL(/#\/support\/00000000-0000-4000-8000-0000000000aa$/);
  const thread = page.getByTestId('ticket-thread');
  await expect(thread).toContainText('Needs a reply');
  await expect(thread).toContainText(USERS.owner.email);
  await expect(thread.getByTestId('thread-message')).toHaveText([/owner@example\.com.*Phones only show floor 1\./]);
  await expect(page.getByTestId('nav-support')).toHaveText('Support tickets');

  await page.getByTestId('thread-reply').fill('Publish the map again and it will show.');
  await page.getByTestId('thread-send').click();
  await expect(thread).toContainText('Waiting on the customer');
  await expect(thread.getByTestId('thread-message').last()).toContainText('You');
  expect(sb.ticketMessages.at(-1)).toMatchObject({
    from_support: true,
    body: 'Publish the map again and it will show.',
  });
  await expect.poll(() => sent.map((s) => s.kind)).toEqual(['reply']);

  // Answered tickets leave Needs a reply; closing one moves it to Closed.
  await page.getByTestId('thread-close').click();
  await expect(thread).toContainText('Closed');
  await page.getByTestId('support-filter-closed').click();
  await expect(page.getByTestId('ticket-row-731904')).toBeVisible();
});

test('ticket states and the Support tickets filters show in the chosen language', async ({ page }) => {
  const sb = new MockSupabase(page);
  seed(sb, false);
  await page.addInitScript(() => localStorage.setItem('bm.language', 'es'));
  await sb.install(USERS.admin);
  await page.goto('/#/support');
  await expect(page.getByTestId('support-filter-answered')).toContainText('Esperando al cliente');
  await expect(page.getByTestId('ticket-row-731904')).toContainText('Necesita respuesta');
});

/** A small PNG, a PDF and a PDF too big to send, as the file picker hands them over. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const shot = { name: 'Floor 2 on my phone.png', mimeType: 'image/png', buffer: PNG };
const pdf = { name: 'Site plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') };
const bigPdf = { name: 'Scan.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(6 * 1024 * 1024, 1) };

test('a manager attaches a screenshot and a PDF to a new ticket, and both show in the thread', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.owner);
  await emails(page);
  await page.goto('/');
  await page.getByTestId('nav-help').click();
  await page.getByTestId('help-ticket').click();
  const form = page.getByTestId('ticket-form');
  await expect(form).toContainText('Pictures or PDFs, up to 3 files of 5 MB each.');
  await page.getByTestId('ticket-topic-broken').click();
  await page.getByTestId('ticket-subject').fill('Floor 2 is missing');
  await page.getByTestId('ticket-details').fill('Phones only show floor 1. Screenshot attached.');

  // A PDF over 5 MB is left out, with the reason; the others are listed with their sizes.
  await page.getByTestId('ticket-file-input').setInputFiles([shot, bigPdf, pdf]);
  await expect(form.getByRole('alert')).toHaveText('Scan.pdf is bigger than 5 MB. Add a smaller file.');
  await expect(form.getByTestId('ticket-file-chosen')).toHaveText([
    /Floor 2 on my phone\.png\s*1 KB/,
    /Site plan\.pdf/,
  ]);
  await form.getByRole('button', { name: 'Remove Site plan.pdf' }).click();
  await expect(form.getByTestId('ticket-file-chosen')).toHaveCount(1);
  await expect(form.getByRole('alert')).toHaveCount(0);
  await page.getByTestId('ticket-file-input').setInputFiles([pdf]);
  await page.screenshot({ path: 'test-results/ticket-files-form.png' });

  await page.getByTestId('ticket-send').click();
  await expect(page.getByTestId('ticket-sent')).toBeVisible();
  expect(sb.attached.map((f) => [f.name, f.type])).toEqual([
    ['Floor 2 on my phone.png', 'image/png'],
    ['Site plan.pdf', 'application/pdf'],
  ]);
  expect(sb.attached[0].path).toMatch(new RegExp(`^${COMPANY.id}/[0-9a-f-]{36}\\.png$`));

  await page.getByTestId('ticket-see').click();
  const files = page.getByTestId('ticket-thread').getByTestId('message-file');
  await expect(files).toHaveText(['Floor 2 on my phone.png', 'Site plan.pdf']);
  await expect(files.first().locator('img')).toHaveJSProperty('naturalWidth', 1);
  await expect(files.last().getByRole('link')).toHaveAttribute('href', /ticket-files\/.+\.pdf\?token=mock$/);
  await page.screenshot({ path: 'test-results/ticket-files-thread.png' });
});

test('our team answers with a file, and the customer opens it from their thread', async ({ page }) => {
  const sb = new MockSupabase(page);
  seed(sb, false);
  await sb.install(USERS.admin);
  await emails(page);
  await page.goto('/#/support/00000000-0000-4000-8000-0000000000aa');
  const thread = page.getByTestId('ticket-thread');
  await page.getByTestId('thread-reply').fill('Here is where to tap.');
  await page.getByTestId('ticket-file-input').setInputFiles([shot]);
  await page.getByTestId('thread-send').click();
  await expect(thread.getByTestId('thread-message').last().getByTestId('message-file')).toHaveText(
    'Floor 2 on my phone.png',
  );
  await expect(thread.getByTestId('ticket-file-chosen')).toHaveCount(0);
  expect(sb.attached).toHaveLength(1);
});

test('a company whose ticket file space is full is told so, and nothing is sent', async ({ page }) => {
  const sb = new MockSupabase(page);
  seed(sb);
  sb.ticketFileBytes.set(COMPANY.id, 25 * 1048576);
  await sb.install(USERS.owner);
  const sent = await emails(page);
  await page.goto(`/#/tickets/00000000-0000-4000-8000-0000000000aa`);
  const thread = page.getByTestId('ticket-thread');
  await page.getByTestId('thread-reply').fill('One more screenshot.');
  await page.getByTestId('ticket-file-input').setInputFiles([shot]);
  await page.getByTestId('thread-send').click();
  await expect(thread.getByRole('alert')).toContainText('space for ticket files (25 MB) is full');
  await expect(thread.getByTestId('thread-message')).toHaveCount(2);
  expect(sent).toEqual([]);
});
