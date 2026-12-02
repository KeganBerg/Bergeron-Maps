-- Map pictures become private (security audit, 2026-12-02). Until now the map-images bucket was
-- public: anyone with a picture's address could open it forever, even after its map went private
-- or its company was paused. Now the bucket is private and the app asks for short-lived signed
-- links (src/model/pictureLinks.ts). Supabase only signs a link for someone who may read the file
-- under these rules:
--   - Bergeron Maps admins: every picture;
--   - owners and managers (including site managers): their own company's pictures, the same
--     people who may add pictures there (can_add_map_image);
--   - employees: pictures in a published map of a site they can see;
--   - anyone, signed in or not: pictures in a public live map of a company that isn't paused,
--     which is what a public map link shows.
-- Maps keep the same picture addresses; only how they are opened changes.

create or replace function public.can_view_map_image(p_name text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_add_map_image(split_part(p_name, '/', 1))
    or exists (
      select 1
      from public.published_maps p
      join public.maps m on m.id = p.map_id
      join public.companies c on c.id = m.company_id
      where m.company_id::text = split_part(p_name, '/', 1)
        and m.deleted_at is null
        and c.paused_at is null
        and (m.is_public or (auth.uid() is not null and public.can_view_facility(p.facility_id)))
        and strpos(p.doc::text, p_name) > 0
    )
$$;
revoke all on function public.can_view_map_image(text) from public;
grant execute on function public.can_view_map_image(text) to anon, authenticated;

drop policy if exists map_images_read on storage.objects;
create policy map_images_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'map-images' and public.can_view_map_image(name));

update storage.buckets set public = false where id = 'map-images';
