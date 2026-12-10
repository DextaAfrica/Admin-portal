"use client";

import * as React from "react";
import Link from "next/link";
import {
  Send,
  Pause,
  Play,
  Square,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ExternalLink,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ActiveCampaignTask {
  id: string;
  title: string;
  subject: string;
  status: "SENDING" | "PAUSED" | "SENT" | "PARTIAL" | "CANCELLED" | "FAILED";
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  pendingCount: number;
  cancelledCount: number;
  progressPct: number;
  totalBatches: number;
  completedBatches: number;
  updatedAt: string;
}

export function CampaignTaskBar() {
  const [tasks, setTasks] = React.useState<ActiveCampaignTask[]>([]);
  const [collapsed, setCollapsed] = React.useState(false);
  const [dismissedIds, setDismissedIds] = React.useState<string[]>([]);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const fetchTasks = React.useCallback(async () => {
    try {
      const res = await fetch("/api/marketing/campaigns/active-tasks", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.tasks)) {
        setTasks(data.tasks);
      }
    } catch {
      // silent background poll
    }
  }, []);

  React.useEffect(() => {
    void fetchTasks();
  }, [fetchTasks]);

  const hasActiveSending = tasks.some((t) => t.status === "SENDING");

  React.useEffect(() => {
    const intervalMs = hasActiveSending ? 2500 : 15000;
    const timer = setInterval(() => {
      void fetchTasks();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [hasActiveSending, fetchTasks]);

  const handleAction = async (
    campaignId: string,
    action: "pause" | "resume" | "cancel"
  ) => {
    setBusyKey(`${campaignId}:${action}`);
    try {
      await fetch(`/api/marketing/campaigns/${campaignId}/batches`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      await fetchTasks();
    } catch {
      // silent
    } finally {
      setBusyKey(null);
    }
  };

  const visibleTasks = tasks.filter(
    (t) =>
      t.status === "SENDING" ||
      t.status === "PAUSED" ||
      !dismissedIds.includes(t.id)
  );

  if (visibleTasks.length === 0) return null;

  const activeCount = visibleTasks.filter(
    (t) => t.status === "SENDING" || t.status === "PAUSED"
  ).length;

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white/95 dark:bg-[#0D1017]/95 backdrop-blur-xl shadow-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 dark:bg-white/[0.04] text-white border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              "h-2 w-2 rounded-full shrink-0",
              hasActiveSending
                ? "bg-emerald-400 animate-pulse"
                : activeCount > 0
                ? "bg-amber-400"
                : "bg-slate-400"
            )}
          />
          <span className="text-xs font-bold tracking-tight truncate">
            {hasActiveSending
              ? `Email Dispatch Active (${activeCount})`
              : "Email Dispatch Monitor"}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Link
            href="/marketing/campaigns"
            className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            title="Open Campaigns Console"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title={collapsed ? "Expand" : "Minimize"}
          >
            {collapsed ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Task List */}
      {!collapsed && (
        <div className="divide-y divide-slate-100 dark:divide-white/[0.06] max-h-80 overflow-y-auto">
          {visibleTasks.map((task) => {
            const isSending = task.status === "SENDING";
            const isPaused = task.status === "PAUSED";
            const isCancelled = task.status === "CANCELLED";
            const isDone = task.status === "SENT" || task.status === "PARTIAL";

            return (
              <div key={task.id} className="p-3.5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {isSending && <Send className="h-3 w-3 text-[#ED2618] shrink-0" />}
                      {isPaused && <Pause className="h-3 w-3 text-amber-500 shrink-0" />}
                      {isDone && <CheckCircle2 className="h-3 w-3 text-emerald-500 shrink-0" />}
                      {isCancelled && <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />}
                      {task.status === "FAILED" && <XCircle className="h-3 w-3 text-red-500 shrink-0" />}
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {task.title}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                      Sent {task.sentCount}/{task.totalRecipients}
                      {task.failedCount > 0 && ` • Failed ${task.failedCount}`}
                      {task.cancelledCount > 0 && ` • Stopped ${task.cancelledCount}`}
                      {task.totalBatches > 0 &&
                        ` • Batch ${task.completedBatches}/${task.totalBatches}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-md text-[10px] font-bold uppercase",
                        isSending && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                        isPaused && "bg-amber-500/10 text-amber-600 dark:text-amber-400",
                        isCancelled && "bg-slate-500/10 text-slate-600 dark:text-slate-300",
                        isDone && "bg-blue-500/10 text-blue-600 dark:text-blue-400",
                        task.status === "FAILED" && "bg-red-500/10 text-red-500"
                      )}
                    >
                      {task.status}
                    </span>
                    {!isSending && !isPaused && (
                      <button
                        type="button"
                        onClick={() => setDismissedIds((prev) => [...prev, task.id])}
                        className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                        title="Dismiss"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1">
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        isCancelled
                          ? "bg-amber-500"
                          : task.status === "FAILED"
                          ? "bg-red-500"
                          : isDone
                          ? "bg-emerald-500"
                          : "bg-gradient-to-r from-[#ED2618] to-rose-500"
                      )}
                      style={{ width: `${task.progressPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                    <span>{task.progressPct}% processed</span>
                    {task.pendingCount > 0 && <span>{task.pendingCount} remaining</span>}
                  </div>
                </div>

                {/* Live Controls */}
                {(isSending || isPaused) && (
                  <div className="flex items-center gap-2 pt-0.5">
                    {isSending ? (
                      <button
                        type="button"
                        disabled={busyKey === `${task.id}:pause`}
                        onClick={() => handleAction(task.id, "pause")}
                        className="flex-1 h-7 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/10 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Pause className="h-3 w-3" />
                        <span>Pause</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyKey === `${task.id}:resume`}
                        onClick={() => handleAction(task.id, "resume")}
                        className="flex-1 h-7 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Play className="h-3 w-3" />
                        <span>Resume</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyKey === `${task.id}:cancel`}
                      onClick={() => handleAction(task.id, "cancel")}
                      className="flex-1 h-7 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 shadow-sm"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                      <span>{busyKey === `${task.id}:cancel` ? "Stopping..." : "Stop & End"}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
