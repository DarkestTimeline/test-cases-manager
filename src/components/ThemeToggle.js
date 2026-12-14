"use client";

import { MoonIcon, SunIcon } from "./icons";

// The icon turns in when the theme flips (skipped for "reduce motion").
function spinIcon(button) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  button.querySelector("[data-theme-icon]")?.animate(
    [
      { transform: "rotate(-90deg) scale(0.5)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 380, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
  );
}

function toggleTheme(event) {
  const root = document.documentElement;
  const next = root.classList.contains("dark") ? "light" : "dark";
  root.classList.toggle("dark", next === "dark");
  document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
  spinIcon(event.currentTarget);
}

// Which icon/label shows is decided by CSS (the "dark" class on <html>),
// so the server and client render identical markup.
export default function ThemeToggle({ variant = "sidebar", collapsed = false }) {
  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle dark mode"
        title="Toggle dark mode"
        className="rounded-md p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
      >
        <span data-theme-icon className="block">
          <MoonIcon size={18} className="dark:hidden" />
          <SunIcon size={18} className="hidden dark:block" />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle dark mode"
      title={collapsed ? "Toggle dark mode" : undefined}
      className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-dim transition-colors hover:bg-sidebar-hover/60 hover:text-white ${
        collapsed ? "md:justify-center md:px-0" : ""
      }`}
    >
      <span data-theme-icon className="shrink-0">
        <MoonIcon size={20} className="dark:hidden" />
        <SunIcon size={20} className="hidden dark:block" />
      </span>
      <span className={collapsed ? "md:hidden" : ""}>
        <span className="dark:hidden">Dark mode</span>
        <span className="hidden dark:inline">Light mode</span>
      </span>
    </button>
  );
}
