// Demo-only features (the "Try the Demo" sign-in) exist only where DEMO_MODE=true.
//
// Server-only on purpose: there is no NEXT_PUBLIC_ prefix, so this variable is
// never sent to the browser. Set it in the demo Vercel project and leave it
// unset in production. Changing it needs a redeploy.
export const isDemo = process.env.DEMO_MODE === "true";
