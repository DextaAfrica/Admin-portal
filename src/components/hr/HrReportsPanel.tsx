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
  Printer,
} from "lucide-react";
import { useToast } from "@/components/ui/Toast";

interface HrReportsPanelProps {
  scope: any;
}

const REPORT_DEFS = [
  {
    id: "headcount",
    title: "Employee Headcount Report",
    description: "Complete active & probation staff roster by department, role, and confirmation status.",
    icon: Users,
    tone: "bg-red-50 dark:bg-red-500/10 text-[#ED2618]",
  },
  {
    id: "recruitment",
    title: "Recruitment & Pipeline Report",
    description: "Manpower requisitions, candidate stages, interview scores, and issued offers.",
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
    title: "Leave History & Balances",
    description: "Annual, sick, maternity, paternity, exam, and compassionate leave utilization.",
    icon: Calendar,
    tone: "bg-amber-50 dark:bg-amber-500/10 text-amber-600",
  },
  {
    id: "payroll",
    title: "Payroll & Statutory Report",
    description: "Monthly gross, PAYE, Pension, NSITF, and net disbursement schedule.",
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
  const [preview, setPreview] = React.useState<{
    type: string;
    title: string;
    headers: string[];
    rows: unknown[][];
  } | null>(null);
  const [loadingId, setLoadingId] = React.useState<string | null>(null);

  const visibleReports = REPORT_DEFS.filter(
    (r) => !r.restrictedPayroll || scope?.canRunPayroll || scope?.isManagement || scope?.isFinance || scope?.isAuditor
  );

  const handlePreview = async (id: string, title: string) => {
    setLoadingId(id);
    try {
      const res = await fetch(`/api/hr/reports?type=${id}&format=json`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load report");
      setPreview({ type: id, title, headers: data.headers || [], rows: data.rows || [] });
    } catch (e: any) {
      toastError("Report Error", e.message);
    } finally {
      setLoadingId(null);
    }
  };

  const handleDownloadCsv = (id: string, title: string) => {
    window.open(`/api/hr/reports?type=${id}&format=csv`, "_blank");
    toastSuccess("Export Started", `${title} CSV download initiated.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[#ED2618]" />
            <span>HR Reports &amp; Management Exports</span>
          </h2>
          <p className="text-xs text-slate-500">
            Generate and export real-time headcount, attendance, leave, recruitment, payroll, training, and turnover reports.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-bold hover:border-[#ED2618] cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>Print Summary</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleReports.map((report) => {
          const Icon = report.icon;
          return (
            <div
              key={report.id}
              className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 flex flex-col justify-between gap-4 shadow-xs"
            >
              <div>
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center mb-3 ${report.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{report.title}</h3>
                <p className="text-xs text-slate-500 mt-1">{report.description}</p>
              </div>
              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => handlePreview(report.id, report.title)}
                  disabled={loadingId === report.id}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#ED2618] cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{loadingId === report.id ? "Loading..." : "Preview"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadCsv(report.id, report.title)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#ED2618] hover:bg-[#d01f12] text-white px-3 py-2 text-xs font-bold cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {preview && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {preview.title} ({preview.rows.length} records)
              </h3>
              <p className="text-[11px] text-slate-500">Live production snapshot</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadCsv(preview.type, preview.title)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="rounded-xl border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>

          {preview.rows.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No records available for this report yet.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] text-slate-500 font-bold sticky top-0">
                  <tr>
                    {preview.headers.map((h) => (
                      <th key={h} className="py-2.5 px-3 whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                  {preview.rows.slice(0, 50).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                          {cell === null || cell === undefined || cell === "" ? "—" : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
