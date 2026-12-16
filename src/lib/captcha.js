// Cloudflare Turnstile + Supabase CAPTCHA protection.
//
// Setting NEXT_PUBLIC_TURNSTILE_SITE_KEY turns the widget on in the forms and
// makes the server actions require its token. Leave it unset to run without.
// (Supabase's own "Enable CAPTCHA protection" switch, in the dashboard, is what
// makes Supabase refuse sign-ins that come without a valid token.)

export const captchaEnabled = Boolean(
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
);

export const CAPTCHA_MISSING_MESSAGE =
  "Complete the security check, then try again.";
export const CAPTCHA_FAILED_MESSAGE =
  "The security check failed or expired. Please try again.";

// The token the widget put in the form. Each token works for ONE request.
export function readCaptchaToken(formData) {
  const token = formData.get("captchaToken");
  return typeof token === "string" && token.length > 0 ? token : undefined;
}
