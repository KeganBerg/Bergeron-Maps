# Stripe payments (Get Your Map Now)

How a buyer pays online, what the code does, and the steps in the Stripe and Cloudflare dashboards.
Code: `worker/stripe.js`, `worker/accounts.js` (opening and pausing accounts), `worker/grace.js` (daily reminders),
tests in `src/cloud/stripe-worker.test.ts` and `src/cloud/accounts-worker.test.ts`, database part in
`supabase/migrations/20261124030000_paid_accounts.sql` and `20261130010000_paused_accounts_locked.sql`.
`/api/checkout` allows each visitor 10 tries a minute (`worker/limits.js`, a free Cloudflare rate limit).

## What happens

1. On the purchase page, `/get-your-map/` (`site/get-your-map/`), the buyer picks the number of
   locations (1 to 20; more goes through a conversation with Alex) and a 6 or 12 month term (same
   price), then fills in company, name and email. The page posts that to `POST /api/checkout` with
   `term` and `returnPath: '/get-your-map/'`, and Stripe sends the buyer back there with
   `?checkout=done` or `?checkout=canceled`. Every "Get your map now" button on the site links here,
   and "Request a quote" opens it with `?quote=1`, which emails the quote to the buyer and to us
   (`worker/quote.js`, `POST /api/quote`).
2. The Worker starts a Stripe Checkout page in subscription mode with two lines, both times the number
   of locations:
   - **Map setup**, one-time, $2,500: charged today.
   - **Map subscription**, $500 a month: starts 30 days later (a 30-day trial on the subscription, so
     Stripe's page says "30 days free, then $500.00 per month" next to the setup fee due today).
     Stripe's page collects the card or bank account, billing address and phone, and (once turned on) the
     "I agree to the terms" box. Payment methods are chosen in the Stripe Dashboard, not in code.
3. Stripe sends signed events to `POST /api/stripe-webhook`. The Worker checks the signature and emails
   bergeronmaps@gmail.com about each one it acts on (all but `invoice.created`):

   | Stripe event                               | Email                                                                                                          |
   | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
   | `checkout.session.completed`               | New order paid (or, for a bank payment, order placed and bank payment pending)                                 |
   | `checkout.session.async_payment_succeeded` | Bank payment cleared, order paid                                                                               |
   | `checkout.session.async_payment_failed`    | Bank payment failed                                                                                            |
   | `invoice.payment_failed`                   | A monthly payment failed (Stripe retries it by itself)                                                         |
   | `customer.subscription.updated`            | Only when the status changes: overdue (10-day grace period started), grace period over (unpaid), or paid again |
   | `customer.subscription.deleted`            | Subscription canceled                                                                                          |
   | `charge.refunded`                          | Refund issued                                                                                                  |
   | `charge.dispute.created`                   | Card dispute opened, with the respond-by date                                                                  |
   | `radar.early_fraud_warning.created`        | Fraud warning on a payment                                                                                     |
   | `checkout.session.expired`                 | Checkout not finished (a lead to call); the buyer also gets one reminder email                                 |
   | `invoice.paid`                             | Invoice paid (only the first invoice of a sale sent from All accounts, New sale); opens the account            |
   | `invoice.created`                          | No email: writes the contract term on each monthly invoice while it is a draft (see "Contract terms" below)    |

   Monthly renewals, retries of failed cards and receipts are Stripe Billing's job; nothing in our code
   runs them. Stripe's Customer portal lets customers change their card or cancel.

Each order records `term_months` (6 or 12) in the Checkout and subscription metadata, and the order
email shows it. Every order gets the same setup, whatever its size (Alex, 2026-12-17). Stripe bills monthly either way; the term is for the agreement.

Each order also records the business type picked on the page (`business_type`) and where the buyer
came from (`lead_source`: ad campaign tags such as `utm_source`, the site that sent them and the first
page of the visit, kept in the browser for that visit only by `site/nav.js`). Both show in the order
email and are saved on the company and in the `orders` table.

Not built yet (on purpose, waiting on decisions): sales tax and white-label ($5,000).

## Repeat buyers and more locations

On the purchase page, an email that already belongs to a Stripe customer is refused with "This email
already has a Bergeron Maps account. Sign in and open Billing to add locations": anyone can type any
email there, and a Checkout page opened for an existing customer would show that customer's saved card,
name and billing address. A Bergeron Maps admin's New sale ("Take payment now", signed in) may still
charge an existing customer, and that order adds locations to their company instead of opening a second
one. The account lead buys more locations on the app's Billing page (**Add locations**, `POST /api/add-locations` in
`worker/billing.js`): same prices, Stripe's own page, and back to Billing afterwards. Either way the
webhook records the order once in `orders` (keyed by the Checkout page, so a repeated event adds
nothing), raises the company's site limit by that many, and emails the buyer that the new locations
are ready to add under Sites and people. Code: `worker/orders.js` and `provision_paid_order` in
`supabase/migrations/20261207000000_orders.sql`.

