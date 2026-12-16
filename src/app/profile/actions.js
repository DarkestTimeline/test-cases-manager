"use server";

import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "@/lib/limits";
import { clientKey, isRateLimited } from "@/lib/rateLimit";
import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_MISSING_MESSAGE,
  captchaEnabled,
  readCaptchaToken,
} from "@/lib/captcha";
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

  if (
    typeof currentPassword !== "string" ||
    typeof newPassword !== "string" ||
    typeof confirmPassword !== "string"
  ) {
    return { error: "Fill in all three password fields.", success: null };
  }
  if (newPassword !== confirmPassword) {
    return { error: "New passwords do not match.", success: null };
  }
  if (
    newPassword.length < MIN_PASSWORD_LENGTH ||
    Buffer.byteLength(newPassword) > MAX_PASSWORD_LENGTH
  ) {
    return {
      error: `Your new password must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters.`,
      success: null,
    };
  }

  // Checking the current password is a password guess, so it is limited too.
  if (isRateLimited(`password:${await clientKey()}`, 10, 15 * 60 * 1000)) {
    return {
      error: "Too many attempts. Wait a few minutes and try again.",
      success: null,
    };
  }

  // Checking the current password is a sign-in, so Supabase wants the token.
  const captchaToken = readCaptchaToken(formData);
  if (captchaEnabled && !captchaToken) {
    return { error: CAPTCHA_MISSING_MESSAGE, success: null };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) {
    return {
      error: "You are signed out. Sign in again and retry.",
      success: null,
    };
  }

  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
    options: { captchaToken },
  });
  if (verifyError) {
    if (verifyError.code === "captcha_failed") {
      return { error: CAPTCHA_FAILED_MESSAGE, success: null };
    }
    return { error: "Current password is incorrect.", success: null };
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    return { error: error.message, success: null };
  }

  // A changed password should end every OTHER session (a stolen laptop, a
  // forgotten browser). This one stays signed in.
  await supabase.auth.signOut({ scope: "others" });

  return { error: null, success: "Password updated." };
}
