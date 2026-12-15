// The signed-in user's id and email, read from the session token. Unlike
// supabase.auth.getUser(), which asks the Auth server on every call (a network
// round trip), this verifies the token locally when the project uses
// asymmetric JWT signing keys. Returns null when signed out.
//
// Use getUser() instead where the answer must be fresh from the Auth server
// (for example, before changing a password).
export async function getCurrentUser(supabase) {
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: claims.email ?? null };
}
