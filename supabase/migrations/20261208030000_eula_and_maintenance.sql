-- Two things the attorney's documents of 2026-12-07 ask the app to do:
--
-- 1. End User License Agreement: every signed-in person presses "I agree" once, and again when the
--    agreement changes (src/model/eula.ts has the version). The EULA's "End-user acceptance record"
--    lists what to keep, and says to keep no more than that: who (their user id), when (the time,
--    plus the time zone their device was set to), which version, which company and site they were
--    opening, and how they accepted. Nothing else about them is stored here.
--
-- 2. Scheduled maintenance (SLA section 4): Bergeron Maps admins put a maintenance window in All
--    accounts. Everyone signed in sees a quiet notice before and during it, and the Worker emails
--    account leads and managers (worker/maintenance.js) at least 48 hours ahead, as the SLA promises.

-- 1. EULA acceptances ---------------------------------------------------------------------------------

create table public.eula_acceptances (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  version text not null check (length(version) between 1 and 40),
  accepted_at timestamptz not null default now(),
  -- The device's own time zone name (e.g. America/New_York), so the time can be read as they saw it.
  time_zone text not null check (length(time_zone) between 1 and 64),
  -- The company and site the person was opening when they agreed. Kept when one is deleted, as empty.
  company_id uuid references public.companies (id) on delete set null,
  site_id uuid references public.facilities (id) on delete set null,
  method text not null check (method in ('app_button')),
  unique (user_id, version)
);

alter table public.eula_acceptances enable row level security;
revoke all on public.eula_acceptances from anon, authenticated;
grant select on public.eula_acceptances to authenticated;
create policy eula_acceptances_read on public.eula_acceptances for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin());

-- The "I agree" button. The company and site are kept only when the person really belongs to them,
-- so a record can never claim someone agreed on behalf of a company they aren't in. Pressing it
-- twice keeps the first time.
create or replace function public.accept_eula(p_version text, p_time_zone text, p_company uuid, p_site uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_company uuid;
  v_site uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_version is null or length(trim(p_version)) not between 1 and 40 then raise exception 'Unknown version'; end if;
  if p_company is not null and (public.is_platform_admin() or exists (
    select 1 from memberships m where m.company_id = p_company and m.user_id = auth.uid()
  )) then
    v_company := p_company;
  end if;
  if v_company is not null and p_site is not null
    and exists (select 1 from facilities f where f.id = p_site and f.company_id = v_company) then
    v_site := p_site;
  end if;
  insert into eula_acceptances (user_id, version, time_zone, company_id, site_id, method)
  values (
    auth.uid(),
    trim(p_version),
    coalesce(nullif(left(trim(coalesce(p_time_zone, '')), 64), ''), 'unknown'),
    v_company,
    v_site,
    'app_button'
  )
  on conflict (user_id, version) do nothing;
end;
$$;

revoke execute on function public.accept_eula(text, text, uuid, uuid) from public, anon;
grant execute on function public.accept_eula(text, text, uuid, uuid) to authenticated;

-- 2. Maintenance windows ------------------------------------------------------------------------------

create table public.maintenance_windows (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '24 hours')
);
create index maintenance_windows_upcoming on public.maintenance_windows (ends_at);

-- Who was emailed about which window, so nobody gets the same email twice and the Worker can send the
-- rest the next day when there are more people than the day's email budget (worker/maintenance.js).
create table public.maintenance_emails (
  window_id uuid not null references public.maintenance_windows (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (window_id, user_id)
);
create index maintenance_emails_sent on public.maintenance_emails (sent_at);

alter table public.maintenance_windows enable row level security;
alter table public.maintenance_emails enable row level security;
revoke all on public.maintenance_windows, public.maintenance_emails from anon, authenticated;
grant select, insert, delete on public.maintenance_windows to authenticated;
grant select on public.maintenance_emails to authenticated;

-- Everyone signed in reads the windows that haven't ended (for the notice); admins read them all.
create policy maintenance_windows_read on public.maintenance_windows for select to authenticated
  using (ends_at > now() or public.is_platform_admin());
create policy maintenance_windows_add on public.maintenance_windows for insert to authenticated
  with check (public.is_platform_admin() and created_by = auth.uid() and starts_at > now());
create policy maintenance_windows_cancel on public.maintenance_windows for delete to authenticated
  using (public.is_platform_admin());
create policy maintenance_emails_read on public.maintenance_emails for select to authenticated
  using (public.is_platform_admin());

-- For the Worker only (service role): the account leads and managers of every company who haven't
-- been emailed about this window yet, with the language they use the app in (their user metadata,
-- src/cloud/rememberLanguage.ts). Paused companies have no members while paused, so they get none.
create or replace function public.maintenance_recipients(p_window uuid)
returns table (user_id uuid, email text, lang text)
language sql stable security definer set search_path = public as $$
  select distinct on (u.id) u.id, lower(u.email), coalesce(u.raw_user_meta_data ->> 'lang', 'en')
  from memberships m
  join auth.users u on u.id = m.user_id
  where m.role in ('owner', 'manager')
    and u.email is not null
    and not exists (select 1 from maintenance_emails e where e.window_id = p_window and e.user_id = u.id)
  order by u.id;
$$;

revoke execute on function public.maintenance_recipients(uuid) from public, anon, authenticated;
grant execute on function public.maintenance_recipients(uuid) to service_role;
