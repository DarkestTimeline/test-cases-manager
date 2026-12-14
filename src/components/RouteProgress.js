"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// A thin bar across the top while a page is loading. It starts when an
// internal link is clicked and finishes when the address changes. (Pages that
// are slow to open show their skeleton under it.)
function Bar() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [phase, setPhase] = useState("idle"); // idle | running | done
  const giveUp = useRef(null);

  // The address changed: the page has arrived.
  useEffect(() => {
    setPhase((current) => (current === "running" ? "done" : current));
    const settle = setTimeout(
      () => setPhase((current) => (current === "done" ? "idle" : current)),
      500,
    );
    return () => clearTimeout(settle);
  }, [pathname, search]);

  useEffect(() => {
    function onClick(event) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey) return;
      if (event.shiftKey || event.altKey) return;
      const link = event.target.closest?.("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download")) {
        return;
      }
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      ) {
        return;
      }
      setPhase("running");
      // Never leave the bar hanging if the navigation does not happen.
      clearTimeout(giveUp.current);
      giveUp.current = setTimeout(
        () => setPhase((current) => (current === "running" ? "idle" : current)),
        10000,
      );
    }
    // Capture phase: runs before Next's own link handler cancels the click.
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearTimeout(giveUp.current);
    };
  }, []);

  return <div aria-hidden="true" className="route-bar" data-phase={phase} />;
}

export default function RouteProgress() {
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}
