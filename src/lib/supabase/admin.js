import { createClient } from "@supabase/supabase-js";

// Server-only client that uses the service-role key. That key skips every
// security rule, so: import this file only from server actions, and never give
// the variable a NEXT_PUBLIC_ prefix (that would publish it to the browser).
// Returns null when the key is not configured, so callers can fail closed.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
