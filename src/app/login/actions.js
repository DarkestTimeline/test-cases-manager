"use server";

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { isDemo } from "@/lib/appMode";
import { clientKey, isRateLimited } from "@/lib/rateLimit";
import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_MISSING_MESSAGE,
  captchaEnabled,
  readCaptchaToken,
} from "@/lib/captcha";

const FIVE_MINUTES = 5 * 60 * 1000;

export async function login(prevState, formData) {
  const rawEmail = formData.get("email");
  const email = typeof rawEmail === "string" ? rawEmail.trim() : "";
  const password = formData.get("password");

  // 10 attempts per 5 minutes per visitor (see lib/rateLimit.js for its limits).
  if (isRateLimited(`login:${await clientKey()}`, 10, FIVE_MINUTES)) {
    return { error: "Too many attempts. Wait a few minutes and try again.", email };
  }
  if (!email || typeof password !== "string" || password.length === 0) {
    return { error: "Invalid email or password.", email };
  }
  const captchaToken = readCaptchaToken(formData);
  if (captchaEnabled && !captchaToken) {
    return { error: CAPTCHA_MISSING_MESSAGE, email };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
    options: { captchaToken },
  });

  if (error) {
    if (error.code === "captcha_failed") {
      return { error: CAPTCHA_FAILED_MESSAGE, email };
    }
    return { error: "Invalid email or password.", email };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("id", data.user.id)
    .single();
  if (profile && !profile.is_active) {
    await supabase.auth.signOut();
    return { error: "Your account has been deactivated.", email };
  }

  redirect("/projects");
}

// Used as a form action, so it receives the form (with the CAPTCHA token).
export async function loginAsDemo(formData) {
  // A server action can be called directly, hidden button or not. Where the
  // demo is off (production) this does nothing.
  if (!isDemo) redirect("/login");

  if (isRateLimited(`demo:${await clientKey()}`, 20, FIVE_MINUTES)) {
    redirect("/login?error=demo");
  }
  const captchaToken = readCaptchaToken(formData);
  if (captchaEnabled && !captchaToken) {
    console.error("demo login failed: no CAPTCHA token in the form");
    redirect("/login?error=demo");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: process.env.DEMO_EMAIL,
    password: process.env.DEMO_PASSWORD,
    options: { captchaToken },
  });

  if (error) {
    // The page only says "not set up correctly". The real reason goes to the
    // server log (your terminal locally, Vercel > Logs when deployed).
    console.error("demo login failed:", error.code, "-", error.message);
    redirect("/login?error=demo");
  }

  redirect("/projects");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
