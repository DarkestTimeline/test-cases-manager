"use server";

import { timingSafeEqual } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import { cleanText } from "@/lib/nameValidation";
import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "@/lib/limits";
import { clientKey, isRateLimited } from "@/lib/rateLimit";
import {
  CAPTCHA_MISSING_MESSAGE,
  captchaEnabled,
  readCaptchaToken,
} from "@/lib/captcha";

function safeEqual(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function signup(prevState, formData) {
  const displayName = cleanText(formData.get("displayName"));
  const email = cleanText(formData.get("email"));
  const password = formData.get("password");
  const inviteCode = cleanText(formData.get("inviteCode"));

  // Guessing the invite code: 5 tries per 15 minutes per visitor.
  if (isRateLimited(`signup:${await clientKey()}`, 5, 15 * 60 * 1000)) {
    return {
      error: "Too many attempts. Wait a few minutes and try again.",
      displayName,
      email,
    };
  }

  // The token is spent by the sign-in at the end (Supabase checks it there).
  const captchaToken = readCaptchaToken(formData);
  if (captchaEnabled && !captchaToken) {
    return { error: CAPTCHA_MISSING_MESSAGE, displayName, email };
  }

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
  if (!expectedCode || !safeEqual(inviteCode, expectedCode)) {
    return { error: "Invalid invite code.", displayName, email };
  }

  if (!email || email.length > 254 || !email.includes("@")) {
    return { error: "Enter a valid email address.", displayName, email };
  }
  if (
    typeof password !== "string" ||
    password.length < MIN_PASSWORD_LENGTH ||
    Buffer.byteLength(password) > MAX_PASSWORD_LENGTH
  ) {
    return {
      error: `Your password must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters.`,
      displayName,
      email,
    };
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
    // Don't say whether the email is already registered; only a weak password
    // gets its specific message (it says nothing about other accounts).
    if (error.code === "weak_password") {
      return { error: error.message, displayName, email };
    }
    console.error("signup createUser failed:", error.code, error.message);
    return {
      error:
        "Your account could not be created. Check your details, or ask an admin for help.",
      displayName,
      email,
    };
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
    options: { captchaToken },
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
