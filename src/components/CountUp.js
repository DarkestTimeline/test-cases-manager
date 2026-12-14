"use client";

import { useLayoutEffect, useState } from "react";

// A whole or decimal number, optionally with a % sign. Anything else (a
// word, a dash, an element) is shown as it is.
function parse(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return { target: value, decimals: 0, suffix: "" };
  }
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^(-?\d+(?:\.(\d+))?)(%?)$/);
  if (!match) return null;
  return {
    target: Number(match[1]),
    decimals: match[2] ? match[2].length : 0,
    suffix: match[3],
  };
}

// Counts up from 0 the first time it appears. The server renders the real
// number, so nothing is wrong without JavaScript, and people who prefer less
// motion just see the number.
export default function CountUp({ value, duration = 700 }) {
  const parsed = parse(value);
  const target = parsed ? parsed.target : null;
  const [shown, setShown] = useState(target);

  useLayoutEffect(() => {
    if (target === null || target === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame;
    const startedAt = performance.now();
    setShown(0);
    function tick(now) {
      const progress = Math.min(1, (now - startedAt) / duration);
      setShown(target * (1 - Math.pow(1 - progress, 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  if (!parsed) return value;
  const current = target === null || shown === null ? parsed.target : shown;
  return `${current.toFixed(parsed.decimals)}${parsed.suffix}`;
}
