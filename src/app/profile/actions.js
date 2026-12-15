"use server";

import { MAX_DISPLAY_NAME_LENGTH } from "@/lib/limits";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/currentUser";
import { revalidatePath } from "next/cache";

export async function updateDisplayName(prevState, formData) {
  const raw = formData.get("displayName");
  const displayName = typeof raw === "string" ? raw.trim() : "";
  if (!displayName) {
    return { error: "Display name cannot be blank.", success: null };
  }
  if (displayName.length > MAX_DISPLAY_NAME_LENGTH) {
    return {
      error: `Display name must be ${MAX_DISPLAY_NAME_LENGTH} characters or fewer.`,
      success: null,
    };
  }

  const supabase = await createClient();
  const user = await getCurrentUser(supabase);
  if (!user) {
    return {
      error: "You are signed out. Sign in again and retry.",
      success: null,
    };
  }

  const { data: updated, error } = await supabase
    .from("profiles")
    .update({ display_name: displayName })
    .eq("id", user.id)
    .select("id");
  if (error) return { error: error.message, success: null };
  if (!updated || updated.length === 0) {
    return { error: "Your profile could not be found.", success: null };
  }

  revalidatePath("/");
  revalidatePath("/profile");
  return { error: null, success: "Display name updated." };
}

export async function updatePassword(prevState, formData) {
  const supabase = await createClient();
  const currentPassword = formData.get("currentPassword");
  const newPassword = formData.get("newPassword");
  const confirmPassword = formData.get("confirmPassword");

  if (newPassword !== confirmPassword) {
    return { error: "New passwords do not match.", success: null };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  });
  if (verifyError) {
    return { error: "Current password is incorrect.", success: null };
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    return { error: error.message, success: null };
  }

  return { error: null, success: "Password updated." };
}
