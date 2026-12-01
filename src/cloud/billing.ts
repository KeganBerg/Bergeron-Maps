import { useEffect, useState } from 'react';
import type { BillingFacts } from '../model/billing';
import { supabase } from './client';

/**
 * The account lead's billing, from the site's Worker (worker/billing.js), which asks Stripe.
 * `off` means the Billing page is not shown: live payments aren't on yet, this company wasn't
 * opened by an order, or the Worker can't be reached (local development).
 */
export type BillingState =
  | { kind: 'loading' }
  | { kind: 'off' }
  | { kind: 'on'; billing: BillingFacts | null }
  | { kind: 'failed'; error: string };

async function callWorker(path: string, company: string): Promise<{ ok: boolean; body: Record<string, unknown> }> {
  const { data } = await supabase!.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, body: {} };
  const r = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ company }),
  });
  const body = ((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  return { ok: r.ok && body.success === true, body };
}

/** Loads billing once per company for the account lead, so the side bar knows whether to show it. */
export function useBilling(companyId: string | null, isLead: boolean): BillingState & { reload: () => void } {
  const [state, setState] = useState<BillingState>({ kind: isLead ? 'loading' : 'off' });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!companyId || !isLead) return setState({ kind: 'off' });
    let alive = true;
    void callWorker('/api/billing', companyId)
      .then(({ ok, body }) => {
        if (!alive) return;
        // No Worker answering (local development) reads as off; a Worker that answered with a
        // problem (Stripe not reachable) shows it, so a paying company never loses the page quietly.
        if (!ok)
          return setState(typeof body.error === 'string' ? { kind: 'failed', error: body.error } : { kind: 'off' });
        setState(body.on ? { kind: 'on', billing: (body.billing as BillingFacts | null) ?? null } : { kind: 'off' });
      })
      .catch(() => alive && setState({ kind: 'off' }));
    return () => {
      alive = false;
    };
  }, [companyId, isLead, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

/** Opens Stripe's own customer page (change card, invoices, cancel). Answers an error to show, if any. */
export async function openBillingPortal(company: string): Promise<string | null> {
  try {
    const { ok, body } = await callWorker('/api/billing-portal', company);
    if (!ok || typeof body.url !== 'string')
      return String(body.error || 'Stripe’s billing page could not be opened. Try again.');
    window.location.assign(body.url);
    return null;
  } catch {
    return 'Stripe’s billing page could not be opened. Check your connection.';
  }
}
