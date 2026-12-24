"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface ActivityPoint {
  label: string;
  value: number;
}

/**
 * Interactive 7-day activity bar & trend chart powered by AuditLog telemetry.
 */
export function WeeklyActivityChart({
  data,
  title = "7-Day Portal Activity",
  subtitle = "Daily recorded system and team actions",
  accentColor = "#ED2618",
}: {
  data: ActivityPoint[];
  title?: string;
  subtitle?: string;
  accentColor?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);
  const safeData = data && data.length > 0 ? data : [];
  const total = safeData.reduce((sum, d) => sum + (d.value || 0), 0);
  const maxVal = Math.max(...safeData.map((d) => d.value || 0), 1);
  const peak = safeData.reduce(
    (best, cur) => (cur.value > best.value ? cur : best),
    safeData[0] || { label: "-", value: 0 }
  );

  // Build SVG coordinates for a crisp area + line chart (viewBox 0..600 x 0..160)
  const svgWidth = 600;
  const svgHeight = 150;
  const padX = 24;
  const padTop = 18;
  const padBottom = 14;
  const chartH = svgHeight - padTop - padBottom;
  const stepX = safeData.length > 1 ? (svgWidth - padX * 2) / (safeData.length - 1) : 0;

  const coords = safeData.map((d, idx) => {
    const x = safeData.length === 1 ? svgWidth / 2 : padX + idx * stepX;
    const y = padTop + chartH - ((d.value || 0) / maxVal) * chartH;
    return { x, y, ...d };
  });

  const linePath = coords
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`
      : "";

  const gradientId = React.useId().replace(/:/g, "");

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {hoveredIdx !== null && safeData[hoveredIdx] ? (
            <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-900 text-white dark:bg-white/10">
              {safeData[hoveredIdx].label}: {safeData[hoveredIdx].value} events
            </span>
          ) : (
            <div className="flex items-center gap-2.5 text-xs px-3 py-1 rounded-full bg-slate-50 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/[0.06]">
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {total.toLocaleString()} events
              </span>
              <span className="text-slate-300 dark:text-white/20">&bull;</span>
              <span className="text-slate-500 dark:text-slate-400">
                Peak <strong className="text-slate-800 dark:text-slate-200">{peak.label}</strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {safeData.length === 0 ? (
        <div className="h-44 flex items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-white/10 text-xs text-slate-400">
          No activity telemetry recorded in the past 7 days.
        </div>
      ) : (
        <div className="space-y-2 select-none">
          <div className="relative h-40 w-full">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              preserveAspectRatio="none"
              className="h-full w-full overflow-visible"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={accentColor} stopOpacity="0.24" />
                  <stop offset="100%" stopColor={accentColor} stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Subtle Horizontal Gridlines */}
              {[0.25, 0.5, 0.75, 1].map((pct) => {
                const y = padTop + chartH * (1 - pct);
                return (
                  <line
                    key={pct}
                    x1={padX}
                    y1={y}
                    x2={svgWidth - padX}
                    y2={y}
                    stroke="currentColor"
                    strokeDasharray="4 4"
                    className="text-slate-200/70 dark:text-white/[0.06]"
                  />
                );
              })}

              {/* Baseline */}
              <line
                x1={padX}
                y1={padTop + chartH}
                x2={svgWidth - padX}
                y2={padTop + chartH}
                stroke="currentColor"
                className="text-slate-200 dark:text-white/[0.08]"
              />

              {/* Area Fill */}
              {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}

              {/* Crisp Line */}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke={accentColor}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Interactive Data Points */}
              {coords.map((pt, idx) => {
                const isHovered = hoveredIdx === idx;
                return (
                  <g
                    key={`${pt.label}-${idx}`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={pt.x - 24}
                      y={0}
                      width={48}
                      height={svgHeight}
                      fill="transparent"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 5.5 : pt.value > 0 ? 3.5 : 2.5}
                      fill={pt.value > 0 || isHovered ? accentColor : "#94a3b8"}
                      stroke="#ffffff"
                      strokeWidth="2"
                      className="dark:stroke-[#0D1017] transition-all duration-150"
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* X-Axis Labels */}
          <div className="flex items-center justify-between px-2 sm:px-4">
            {safeData.map((point, idx) => (
              <button
                key={`${point.label}-lbl-${idx}`}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={cn(
                  "font-mono text-[10px] font-semibold transition-colors cursor-pointer",
                  hoveredIdx === idx
                    ? "text-slate-900 dark:text-white"
                    : "text-slate-400 dark:text-slate-500"
                )}
              >
                {point.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
  displayValue?: string;
}

/**
 * Responsive SVG donut chart with legend for distributions and health metrics.
 */
export function DonutBreakdownChart({
  title,
  subtitle,
  centerLabel,
  centerValue,
  segments,
}: {
  title: string;
  subtitle?: string;
  centerLabel: string;
  centerValue: string;
  segments: DonutSegment[];
}) {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  let cumulativePct = 0;

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 sm:p-6 flex flex-col justify-between gap-5">
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          {title}
        </h3>
        {subtitle && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {subtitle}
          </p>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative h-32 w-32 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              strokeWidth="10"
              className="stroke-slate-100 dark:stroke-white/[0.06]"
            />
            {total === 0 && (
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="#10b981"
                strokeWidth="10"
                strokeOpacity="0.25"
              />
            )}
            {total > 0 &&
              segments.map((seg) => {
                if (seg.value <= 0) return null;
                const pct = seg.value / total;
                const dashLength = pct * circumference;
                const dashOffset = -cumulativePct * circumference;
                cumulativePct += pct;

                return (
                  <circle
                    key={seg.label}
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="10"
                    strokeLinecap="butt"
                    strokeDasharray={`${dashLength} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-700"
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
            <span className="text-lg font-extrabold font-mono text-slate-900 dark:text-white leading-none">
              {centerValue}
            </span>
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mt-1">
              {centerLabel}
            </span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2.5">
          {segments.map((seg) => {
            const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
            return (
              <div key={seg.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-medium truncate">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate">{seg.label}</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white shrink-0">
                    {seg.displayValue ?? seg.value}{" "}
                    <span className="text-[10px] text-slate-400">({pct}%)</span>
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{ width: `${pct}%`, backgroundColor: seg.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface TransactionRecord {
  type: string;
  amount: number;
  transactionDate: string | Date;
  status?: string;
}

/**
 * Aggregates settled/recorded financial transactions into a responsive monthly Inflow vs Disbursement bar chart.
 */
export function TreasuryCashflowBarChart({
  transactions,
  title = "Cashflow Trend",
  subtitle = "Capital inflows vs disbursements over recent periods",
}: {
  transactions: TransactionRecord[];
  title?: string;
  subtitle?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const buckets = React.useMemo(() => {
    const map = new Map<string, { month: string; sortKey: number; inflow: number; disbursed: number }>();

    (transactions || []).forEach((t) => {
      const dt = new Date(t.transactionDate);
      if (Number.isNaN(dt.getTime())) return;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      const label = dt.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
      if (!map.has(key)) {
        map.set(key, {
          month: label,
          sortKey: dt.getFullYear() * 100 + dt.getMonth(),
          inflow: 0,
          disbursed: 0,
        });
      }
      const bucket = map.get(key)!;
      if (t.type === "CAPITAL_INFLOW") {
        bucket.inflow += Number(t.amount) || 0;
      } else {
        bucket.disbursed += Number(t.amount) || 0;
      }
    });

    return Array.from(map.values())
      .sort((a, b) => a.sortKey - b.sortKey)
      .slice(-6);
  }, [transactions]);

  const formatCompact = (val: number) => {
    if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `$${(val / 1_000).toFixed(0)}K`;
    return `$${val.toLocaleString()}`;
  };

  const maxVal = Math.max(...buckets.flatMap((b) => [b.inflow, b.disbursed]), 1000);

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 sm:p-6 flex flex-col justify-between gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            Inflow
          </span>
          <span className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#ED2618]" />
            Disbursed
          </span>
          {hoveredIdx !== null && buckets[hoveredIdx] && (
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-slate-900 text-white dark:bg-white/10">
              +{formatCompact(buckets[hoveredIdx].inflow)} / -{formatCompact(buckets[hoveredIdx].disbursed)}
            </span>
          )}
        </div>
      </div>

      {buckets.length === 0 ? (
        <div className="h-44 flex items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-white/10 text-xs text-slate-400">
          No financial transactions recorded yet.
        </div>
      ) : (
        <div className="relative h-44 flex items-end justify-between gap-2 sm:gap-4 pt-4 pb-1 border-b border-slate-100 dark:border-white/[0.06] select-none">
          {[0.25, 0.5, 0.75, 1].map((pct) => (
            <div
              key={pct}
              className="absolute left-0 right-0 border-t border-dashed border-slate-100 dark:border-white/[0.05] pointer-events-none"
              style={{ bottom: `${pct * 100}%` }}
            />
          ))}

          {buckets.map((b, idx) => {
            const inflowH = b.inflow > 0 ? Math.max(8, Math.round((b.inflow / maxVal) * 100)) : 3;
            const disbH = b.disbursed > 0 ? Math.max(8, Math.round((b.disbursed / maxVal) * 100)) : 3;
            const isHovered = hoveredIdx === idx;

            return (
              <div
                key={b.month}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={cn(
                  "flex-1 h-full flex flex-col items-center justify-end gap-2 cursor-pointer rounded-lg px-1 transition-colors",
                  isHovered && "bg-slate-50 dark:bg-white/[0.03]"
                )}
              >
                <div className="w-full flex items-end justify-center gap-1 sm:gap-1.5 h-32">
                  <div
                    className="w-3 sm:w-5 rounded-t-md bg-emerald-500 transition-all duration-500"
                    style={{ height: `${inflowH}%`, opacity: b.inflow === 0 ? 0.2 : 1 }}
                  />
                  <div
                    className="w-3 sm:w-5 rounded-t-md bg-[#ED2618] transition-all duration-500"
                    style={{ height: `${disbH}%`, opacity: b.disbursed === 0 ? 0.2 : 1 }}
                  />
                </div>
                <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate max-w-full">
                  {b.month}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
