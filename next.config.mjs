// Security headers and a Content-Security-Policy for the whole app.
//
// About the CSP: Next.js and the theme script in app/layout.js use small inline
// scripts, so script-src needs 'unsafe-inline' unless you move to per-request
// nonces (https://nextjs.org/docs/app/guides/content-security-policy). Even so,
// this policy blocks the things that matter most here: framing (clickjacking),
// <object>/<embed>, a changed <base> URL, forms posting to other sites, and the
// page talking to or loading scripts from anywhere but this site and Supabase.
// Dev mode also needs 'unsafe-eval' (React refresh), so it is added only there.

const isDev = process.env.NODE_ENV !== "production";

// The browser only talks to your own Supabase project (if at all: the pages
// use server actions). Derived from the same variable the app already uses.
let supabaseOrigin = "";
try {
  supabaseOrigin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin;
} catch {
  // Not set while building without env vars: the policy then allows 'self' only.
}
const supabaseWs = supabaseOrigin.replace(/^http/, "ws");

// Cloudflare Turnstile (the CAPTCHA widget) loads a script and shows a frame.
const turnstile = "https://challenges.cloudflare.com";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${turnstile}${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseOrigin} ${supabaseWs} ${turnstile}`.trim(),
  `frame-src ${turnstile}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Older browsers that ignore frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Only sent over HTTPS (browsers ignore it on http://localhost).
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Don't advertise the framework in a response header.
  poweredByHeader: false,

  // The app doesn't use next/image. Turning the optimizer off removes the
  // /_next/image endpoint (a recurring source of Next.js advisories).
  images: { unoptimized: true },

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
