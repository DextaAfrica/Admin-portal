"use client";

import * as React from "react";
import {
  Download,
  FileSpreadsheet,
  Users,
  Briefcase,
  Clock,
  Banknote,
  Calendar,
  GraduationCap,
  LogOut,
  Eye,
  FileText,
  Lock,
  Unlock,
  ShieldCheck,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";

interface HrReportsPanelProps {
  scope: any;
}

const REPORT_DEFS = [
  {
    id: "headcount",
    title: "Employee Headcount Report",
    description: "Complete active, probation, and contract staff roster by department, role, and compensation.",
    icon: Users,
    tone: "bg-red-50 dark:bg-red-500/10 text-[#ED2618]",
  },
  {
    id: "recruitment",
    title: "Recruitment & Pipeline Report",
    description: "Live ATS job openings, applicant match scores, stages, and interview progression.",
    icon: Briefcase,
    tone: "bg-blue-50 dark:bg-blue-500/10 text-blue-600",
  },
  {
    id: "attendance",
    title: "Attendance & Exceptions Report",
    description: "Daily clock-ins, lateness, absenteeism, and departmental confirmation notes.",
    icon: Clock,
    tone: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600",
  },
  {
    id: "leave",
    title: "Leave History & Deductions",
    description: "Annual, sick, unpaid, and overstay leave utilization synced to Payroll.",
    icon: Calendar,
    tone: "bg-amber-50 dark:bg-amber-500/10 text-amber-600",
  },
  {
    id: "payroll",
    title: "Payroll & Statutory Report",
    description: "Monthly gross, NTA 2025 PAYE, Pension, NSITF, and net disbursement schedule.",
    icon: Banknote,
    tone: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600",
    restrictedPayroll: true,
  },
  {
    id: "training",
    title: "Training & Development Report",
    description: "Training calendar, departmental attendance, budgets, and evaluations.",
    icon: GraduationCap,
    tone: "bg-violet-50 dark:bg-violet-500/10 text-violet-600",
  },
  {
    id: "turnover",
    title: "Exit & Turnover Report",
    description: "Resignations, notice tracking, IT/Admin/Finance clearance status, and final entitlements.",
    icon: LogOut,
    tone: "bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300",
  },
];

export function HrReportsPanel({ scope }: HrReportsPanelProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [unlocked, setUnlocked] = React.useState(false);
  const [checkingLock, setCheckingLock] = React.useState(true);
  const [unlockModalOpen, setUnlockModalOpen] = React.useState(false);
  const [secretPass, setSecretPass] = React.useState("");
  const [unlocking, setUnlocking] = React.useState(false);

  const [preview, setPreview] = React.useState<{
    type: string;
    title: string;
    subtitle?: string;
    kpis?: Array<{ label: string; value: string }>;
    headers: string[];
    rows: unknown[][];
  } | null>(null);
  const [loadingId, setLoadingId] = React.useState<string | null>(null);

  React.useEffect(() => {
    fetch("/api/hr/reports/unlock", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setUnlocked(Boolean(d.unlocked)))
      .catch(() => setUnlocked(false))
      .finally(() => setCheckingLock(false));
  }, []);

  const visibleReports = REPORT_DEFS.filter(
    (r) => !r.restrictedPayroll || scope?.canRunPayroll || scope?.isHr || scope?.isManagement || scope?.isFinance || scope?.isAuditor
  );

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlocking(true);
    try {
      const res = await fetch("/api/hr/reports/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secretPass }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid passphrase");
      setUnlocked(true);
      setUnlockModalOpen(false);
      setSecretPass("");
      toastSuccess("Vault Unlocked", "Confidential HR Reports unlocked for 15 minutes.");
    } catch (err: any) {
      toastError("Access Denied", err.message);
    } finally {
      setUnlocking(false);
    }
  };

  const handlePreview = async (id: string, title: string) => {
    if (!unlocked) {
      setUnlockModalOpen(true);
      return;
    }
    setLoadingId(id);
    try {
      const res = await fetch(`/api/hr/reports?type=${id}&format=json`, { cache: "no-store" });
      const data = await res.json();
      if (res.status === 403 && data.requiresUnlock) {
        setUnlocked(false);
        setUnlockModalOpen(true);
        return;
      }
      if (!res.ok) throw new Error(data.error || "Failed to load report");
      setPreview({
        type: id,
        title: data.title || title,
        subtitle: data.subtitle,
        kpis: data.kpis || [],
        headers: data.headers || [],
        rows: data.rows || [],
      });
    } catch (e: any) {
      toastError("Report Error", e.message);
    } finally {
      setLoadingId(null);
    }
  };

  const handleDownload = (id: string, format: "pdf" | "xlsx" | "csv") => {
    if (!unlocked) {
      setUnlockModalOpen(true);
      return;
    }
    window.open(`/api/hr/reports?type=${id}&format=${format}`, "_blank");
    toastSuccess("Report Generated", `Downloading ${format.toUpperCase()} executive report...`);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500/10 text-red-600 text-[10px] font-extrabold uppercase tracking-wider mb-1">
            <ShieldCheck className="w-3 h-3" /> Encrypted Executive Report Vault
          </div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            HR Reports &amp; Management Presentations
          </h3>
          <p className="text-xs text-slate-500">
            Generate branded Dexta Africa Executive PDFs, Excel workbooks, and live audits gated by your secret passphrase.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {checkingLock ? null : unlocked ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              <Unlock className="w-3.5 h-3.5" /> Vault Unlocked (15m)
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setUnlockModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#ED2618] px-4 py-2 text-xs font-bold text-white hover:bg-red-700 cursor-pointer shadow-sm"
            >
              <Lock className="w-3.5 h-3.5" /> Enter Secret Pass to Unlock
            </button>
          )}
        </div>
      </div>

      {/* Report Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleReports.map((r) => {
          const Icon = r.icon;
          return (
            <div
              key={r.id}
              className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 flex flex-col justify-between gap-4 shadow-xs"
            >
              <div className="space-y-2.5">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${r.tone}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{r.title}</h4>
                <p className="text-xs text-slate-500 leading-relaxed">{r.description}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-white/10">
                <button
                  type="button"
                  disabled={loadingId === r.id}
                  onClick={() => handlePreview(r.id, r.title)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {loadingId === r.id ? "Loading..." : "Preview"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(r.id, "pdf")}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#ED2618] px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" /> Executive PDF
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(r.id, "xlsx")}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 px-2.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                  title="Download Excel Workbook"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> .xlsx
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Real-Time Data Preview */}
      {preview && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-white/10 pb-3">
            <div>
              <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                {preview.title} ({preview.rows.length} live records)
              </h4>
              {preview.subtitle && <p className="text-xs text-slate-500">{preview.subtitle}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownload(preview.type, "pdf")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ED2618] px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download Executive PDF
              </button>
              <button
                type="button"
                onClick={() => handleDownload(preview.type, "csv")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-bold cursor-pointer"
              >
                CSV
              </button>
            </div>
          </div>

          {preview.kpis && preview.kpis.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {preview.kpis.map((k, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-3"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{k.label}</p>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white mt-1">{k.value}</p>
                </div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-white/[0.03] text-[10px] font-extrabold uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-white/10">
                <tr>
                  {preview.headers.map((h, i) => (
                    <th key={i} className="px-3.5 py-2.5 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {preview.rows.length === 0 ? (
                  <tr>
                    <td colSpan={preview.headers.length} className="px-4 py-6 text-center text-slate-500">
                      No live records found for this report category.
                    </td>
                  </tr>
                ) : (
                  preview.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3.5 py-2.5 whitespace-nowrap">
                          {String(cell ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Secret Passphrase Unlock Modal */}
      <Modal
        isOpen={unlockModalOpen}
        onClose={() => setUnlockModalOpen(false)}
        title="Unlock Confidential HR Reports"
        description="Enter your account password or HR Report Secret Passphrase to generate management reports."
      >
        <form onSubmit={handleUnlock} className="space-y-4 text-xs">
          <label className="block space-y-1.5">
            <span className="font-bold text-slate-700 dark:text-slate-300">
              Secret Passphrase / Account Password *
            </span>
            <input
              type="password"
              required
              autoFocus
              placeholder="Enter secret passphrase..."
              value={secretPass}
              onChange={(e) => setSecretPass(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUnlockModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={unlocking}
              className="px-4 py-2 rounded-xl bg-[#ED2618] text-white font-bold hover:bg-red-700 disabled:opacity-60"
            >
              {unlocking ? "Verifying..." : "Unlock Report Vault"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
