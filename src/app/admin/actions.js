"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/currentUser";
import { parseIdParam } from "@/lib/params";
import { revalidatePath } from "next/cache";

const ROLES = ["user", "admin"];

// How long a deactivated account is banned at the Auth level (about 100 years).
const BAN_DURATION = "876000h";

async function requireAdmin(supabase) {
  const user = await getCurrentUser(supabase);
  if (!user) throw new Error("You are signed out. Sign in again and retry.");

  const { data: currentProfile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .single();

  if (currentProfile?.role !== "admin" || !currentProfile.is_active) {
    throw new Error("Only admins can do this.");
  }

  return user;
}

export async function toggleUserRole(formData) {
  const supabase = await createClient();
  const userId = parseIdParam(formData.get("userId"));
  const newRole = formData.get("newRole");
  if (!userId) throw new Error("That user could not be found.");
  if (!ROLES.includes(newRole)) throw new Error("That is not a valid role.");

  const user = await requireAdmin(supabase);
  if (userId === user.id) throw new Error("You cannot change your own role.");

  // The database re-checks that the caller is an admin, and refuses to remove
  // the last active admin.
  const { error } = await supabase
    .from("profiles")
    .update({ role: newRole })
    .eq("id", userId);
  if (error) {
    console.error("toggleUserRole failed:", error.message);
    throw new Error("The role could not be changed.");
  }

  revalidatePath("/admin/users");
}

export async function toggleUserActive(formData) {
  const supabase = await createClient();
  const userId = parseIdParam(formData.get("userId"));
  const newActive = formData.get("newActive") === "true";
  if (!userId) throw new Error("That user could not be found.");

  const user = await requireAdmin(supabase);
  if (userId === user.id) throw new Error("You cannot deactivate yourself.");

  // 1. The profile flag. The database policies are what actually decide whether
  //    this caller may do it, and RLS stops a deactivated user reading any data.
  const { error } = await supabase
    .from("profiles")
    .update({ is_active: newActive })
    .eq("id", userId);
  if (error) {
    console.error("toggleUserActive failed:", error.message);
    throw new Error("The account could not be updated.");
  }

  // 2. Also ban (or unban) the login itself. Without this a deactivated user
  //    can still sign in at Supabase Auth and keep refreshing their session.
  //    Their existing access token stops working for data at once (RLS) and
  //    cannot be renewed.
  const admin = createAdminClient();
  if (!admin) {
    throw new Error(
      "The account was updated, but its login could not be blocked: SUPABASE_SERVICE_ROLE_KEY is not configured.",
    );
  }
  const { error: banError } = await admin.auth.admin.updateUserById(userId, {
    ban_duration: newActive ? "none" : BAN_DURATION,
  });
  if (banError) {
    console.error("updateUserById (ban) failed:", banError.message);
    throw new Error(
      "The account was updated, but its login could not be blocked or unblocked. Try again.",
    );
  }

  revalidatePath("/admin/users");
}
