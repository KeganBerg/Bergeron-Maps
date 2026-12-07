-- A map is public only while it is live (public and private maps audit, 2026-12-04).
--
-- Before this, "public" was a switch that stayed on after the map stopped being live. A manager
-- could make a map public, unpublish it, edit it for weeks, publish it again for employees only,
-- and find it on the public link without having chosen that a second time. The same happened
-- after moving a map to the trash and restoring it, and moving it to another site put it on that
-- site's public link. Now:
--   - making a map public is refused unless it is published and not in the trash;
--   - unpublishing, moving to the trash, or moving to another site makes it private again;
--   - at the end of every change, any map that is public but not live is made private (this
--     also covers restores from a backup that bring back a public map without its live copy).
-- So "Make public" is always a fresh choice about the map as it is live today.

-- Refuse the switch on a map that isn't live, and turn it off when the map leaves its site or
-- goes to the trash. Postgres runs a table's triggers in name order, so maps_access_rules runs
-- before maps_before_write, which records the change in the activity log.
create or replace function public.maps_access_rules()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_public and not old.is_public then
    if new.deleted_at is not null or not exists (select 1 from public.published_maps where map_id = new.id) then
      raise exception 'Publish this map before making it public.' using errcode = '22023';
    end if;
  end if;
  if new.is_public and (new.facility_id is distinct from old.facility_id
                        or (new.deleted_at is not null and old.deleted_at is null)) then
    new.is_public := false;
  end if;
  return new;
end $$;
revoke all on function public.maps_access_rules() from public, anon, authenticated;

drop trigger if exists maps_access_rules on public.maps;
create trigger maps_access_rules before update on public.maps
for each row execute function public.maps_access_rules();

-- The safety net, checked when each change is saved: public but not live means private.
create or replace function public.maps_private_unless_live()
returns trigger
language plpgsql security definer set search_path = public as $$
declare v_map uuid;
begin
  if tg_table_name = 'published_maps' then
    v_map := old.map_id;
  else
    v_map := new.id;
  end if;
  update public.maps m set is_public = false
  where m.id = v_map and m.is_public
    and (m.deleted_at is not null or not exists (select 1 from public.published_maps p where p.map_id = m.id));
  return null;
end $$;
revoke all on function public.maps_private_unless_live() from public, anon, authenticated;

drop trigger if exists maps_private_unless_live on public.maps;
create constraint trigger maps_private_unless_live after insert or update of is_public, deleted_at on public.maps
deferrable initially deferred
for each row when (new.is_public) execute function public.maps_private_unless_live();

drop trigger if exists published_maps_private_unless_live on public.published_maps;
create constraint trigger published_maps_private_unless_live after delete on public.published_maps
deferrable initially deferred
for each row execute function public.maps_private_unless_live();

-- Maps that are already public without being live become private now. The write trigger stays on
-- so each one is recorded in the activity log as made private.
update public.maps m set is_public = false
where m.is_public
  and (m.deleted_at is not null or not exists (select 1 from public.published_maps p where p.map_id = m.id));
