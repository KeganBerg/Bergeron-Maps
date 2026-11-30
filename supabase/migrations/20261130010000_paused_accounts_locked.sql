-- Audit 2026-11-30: a paused company is fully locked, and the Worker can tell when a pause or
-- resume actually changed something.
--
-- 1. join_site refused nothing for a paused company. Pausing moves every membership aside
--    (20261124030000_paid_accounts.sql), but anyone who still knew a site code could join again as
--    an employee and see the company's maps while it was unpaid. Now the code is refused.
-- 2. set_account_paused answered the company id even when the company was already paused, so the
--    Worker emailed "Your service is paused" again for every later Stripe event about the same
--    customer (unpaid, then canceled, then webhook retries). It now also answers whether anything
--    changed, and the Worker emails only then.

create or replace function public.join_site(p_code text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare f public.facilities; m public.memberships;
begin
  if auth.uid() is null then raise exception 'Please sign in first.' using errcode = '42501'; end if;
  -- One code check at a time per person, so parallel requests can't slip past the limit.
  perform pg_advisory_xact_lock(hashtextextended('join_site:' || auth.uid()::text, 0));
  if (select count(*) from public.join_attempts where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many wrong codes. Wait an hour, or ask your manager to add your email instead.' using errcode = '54000';
  end if;
  select * into f from public.facilities where join_code = upper(replace(trim(coalesce(p_code, '')), ' ', ''));
  if f.id is null then
    insert into public.join_attempts (user_id) values (auth.uid());
    delete from public.join_attempts where at < now() - interval '1 day';
    return null;
  end if;
  if public.is_platform_admin() then
    raise exception 'You’re signed in as a Bergeron Maps admin, so you already have every site. To see what an employee sees, sign in with a different email.'
      using errcode = '22023';
  end if;
  -- A paused company (payment stopped) has no members until it pays, so its site codes let
  -- nobody back in either. Not counted as a wrong try: the code is real.
  if exists (select 1 from public.companies where id = f.company_id and paused_at is not null) then
    raise exception 'This site is paused right now, so it can''t be joined. Ask your manager.' using errcode = '42501';
  end if;
  select * into m from public.memberships where company_id = f.company_id and user_id = auth.uid();
  if m.id is null then
    insert into public.memberships (company_id, user_id, role, facility_ids) values (f.company_id, auth.uid(), 'employee', array[f.id]);
  elsif m.facility_ids is not null and not (f.id = any (m.facility_ids)) then
    -- A membership has one role for all its sites, so adding a site here would
    -- make a site manager a manager of this site too.
    if m.role <> 'employee' then
      raise exception 'You already manage other sites in this company. Ask an owner or regional manager to add this site to your access.'
        using errcode = '42501';
    end if;
    update public.memberships set facility_ids = facility_ids || f.id where id = m.id;
  end if;
  perform public.log_action(f.company_id, 'site.joined_with_code', f.id::text);
  return f.id;
end $$;


-- The return type changes (a uuid becomes a row with "changed"), which "create or replace" can't do.
drop function if exists public.set_account_paused(text, boolean);
create function public.set_account_paused(p_customer text, p_paused boolean)
returns table (company_id uuid, changed boolean)
language plpgsql security definer set search_path = public as $$
declare co public.companies; gone uuid;
begin
  select * into co from public.companies where stripe_customer_id = p_customer;
  if co.id is null then return; end if;
  if p_paused and co.paused_at is null then
    insert into public.paused_memberships select * from public.memberships where memberships.company_id = co.id on conflict do nothing;
    insert into public.paused_invitations select * from public.invitations where invitations.company_id = co.id on conflict do nothing;
    delete from public.invitations where invitations.company_id = co.id;
    for gone in delete from public.memberships where memberships.company_id = co.id returning user_id loop
      perform public.end_sessions(gone);
    end loop;
    update public.companies set paused_at = now() where id = co.id;
    perform public.log_action(co.id, 'company.paused', co.id::text, '{}');
    return query select co.id, true;
  elsif not p_paused and co.paused_at is not null then
    -- Anyone an admin added during the pause keeps that newer access.
    insert into public.memberships select * from public.paused_memberships where paused_memberships.company_id = co.id on conflict do nothing;
    insert into public.invitations select * from public.paused_invitations where paused_invitations.company_id = co.id on conflict do nothing;
    delete from public.paused_memberships where paused_memberships.company_id = co.id;
    delete from public.paused_invitations where paused_invitations.company_id = co.id;
    update public.companies set paused_at = null where id = co.id;
    perform public.log_action(co.id, 'company.resumed', co.id::text, '{}');
    return query select co.id, true;
  else
    -- Already in the asked-for state: nothing to do, and nothing to tell the customer.
    return query select co.id, false;
  end if;
end $$;

revoke execute on function public.set_account_paused(text, boolean) from public, anon, authenticated;
grant execute on function public.set_account_paused(text, boolean) to service_role;
-- Replacing a function keeps its grants; restated so this file stands on its own.
revoke execute on function public.join_site(text) from public, anon;
grant execute on function public.join_site(text) to authenticated;
