-- Security audit 2026-12-02: the company's Stripe customer and subscription ids are for the Worker
-- (service role) and Bergeron Maps admins only. Before this, every member of a company, employees
-- included, could read them. Nobody in the app needs them: the account lead's Billing page asks
-- the Worker, which checks the lead and reads them with the service role (worker/billing.js).
-- The app's own reads name their columns (src/cloud/session.ts, TeamPage.tsx, CompanySetupPage.tsx).
revoke select on public.companies from anon, authenticated;
grant select (id, name, created_at, created_by, max_sites, contract_term_months, paused_at)
  on public.companies to authenticated;
