import type { VersionMeta, VersionReason } from '../storage/repository';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How long each kind of version is kept, in days (Kegan, 2026-12-02). Named versions (`manual`) are
 * kept until the map is deleted. Online, the database applies the same rule once a day
 * (supabase/migrations/20261202000000_version_history_retention.sql); keep the two in step.
 */
export const VERSION_KEEP_DAYS: Record<VersionReason, number | null> = {
  auto: 30,
  publish: 90,
  'before-restore': 90,
  conflict: 90,
  manual: null,
};

/** True when a version is older than its kind is kept for. */
export function versionExpired(v: Pick<VersionMeta, 'reason' | 'createdAt'>, now: number): boolean {
  const days = VERSION_KEEP_DAYS[v.reason];
  return days !== null && now - Date.parse(v.createdAt) > days * DAY_MS;
}
