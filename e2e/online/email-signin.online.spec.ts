import { expect, test } from '@playwright/test';
import { MockSupabase, USERS } from './mock-supabase';

/** Sign-in emails: the branded link (token_hash) and the 6-digit code. */

test.describe('sign-in email', () => {
  test('opening the link waits for a press, so an email scanner cannot use it up', async ({ page }) => {
    const sb = new MockSupabase(page);
    await sb.install();
    await page.goto(`/?token_hash=hash-${USERS.siteManager.id}&type=email`);
    await expect(page.getByTestId('signin-finish')).toBeVisible();
    // The token is out of the address and nothing was sent to the server yet.
    expect(page.url()).not.toContain('token_hash');
    expect(sb.log.some((l) => l.includes('/auth/v1/verify'))).toBe(false);
    await page.getByTestId('signin-finish-btn').click();
    await expect(page.getByTestId('signin-finish')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
    expect(sb.log.some((l) => l.startsWith('POST /auth/v1/verify'))).toBe(true);
  });

  test('pressing Sign in in the email signs in back in the tab that asked for it', async ({ context, page }) => {
    const sb = new MockSupabase(page);
    await sb.install();
    await page.goto('/');
    await page.getByTestId('signin-email').fill('manager@example.com');
    await page.getByTestId('signin-send').click();
    await expect(page.getByTestId('signin-sent')).toBeVisible();

    // The mail app opens the link in a new tab of the same browser.
    const opened = await context.newPage();
    await new MockSupabase(opened).install();
    await opened.goto(`/?token_hash=hash-${USERS.siteManager.id}&type=email`);
    await expect(opened.getByTestId('signin-elsewhere')).toContainText('You can close this tab');
    expect(opened.url()).not.toContain('token_hash');

    // The first tab is signed in without a press, and the code is no longer needed.
    await expect(page.getByTestId('signin-sent')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
    expect(sb.log.some((l) => l.startsWith('POST /auth/v1/verify'))).toBe(true);

    // The new tab can still be used instead.
    await opened.getByTestId('signin-continue-here').click();
    await expect(opened.getByTestId('signin-elsewhere')).toHaveCount(0);
    await expect(opened.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
  });

  test('the "account is open" link (auto=1) signs in at once, with no press', async ({ page }) => {
    const sb = new MockSupabase(page);
    await sb.install();
    await page.goto(`/?token_hash=hash-${USERS.siteManager.id}&type=magiclink&auto=1`);
    // It first looks for a sign-in tab to hand the link to (there is none here), then signs in itself.
    await expect.poll(() => sb.log.some((l) => l.startsWith('POST /auth/v1/verify'))).toBe(true);
    await expect(page.getByTestId('signin-finish')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
    expect(page.url()).not.toContain('token_hash');
    expect(page.url()).not.toContain('auto=');
  });

  test('a used or expired link says so and offers a new email', async ({ page }) => {
    const sb = new MockSupabase(page);
    await sb.install();
    await page.goto('/?token_hash=hash-nobody&type=email');
    await page.getByTestId('signin-finish-btn').click();
    await expect(page.getByRole('alert')).toContainText('didn’t work');
    await expect(page.getByTestId('signin-finish')).toHaveCount(0);
    await expect(page.getByTestId('signin-email')).toBeVisible();
  });

  test('the code from the email signs in, and a wrong code explains what to do', async ({ page }) => {
    const sb = new MockSupabase(page);
    await sb.install();
    await page.goto('/');
    await page.getByTestId('signin-email').fill('manager@example.com');
    await page.getByTestId('signin-send').click();
    await expect(page.getByTestId('signin-sent')).toContainText('Check spam');
    await page.getByTestId('signin-code').fill('000000');
    await page.getByTestId('signin-code-send').click();
    await expect(page.getByRole('alert')).toContainText('code didn’t work');
    await page.getByTestId('signin-code').fill('123 456');
    await page.getByTestId('signin-code-send').click();
    await expect(page.getByTestId('signin-sent')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
  });

  test('the sign-in email is asked for in the reader’s language, and the language is kept once signed in', async ({
    page,
  }) => {
    const sb = new MockSupabase(page);
    await sb.install();
    const otp = page.waitForRequest((r) => r.url().includes('/auth/v1/otp'));
    await page.goto('/?lang=es');
    await page.getByTestId('signin-email').fill('manager@example.com');
    await page.getByTestId('signin-send').click();
    expect((await otp).postDataJSON().data).toEqual({ lang: 'es' });

    await page.goto(`/?lang=pt&token_hash=hash-${USERS.siteManager.id}&type=email`);
    await page.getByTestId('signin-finish-btn').click();
    await expect.poll(() => sb.metadata.get(USERS.siteManager.id)?.lang).toBe('pt');
  });

  test('a failed send gives a plain message', async ({ page }) => {
    const sb = new MockSupabase(page);
    await sb.install();
    await page.route('https://mock.supabase.co/auth/v1/otp**', (r) =>
      r.fulfill({
        status: 500,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ code: 500, error_code: 'unexpected_failure', msg: 'Error sending magic link email' }),
      }),
    );
    await page.goto('/');
    await page.getByTestId('signin-email').fill('manager@example.com');
    await page.getByTestId('signin-send').click();
    await expect(page.getByRole('alert')).toContainText('couldn’t send the sign-in email');
  });

  test('a wrong code is explained in the language the person picked', async ({ page }) => {
    const sb = new MockSupabase(page);
    await sb.install();
    await page.goto('/?lang=es');
    await expect(page.getByTestId('signin-email')).toHaveAttribute('placeholder', 'nombre@empresa.com');
    await page.getByTestId('signin-email').fill('manager@example.com');
    await page.getByTestId('signin-send').click();
    await page.getByTestId('signin-code').fill('000000');
    await page.getByTestId('signin-code-send').click();
    await expect(page.getByRole('alert')).toContainText('Ese código no funcionó');
  });

  test('“Check your email” survives the page reloading, so the code can still be typed', async ({ page }) => {
    // Phones often reload the page when the person comes back from the mail app with the code.
    const sb = new MockSupabase(page);
    await sb.install();
    await page.goto('/');
    await page.getByTestId('signin-email').fill('Manager@Example.com ');
    await page.getByTestId('signin-send').click();
    await expect(page.getByTestId('signin-sent')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('signin-sent')).toContainText('manager@example.com');
    await page.getByTestId('signin-code').fill('123-456.');
    await page.getByTestId('signin-code-send').click();
    await expect(page.getByTestId('signin-sent')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
    // Signed in: the next visit after signing out starts on the email box again.
    expect(await page.evaluate(() => localStorage.getItem('bm.signinSent'))).toBeNull();
  });

  test('“Use a different email” is remembered across a reload too', async ({ page }) => {
    const sb = new MockSupabase(page);
    await sb.install();
    await page.goto('/');
    await page.getByTestId('signin-email').fill('manager@example.com');
    await page.getByTestId('signin-send').click();
    await page.getByRole('button', { name: 'Use a different email' }).click();
    await page.reload();
    await expect(page.getByTestId('signin-email')).toBeVisible();
    await expect(page.getByTestId('signin-sent')).toHaveCount(0);
  });

  test('a sign-in page that sent no email ignores a link opened in another tab', async ({ context, page }) => {
    const sb = new MockSupabase(page);
    await sb.install();
    await page.goto('/');
    await expect(page.getByTestId('signin-email')).toBeVisible();
    const opened = await context.newPage();
    await new MockSupabase(opened).install();
    await opened.goto(`/?token_hash=hash-${USERS.siteManager.id}&type=email`);
    // Nobody answered, so the link waits for a press in its own tab and the first tab stays signed out.
    await expect(opened.getByTestId('signin-finish')).toBeVisible();
    await expect(page.getByTestId('signin-email')).toBeVisible();
    expect(sb.log.some((l) => l.startsWith('POST /auth/v1/verify'))).toBe(false);
  });

  test('a link for another account is refused by the tab waiting for a different address', async ({
    context,
    page,
  }) => {
    const sb = new MockSupabase(page);
    await sb.install();
    await page.goto('/');
    await page.getByTestId('signin-email').fill('manager@example.com');
    await page.getByTestId('signin-send').click();
    await expect(page.getByTestId('signin-sent')).toBeVisible();
    // Someone else's sign-in link, opened in this browser while the person waits for their own email.
    const opened = await context.newPage();
    await new MockSupabase(opened).install();
    await opened.goto(`/?token_hash=hash-${USERS.employee.id}&type=email`);
    await expect(page.getByTestId('signin-sent')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('didn’t work');
    await expect.poll(() => sb.log.some((l) => l.startsWith('POST /auth/v1/logout'))).toBe(true);
    // Still signed out, and their own code still works.
    await page.getByTestId('signin-code').fill('123456');
    await page.getByTestId('signin-code-send').click();
    await expect(page.getByTestId('signin-sent')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
  });
});