Each later purchase is its own subscription, so its monthly fee starts 30 days after its own setup
fee (Kegan's rule). The Billing page adds them up into one plan. Canceling one of these later
subscriptions does not pause the account; the order email says to lower the site limit in All
accounts by hand. Not paying any of them still pauses the whole company after the grace period.

## Checkout not finished

Stripe closes an unpaid Checkout page after 24 hours and sends `checkout.session.expired`. The inbox
gets "Checkout not finished" with the company, contact, email, what they chose and where they came
from, and the buyer gets one email, "Your Bergeron Maps order isn't finished", whose button reopens
the purchase page with their choices filled in (`worker/abandoned.js`). Only first orders from the
purchase page get it, never existing customers or purchases from the Billing page, and it is never
sent twice.

## Opening and pausing accounts

- **Opening.** As soon as Checkout finishes (even while a bank payment is still clearing), the Worker
  opens a company named after the order, with one site called "First location", room for as many
  sites as were bought and the contract term on record. The buyer's email becomes the owner (invited,
  if they have never signed in) and gets a "Welcome to Bergeron Maps" email (`worker/welcome.js`):
  a greeting by first name, the first steps from the home page's Getting started checklist, the order
  at a glance and how to reach support. A later order from the same Stripe customer adds locations
  instead and gets "Your new Bergeron Maps location is ready", with how to add it. Both buttons are
  one-time sign-in links (Supabase's admin `generate_link`, carried on the app's own
  `?token_hash=…&auto=1` address), so they sign the buyer straight in; each lasts as long as Supabase's email
  link setting, 1 hour by default, and after that they sign in with their email as usual. A repeated
  webhook never opens a second company: the Stripe customer ID is the key. If the welcome email
  fails to send, the order email says so plainly ("welcome email FAILED"), so someone sends the
  buyer the sign-in page by hand; it isn't retried.
- **Pausing.** A failed bank payment for a first order, the end of the grace period (subscription unpaid) or a canceled
  subscription pauses the whole company: nobody in it can open its maps, everyone is signed out, and
  its public map links stop working. Nothing is deleted. The billing contact gets "Your service is
  paused" with a link to pay, once (Stripe often reports the same pause twice, such as unpaid and
  then canceled), and people who sign in see why their maps are gone. Site codes stop working too,
  so nobody can join a paused company with one (`supabase/migrations/20261130010000_paused_accounts_locked.sql`).
  A customer who bought more locations later has a second subscription for them: canceling it, or its
  bank payment failing, leaves the company open, and the order email says to lower the site limit by hand.
- **Resuming.** Once the payment goes through (subscription active again), everyone gets their access
  back exactly as it was, unless the same customer still has another subscription unpaid or their first
  order's subscription has ended; then the order email says "Not resumed" and why.
- The order email says what happened under "Bergeron Maps account". Until the
  `SUPABASE_SERVICE_ROLE_KEY` secret is set, the Worker changes nothing and that line says to do it by
  hand in All accounts.

`GET /api/checkout-test` is a bare test form that only works with a test key and isn't linked from the site.

## Referral codes (1 month free)

