import { useEffect, useState } from 'react';
import { emptyProgress, readProgress, type TrainingProgress } from '../model/trainingProgress';
import { supabase } from './client';

/**
 * Training progress for the signed-in person, saved on their own sign-in (Supabase user metadata,
 * `training`), so it follows them to any device and needs no table. A copy is kept in this browser so
 * the page shows the checks at once, and so progress made while offline is not lost before it saves.
 */
const CACHE = 'bm-training-progress';

let cache = readCache();
// Empty until the sign-in is known, so a shared computer never flashes the last person's checks.
let current: TrainingProgress = emptyProgress();
let loadedFor: string | null = null;
const listeners = new Set<(p: TrainingProgress) => void>();

/** The copy in this browser, with whose it is, so a shared computer never shows one person's checks to the next. */
function readCache(): { user: string | null; progress: TrainingProgress } {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) ?? 'null') as { user?: unknown; progress?: unknown } | null;
    return { user: typeof c?.user === 'string' ? c.user : null, progress: readProgress(c?.progress) };
  } catch {
    return { user: null, progress: emptyProgress() };
  }
}

function set(p: TrainingProgress) {
  current = p;
  try {
    localStorage.setItem(CACHE, JSON.stringify({ user: cache.user, progress: p }));
  } catch {
    // Private windows can refuse storage; the saved copy on the sign-in still holds it.
  }
  listeners.forEach((l) => l(p));
}

/** Both copies together: a video finished on another device and one finished here both count. */
function merge(a: TrainingProgress, b: TrainingProgress): TrainingProgress {
  const done = { ...b.done, ...a.done };
  for (const [slug, day] of Object.entries(b.done)) if (day < done[slug]) done[slug] = day;
  const name = a.name ?? b.name;
  return { done, checks: { ...b.checks, ...a.checks }, ...(name ? { name } : {}) };
}

async function load() {
  if (!supabase) return;
  const { data: s } = await supabase.auth.getSession();
  const id = s.session?.user.id;
  if (!id || id === loadedFor) return;
  loadedFor = id;
  const mine = cache.user === id;
  // This browser's copy first (no wait), then the saved one from the sign-in.
  cache = { user: id, progress: mine ? cache.progress : emptyProgress() };
  set(cache.progress);
  const { data } = await supabase.auth.getUser();
  if (!data.user || loadedFor !== id) return;
  const saved = readProgress(data.user.user_metadata?.training);
  const both = merge(current, saved);
  set(both);
  if (JSON.stringify(both) !== JSON.stringify(saved)) void push(both);
}

async function push(p: TrainingProgress) {
  // updateUser merges `data` into the metadata, so other keys there are left alone.
  await supabase?.auth.updateUser({ data: { training: p } }).catch(() => undefined);
}

/** Saves new progress here and on the person's sign-in. */
export function saveProgress(p: TrainingProgress) {
  set(p);
  void push(p);
}

export function useTrainingProgress(): TrainingProgress {
  const [p, setP] = useState(current);
  useEffect(() => {
    listeners.add(setP);
    setP(current);
    void load();
    return () => {
      listeners.delete(setP);
    };
  }, []);
  return p;
}
