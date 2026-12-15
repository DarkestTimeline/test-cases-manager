"use server";

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { clientKey, isRateLimited } from "@/lib/rateLimit";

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

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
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

export async function loginAsDemo() {
  if (isRateLimited(`demo:${await clientKey()}`, 20, FIVE_MINUTES)) {
    redirect("/login?error=demo");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: process.env.DEMO_EMAIL,
    password: process.env.DEMO_PASSWORD,
  });

  if (error) {
    redirect("/login?error=demo");
  }

  redirect("/projects");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