Every paid order gets a referral code such as `BM-7KQ2MX`, saved on the Stripe customer
(metadata `referral_code`) and shown in the order email so it can be passed to the customer.
When a new buyer enters someone's code, the order is marked `referred_by` that customer, and once
the new order is paid the referrer gets one month free: a credit equal to one month of their own
subscription, which Stripe takes off their next invoice. The new buyer pays normal prices. A code
can't be used on your own email, and a repeated webhook never credits twice (idempotency key per
Checkout page). Code: `worker/referrals.js`.

## The 10-day grace period

Stripe retries a failed monthly payment by itself. Set the retries to end after 10 days (step 8);
then the subscription becomes **unpaid**, the order inbox gets "Grace period over", and the account
pauses by itself.

Every day of those 10 days, at 15:00 UTC (10 AM Eastern in winter), the Worker's cron
(`wrangler.jsonc` "triggers") emails each customer with an overdue payment: how many days are left,
the amount, a **Pay now** button to Stripe's page for the invoice (where they can use another card),
and that the service will be halted when the days run out. The days count from the first failed
attempt. The order inbox keeps getting its own alerts.

## Contract terms and automatic renewal

Every order is a 6- or 12-month term (`term_months` in the metadata), at the same price. The Customer
Agreement (16.2) says a term renews for the same length unless either side gives 30 days' notice before
it ends. Code: `worker/term.js`.

- **When a term starts.** At the first monthly payment, after the free first 30 days (Kegan, 2026-12-11),
  so a 12-month term is 12 monthly payments. Each purchase of locations is its own subscription with its
  own term.
- **Renewing.** Stripe bills every month with no end date, so a term renews with nothing to do. The count
  starts again at month 1.
- **Billing day.** Today the monthly fee is charged on the same day each month as the first monthly payment
  (`MONTHLY_STARTS_AFTER_DAYS` in `worker/orders.js`). Kegan and Alex may pick a different day; the term
  count doesn't depend on it, because each invoice is counted from the period it pays for. The term's end
  date stays the start date plus 6 or 12 months.
- **On each monthly invoice.** When Stripe makes a monthly invoice (`invoice.created`), the Worker adds two
  fields at the top, "Term: Month 4 of 12" and "Term ends: June 9, 2028", and a memo line with the months
  left, the date it renews and the last day to give notice. It shows on the invoice page and the PDF. If
  Stripe can't be reached the invoice goes out without the line; a payment is never held up.
- **Emails to the customer** (daily cron, 15:00 UTC), copied to the inbox except the last one:
  60 days before the term ends; 37 days before (one week before the 30-day notice deadline); and on the day
  a new term starts. Each subscription remembers which it got (`term_notice` in its metadata), so none is
  sent twice. They go through Resend like the other customer emails: at most a few a day, well inside the
  free 100 a day.
- **When a customer gives notice** (by the notice date): Stripe → the subscription → **Actions → Cancel
  subscription → On a custom date**, and pick the term's end date (on their last invoice, "Term ends").
  Choose not to refund or prorate. From then on the invoices say "Service ends" on that date and the
  reminders stop. On that date the subscription ends and the account pauses as usual.

What Kegan sets in Stripe (test mode first, then again for live):

1. Webhook (step 4): add the event **`invoice.created`**.
2. The restricted key already has **Invoices: Write** and **Subscriptions: Write** (step 3), which this needs.
3. Settings → Customer emails: turn on **Successful payments** (the receipt links to the invoice with the
   term on it). If customers should get the full invoice each month, also turn on emailing finalized
   invoices to customers.
4. Customer portal: keep "Cancel subscriptions" off (see "Before taking real money"), so notice goes
   through support@ and the term holds.

## Deleting a company that pays

Deleting a company in All accounts erases it from Bergeron Maps only; nothing tells Stripe, so its
subscriptions would keep charging. For a company opened by an order, the Delete dialog first links to
the customer in the Stripe Dashboard and asks the admin to tick "I cancelled their subscription in
Stripe" before the company name can be typed (`src/cloud/StripeCancelStep.tsx`). Cancel each
subscription there, now or at the end of the paid month, and refund anything that needs it.

