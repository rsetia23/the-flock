"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY, applyTheme, nextChoice, type Theme } from "@/lib/client/theme";

const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
};
const currentTheme = (): Theme | null => {
  const t = document.documentElement.getAttribute("data-theme");
  return t === "light" || t === "dark" ? t : null;
};
const noTheme = () => null;

const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

function Sun() {
  return (
    <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
      <circle cx={12} cy={12} r={4.5} className="fill-bell" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <path key={a} d="M12 2.5v2.5" transform={`rotate(${a} 12 12)`} />
      ))}
    </svg>
  );
}

function Moon() {
  return (
    <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round">
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" className="fill-bell" />
    </svg>
  );
}

/** Sun in dark mode (go light), moon in light mode (go dark). */
export function ThemeToggle() {
  // null on the server and during hydration, so both render the same placeholder.
  const theme = useSyncExternalStore(subscribe, currentTheme, noTheme);

  const toggle = () => {
    if (!theme) return;
    const dark = systemDark();
    const choice = nextChoice(theme, dark);
    try {
      if (choice) localStorage.setItem(THEME_KEY, choice);
      else localStorage.removeItem(THEME_KEY);
    } catch {
      // Storage blocked: the switch still applies for this visit.
    }
    applyTheme(choice ?? (dark ? "dark" : "light"));
  };

  const label = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme ? label : "Switch color theme"}
      title={theme ? label : undefined}
      className="btn h-10 min-h-10 w-10 rounded-full bg-card p-0 text-ink min-[360px]:h-11 min-[360px]:w-11"
    >
      {theme === "dark" ? <Sun /> : theme === "light" ? <Moon /> : null}
    </button>
  );
}
