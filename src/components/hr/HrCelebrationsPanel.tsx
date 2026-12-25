"use client";

import * as React from "react";
import { Gift, Award, Send, RefreshCw, Sparkles, CheckCircle2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";

interface HrCelebrationsPanelProps {
  scope: any;
}

export function HrCelebrationsPanel({ scope }: HrCelebrationsPanelProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [upcoming, setUpcoming] = React.useState<any[]>([]);
  const [logs, setLogs] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [runningDaily, setRunningDaily] = React.useState(false);

  const [sendTarget, setSendTarget] = React.useState<any | null>(null);
  const [customMessage, setCustomMessage] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hr/celebrations", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setUpcoming(d.upcoming || []);
        setLogs(d.logs || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRunDaily = async () => {
    setRunningDaily(true);
    try {
      const res = await fetch("/api/hr/celebrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_daily" }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to run daily celebrations");
      toastSuccess(
        "Celebrations Checked",
        `Checked ${d.checkedCount} staff profiles and dispatched ${d.sentCount} greeting email(s) for today.`
      );
      loadData();
    } catch (err: any) {
      toastError("Error", err.message);
    } finally {
      setRunningDaily(false);
    }
  };

  const handleSendGreeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sendTarget) return;
    setSending(true);
    try {
      const res = await fetch("/api/hr/celebrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: sendTarget.employeeId,
          type: sendTarget.type,
          customMessage,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) throw new Error(d.error || "Could not send email");
      toastSuccess("Greeting Sent", `Celebration email delivered to ${sendTarget.fullName}.`);
      setSendTarget(null);
      setCustomMessage("");
      loadData();
    } catch (err: any) {
      toastError("Send Failed", err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500/10 text-red-600 text-[10px] font-extrabold uppercase tracking-wider mb-1">
            <Sparkles className="w-3 h-3" /> Automated Daily Worker Active
          </div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Birthdays &amp; Work Anniversaries
          </h3>
          <p className="text-xs text-slate-500">
            Automatically emails branded Birthday &amp; Work Anniversary wishes to staff on their special day. Add Date of Birth &amp; Start Date in Staff Directory.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="rounded-xl border border-slate-200 dark:border-white/10 p-2 text-xs hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          {(scope?.isHr || scope?.isManagement || scope?.isSuperAdmin) && (
            <button
              type="button"
              disabled={runningDaily}
              onClick={handleRunDaily}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#ED2618] px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {runningDaily ? "Checking..." : "Run Today's Greetings"}
            </button>
          )}
        </div>
      </div>

      {/* Upcoming Celebrations (Next 45 Days) */}
      <div className="space-y-3">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Upcoming Milestones (Next 45 Days)
        </h4>
        {upcoming.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 dark:border-white/15 p-8 text-center text-xs text-slate-500">
            No upcoming birthdays or work anniversaries in the next 45 days. Update staff Date of Birth in the Directory to enable automatic birthday wishes.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {upcoming.map((item, idx) => (
              <div
                key={`${item.employeeId}-${item.type}-${idx}`}
                className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 flex flex-col justify-between gap-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        item.type === "BIRTHDAY"
                          ? "bg-red-50 text-red-600 dark:bg-red-500/10"
                          : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10"
                      }`}
                    >
                      {item.type === "BIRTHDAY" ? (
                        <Gift className="w-5 h-5" />
                      ) : (
                        <Award className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {item.fullName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.jobTitle} • {item.department}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      item.daysAway === 0
                        ? "bg-red-600 text-white"
                        : "bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {item.daysAway === 0 ? "TODAY" : `In ${item.daysAway}d`}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10 text-xs">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    {item.type === "BIRTHDAY"
                      ? "Birthday"
                      : `${item.yearsCount} Year${item.yearsCount > 1 ? "s" : ""} Anniversary`}
                  </span>
                  {(scope?.isHr || scope?.isManagement || scope?.isSuperAdmin) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSendTarget(item);
                        setCustomMessage("");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-white dark:text-slate-900 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                    >
                      <Send className="w-3 h-3" /> Send Greeting
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Dispatch Log */}
      {logs.length > 0 && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-3 shadow-xs">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Recent Automated Greeting Dispatches
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] font-bold uppercase text-slate-400 border-b border-slate-100 dark:border-white/10">
                <tr>
                  <th className="py-2 pr-4">Staff</th>
                  <th className="py-2 pr-4">Milestone</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Sent At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-4 font-bold">{log.employeeName}</td>
                    <td className="py-2.5 pr-4">
                      {log.type === "BIRTHDAY"
                        ? `Birthday (${log.year})`
                        : `${log.yearsCount} Yr Anniversary (${log.year})`}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                        <CheckCircle2 className="w-3 h-3" /> {log.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-500">{formatDate(log.sentAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Custom Greeting Modal */}
      <Modal
        isOpen={Boolean(sendTarget)}
        onClose={() => setSendTarget(null)}
        title={`Send ${sendTarget?.type === "BIRTHDAY" ? "Birthday" : "Work Anniversary"} Greeting`}
        description={`Recipient: ${sendTarget?.fullName || ""} (${sendTarget?.workEmail || ""})`}
      >
        <form onSubmit={handleSendGreeting} className="space-y-3 text-xs">
          <textarea
            rows={4}
            placeholder="Optional personal note from HR / Management (leave blank to use the branded Dexta Africa template)..."
            value={customMessage}
            onChange={(e) => setCustomMessage(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSendTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="px-4 py-2 rounded-xl bg-red-600 text-white font-bold hover:bg-red-700 disabled:opacity-60"
            >
              {sending ? "Sending..." : "Send Email Now"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
