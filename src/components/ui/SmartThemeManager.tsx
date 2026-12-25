"use client";

import * as React from "react";
import { useTheme } from "next-themes";

export type SmartThemeMode = "auto" | "system" | "light" | "dark";

export const SMART_THEME_STORAGE_KEY = "dexta_smart_theme_mode";

/**
 * Computes the scheduled appearance based on local wall-clock time:
 * - 07:00 to 18:59 -> "light"
 * - 19:00 to 06:59 -> "dark"
 */
export function getScheduledAppearanceForHour(date = new Date()): "light" | "dark" {
  const hour = date.getHours();
  return hour >= 7 && hour < 19 ? "light" : "dark";
}

export function resolveSmartAutoTheme(date = new Date()): "light" | "dark" {
  const scheduled = getScheduledAppearanceForHour(date);
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
    // During daytime (7am-7pm), follow OS if user explicitly set OS to dark, else light;
    // During nighttime (7pm-7am), switch to dark unless OS explicitly overrides.
    if (scheduled === "dark") return prefersLight ? "light" : "dark";
    return prefersDark ? "dark" : "light";
  }
  return scheduled;
}

export function SmartThemeManager() {
  const { setTheme } = useTheme();

  React.useEffect(() => {
    const applyMode = () => {
      const saved = (localStorage.getItem(SMART_THEME_STORAGE_KEY) as SmartThemeMode | null) || "auto";
      if (saved === "light" || saved === "dark" || saved === "system") {
        setTheme(saved);
      } else {
        setTheme(resolveSmartAutoTheme());
      }
    };

    applyMode();

    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onSystemChange = () => applyMode();
    mq?.addEventListener?.("change", onSystemChange);

    const onStorage = (e: StorageEvent) => {
      if (e.key === SMART_THEME_STORAGE_KEY) applyMode();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("dexta-theme-mode-change", applyMode);

    // Check every 60 seconds so 7:00 AM / 7:00 PM transitions happen automatically
    const interval = setInterval(applyMode, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") applyMode();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      mq?.removeEventListener?.("change", onSystemChange);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("dexta-theme-mode-change", applyMode);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [setTheme]);

  return null;
}
