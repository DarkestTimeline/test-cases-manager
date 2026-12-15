import { headers } from "next/headers";

// A small, best-effort limiter for server actions (login, demo, sign-up).
//
// Supabase rate-limits sign-ins per IP, but your server actions run on Vercel,
// so Supabase sees Vercel's address, not the visitor's: one noisy visitor can
// use up the allowance for everybody. This counts attempts per visitor instead.
//
// Honest limits: the counters live in the memory of one server instance, so
// they reset on a cold start and are not shared between instances. It slows
// down casual guessing; it is not a substitute for CAPTCHA (Supabase >
// Authentication > Attack Protection) if the app ever faces real attackers.

const buckets = new Map();
const MAX_BUCKETS = 5000;

export async function clientKey() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  return (
    (forwarded ? forwarded.split(",")[0].trim() : null) ||
    h.get("x-real-ip") ||
    "unknown"
  );
}

// Returns true when this caller has used up `limit` attempts in `windowMs`.
// Every call counts as an attempt.
export function isRateLimited(key, limit, windowMs) {
  const now = Date.now();

  if (buckets.size > MAX_BUCKETS) {
    for (const [k, b] of buckets) {
      if (b.resetAt <= now) buckets.delete(k);
    }
    if (buckets.size > MAX_BUCKETS) buckets.clear();
  }

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  bucket.count += 1;
  return bucket.count > limit;
}
