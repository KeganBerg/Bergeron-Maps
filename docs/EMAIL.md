# Emails

What the app and site send, and the one-time setup that makes those emails arrive and look right.

## What sends email today

| Email | Sent by | From | Notes |
| --- | --- | --- | --- |
| Sign-in link and code (existing person), in the person's language | Supabase Auth, **Magic Link** template (`supabase/email-templates/`, pasted into the Supabase dashboard) | Bergeron Maps &lt;noreply@bergeronmaps.com&gt;, through Resend (Supabase custom SMTP, set up 2026-11-24 with section 1) | Reaches any address. |
| Sign-in link and code (first sign-in for an email) | Supabase Auth, **Confirm signup** template | same | Same flow; Supabase picks this template the first time an email signs in. |
| Talk to us lead (purchase page) | The site's Worker (`worker/index.js`, `POST /api/contact`) through Resend | Bergeron Maps website &lt;noreply@bergeronmaps.com&gt; | Goes to bergeronmaps@gmail.com; press Reply to answer the visitor. Needs the `RESEND_API_KEY` secret in Cloudflare (section 5). Limited against bots (section 6). |
| Quote ("Request a quote" on the purchase page) | `worker/quote.js`, `POST /api/quote`, through Resend | Bergeron Maps website &lt;noreply@bergeronmaps.com&gt; | The quote goes to the customer (replies come to bergeronmaps@gmail.com) and a copy to bergeronmaps@gmail.com with the customer as reply-to. Only numbers the Worker checked go in the customer's email. Limited against bots (section 6). |
| Access given ("You now have access to Site Name") | The site's Worker (`worker/index.js`, `POST /api/access`) through Resend, right after **Give access** on Sites and people | Bergeron Maps &lt;noreply@bergeronmaps.com&gt; | In the language the manager picks under **Email language** (`src/i18n/emails.ts`); its link opens the app in that language (`?lang=`). Says where to go (the site link for one site) and how to sign in. The Worker checks the manager's own sign-in and that the person is on their team, and writes the email itself. Replies go to support@bergeronmaps.com. Uses the same `RESEND_API_KEY` as the form. At most 10 a minute per visitor (`worker/limits.js`). |
| Support ticket ("[Urgent] Ticket #482193: title (Company)") | The site's Worker (`worker/support.js`, `POST /api/support`) through Resend, when a manager sends **Open a support ticket** in Help and support | Bergeron Maps support &lt;noreply@bergeronmaps.com&gt; | New tickets and the manager's replies go to support@bergeronmaps.com, reply-to the manager. Our team's replies (written in the app) go to the manager, reply-to support@bergeronmaps.com. The Worker checks the manager's own sign-in (employees are refused). Files sent with a message are named in the email ("2 files: ..."), never attached; they open in the app. Same `RESEND_API_KEY`. At most 10 a minute per visitor (`worker/limits.js`). |
| Scheduled maintenance ("Scheduled maintenance on Sunday, December 13") | The site's Worker (`worker/maintenance.js`, `POST /api/maintenance`) through Resend's batch call, when an admin schedules a window in All accounts > Maintenance | Bergeron Maps &lt;noreply@bergeronmaps.com&gt; | One email per account lead and manager of every company, in the language they use the app in, with the day and times in Eastern Time (SLA section 4.2 promises 48 hours' notice). At most 50 a day, to leave room in Resend's free 100 a day for sign-in emails; the daily cron sends the rest. Nobody gets the same one twice (`maintenance_emails`). Needs `RESEND_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. |
| Order notices to the company ("New order paid: Company", payment failed, canceled, refund, dispute) | The site's Worker (`worker/stripe.js`, `POST /api/stripe-webhook`) on Stripe's signed events | Bergeron Maps orders &lt;noreply@bergeronmaps.com&gt; | Goes to bergeronmaps@gmail.com only, never to customers. Test-mode events start with "Test:". Setup in `docs/STRIPE.md`. |
| Customer billing emails ("Welcome to Bergeron Maps", "Your new Bergeron Maps location is ready", "Payment overdue: 3 days left", "Your service is paused", the contract term reminders, "Your Bergeron Maps order isn't finished") | The site's Worker: `worker/accounts.js` and `worker/welcome.js` on the order and pause webhooks, `worker/grace.js` and `worker/term.js` once a day, `worker/abandoned.js` when a Checkout page expires | Bergeron Maps &lt;noreply@bergeronmaps.com&gt; | Go to the buyer or the Stripe customer's billing email; replies go to support@bergeronmaps.com. In the buyer's language: the purchase page sends the language of the site pages they came from (`/es/` and the rest), and an order from the app's Billing page sends the lead's app language; Stripe keeps it on the order as `lang`. The overdue and paused emails link to Stripe's page for the open invoice. The welcome and new-location buttons sign the owner straight in once (one-time link, no "Finish signing in" press). |

Every email a customer gets is built from the same parts (`worker/emailParts.js`): a heading, a greeting by first
name when we know it, one black button, a grey box for the facts, the same "We are here to help" section (phone,
support email, reply), a sign-off from the team, and a hidden preview line for the inbox. The words for the billing
emails, the help section and the sign-off are in `src/i18n/customerEmails/`, one file per language; the sign-in,
access and maintenance words stay in `src/i18n/emails.ts`. The plain-text copy is written from the same HTML.

Not sent by email (shown in the app only): manager access requests, access removed or moved (offboarding and
transfers), changes to someone's existing access, new account set up. **Copy invite message** on Sites and
people is still there for sending it another way, and is the fallback if the email can't be sent.

## 1. Send sign-in emails from bergeronmaps.com (required)

Supabase's built-in email only delivers to members of your Supabase team and only a few per hour, so
managers and employees outside the team never get a link. Use a sending service. Resend has a free plan
(3,000 emails a month) and works with Supabase:

1. Create a Resend account at resend.com with bergeronmaps@gmail.com.
2. **Domains → Add domain** → `bergeronmaps.com`. Resend shows 3–4 DNS records (a DKIM TXT record named
   `resend._domainkey`, and an MX and SPF TXT record on the `send` subdomain).
3. Add the records in Cloudflare (the domain's DNS moved there from Porkbun on 2026-11-24). If Resend offers
   **Auto configure** / **Sign in to Cloudflare**, use it. Otherwise: Cloudflare dashboard → **bergeronmaps.com →
   DNS → Records → Add record**, and copy each record's type, name and value exactly as Resend shows it (for
   the MX record also its priority). Leave the existing `fwd1/fwd2.porkbun.com` MX records and the
   `v=spf1 include:_spf.porkbun.com ~all` TXT record alone (they run your email forwarding; Resend's records
   are on the `send` subdomain, so nothing conflicts).
4. Back in Resend, press **Verify**. When it says Verified, go to **API Keys → Create API key** (sending access).
5. Supabase dashboard → **Authentication → Emails → SMTP Settings** → turn on **Enable custom SMTP**:
   - Sender email: `noreply@bergeronmaps.com`, Sender name: `Bergeron Maps`
   - Host `smtp.resend.com`, Port `465`, Username `resend`, Password: the API key from step 4.
6. **Authentication → Rate Limits**: raise **emails sent per hour** to about 60.

## 2. Add a DMARC record (recommended)

In Cloudflare → **DNS → Records → Add record**: type TXT, name `_dmarc`, content:

```
v=DMARC1; p=none; rua=mailto:bergeronmaps@gmail.com
```

Gmail and Outlook trust mail more from domains with DMARC. After a few weeks of clean reports you can change
`p=none` to `p=quarantine`.

## 3. Branded email templates

Do this **after the app update with "Finish signing in" is live** (the new links need it).

Supabase dashboard → **Authentication → Emails → Templates**:

- **Magic Link**: Subject `Sign in to Bergeron Maps`. Body: paste all of
  [`supabase/email-templates/magic-link.html`](../supabase/email-templates/magic-link.html).
- **Confirm signup**: the same subject, and paste all of
  [`supabase/email-templates/confirm-signup.html`](../supabase/email-templates/confirm-signup.html).

Both bodies are generated from `src/i18n/emails.ts` (`src/i18n/emailTemplates.ts`), so they come out in the
person's language: the app keeps it in their user metadata (`lang`), and the template picks that block, English when
there is none. Supabase's Preview doesn't run that choice, so it shows the template code and the first block. The
subject stays English because Supabase allows only 255 characters there. Change the words in `emails.ts`, run
`UPDATE_EMAILS=1 npx vitest run src/i18n/emailTemplates.test.ts`, and paste the files again.

Then **Authentication → Providers → Email**: keep **Confirm email** on, and set **Email OTP Length** to `6`.

What the new emails fix:

- Work email systems (Outlook "Safe Links" and similar) open links to scan them, which used up the old
  one-time link before the person clicked it. The new link opens the app and waits for **Finish signing
  in**, so a scan doesn't use it.
- The link now works in any browser or device, not only the one that asked for it.
- When the sign-in page that asked for the email is still open in the same browser, pressing the link
  signs the person in back in that tab, with no extra press (`src/cloud/linkHandoff.ts`). The tab the
  email opened says "You're signed in, you can close this tab". A scanner opens links in its own
  browser, where no sign-in tab answers, so it still only reaches **Finish signing in**. Only a tab
  that sent a sign-in email answers, and it signs in only if the link is for the address it asked for
  (checked on a side client first, `signInWithEmailLink` in `src/cloud/client.ts`), so a link someone
  else sends can't sign this browser into their account.
- Each email also has a 6-digit code to type on the "Check your email" screen, for when the link won't open.
  That screen comes back after the page reloads, for the hour the code lasts (`src/cloud/sentEmail.ts`):
  phones often reload the page when the person returns from the mail app with the code.
- Our logo and name instead of Supabase's plain text, and no client names.

## 4. Check it

1. Sign in at bergeronmaps.com/app with a Gmail plus-address (e.g. `yourname+emailtest@gmail.com`) and an
   Outlook.com or Hotmail address.
2. Both should land in the inbox, from **Bergeron Maps &lt;noreply@bergeronmaps.com&gt;**, with the logo.
3. In Gmail open the email → **⋮ → Show original**: SPF, DKIM and DMARC should all say **PASS**.
4. Press **Sign in** in one email, and type the code from the other. Both should sign you in.

## 5. Website emails (quote and Talk to us)

The purchase page posts quotes to `/api/quote` and Talk to us to `/api/contact` on our own Worker, which emails them through Resend.
The Resend key is kept only in Cloudflare, once:

1. Resend → **API Keys → Create API key**: name `Website form`, **Sending access**, domain `bergeronmaps.com`.
   Copy the `re_…` key (it's shown once).
2. Cloudflare dashboard → **Workers & Pages → bergeron-maps → Settings → Variables and Secrets → Add**:
   type **Secret**, name `RESEND_API_KEY`, value the key. Press **Deploy**.
3. Send a test with Request a quote on bergeronmaps.com/get-your-map/. The quote arrives at the address you
   typed, and a copy arrives at the inbox with that address as the reply-to.

Until the secret exists, the form says it didn't go through and shows the email address instead. Deploys keep
the secret; it never goes in the repository or GitHub.

## 6. Bot protection on the website forms

Anyone can post the website's forms without signing in, and every email they send comes out of the same Resend
allowance as the sign-in, order and welcome emails (about 100 a day on the free plan). So the Worker limits them
before sending (`overFormLimit` in `worker/shared.js`):

- **Per minute** (Cloudflare rate limits in `wrangler.jsonc`, free, nothing to set up): 3 sends a minute from one
  visitor, 10 a minute from everyone together.
- **Per day** (the database counter in `supabase/migrations/20261130000000_form_daily_limit.sql`): at most 30
  Talk to us emails and 20 quotes a day (UTC). The Worker counts with `SUPABASE_SERVICE_ROLE_KEY`; without it, or if the
  database doesn't answer, the form still sends.
- **Unfinished checkouts**: anyone can open a Stripe Checkout page for any email, and each one Stripe closes
  unpaid would send the inbox lead and the buyer's reminder. Only 20 closed pages a day get those emails
  (`takeDailySend(..., 'checkout-expired')` in `worker/stripe.js`); the rest are skipped and logged.

- **Per person, per day** (`PERSON_DAILY_LIMIT` in `worker/shared.js`, same counter): one signed-in manager can
  send at most 40 "you've been given access" emails a day, and one customer at most 30 support ticket emails.
  Over that, the access email is skipped (the Team page's copy button still works) and the ticket stays in the
  app without its email. Our own support replies are never counted.

A visitor over a limit sees "Your request didn't go through. Please try again in a minute, or email us at
sales@bergeronmaps.com". The Worker log says "Form limit reached" each time. If real leads ever hit the daily
limit, raise `FORM_DAILY_LIMIT` in `worker/shared.js` (and check Resend's plan first).


## 7. Bot check on sign-in (Cloudflare Turnstile, free)

Anyone can type any address on the sign-in screen, and each press sends a real email through the same Resend
allowance (100 a day, 3,000 a month on the free plan). Supabase lets one computer ask 30 times every 5 minutes,
so without a check a script could use up the day's emails in under 20 minutes and nobody would get a sign-in
link until the next day. The sign-in screen therefore runs Cloudflare Turnstile (`src/cloud/botCheck.ts`):
most people never see it, and Turnstile shows a small tick box only when it is unsure. Supabase checks the
token before sending any sign-in email. The check is off until both halves below are done, **in this order**
(the other order stops every sign-in until the first half is live):

1. Cloudflare dashboard → **Turnstile** → **Add widget**. Name `Sign-in`, hostnames `bergeronmaps.com` and
   `bergeronmaps.workers.dev` (covers the test and preview addresses), widget mode **Managed**, pre-clearance **No**. Create. Keep the page
   open: it shows a **Site key** (public) and a **Secret key**.
2. GitHub → the repository → **Settings → Secrets and variables → Actions → Variables** → **New repository
   variable**: name `TURNSTILE_SITE_KEY`, value the **Site key**. Then **Actions → Deploy to Cloudflare → Run
   workflow** on `main`, and wait for it to finish green.
3. Open bergeronmaps.com/app/ in a private window and sign in once to check it still works.
4. Supabase dashboard → **Authentication → Attack Protection** (Bot and Abuse Protection) → turn on **Enable
   CAPTCHA protection**, provider **Turnstile**, paste the **Secret key**, **Save**.
5. Sign in once more in a private window.

To turn it off: switch off CAPTCHA protection in Supabase first, then delete the GitHub variable and deploy.
The welcome email's one-time link and the code typed from an email don't need the check (they don't send email).