## Safety rules in the code

- Live keys (`sk_live_`/`rk_live_`) refuse to sell until the `CHECKOUT_LIVE` secret is `true`.
- Only bergeronmaps.com and localhost may start a Checkout. On the workers.dev test and preview addresses, which
  run with the live secrets, every `/api/` route answers 403 (`API_HOST` in `worker/shared.js`).
- Webhooks with a wrong or missing signature, or older than five minutes, are refused.
- If the order email fails the Worker answers 500, so Stripe sends the event again (up to three days).
- No card details ever touch our servers; Stripe's page collects them.

## Steps for Kegan (test mode first)

Never paste keys in chat. They go straight from Stripe into Cloudflare.

1. **Use test data.** In the Stripe Dashboard, open the account menu (top left) and switch to a
   **sandbox** (Stripe's test environment; create one called "Bergeron Maps test" if there isn't one).
   Everything below is done there first.
2. **Products.** Product catalog → **Add product**:
   - Name **Map setup**, one-off price **$2,500.00 USD**. Save, open the price, copy its ID (`price_…`).
   - Name **Map subscription**, recurring price **$500.00 USD monthly**. Copy its price ID too.
3. **Restricted key.** Developers → API keys → **Create restricted key**, name it "bergeronmaps.com
   website". Set **Checkout Sessions: Write**, **Customers: Write**, **Subscriptions: Write**,
   **Invoices: Write**, **Products: Read**, **Prices: Read** and **Customer portal: Write**; leave everything else at None. (Customers and
   Subscriptions are for referral codes, credits, the app's Billing page and invoiced sales; Invoices for the pay link in reminders and for sending New sale invoices; Customer portal for the Billing page's "Change card or see invoices" button.) Create it and keep the `rk_test_…` value on screen for step 5.
4. **Webhook.** Developers → Webhooks → **Add destination** → your account → choose these events:
   the twelve in the table above. Endpoint URL `https://bergeronmaps.com/api/stripe-webhook`. After saving,
   reveal the **Signing secret** (`whsec_…`).
5. **Cloudflare secrets.** Cloudflare → Workers & Pages → **bergeron-maps** → Settings → Variables and
   Secrets → **Add**. Pick type **Secret** for every one (plain text variables are wiped by each deploy):
   - `STRIPE_SECRET_KEY`: the `rk_test_…` key from step 3
   - `STRIPE_WEBHOOK_SECRET`: the `whsec_…` from step 4
   - `STRIPE_SETUP_PRICE`: the Map setup price ID
   - `STRIPE_MONTHLY_PRICE`: the Map subscription price ID
   - `SUPABASE_SERVICE_ROLE_KEY`: Supabase → Project Settings → API Keys → the **secret** key
     (`sb_secret_…`, or the older `service_role` key). It lets the Worker open and pause accounts, so
     it lives only here.
6. **Emails Stripe sends to customers.** Settings → Customer emails: turn on successful payments,
   refunds, and failed payment and expiring card reminders. Settings → Billing → **Customer portal**:
   activate the no-code login link (free).
7. **Try it.** Open `https://bergeronmaps.com/api/checkout-test`, pay with card 4242 4242 4242 4242, any
   future date and any CVC. Within a minute bergeronmaps@gmail.com should get "Test: New order paid".
   In Stripe, the customer should show a paid $2,500 per location and a subscription whose trial ends in
   30 days.

8. **Grace period.** Settings → Billing → **Revenue recovery** (Manage failed payments): use a custom
   retry schedule whose last retry is on day 10, and set "If all retries for a payment fail" to
   **Mark the subscription as unpaid**. Also turn on the email to customers about failed payments.

## Before taking real money

