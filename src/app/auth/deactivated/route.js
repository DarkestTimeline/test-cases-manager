import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Where a deactivated account lands: signs the session out, then shows the
// login page with the "deactivated" message. (The root layout sends them
// here; signing out needs a route handler because a page cannot change cookies.)
export async function GET(request) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("error", "deactivated");
  return NextResponse.redirect(url);
}
