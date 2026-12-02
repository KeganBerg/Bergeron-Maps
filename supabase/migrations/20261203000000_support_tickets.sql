-- Support tickets kept in the app (Kegan, 2026-12-02): a manager sees the tickets they sent as an email
-- style thread under Help and support, with a red count of replies they haven't read, and our team
-- answers from All accounts > Support tickets. The Worker still emails each new ticket and each reply
-- (worker/support.js), so nobody has to sit in the app to notice one.
--
-- Who sees what: a ticket is the person's who opened it, and Bergeron Maps admins'. Nobody else, not
-- even the rest of their company, reads it, because a ticket can hold things said in confidence.
-- Every write goes through the functions below; the tables take no direct writes from the app.

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  -- Six digits, shown as "Ticket #482193": easy to read out on a phone call.
  number text not null unique check (number ~ '^[1-9][0-9]{5}$'),
  company_id uuid not null references public.companies (id) on delete cascade,
  site_id uuid references public.facilities (id) on delete set null,
  created_by uuid not null references auth.users (id) on delete cascade,
  -- Who to email when our team replies. Shown to Bergeron Maps admins only, never searchable.
  email text not null,
  topic text not null check (length(topic) between 1 and 80),
  urgency text not null default 'Normal' check (urgency in ('Normal', 'Soon', 'Urgent')),
  subject text not null check (length(subject) between 1 and 120),
  -- open: waiting on our team; answered: waiting on the customer; closed: done (either side can reopen by replying).
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  -- When each side last opened the thread, for the red counts.
  customer_seen_at timestamptz not null default now(),
  support_seen_at timestamptz
);
create index support_tickets_mine on public.support_tickets (created_by, last_message_at desc);
create index support_tickets_recent on public.support_tickets (last_message_at desc);

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  from_support boolean not null,
  -- The admin's address is never shown to the customer: their side reads "Bergeron Maps support".
  author uuid references auth.users (id) on delete set null,
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index support_messages_thread on public.support_messages (ticket_id, created_at);

alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.support_tickets, public.support_messages from anon, authenticated;
grant select on public.support_tickets, public.support_messages to authenticated;

create policy support_tickets_read on public.support_tickets for select to authenticated
  using (created_by = auth.uid() or public.is_platform_admin());
create policy support_messages_read on public.support_messages for select to authenticated
  using (exists (
    select 1 from public.support_tickets t
    where t.id = ticket_id and (t.created_by = auth.uid() or public.is_platform_admin())
  ));

