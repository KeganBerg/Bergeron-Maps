-- Delete Company asks for the Stripe subscription to be cancelled first (Kegan, 2026-12-07):
-- deleting a company erases it from our database only, so Stripe would keep charging. The dialog
-- links the admin to the customer in the Stripe Dashboard, so it needs the company's Stripe
-- customer id, which only the Worker and Bergeron Maps admins may see (migration 20261202020000).
-- Answers null for a company that was not opened by an order, or for anyone who is not an admin.
create or replace function public.admin_stripe_customer(p_company uuid)
returns text
language sql stable security definer set search_path = public as $$
  select c.stripe_customer_id from public.companies c where c.id = p_company and public.is_platform_admin();
$$;

revoke execute on function public.admin_stripe_customer(uuid) from public, anon;
grant execute on function public.admin_stripe_customer(uuid) to authenticated;
