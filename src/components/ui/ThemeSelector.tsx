"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Sun, Moon, Monitor, Sparkles, Check } from "lucide-react";
import {
  SMART_THEME_STORAGE_KEY,
  resolveSmartAutoTheme,
  type SmartThemeMode,
} from "@/components/ui/SmartThemeManager";

const OPTIONS: Array<{
  id: SmartThemeMode;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "auto",
    label: "Smart Auto",
    hint: "Light 7am–7pm, Dark 7pm–7am + OS",
    icon: Sparkles,
  },
  {
    id: "system",
    label: "System Default",
    hint: "Follows your macOS / device setting",
    icon: Monitor,
  },
  {
    id: "light",
    label: "Light",
    hint: "Always light appearance",
    icon: Sun,
  },
  {
    id: "dark",
    label: "Dark",
    hint: "Always dark appearance",
    icon: Moon,
  },
];

export function ThemeSelector() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState<SmartThemeMode>("auto");
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    setMounted(true);
    const saved =
      (localStorage.getItem(SMART_THEME_STORAGE_KEY) as SmartThemeMode | null) || "auto";
    setMode(saved);
  }, []);

  React.useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const selectMode = (nextMode: SmartThemeMode) => {
    setMode(nextMode);
    localStorage.setItem(SMART_THEME_STORAGE_KEY, nextMode);
    if (nextMode === "auto") {
      setTheme(resolveSmartAutoTheme());
    } else {
      setTheme(nextMode);
    }
    window.dispatchEvent(new Event("dexta-theme-mode-change"));
    setOpen(false);
  };

  if (!mounted) return null;

  const ActiveIcon =
    mode === "auto"
      ? Sparkles
      : mode === "system"
        ? Monitor
        : resolvedTheme === "dark"
          ? Moon
          : Sun;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white transition-colors cursor-pointer"
        title={`Theme: ${OPTIONS.find((o) => o.id === mode)?.label || "Smart Auto"}`}
      >
        <ActiveIcon className="h-4 w-4" />
        <span className="hidden xl:inline text-[11px] font-bold">
          {mode === "auto" ? "Auto" : mode === "system" ? "System" : resolvedTheme === "dark" ? "Dark" : "Light"}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#14151b] p-1.5 shadow-xl z-50">
          <div className="px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            Appearance Mode
          </div>
          {OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const isActive = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => selectMode(opt.id)}
                className={`w-full flex items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  isActive
                    ? "bg-red-500/10 text-[#ED2618]"
                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <Icon className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-bold leading-tight">{opt.label}</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {opt.hint}
                    </p>
                  </div>
                </div>
                {isActive && <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
