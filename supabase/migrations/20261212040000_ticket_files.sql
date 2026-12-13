-- Files on support tickets (Kegan, 2026-12-12): a screenshot or a PDF often says more than a paragraph.
-- A new ticket or a reply can carry up to 3 files, each a picture (PNG, JPG, WebP, GIF) or a PDF of at
-- most 5 MB. Storage is small on purpose (the Supabase free plan has 1 GB for everything):
--
--   * Each company has 25 MB for ticket files, apart from its map picture space. A new file is
--     refused once the company's stored ticket files reach it (so it can go over by at most one file).
--   * Each person may add 20 files a day.
--   * Files on a ticket that has been closed for 90 days are deleted, and so are files that were
--     uploaded but never attached (a ticket that failed to send). Bergeron Maps admins' browsers do
--     this once a day from All accounts (old_ticket_files, src/cloud/ticketFiles.ts).
--   * Admins are never refused, so our team can always answer with a file.
--
-- Who sees a file: the same people who read the ticket, its creator and Bergeron Maps admins. The
-- bucket is private, and the app opens a file with a short-lived signed link.
--
-- Files are uploaded first, to <company id>/<random id>.<ext>, then named in open_support_ticket or
-- reply_support_ticket, which checks each one is the caller's own fresh upload in that company's folder
-- and records it in support_files. Size and type are read from what Storage stored, not from the app.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ticket-files', 'ticket-files', false, 5242880,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table public.support_files (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  message_id uuid not null references public.support_messages (id) on delete cascade,
  -- Where the file is stored in the ticket-files bucket: <company id>/<random id>.<ext>.
  path text not null unique,
  -- The file's name on the sender's device, shown in the thread.
  name text not null check (length(name) between 1 and 120),
  size bigint not null,
  type text not null,
  created_at timestamptz not null default now()
);
create index support_files_message on public.support_files (message_id);
create index support_files_ticket on public.support_files (ticket_id);

alter table public.support_files enable row level security;
revoke all on public.support_files from anon, authenticated;
grant select on public.support_files to authenticated;
create policy support_files_read on public.support_files for select to authenticated
  using (exists (
    select 1 from public.support_tickets t
    where t.id = ticket_id and (t.created_by = auth.uid() or public.is_platform_admin())
  ));

-- The company's ticket files allowance, in bytes. Change it here (a new migration) if 25 MB is too small.
create or replace function public.ticket_files_limit()
returns bigint language sql immutable as $$ select 25::bigint * 1048576 $$;
revoke all on function public.ticket_files_limit() from public, anon;

-- Bytes of ticket files a company has stored. Storage records each file's size in its metadata.
create or replace function public.company_ticket_file_bytes(p_company uuid)
returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
  from storage.objects o
  where o.bucket_id = 'ticket-files' and o.name like p_company::text || '/%'
$$;
revoke all on function public.company_ticket_file_bytes(uuid) from public, anon, authenticated;

-- True when the signed-in person may add a file to this company's ticket folder: admins always; the
-- company's owners and managers (who open tickets) and anyone with a ticket in it (to reply), while
-- the company has room and they have added fewer than 20 files today.
create or replace function public.can_add_ticket_file(p_folder text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() or (
    auth.uid() is not null
    and exists (
      select 1 from public.companies c
      where c.id::text = p_folder
        and (
          exists (select 1 from public.memberships m
                  where m.company_id = c.id and m.user_id = auth.uid() and m.role in ('owner', 'manager'))
          or exists (select 1 from public.support_tickets t where t.company_id = c.id and t.created_by = auth.uid())
        )
        and public.company_ticket_file_bytes(c.id) < public.ticket_files_limit()
    )
    and (select count(*) from storage.objects o
         where o.bucket_id = 'ticket-files' and o.owner = auth.uid() and o.created_at > now() - interval '1 day') < 20
  )
$$;
revoke all on function public.can_add_ticket_file(text) from public, anon;
grant execute on function public.can_add_ticket_file(text) to authenticated;

-- How much of the company's ticket file space is used, so the app can say why a file was refused.
create or replace function public.ticket_file_space(p_company uuid)
returns table (used_bytes bigint, limit_bytes bigint, added_today int)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return query select
    public.company_ticket_file_bytes(p_company),
    public.ticket_files_limit(),
    (select count(*)::int from storage.objects o
      where o.bucket_id = 'ticket-files' and o.owner = auth.uid() and o.created_at > now() - interval '1 day');
end $$;
revoke all on function public.ticket_file_space(uuid) from public, anon;
grant execute on function public.ticket_file_space(uuid) to authenticated;

drop policy if exists ticket_files_add on storage.objects;
create policy ticket_files_add on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ticket-files'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp|gif|pdf)$'
    and public.can_add_ticket_file((storage.foldername(name))[1])
  );

