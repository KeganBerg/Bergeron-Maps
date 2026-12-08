-- Orders (2026-12-07): every paid Stripe Checkout is recorded once, and a second order from a
-- customer who already has a company adds locations to that company instead of opening another.
--
-- (a) companies.business_type and companies.lead_source: what the buyer picked on the purchase
--     page and where they came from (ad campaign tags or the site that sent them), for sales.
-- (b) orders: one row per paid Checkout page (its id is the key), so a repeated webhook can
--     never add the same locations twice. Only the Worker (service role) and Bergeron Maps
--     admins read it.
-- (c) provision_paid_order: opens a company for a first order (as provision_paid_account did),
--     or raises the site limit of the customer's existing company for a later one.

-- ------------------------------------------------------------------ (a)

alter table public.companies
  add column if not exists business_type text check (business_type is null or length(business_type) <= 40),
  add column if not exists lead_source text check (lead_source is null or length(lead_source) <= 300);

-- ------------------------------------------------------------------ (b)

create table if not exists public.orders (
  checkout_session text primary key,
  company_id uuid references public.companies (id) on delete set null,
  stripe_customer_id text not null,
  kind text not null check (kind in ('new', 'more_locations')),
  locations integer not null check (locations >= 1),
  business_type text check (business_type is null or length(business_type) <= 40),
  lead_source text check (lead_source is null or length(lead_source) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists orders_company_idx on public.orders (company_id);
alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
create policy orders_admin_read on public.orders for select to authenticated using (public.is_platform_admin());

-- ------------------------------------------------------------------ (c)

-- Answers (company_id, created, added): created for a new company, added for locations added to
-- an existing one, both false when this Checkout page was already recorded (a repeated webhook).
create or replace function public.provision_paid_order(p_session text, p_customer text, p_subscription text,
  p_company text, p_email text, p_locations integer, p_term integer default null,
  p_business_type text default null, p_lead_source text default null)
returns table (company_id uuid, created boolean, added boolean)
language plpgsql security definer set search_path = public as $$
declare c uuid; v_type text := nullif(left(trim(coalesce(p_business_type, '')), 40), '');
  v_source text := nullif(left(trim(coalesce(p_lead_source, '')), 300), '');
begin
  if coalesce(trim(p_session), '') = '' then raise exception 'Checkout session is missing.' using errcode = '22023'; end if;
  if p_locations is null or p_locations < 1 then raise exception 'At least 1 location.' using errcode = '22023'; end if;
  -- One webhook at a time per Checkout page, so two deliveries of the same event can't both add.
  perform pg_advisory_xact_lock(hashtext('provision_paid_order:' || p_session));
  select o.company_id into c from public.orders o where o.checkout_session = p_session;
  if found then
    return query select c, false, false;
    return;
  end if;

  select id into c from public.companies where stripe_customer_id = p_customer;
  if c is not null then
    -- A company with no limit (null) stays unlimited.
    update public.companies set max_sites = max_sites + p_locations where id = c and max_sites is not null;
    insert into public.orders (checkout_session, company_id, stripe_customer_id, kind, locations, business_type, lead_source)
    values (p_session, c, p_customer, 'more_locations', p_locations, v_type, v_source);
    perform public.log_action(c, 'company.locations_bought', c::text,
      jsonb_build_object('source', 'stripe', 'locations', p_locations));
    return query select c, false, true;
    return;
  end if;

  select r.company_id into c
  from public.provision_paid_account(p_customer, p_subscription, p_company, p_email, p_locations, p_term) r;
  update public.companies set business_type = v_type, lead_source = v_source where id = c;
  insert into public.orders (checkout_session, company_id, stripe_customer_id, kind, locations, business_type, lead_source)
  values (p_session, c, p_customer, 'new', p_locations, v_type, v_source);
  return query select c, true, false;
end $$;

revoke execute on function public.provision_paid_order(text, text, text, text, text, integer, integer, text, text)
  from public, anon, authenticated;
grant execute on function public.provision_paid_order(text, text, text, text, text, integer, integer, text, text)
  to service_role;
