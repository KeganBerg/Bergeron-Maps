-- White-label branding (2026-12-08, step 1 of the white-label plan). A company that bought the
-- $5,000 company-wide white-label add-on shows its own name, logo, app icon and colors in place of
-- Bergeron Maps. This step stores the branding and lets the account lead set it up; showing it
-- across the app, maps and emails comes next.
--
--   - company_branding: one row per company that has (or had) white-label. `enabled` is the paid
--     switch: only Bergeron Maps admins turn it on or off (admin_set_white_label). The MSA says the
--     fee is paid before setup starts and branding is removed when the client leaves, so switching
--     it off hides the branding but keeps what they set, in case they come back.
--   - set_company_branding: the account lead (or an admin) saves name, logo, icon and two colors,
--     only while white-label is on. Colors are #rrggbb; the app keeps text on them readable.
--   - brand-assets bucket: logos and icons. Public, because a logo is meant to be seen by anyone
--     who opens the company's maps. Files are `<company id>/<logo|icon>-<sha256>.<type>`, PNG,
--     JPG or WebP up to 2 MB. SVG is refused: an SVG file can carry scripts.

create table public.company_branding (
  company_id uuid primary key references public.companies (id) on delete cascade,
  enabled boolean not null default false,
  display_name text check (display_name is null or char_length(display_name) between 1 and 120),
  logo_path text,
  icon_path text,
  brand_color text check (brand_color is null or brand_color ~ '^#[0-9a-f]{6}$'),
  bar_color text check (bar_color is null or bar_color ~ '^#[0-9a-f]{6}$'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

alter table public.company_branding enable row level security;

-- Everyone in the company sees its branding (it will be on every screen they use); admins see all.
create policy company_branding_read on public.company_branding for select to authenticated
  using (
    public.is_platform_admin()
    or exists (select 1 from public.memberships m where m.company_id = company_branding.company_id and m.user_id = auth.uid())
  );
-- No insert/update/delete policies: changes go only through the functions below.
revoke all on public.company_branding from anon;
revoke insert, update, delete, truncate, references, trigger on public.company_branding from authenticated;

-- True when the signed-in person may change this company's branding: an admin, or its account
-- lead while white-label is on. Takes text so the storage rules can pass a folder name.
create or replace function public.can_edit_branding(p_company text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() or exists (
    select 1
    from public.memberships m
    join public.company_branding b on b.company_id = m.company_id and b.enabled
    where m.company_id::text = p_company and m.user_id = auth.uid() and m.role = 'owner'
  )
$$;
revoke all on function public.can_edit_branding(text) from public, anon;
grant execute on function public.can_edit_branding(text) to authenticated;

-- Admins only: turn the paid white-label add-on on or off for a company.
create or replace function public.admin_set_white_label(p_company uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only Bergeron Maps can turn white-label on or off.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.companies where id = p_company) then
    raise exception 'That company no longer exists.' using errcode = 'P0002';
  end if;
  insert into public.company_branding (company_id, enabled, updated_by)
  values (p_company, p_on, auth.uid())
  on conflict (company_id) do update set enabled = excluded.enabled, updated_at = now(), updated_by = auth.uid();
end $$;
revoke all on function public.admin_set_white_label(uuid, boolean) from public, anon;
grant execute on function public.admin_set_white_label(uuid, boolean) to authenticated;

-- The account lead (or an admin) saves the branding. Empty values clear a field.
create or replace function public.set_company_branding(
  p_company uuid,
  p_display_name text,
  p_logo_path text,
  p_icon_path text,
  p_brand_color text,
  p_bar_color text
)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_file text := '^' || p_company::text || '/(logo|icon)-[0-9a-f]{64}\.(png|jpg|webp)$';
  v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_brand text := lower(nullif(btrim(coalesce(p_brand_color, '')), ''));
  v_bar text := lower(nullif(btrim(coalesce(p_bar_color, '')), ''));
begin
  if not public.can_edit_branding(p_company::text) then
    raise exception 'Only the account lead can change branding, and only once white-label is turned on.'
      using errcode = '42501';
  end if;
  if not exists (select 1 from public.company_branding where company_id = p_company and enabled) then
    raise exception 'White-label isn''t turned on for this company.' using errcode = '42501';
  end if;
  if nullif(p_logo_path, '') is not null and p_logo_path !~ v_file then
    raise exception 'That logo file isn''t one of this company''s.' using errcode = '22023';
  end if;
  if nullif(p_icon_path, '') is not null and p_icon_path !~ v_file then
    raise exception 'That icon file isn''t one of this company''s.' using errcode = '22023';
  end if;
  if (v_brand is not null and v_brand !~ '^#[0-9a-f]{6}$') or (v_bar is not null and v_bar !~ '^#[0-9a-f]{6}$') then
    raise exception 'Colors must be hex codes like #1d4ed8.' using errcode = '22023';
  end if;
  update public.company_branding
     set display_name = left(v_name, 120),
         logo_path = nullif(p_logo_path, ''),
         icon_path = nullif(p_icon_path, ''),
         brand_color = v_brand,
         bar_color = v_bar,
         updated_at = now(),
         updated_by = auth.uid()
   where company_id = p_company;
end $$;
revoke all on function public.set_company_branding(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.set_company_branding(uuid, text, text, text, text, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-assets', 'brand-assets', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists brand_assets_add on storage.objects;
create policy brand_assets_add on storage.objects for insert to authenticated
  with check (
    bucket_id = 'brand-assets'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(logo|icon)-[0-9a-f]{64}\.(png|jpg|webp)$'
    and public.can_edit_branding((storage.foldername(name))[1])
  );

-- Admins can list and delete brand files (cleanup when a client leaves). Reading a file needs no
-- rule: the bucket is public.
drop policy if exists brand_assets_admin_read on storage.objects;
create policy brand_assets_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'brand-assets' and public.is_platform_admin());

drop policy if exists brand_assets_admin_delete on storage.objects;
create policy brand_assets_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'brand-assets' and public.is_platform_admin());

-- The Branding page lives at #/branding, so no site may take "branding" as its link name
-- (src/model/appPages.ts). A site that already did keeps working at branding-site.
create or replace function public.unique_slug(p_name text, p_except uuid default null)
returns text
language plpgsql security definer set search_path = public as $$
declare base text := trim(both '-' from left(public.slugify(p_name), 46)); s text; n int := 1;
begin
  if base in ('edit', 'view', 'team', 'site', 'admin', 'login', 'locations', 'billing', 'training', 'support', 'tickets', 'branding') then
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

update public.facilities set slug = public.unique_slug(slug, id) where slug = 'branding';
alter table public.facilities drop constraint if exists facilities_slug_check;
alter table public.facilities add constraint facilities_slug_check
  check (slug ~ '^[a-z0-9]([a-z0-9-]{0,48}[a-z0-9])?$' and slug not in ('edit', 'view', 'team', 'site', 'admin', 'login', 'locations', 'billing', 'training', 'support', 'tickets', 'branding'));
