"use client";

import { useState } from "react";
import { Turnstile } from "@marsidev/react-turnstile";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

// Cloudflare Turnstile CAPTCHA. Put it inside a <form>: it adds a hidden field
// called "captchaToken", which the server action passes to Supabase.
//
// A token works only once, so after every answer from the server the widget
// has to start over. Pass the form state as `resetSignal`: whenever it changes
// the widget is replaced by a fresh one (new challenge, empty token).
export default function TurnstileWidget({ resetSignal }) {
  const [seenSignal, setSeenSignal] = useState(resetSignal);
  const [generation, setGeneration] = useState(0);

  if (seenSignal !== resetSignal) {
    setSeenSignal(resetSignal);
    setGeneration((g) => g + 1);
  }

  if (!SITE_KEY) return null;
  return <Challenge key={generation} />;
}

function Challenge() {
  const [token, setToken] = useState("");

  return (
    <div className="flex justify-center">
      <Turnstile
        siteKey={SITE_KEY}
        onSuccess={setToken}
        onExpire={() => setToken("")}
        onError={() => setToken("")}
      />
      <input type="hidden" name="captchaToken" value={token} />
    </div>
  );
}
