import { useEffect } from 'react';
import type { Session } from '@supabase/auth-js';
import { useLanguage } from '../i18n/useLanguage';
import { supabase } from './client';

/**
 * Keeps the signed-in person's language in their user metadata (`lang`), so Supabase's sign-in
 * email can greet them in it next time (src/i18n/emailTemplates.ts). A new person's first email
 * already has it: SignInPage sends it with the sign-in request. Only a change is written.
 */
export function useRememberLanguage(session: Session | null) {
  const code = useLanguage((s) => s.code);
  const saved = (session?.user.user_metadata as { lang?: unknown } | undefined)?.lang;
  useEffect(() => {
    if (!session || saved === code) return;
    void supabase?.auth.updateUser({ data: { lang: code } }).catch(() => undefined);
  }, [!!session, saved, code]);
}
