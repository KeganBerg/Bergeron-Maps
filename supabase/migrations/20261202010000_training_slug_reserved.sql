-- "training" is now an app page (#/training, Bergeron Maps University), so no site may use it as
-- its link name. Same list as APP_PAGES in src/model/appPages.ts (appPages.test.ts checks it).

create or replace function public.unique_slug(p_name text, p_except uuid default null)
returns text
language plpgsql security definer set search_path = public as $$
declare base text := trim(both '-' from left(public.slugify(p_name), 46)); s text; n int := 1;
begin
  if base in ('edit', 'view', 'team', 'site', 'admin', 'login', 'locations', 'billing', 'training') then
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

-- A site that already took the name keeps working at training-site; its old link stops.
update public.facilities set slug = public.unique_slug(slug, id) where slug = 'training';
alter table public.facilities drop constraint if exists facilities_slug_check;
alter table public.facilities add constraint facilities_slug_check
  check (slug ~ '^[a-z0-9]([a-z0-9-]{0,48}[a-z0-9])?$' and slug not in ('edit', 'view', 'team', 'site', 'admin', 'login', 'locations', 'billing', 'training'));
