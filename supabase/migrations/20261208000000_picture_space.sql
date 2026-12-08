-- Picture space per company (2026-12-08). All companies share the Supabase free plan's 1 GB of
-- file storage, and until now nothing stopped one company from filling it with map pictures.
--
--   * Each company gets a picture allowance (companies.picture_space_mb, 100 MB unless an admin
--     changes it on All accounts). The database refuses a new picture once the company's stored
--     pictures reach it. The check counts what is already stored, so a company can go over by at
--     most one picture (20 MB, the bucket's file size limit). Admins are never refused, so
--     restoring a backup or moving pictures always works.
--   * Owners and managers can see how much is used (picture_space); admins see every company's
--     (admin_picture_space) and change the allowance (set_picture_space).
--   * Pictures no map uses any more (replaced backgrounds, deleted maps, versions past their
--     keep date) can be listed (unused_map_pictures) and deleted by the people who can add
--     pictures. A picture counts as used while any working copy (trashed ones too), published
--     copy or saved version names it, and pictures less than a day old are kept, so one added
--     to a map that hasn't saved yet is never taken away.

alter table public.companies add column if not exists picture_space_mb integer not null default 100
  check (picture_space_mb between 1 and 10240);

-- Bytes of map pictures a company has stored. Storage records each file's size in its metadata.
create or replace function public.company_picture_bytes(p_company uuid)
returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
  from storage.objects o
  where o.bucket_id = 'map-images' and o.name like p_company::text || '/%'
$$;
revoke all on function public.company_picture_bytes(uuid) from public, anon, authenticated;

-- True while a company's folder has room for another picture (always true for admins).
create or replace function public.has_picture_room(p_folder text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() or exists (
    select 1 from public.companies c
    where c.id::text = p_folder
      and public.company_picture_bytes(c.id) < c.picture_space_mb::bigint * 1048576
  )
$$;
revoke all on function public.has_picture_room(text) from public, anon;
grant execute on function public.has_picture_room(text) to authenticated;

drop policy if exists map_images_add on storage.objects;
create policy map_images_add on storage.objects for insert to authenticated
  with check (
    bucket_id = 'map-images'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{64}\.(png|jpg|webp|gif)$'
    and public.can_add_map_image((storage.foldername(name))[1])
    and public.has_picture_room((storage.foldername(name))[1])
  );

-- Owners, managers and admins: how much picture space a company uses and has.
create or replace function public.picture_space(p_company uuid)
returns table (used_bytes bigint, limit_bytes bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_add_map_image(p_company::text) then
    raise exception 'Only the company''s owners and managers can see its picture space.' using errcode = '42501';
  end if;
  return query
    select public.company_picture_bytes(c.id), c.picture_space_mb::bigint * 1048576
    from public.companies c where c.id = p_company;
end $$;
revoke all on function public.picture_space(uuid) from public, anon;
grant execute on function public.picture_space(uuid) to authenticated;

-- Admins: every company's picture space, for All accounts. One pass over the bucket.
create or replace function public.admin_picture_space()
returns table (company_id uuid, used_bytes bigint, limit_bytes bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only Bergeron Maps admins can see every company''s picture space.' using errcode = '42501';
  end if;
  return query
    select c.id, coalesce(u.bytes, 0)::bigint, c.picture_space_mb::bigint * 1048576
    from public.companies c
    left join (
      select split_part(o.name, '/', 1) as folder, sum((o.metadata ->> 'size')::bigint) as bytes
      from storage.objects o
      where o.bucket_id = 'map-images'
      group by 1
    ) u on u.folder = c.id::text
    order by c.id;
end $$;
revoke all on function public.admin_picture_space() from public, anon;
grant execute on function public.admin_picture_space() to authenticated;

-- Admins: a company's picture allowance in MB.
create or replace function public.set_picture_space(p_company uuid, p_mb integer)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only Bergeron Maps admins can change picture space.' using errcode = '42501';
  end if;
  if p_mb is null or p_mb < 1 or p_mb > 10240 then
    raise exception 'Picture space must be between 1 MB and 10,240 MB.' using errcode = '22023';
  end if;
  update public.companies set picture_space_mb = p_mb where id = p_company;
  if not found then
    raise exception 'That company doesn''t exist.' using errcode = 'P0002';
  end if;
  perform public.log_action(p_company, 'company.picture_space', p_company::text, jsonb_build_object('mb', p_mb));
end $$;
revoke all on function public.set_picture_space(uuid, integer) from public, anon;
grant execute on function public.set_picture_space(uuid, integer) to authenticated;

-- True when no copy of the company's maps names this stored picture any more and it is over a
-- day old. Used by the delete rule below, one file at a time.
create or replace function public.map_picture_unused(p_name text, p_created timestamptz)
returns boolean
language sql stable security definer set search_path = public as $$
  select p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{64}\.(png|jpg|webp|gif)$'
    and p_created < now() - interval '1 day'
    and not exists (
      select 1 from public.company_map_docs(split_part(p_name, '/', 1)::uuid) d(doc)
      where strpos(d.doc::text, p_name) > 0
    )
$$;
revoke all on function public.map_picture_unused(text, timestamptz) from public, anon;
grant execute on function public.map_picture_unused(text, timestamptz) to authenticated;

-- Owners, managers and admins: the company's stored pictures no map uses any more. Reads every
-- copy of the company's maps once and collects the picture addresses in them.
create or replace function public.unused_map_pictures(p_company uuid)
returns setof text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_add_map_image(p_company::text) then
    raise exception 'Only the company''s owners and managers can tidy its pictures.' using errcode = '42501';
  end if;
  return query
    with used as (
      select distinct m[1] as name
      from public.company_map_docs(p_company) d(doc)
      cross join lateral regexp_matches(
        d.doc::text, '/map-images/(' || p_company::text || '/[0-9a-f]{64}\.(?:png|jpg|webp|gif))', 'g'
      ) m
    )
    select o.name from storage.objects o
    where o.bucket_id = 'map-images'
      and o.name like p_company::text || '/%'
      and o.created_at < now() - interval '1 day'
      and not exists (select 1 from used u where u.name = o.name)
    order by o.name;
end $$;
revoke all on function public.unused_map_pictures(uuid) from public, anon;
grant execute on function public.unused_map_pictures(uuid) to authenticated;

-- People who can add a company's pictures may delete the ones no map uses. Pictures in use
-- still can't be deleted by anyone but admins (map_images_admin_delete).
drop policy if exists map_images_unused_delete on storage.objects;
create policy map_images_unused_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'map-images'
    and public.can_add_map_image((storage.foldername(name))[1])
    and public.map_picture_unused(name, created_at)
  );
