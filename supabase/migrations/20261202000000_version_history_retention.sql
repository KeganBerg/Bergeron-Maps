-- Old map versions are deleted after a set time (Kegan, 2026-12-02), so version history stops
-- growing forever. Each version is a full copy of the map, so a busy garage adds megabytes a month.
--
--   automatic (autosave, every 10 minutes while editing)   30 days, and still at most 50 per map
--   copies made on publish, before a restore, on a conflict  90 days
--   named versions (Save version now)                       kept until the map is deleted
--
-- The 50-autosave cap stays in prune_auto_versions (20261117000000). This adds the age limit,
-- run once a day by pg_cron. Deleting a map still removes all of its versions (on delete cascade).

create or replace function public.purge_old_versions()
returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from public.map_versions
  where (reason = 'auto' and created_at < now() - interval '30 days')
     or (reason in ('publish', 'before-restore', 'conflict') and created_at < now() - interval '90 days');
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.purge_old_versions() from public, anon, authenticated;

-- The daily delete at 04:15 UTC. Supabase ships pg_cron; a plain Postgres (the tests) may not, so
-- this only runs where it exists. cron.schedule replaces a job with the same name, so rerunning is safe.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    perform cron.schedule('purge-old-versions', '15 4 * * *', 'select public.purge_old_versions()');
  end if;
end $$;
