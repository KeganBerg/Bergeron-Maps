-- Public links can't be guessed (pen test, 2026-12-17). A public link used to be the site's link name
-- alone (…/#/view/harbor-garage), which comes from the site's name, so anyone could guess it and see
-- every public map of the site. Now the link must also name the map (…/#/view/harbor-garage/<map id>),
-- and a map id is a random UUID nobody can guess. Links on printed QR signs already carry the map id,
-- so they keep working; only the short site-only links stop.
--
-- Run it right before the app update goes live: until then the live app still asks with the site name
-- alone, which this answers with nothing.

drop function if exists public.get_public_site(text);

create function public.get_public_site(p_slug text, p_map uuid)
returns table (site_name text, map_id uuid, name text, doc jsonb, published_at timestamptz)
language sql stable security definer set search_path = public as $$
  select f.name, p.map_id, p.name, p.doc, p.published_at
  from public.facilities f
  join public.companies c on c.id = f.company_id
  join public.published_maps p on p.facility_id = f.id
  join public.maps m on m.id = p.map_id
  where f.slug = lower(trim(p_slug)) and p.map_id = p_map
    and m.is_public and m.deleted_at is null and c.paused_at is null
$$;

revoke all on function public.get_public_site(text, uuid) from public;
grant execute on function public.get_public_site(text, uuid) to anon, authenticated;
