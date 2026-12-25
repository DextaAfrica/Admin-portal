"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface PageHeroProps {
  badge?: string;
  badgeIcon?: React.ReactNode;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Consistent, responsive executive hero header shared across admin sidebar pages.
 */
export function PageHero({
  badge,
  badgeIcon,
  title,
  description,
  actions,
  className,
}: PageHeroProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 sm:p-7 shadow-xs",
        className
      )}
    >
      <div className="pointer-events-none absolute -top-24 -right-24 h-60 w-60 rounded-full bg-[#ED2618]/[0.05] blur-3xl" />
      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          {badge && (
            <span className="inline-flex items-center gap-2 rounded-full bg-[#ED2618]/10 border border-[#ED2618]/20 px-3 py-1 text-[11px] font-semibold text-[#ED2618]">
              {badgeIcon}
              <span>{badge}</span>
            </span>
          )}
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {title}
          </h1>
          {description && (
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
        )}
      </div>
    </div>
  );
}
