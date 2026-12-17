-- Penetration test fixes (2026-12-17).
--
-- 1. A company's site limit (companies.max_sites, the locations it pays for) could be passed by
--    sending several "add site" requests at the same moment: each one counted the sites before any
--    of the others had saved, so all of them passed. In a local test, 5 requests at once against a
--    limit of 2 left the company with 6 sites. The check now waits its turn on the company's row,
--    so the second request counts the first one's site.
--
-- 2. map_picture_unused answered any signed-in person whether a picture name appears in another
--    company's maps. It exists for the delete rule on map pictures, which already checks the caller
--    first; it now checks the caller itself too, so calling it directly tells a stranger nothing.

create or replace function public.facilities_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare lim integer;
begin
  -- "for update": one new site at a time per company, so parallel requests can't all pass the count.
  select max_sites into lim from public.companies where id = new.company_id for update;
  if lim is not null and (select count(*) from public.facilities where company_id = new.company_id) >= lim then
    raise exception 'Your plan includes % site(s). Contact us to add another site.', lim using errcode = '23514';
  end if;
  new.join_code := public.new_join_code();
  return new;
end $$;

create or replace function public.map_picture_unused(p_name text, p_created timestamptz)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{64}\.(png|jpg|webp|gif)$'
    and public.can_add_map_image(split_part(p_name, '/', 1))
    and p_created < now() - interval '1 day'
    and not exists (
      select 1 from public.company_map_docs(split_part(p_name, '/', 1)::uuid) d(doc)
      where strpos(d.doc::text, p_name) > 0
    )
$$;
