import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/currentUser";

// Where a deactivated account lands: signs the session out, then shows the
// login page with the "deactivated" message. (The root layout sends them
// here; signing out needs a route handler because a page cannot change cookies.)
//
// A GET that signs you out could be triggered by any web page (for example an
// <img src=".../auth/deactivated">), so it only acts when the signed-in account
// really is deactivated; for anyone else it just goes back to the app.
export async function GET(request) {
  const supabase = await createClient();
  const user = await getCurrentUser(supabase);

  const url = request.nextUrl.clone();
  url.search = "";

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.is_active !== false) {
      url.pathname = "/projects";
      return NextResponse.redirect(url);
    }
    await supabase.auth.signOut();
  }

  url.pathname = "/login";
  url.searchParams.set("error", "deactivated");
  return NextResponse.redirect(url);
}
