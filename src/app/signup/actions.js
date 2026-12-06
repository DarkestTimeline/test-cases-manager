"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import { cleanText } from "@/lib/nameValidation";
import { MAX_DISPLAY_NAME_LENGTH } from "@/lib/limits";

export async function signup(prevState, formData) {
  const displayName = cleanText(formData.get("displayName"));
  const email = cleanText(formData.get("email"));
  const password = formData.get("password");
  const inviteCode = cleanText(formData.get("inviteCode"));

  if (!displayName) {
    return { error: "Enter your name.", displayName, email };
  }
  if (displayName.length > MAX_DISPLAY_NAME_LENGTH) {
    return {
      error: `Your name must be ${MAX_DISPLAY_NAME_LENGTH} characters or fewer.`,
      displayName,
      email,
    };
  }

  // Fails closed: if INVITE_CODE is missing or empty, nobody gets in.
  const expectedCode = process.env.INVITE_CODE;
  if (!expectedCode || inviteCode !== expectedCode) {
    return { error: "Invalid invite code.", displayName, email };
  }

  // Accounts are created here, on the server, once the invite code has been
  // checked. Public sign-ups are switched off in Supabase (Authentication >
  // Sign In / Providers > "Allow new users to sign up"), so the code cannot be
  // skipped by calling Supabase directly. Fails closed if the key is missing.
  const admin = createAdminClient();
  if (!admin) {
    return {
      error: "Sign-up is not available right now. Ask an admin for help.",
      displayName,
      email,
    };
  }

  // The invite code is the check, so the email counts as confirmed.
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) {
    return { error: error.message, displayName, email };
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) {
    return {
      error:
        "Your account was created, but signing in failed. Try signing in on the login page.",
      displayName,
      email,
    };
  }

  // The account already exists at this point, so a failure here shouldn't block sign-in.
  // The name can be changed on the Profile page.
  await supabase
    .from("profiles")
    .update({ display_name: displayName })
    .eq("id", data.user.id);

  redirect("/projects");
}
