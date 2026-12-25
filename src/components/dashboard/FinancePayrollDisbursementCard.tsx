"use client";

import * as React from "react";
import Link from "next/link";
import {
  Banknote,
  FileText,
  FileSpreadsheet,
  CheckCircle2,
  Send,
  RefreshCw,
  ArrowRight,
  Calendar,
} from "lucide-react";
import { useToast } from "@/components/ui/Toast";

function fmtNaira(n: number | undefined): string {
  return `₦${Number(n || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function FinancePayrollDisbursementCard() {
  const { success: toastSuccess, error: toastError } = useToast();
  const [runs, setRuns] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const loadRuns = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hr/payroll", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setRuns(d.runs || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const handleAction = async (id: string, action: "finance_approve" | "finance_mark_paid" | "reject") => {
    setBusyId(id);
    try {
      const res = await fetch("/api/hr/payroll", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed");
      if (data.emailSummary) {
        toastSuccess(
          "Payroll Disbursed & Payslips Emailed",
          `Marked Paid! Sent ${data.emailSummary.sentCount}/${data.emailSummary.total} payslip emails.`
        );
      } else {
        toastSuccess("Payroll Updated", `Status is now ${data.run.status.replace(/_/g, " ")}.`);
      }
      await loadRuns();
    } catch (err: any) {
      toastError("Payroll Action Failed", err.message);
    } finally {
      setBusyId(null);
    }
  };

  const pendingReviewCount = runs.filter((r) => r.status === "PENDING_FINANCE_REVIEW").length;
  const readyForPayoutCount = runs.filter((r) => r.status === "APPROVED_FOR_PAYMENT").length;

  return (
    <div className="p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] shadow-sm space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-white/[0.06]">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 mb-1">
            <Banknote className="h-3 w-3" /> Accounts &amp; Payroll Disbursement Desk
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            HR Payroll Approvals &amp; Statutory Remittances
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Inspect HR-submitted payroll schedules, endorse for MD approval, disburse net salaries, and automatically email staff payslips.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/hr?tab=self_service"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#ED2618]"
          >
            <Calendar className="h-3.5 w-3.5 text-[#ED2618]" />
            Apply for Leave / My Payslips
          </Link>
          <Link
            href="/hr?tab=payroll"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white dark:text-slate-900 text-white px-3.5 py-2 text-xs font-bold"
          >
            Open Payroll Studio <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => void loadRuns()}
            className="p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Quick Queue Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] p-3.5">
          <span className="text-[10px] font-bold uppercase text-slate-400">Awaiting Accounts</span>
          <p className="text-xl font-black text-amber-600 mt-1">{pendingReviewCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] p-3.5">
          <span className="text-[10px] font-bold uppercase text-slate-400">Ready for Payout</span>
          <p className="text-xl font-black text-emerald-600 mt-1">{readyForPayoutCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] p-3.5">
          <span className="text-[10px] font-bold uppercase text-slate-400">Total Payroll Runs</span>
          <p className="text-xl font-black text-slate-900 dark:text-white mt-1">{runs.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] p-3.5">
          <span className="text-[10px] font-bold uppercase text-slate-400">Paid / Disbursed</span>
          <p className="text-xl font-black text-sky-600 mt-1">
            {runs.filter((r) => r.status === "PAID").length}
          </p>
        </div>
      </div>

      {runs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-8 text-center text-xs text-slate-500">
          No payroll runs submitted by HR yet. Once HR prepares and submits a monthly payroll schedule, it will appear here for Accounts endorsement and payout.
        </div>
      ) : (
        <div className="space-y-3">
          {runs.map((run) => (
            <div
              key={run.id}
              className="rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#ED2618]">
                    {run.period}
                  </span>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {run.title}
                  </h4>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10">
                    {run.status.replace(/_/g, " ")}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Staff: <strong>{run.items?.length || 0}</strong> • Gross:{" "}
                  <strong className="font-mono">{fmtNaira(run.totalGross)}</strong> • PAYE+WHT:{" "}
                  <strong className="font-mono">{fmtNaira((run.totalPaye || 0) + (run.totalWht || 0))}</strong> • PenCom:{" "}
                  <strong className="font-mono">{fmtNaira(run.totalPension)}</strong> • Net Pay:{" "}
                  <strong className="font-mono text-emerald-600">{fmtNaira(run.totalNet)}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/api/hr/payroll/pdf?runId=${encodeURIComponent(run.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-bold hover:bg-slate-50"
                >
                  <FileText className="h-3.5 w-3.5 text-red-600" /> Schedule PDF
                </a>
                <a
                  href={`/api/hr/payroll/export?runId=${encodeURIComponent(run.id)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-bold hover:bg-slate-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> .xlsx
                </a>

                {run.status === "PENDING_FINANCE_REVIEW" && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === run.id}
                      onClick={() => void handleAction(run.id, "finance_approve")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Endorse → MD
                    </button>
                    <button
                      type="button"
                      disabled={busyId === run.id}
                      onClick={() => void handleAction(run.id, "reject")}
                      className="rounded-xl border border-red-200 text-red-600 hover:bg-red-50 px-3 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Return to HR
                    </button>
                  </>
                )}

                {run.status === "APPROVED_FOR_PAYMENT" && (
                  <button
                    type="button"
                    disabled={busyId === run.id}
                    onClick={() => void handleAction(run.id, "finance_mark_paid")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" /> Mark Paid &amp; Email Payslips
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
