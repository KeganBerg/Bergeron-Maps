// Per-visitor rate limits for the Worker routes that send email or call Stripe for a visitor:
// /api/access (the "you've been given access" email) and /api/checkout (starts a Stripe Checkout
// page). Without them a script, or one signed-in manager clicking over and over, could use up the
// day's Resend allowance (about 100 emails on the free plan, shared with sign-in and order emails)
// or flood Stripe with Checkout pages. The website forms have their own, stricter limit
// (overFormLimit, PR #144).
//
// The limit is a Cloudflare rate limit binding (wrangler.jsonc "ratelimits", free on every plan):
// it counts roughly and per data center, which is enough to stop a loop. When the binding is
// missing (local development, the tests) every request is let through.

/** Answers true when this visitor has used up their tries for this route for now. */
export async function overVisitorLimit(env, request, route) {
  if (!env.API_LIMIT_PER_VISITOR) return false;
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const { success } = await env.API_LIMIT_PER_VISITOR.limit({ key: `${route}:${ip}` });
  if (!success) console.warn(`Rate limit reached: ${route}`);
  return !success;
}
