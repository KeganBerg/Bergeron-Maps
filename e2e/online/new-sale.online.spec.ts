import { expect, test } from '@playwright/test';
import { MockSupabase, USERS } from './mock-supabase';

/** New sale in All accounts: one form, then take payment on Stripe's page or email an invoice (worker/invoices.js). */

test('an admin fills in a sale once, then emails an invoice or opens Stripe for the customer', async ({ page }) => {
  const sb = new MockSupabase(page);
  await sb.install(USERS.admin);
  let invoice: Record<string, unknown> | null = null;
  let checkout: Record<string, unknown> | null = null;
  await page.route('**/api/send-invoice', async (route) => {
    invoice = route.request().postDataJSON();
    await route.fulfill({
      json: { success: true, number: 'BM-0001', amountDue: 750000, invoiceUrl: 'https://invoice.stripe.com/i/1' },
    });
  });
  await page.route('**/api/checkout', async (route) => {
    checkout = route.request().postDataJSON();
    await route.fulfill({ json: { success: true, url: '/get-your-map/?checkout=done' } });
  });

  await page.goto('/#/admin');
  await page.getByTestId('admin-tool-sale').click();
  await expect(page).toHaveURL(/#\/admin\?tool=sale$/);
  await page.getByTestId('sale-company').fill('Company');
  await page.getByTestId('sale-name').fill('Pat Lee');
  await page.getByTestId('sale-email').fill('pat@example.com');
  await page.getByTestId('sale-locations').fill('3');
  await expect(page.getByTestId('sale-summary')).toContainText('$7,500 setup');

  await page.getByTestId('sale-invoice').click();
  await expect(page.getByTestId('sale-sent')).toContainText(
    'Invoice BM-0001 for $7,500 is on its way to pat@example.com',
  );
  await expect(page.getByTestId('sale-invoice-link')).toHaveAttribute('href', 'https://invoice.stripe.com/i/1');
  expect(invoice).toMatchObject({ company: 'Company', locations: 3, term: 12, dueDays: 14 });

  // Paying here needs the customer's "I agree" first.
  await page.getByTestId('sale-checkout').click();
  await expect(page.getByRole('alert')).toContainText('Customer Agreement');
  expect(checkout).toBeNull();
  await page.getByTestId('sale-agree').locator('input').check();
  await page.getByTestId('sale-checkout').click();
  await expect(page).toHaveURL(/get-your-map\/\?checkout=done/);
  expect(checkout).toMatchObject({
    company: 'Company',
    locations: 3,
    agreedToTerms: true,
    returnPath: '/get-your-map/',
  });
});