-- Readable by whoever uploaded it (until it is attached, and after), the ticket's creator, and admins.
create or replace function public.can_read_ticket_file(p_name text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() or exists (
    select 1 from public.support_files f join public.support_tickets t on t.id = f.ticket_id
    where f.path = p_name and t.created_by = auth.uid()
  )
$$;
revoke all on function public.can_read_ticket_file(text) from public, anon;
grant execute on function public.can_read_ticket_file(text) to authenticated;

drop policy if exists ticket_files_read on storage.objects;
create policy ticket_files_read on storage.objects for select to authenticated
  using (bucket_id = 'ticket-files' and (owner = auth.uid() or public.can_read_ticket_file(name)));

drop policy if exists ticket_files_admin_delete on storage.objects;
create policy ticket_files_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'ticket-files' and public.is_platform_admin());

-- Records the files named for a new message, after checking each one. p_files is a JSON list of
-- {"path": "...", "name": "..."}; an empty list adds nothing.
create or replace function public.attach_ticket_files(p_ticket uuid, p_message uuid, p_files jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_company text := (select company_id::text from support_tickets where id = p_ticket);
  f jsonb;
  o storage.objects%rowtype;
begin
  if p_files is null or jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) = 0 then return; end if;
  if jsonb_array_length(p_files) > 3 then raise exception 'Up to 3 files on each message'; end if;
  for f in select * from jsonb_array_elements(p_files) loop
    select * into o from storage.objects
    where bucket_id = 'ticket-files' and name = f ->> 'path';
    if not found or o.owner is distinct from auth.uid() or split_part(o.name, '/', 1) <> v_company
       or o.created_at < now() - interval '1 day' then
      raise exception 'That file isn''t one you just added';
    end if;
    if exists (select 1 from support_files s where s.path = o.name) then
      raise exception 'That file is already on a ticket';
    end if;
    insert into support_files (ticket_id, message_id, path, name, size, type)
    values (p_ticket, p_message, o.name,
            left(coalesce(nullif(trim(regexp_replace(f ->> 'name', '[\r\n/\\]+', ' ', 'g')), ''), 'File'), 120),
            coalesce((o.metadata ->> 'size')::bigint, 0),
            coalesce(o.metadata ->> 'mimetype', 'application/octet-stream'));
  end loop;
end $$;
revoke all on function public.attach_ticket_files(uuid, uuid, jsonb) from public, anon, authenticated;

-- open_support_ticket and reply_support_ticket as in 20261203000000, plus their files. The old
-- versions are replaced (not overloaded) so a call without files still finds exactly one function.
drop function if exists public.open_support_ticket(uuid, uuid, text, text, text, text);
create or replace function public.open_support_ticket(
  p_company uuid, p_site uuid, p_topic text, p_urgency text, p_subject text, p_body text,
  p_files jsonb default '[]'::jsonb
)
returns table (id uuid, number text)
language plpgsql security definer set search_path = public as $$
declare
  v_email text;
  v_number text;
  v_id uuid;
  v_message uuid;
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
  values (v_id, false, auth.uid(), left(trim(p_body), 4000))
  returning support_messages.id into v_message;
  perform public.attach_ticket_files(v_id, v_message, p_files);
  return query select v_id, v_number;
end $$;

drop function if exists public.reply_support_ticket(uuid, text);
create or replace function public.reply_support_ticket(p_ticket uuid, p_body text, p_files jsonb default '[]'::jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  t support_tickets%rowtype;
  v_support boolean := public.is_platform_admin();
  v_message uuid;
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
  values (p_ticket, v_support, auth.uid(), left(trim(p_body), 4000))
  returning support_messages.id into v_message;
  perform public.attach_ticket_files(p_ticket, v_message, p_files);
  update support_tickets set
    status = case when v_support then 'answered' else 'open' end,
    last_message_at = now(),
    customer_seen_at = case when v_support then customer_seen_at else now() end,
    support_seen_at = case when v_support then now() else support_seen_at end
  where id = p_ticket;
  return v_support;
end $$;

revoke all on function public.open_support_ticket(uuid, uuid, text, text, text, text, jsonb) from public, anon;
revoke all on function public.reply_support_ticket(uuid, text, jsonb) from public, anon;
grant execute on function public.open_support_ticket(uuid, uuid, text, text, text, text, jsonb) to authenticated;
grant execute on function public.reply_support_ticket(uuid, text, jsonb) to authenticated;

-- Admins: ticket files to delete. Files on tickets closed for 90 days lose their record here (the
-- thread stops listing them), and files never attached to a message and over a day old are listed
-- too. The app then deletes them from Storage; any it fails to delete have no record any more, so the
-- next run lists them again.
create or replace function public.old_ticket_files()
returns setof text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only Bergeron Maps admins can clear old ticket files.' using errcode = '42501';
  end if;
  delete from support_files f using support_tickets t
  where t.id = f.ticket_id and t.status = 'closed' and t.last_message_at < now() - interval '90 days';
  return query
    select o.name from storage.objects o
    where o.bucket_id = 'ticket-files'
      and o.created_at < now() - interval '1 day'
      and not exists (select 1 from support_files f where f.path = o.name)
    order by o.name
    limit 1000;
end $$;
revoke all on function public.old_ticket_files() from public, anon;
grant execute on function public.old_ticket_files() to authenticated;
