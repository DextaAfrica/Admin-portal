"use client";

import * as React from "react";

function fmtNgn(val: number): string {
  return `₦${Number(val || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function RevenueExpenseBarChart({
  data,
  hideFigures = false,
}: {
  data: Array<{ label: string; revenue: number; expense: number }>;
  hideFigures?: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.revenue || 0, d.expense || 0))
  );

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            12-Month Revenue vs. Expense Cashflow
          </h3>
          <p className="text-xs text-slate-500">
            Live posted General Ledger monthly performance
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            Revenue
          </span>
          <span className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#ED2618]" />
            Expenses
          </span>
        </div>
      </div>

      <div className="relative h-52 flex items-end gap-2 pt-6 pb-2 border-b border-slate-100 dark:border-white/10">
        {data.map((d, idx) => {
          const revH = Math.max(4, Math.round((d.revenue / maxVal) * 100));
          const expH = Math.max(4, Math.round((d.expense / maxVal) * 100));
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={`${d.label}-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="relative flex-1 h-full flex flex-col items-center justify-end group cursor-pointer"
            >
              {isHovered && (
                <div className="absolute -top-2 z-20 whitespace-nowrap rounded-lg bg-slate-900 text-white px-2.5 py-1.5 text-[10px] shadow-lg pointer-events-none">
                  <div className="font-bold">{d.label}</div>
                  <div className={hideFigures ? "blur-sm select-none" : ""}>
                    <div className="text-emerald-400">Rev: {fmtNgn(d.revenue)}</div>
                    <div className="text-red-400">Exp: {fmtNgn(d.expense)}</div>
                  </div>
                </div>
              )}
              <div className="w-full h-40 flex items-end justify-center gap-1">
                <div
                  style={{ height: `${revH}%` }}
                  className="w-2.5 sm:w-3.5 rounded-t-md bg-emerald-500/90 group-hover:bg-emerald-400 transition-all duration-300"
                />
                <div
                  style={{ height: `${expH}%` }}
                  className="w-2.5 sm:w-3.5 rounded-t-md bg-[#ED2618]/90 group-hover:bg-red-400 transition-all duration-300"
                />
              </div>
              <span className="mt-2 text-[10px] font-medium text-slate-500">
                {d.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AgingBreakdownCard({
  title,
  subtitle,
  buckets,
  accent,
  hideFigures = false,
}: {
  title: string;
  subtitle: string;
  buckets: { current: number; days30: number; days60: number; days90Plus: number };
  accent: "emerald" | "amber";
  hideFigures?: boolean;
}) {
  const total =
    buckets.current + buckets.days30 + buckets.days60 + buckets.days90Plus;
  const rows = [
    { label: "Current (Not Due)", val: buckets.current, color: accent === "emerald" ? "bg-emerald-500" : "bg-sky-500" },
    { label: "1 – 30 Days", val: buckets.days30, color: "bg-amber-400" },
    { label: "31 – 60 Days", val: buckets.days60, color: "bg-orange-500" },
    { label: "61+ Days Overdue", val: buckets.days90Plus, color: "bg-[#ED2618]" },
  ];

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <span className={`text-sm font-extrabold text-slate-900 dark:text-white ${hideFigures ? "blur-md select-none" : ""}`}>
          {fmtNgn(total)}
        </span>
      </div>

      <div className="space-y-3">
        {rows.map((r) => {
          const pct = total > 0 ? Math.round((r.val / total) * 100) : 0;
          return (
            <div key={r.label} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">{r.label}</span>
                <span className={`font-semibold text-slate-900 dark:text-white ${hideFigures ? "blur-sm select-none" : ""}`}>
                  {fmtNgn(r.val)} ({pct}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                <div
                  style={{ width: `${pct}%` }}
                  className={`h-full rounded-full ${r.color} transition-all duration-500`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const DONUT_COLORS = ["#ED2618", "#0EA5E9", "#10B981", "#F59E0B", "#8B5CF6", "#EC4899"];

export function ExpenseDonutChart({
  data,
  hideFigures = false,
}: {
  data: Array<{ category: string; amount: number }>;
  hideFigures?: boolean;
}) {
  const total = data.reduce((s, d) => s + d.amount, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4">
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Expense Distribution
        </h3>
        <p className="text-xs text-slate-500">Breakdown by operational category</p>
      </div>

      {data.length === 0 || total <= 0 ? (
        <div className="h-36 flex items-center justify-center text-xs text-slate-400">
          No recorded expenses yet. Log an expense to populate this chart.
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="relative h-36 w-36 shrink-0">
            <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
              {data.slice(0, 6).map((d, i) => {
                const frac = d.amount / total;
                const dash = frac * circumference;
                const strokeDashoffset = -offset;
                offset += dash;
                return (
                  <circle
                    key={d.category}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="transparent"
                    stroke={DONUT_COLORS[i % DONUT_COLORS.length]}
                    strokeWidth="18"
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={strokeDashoffset}
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[10px] uppercase tracking-wider text-slate-400">
                Total
              </span>
              <span className={`text-xs font-extrabold text-slate-900 dark:text-white ${hideFigures ? "blur-sm select-none" : ""}`}>
                {fmtNgn(total)}
              </span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-2">
            {data.slice(0, 6).map((d, i) => {
              const pct = Math.round((d.amount / total) * 100);
              return (
                <div key={d.category} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 truncate">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                    />
                    {d.category}
                  </span>
                  <span className={`font-semibold text-slate-900 dark:text-white ${hideFigures ? "blur-sm select-none" : ""}`}>
                    {fmtNgn(d.amount)} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