-- A new ticket with its first message. Owners and company-wide or site managers of the company may
-- open one (the same people who see Help's ticket button); employees ask their manager instead.
-- Returns the ticket's id and number for the confirmation and the Worker's email.
create or replace function public.open_support_ticket(
  p_company uuid, p_site uuid, p_topic text, p_urgency text, p_subject text, p_body text
)
returns table (id uuid, number text)
language plpgsql security definer set search_path = public as $$
declare
  v_email text;
  v_number text;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not (public.is_platform_admin() or exists (
    select 1 from memberships m
    where m.company_id = p_company and m.user_id = auth.uid() and m.role in ('owner', 'manager')
  )) then
    raise exception 'Only managers can open a support ticket';
  end if;
  if p_site is not null and not exists (select 1 from facilities f where f.id = p_site and f.company_id = p_company) then
    raise exception 'That site is not in this company';
  end if;
  if length(trim(coalesce(p_body, ''))) < 10 then raise exception 'Tell us a little more'; end if;
  -- A busy person can't flood the inbox: 20 tickets a day each is far more than anyone needs.
  if (select count(*) from support_tickets t where t.created_by = auth.uid() and t.created_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many tickets today. Call us instead.';
  end if;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  loop
    v_number := (100000 + floor(random() * 900000))::int::text;
    exit when not exists (select 1 from support_tickets t where t.number = v_number);
  end loop;
  insert into support_tickets (number, company_id, site_id, created_by, email, topic, urgency, subject)
  values (v_number, p_company, p_site, auth.uid(), v_email, left(trim(p_topic), 80),
          case when p_urgency in ('Normal', 'Soon', 'Urgent') then p_urgency else 'Normal' end,
          left(trim(p_subject), 120))
  returning support_tickets.id into v_id;
  insert into support_messages (ticket_id, from_support, author, body)
  values (v_id, false, auth.uid(), left(trim(p_body), 4000));
  return query select v_id, v_number;
end $$;

-- A reply in the thread. A Bergeron Maps admin answers as support (the ticket becomes "answered");
-- the person who opened it answers as themselves (it becomes "open" again, even if it was closed).
-- Returns true when it was support who replied, so the app knows whom the Worker should email.
create or replace function public.reply_support_ticket(p_ticket uuid, p_body text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  t support_tickets%rowtype;
  v_support boolean := public.is_platform_admin();
begin
  select * into t from support_tickets where id = p_ticket;
  if not found or not (v_support or t.created_by = auth.uid()) then raise exception 'Ticket not found'; end if;
  -- An admin who opened their own test ticket replies as the customer, so the thread still reads right.
  if t.created_by = auth.uid() then v_support := false; end if;
  if length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Write a reply first'; end if;
  if (select count(*) from support_messages m where m.author = auth.uid() and m.created_at > now() - interval '1 day') >= 200 then
    raise exception 'Too many replies today';
  end if;
  insert into support_messages (ticket_id, from_support, author, body)
  values (p_ticket, v_support, auth.uid(), left(trim(p_body), 4000));
  update support_tickets set
    status = case when v_support then 'answered' else 'open' end,
    last_message_at = now(),
    customer_seen_at = case when v_support then customer_seen_at else now() end,
    support_seen_at = case when v_support then now() else support_seen_at end
  where id = p_ticket;
  return v_support;
end $$;

-- Opening a thread marks it read for whoever opened it.
create or replace function public.mark_support_ticket_seen(p_ticket uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update support_tickets set customer_seen_at = now() where id = p_ticket and created_by = auth.uid();
  if public.is_platform_admin() then
    update support_tickets set support_seen_at = now() where id = p_ticket and created_by <> auth.uid();
  end if;
end $$;

-- Either side can close a ticket when it's done; a new reply opens it again.
create or replace function public.close_support_ticket(p_ticket uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update support_tickets set status = 'closed'
  where id = p_ticket and (created_by = auth.uid() or public.is_platform_admin());
  if not found then raise exception 'Ticket not found'; end if;
end $$;

-- The red counts: support replies the person hasn't read yet (on their own tickets), and for Bergeron
-- Maps admins, the tickets waiting on our team (a customer message newer than our last look).
create or replace function public.support_unread()
returns table (replies int, waiting int)
language sql stable security definer set search_path = public as $$
  select
    (select count(*)::int from support_messages m join support_tickets t on t.id = m.ticket_id
      where t.created_by = auth.uid() and m.from_support and m.created_at > t.customer_seen_at),
    case when public.is_platform_admin() then
      (select count(*)::int from support_tickets t
        where t.status = 'open' and t.created_by <> auth.uid()
          and (t.support_seen_at is null or t.last_message_at > t.support_seen_at))
    else 0 end
$$;

revoke all on function public.open_support_ticket(uuid, uuid, text, text, text, text) from public, anon;
revoke all on function public.reply_support_ticket(uuid, text) from public, anon;
revoke all on function public.mark_support_ticket_seen(uuid) from public, anon;
revoke all on function public.close_support_ticket(uuid) from public, anon;
revoke all on function public.support_unread() from public, anon;
grant execute on function public.open_support_ticket(uuid, uuid, text, text, text, text) to authenticated;
grant execute on function public.reply_support_ticket(uuid, text) to authenticated;
grant execute on function public.mark_support_ticket_seen(uuid) to authenticated;
grant execute on function public.close_support_ticket(uuid) to authenticated;
grant execute on function public.support_unread() to authenticated;

-- "support" (#/support, our team's page) and "tickets" (#/tickets/<id>, the link in a reply email)
-- are app pages now, so no site may use them as its link name. Same list as APP_PAGES in
-- src/model/appPages.ts (appPages.test.ts checks it).
create or replace function public.unique_slug(p_name text, p_except uuid default null)
returns text
language plpgsql security definer set search_path = public as $$
declare base text := trim(both '-' from left(public.slugify(p_name), 46)); s text; n int := 1;
begin
  if base in ('edit', 'view', 'team', 'site', 'admin', 'login', 'locations', 'billing', 'training', 'support', 'tickets') then
    base := base || '-site';
  end if;
  s := base;
  while exists (select 1 from public.facilities where slug = s and id is distinct from p_except) loop
    n := n + 1;
    s := base || '-' || n;
  end loop;
  return s;
end $$;
revoke execute on function public.unique_slug(text, uuid) from public, anon, authenticated;

-- A site that already took one of the names keeps working at support-site or tickets-site.
update public.facilities set slug = public.unique_slug(slug, id) where slug in ('support', 'tickets');
alter table public.facilities drop constraint if exists facilities_slug_check;
alter table public.facilities add constraint facilities_slug_check
  check (slug ~ '^[a-z0-9]([a-z0-9-]{0,48}[a-z0-9])?$' and slug not in ('edit', 'view', 'team', 'site', 'admin', 'login', 'locations', 'billing', 'training', 'support', 'tickets'));