- Buyers accept the Customer Agreement (`/customer-agreement/`, Scott Haft's MSA; `/terms/` is his Terms of
  Use for website visitors and map viewers). Both are drafts until the attorney signs off. The purchase page
  asks for an "I agree" tick, with the price, the fixed term and the automatic renewal shown, before it opens
  Stripe (the attorney's rule), and `/api/checkout` refuses an order without it. Each order carries `terms_version` in its metadata (`TERMS_VERSION` in
  `worker/orders.js`): change it whenever the terms page changes. Optionally also set the
  `STRIPE_TERMS` secret to `required` and add the agreement link (`https://bergeronmaps.com/customer-agreement/`) in
  Stripe → Settings → Business → Public details, so Stripe's page shows a second box.
- The terms say the term is fixed and renews automatically, so in Stripe → Settings → Billing →
  Customer portal, turn off "Cancel subscriptions" (cancellations go through support@).
- Sales tax: decide with an accountant. Stripe Tax costs extra per transaction, so it stays off until then.
- Live mode: repeat steps 2 to 5 outside the sandbox with live values, then set `CHECKOUT_LIVE` to `true`.
- Large, phone or on-site deals: All accounts → **New sale** (see "Selling in person or by invoice" below), not a
  Dashboard invoice, which would not open the account.

## Costs

Stripe has no monthly fee. Each payment pays Stripe's processing fee (cards about 2.9% + 30¢, so about
$73 on a $2,500 setup; US bank payments (ACH) 0.8% capped at $5), and Stripe Billing adds a small
percentage on subscription charges. Check stripe.com/pricing for today's numbers. Turning on US bank
account payments in Settings → Payment methods saves most of the card fee on large setup payments.

## Billing page in the app

The account lead of a company opened by an order gets **Billing** in the app's side bar (`src/cloud/BillingPage.tsx`).
It shows the plan (locations, monthly total, next payment, or the free first month) read from Stripe each time
through `POST /api/billing` (`worker/billing.js`), and a **Change card or see invoices** button that opens Stripe's
customer portal (`POST /api/billing-portal`), which comes back to the Billing page. Card details never pass
through Bergeron Maps. Managers and employees never see it.

It is hidden until live payments are on: with a live key it shows only once `CHECKOUT_LIVE` is `"true"`. With a test
key it shows for companies opened by a test purchase, so it can be tried first. Before going live:

1. Add **Customer portal: Write** to the restricted key (step 3), for both the test and the live key.
2. Settings → Billing → **Customer portal**: turn on updating the payment method and invoice history, keep
   cancelling off (the term holds, notice goes through support@), and set the default return link to `https://bergeronmaps.com/app/#/billing`. Free.

## Selling in person or by invoice (All accounts, New sale)

An admin fills in the order once (company, contact, email, locations, term, business type) and then either:

- **Take payment now**: opens the same Stripe Checkout page as the purchase page, on the admin's device, for the
  customer to pay (up to 20 locations). The customer must have read the Customer Agreement and the admin ticks that they
  agree. Stripe brings them back to the purchase page's thank-you.
- **Email an invoice** (`POST /api/send-invoice`, `worker/invoices.js`, admins only): Stripe emails the customer an
  invoice for the setup fees, due in 7, 14 or 30 days, up to 200 locations. It is the first invoice of a normal
  monthly subscription. Paying it (card or bank) is how the customer accepts the Customer Agreement; the invoice says so. On
  `invoice.paid` the webhook opens the account (or adds the locations to the customer's existing one, matched by
  email), moves the first monthly charge to 30 days after the payment, and switches the subscription to charge the
  saved card or bank account automatically, so from then on it is the same as a Checkout order (Billing page,
  pausing, grace period).

Before using it (test mode first):

1. Restricted key: **Subscriptions: Write** and **Invoices: Write** (step 3).
2. Webhook: add the `invoice.paid` event (step 4).
3. Settings → Billing → Subscriptions and emails → **Manage invoices sent to customers**: if an invoice is still
   unpaid **30 days** after its due date, **cancel the subscription** (`UNPAID_CANCEL_DAYS` in
   `worker/invoices.js`). The subscription's first monthly charge is set past that date, so an invoice nobody pays
   never turns into a monthly charge.
4. Try it with a test key: send yourself an invoice, pay it with a test card, and check that the account opens and
   the subscription shows its first charge 30 days later.
