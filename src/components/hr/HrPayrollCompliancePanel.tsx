"use client";

import * as React from "react";
import {
  Banknote,
  ShieldCheck,
  CheckCircle2,
  Plus,
  RefreshCw,
  Printer,
  Calendar,
  Upload,
  FileSpreadsheet,
  Sliders,
  Edit3,
  Trash2,
  Mail,
  Download,
  AlertTriangle,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";
import {
  PayslipPrintableModal,
  type PayslipItemData,
} from "@/components/hr/PayslipPrintableModal";

interface HrPayrollCompliancePanelProps {
  scope: any;
  onRefreshOverview: () => void;
}

const DEFAULT_SPLIT = {
  basicPct: 40,
  housingPct: 20,
  transportPct: 15,
  feedingPct: 10,
  clothingPct: 5,
  otherPct: 10,
};

function fmtNaira(n: number | undefined): string {
  return `₦${Number(n || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function HrPayrollCompliancePanel({
  scope,
  onRefreshOverview,
}: HrPayrollCompliancePanelProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [runs, setRuns] = React.useState<any[]>([]);
  const [compliance, setCompliance] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [newRunOpen, setNewRunOpen] = React.useState(false);
  const [period, setPeriod] = React.useState(() => new Date().toISOString().slice(0, 7));
  const [runTitle, setRunTitle] = React.useState("");
  const [splitConfig, setSplitConfig] = React.useState(DEFAULT_SPLIT);
  const [selectedRun, setSelectedRun] = React.useState<any | null>(null);
  const [registerFilter, setRegisterFilter] = React.useState<"ALL" | "STAFF" | "CONTRACT">("ALL");

  // Item Variable Edit Modal
  const [editingItem, setEditingItem] = React.useState<any | null>(null);
  const [itemForm, setItemForm] = React.useState({
    bonuses: "0",
    salaryAdjustment: "0",
    unpaidDays: "0",
    loanDeduction: "0",
    otherDeductions: "0",
  });

  // Payslip Printable Modal
  const [payslipTarget, setPayslipTarget] = React.useState<{
    run: any;
    item: PayslipItemData;
  } | null>(null);

  // Roster Excel Import
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = React.useState(false);

  // Compliance modal
  const [compModalOpen, setCompModalOpen] = React.useState(false);
  const [compForm, setCompForm] = React.useState({
    title: "",
    category: "PENSION",
    dueDate: "",
    amount: "",
    reference: "",
  });

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [payRes, lifeRes] = await Promise.all([
        fetch("/api/hr/payroll", { cache: "no-store" }),
        fetch("/api/hr/lifecycle", { cache: "no-store" }),
      ]);
      if (payRes.ok) {
        const p = await payRes.json();
        const loadedRuns = p.runs || [];
        setRuns(loadedRuns);
        setSelectedRun((prev: any) => {
          if (!prev) return loadedRuns[0] || null;
          return loadedRuns.find((r: any) => r.id === prev.id) || loadedRuns[0] || null;
        });
      }
      if (lifeRes.ok) {
        const l = await lifeRes.json();
        setCompliance(l.compliance || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const [preparing, setPreparing] = React.useState(false);
  const handlePrepareRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setPreparing(true);
    try {
      const res = await fetch("/api/hr/payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          period,
          title: runTitle || `Dexta Africa Payroll — ${period}`,
          splitConfig,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to prepare payroll");
      toastSuccess(
        "NTA 2025 Payroll Prepared",
        `Generated ${data.run.items?.length || 0} staff schedules with automatic leave deductions.`
      );
      setNewRunOpen(false);
      setRunTitle("");
      await loadData();
      setSelectedRun(data.run);
      onRefreshOverview();
    } catch (err: any) {
      toastError("Payroll Generation Error", err.message);
    } finally {
      setPreparing(false);
    }
  };

  const handleImportRoster = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/hr/payroll/import", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      toastSuccess(
        "Roster Imported",
        `Created ${data.createdCount} and updated ${data.updatedCount} staff profiles from ${file.name}.`
      );
      await loadData();
      onRefreshOverview();
    } catch (err: any) {
      toastError("Import Failed", err.message);
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handlePayrollAction = async (id: string, action: string) => {
    const res = await fetch("/api/hr/payroll", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    const data = await res.json();
    if (!res.ok) {
      toastError("Action Blocked", data.error || "Failed to update payroll run.");
      return;
    }
    if (data.queuedForHrApproval) {
      toastSuccess(
        "Queued for HR Manager",
        "Your payroll submission has been sent to the HR Manager Approval Queue."
      );
    } else if (data.emailSummary) {
      toastSuccess(
        "Payroll Paid & Payslips Emailed",
        `Disbursed! Dispatched ${data.emailSummary.sentCount}/${data.emailSummary.total} PDF payslip emails to staff.`
      );
    } else {
      toastSuccess("Payroll Updated", `Payroll status is now ${data.run.status.replace(/_/g, " ")}.`);
    }
    await loadData();
    onRefreshOverview();
  };

  const handleDeleteRun = async (id: string) => {
    const res = await fetch(`/api/hr/payroll?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      toastError("Delete Blocked", data.error || "Cannot delete payroll run.");
      return;
    }
    toastSuccess("Deleted", "Draft payroll run removed.");
    setSelectedRun(null);
    await loadData();
    onRefreshOverview();
  };

  const handleInlineCellUpdate = async (
    itemId: string,
    field: "bonuses" | "salaryAdjustment" | "unpaidDays" | "loanDeduction" | "otherDeductions",
    rawValue: string
  ) => {
    if (!selectedRun) return;
    const numVal = Number(rawValue);
    if (Number.isNaN(numVal)) return;
    const res = await fetch("/api/hr/payroll", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: selectedRun.id,
        action: "update_item",
        itemId,
        itemPatch: { [field]: numVal },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toastError("Recalculation Error", data.error || "Could not update cell.");
      return;
    }
    toastSuccess("Worksheet Updated", "NTA 2025 PAYE & Net Pay recalculated.");
    await loadData();
    onRefreshOverview();
  };

  const handleResendPayslip = async (itemId: string, employeeName: string) => {
    if (!selectedRun) return;
    const res = await fetch("/api/hr/payroll", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: selectedRun.id,
        action: "resend_payslip",
        itemId,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.emailResult?.success) {
      toastError(
        "Email Failed",
        data.emailResult?.error || data.error || `Could not send payslip to ${employeeName}.`
      );
    } else {
      toastSuccess("Payslip Sent", `Emailed PDF payslip to ${employeeName}.`);
    }
    await loadData();
  };

  const openEditItem = (item: any) => {
    setEditingItem(item);
    setItemForm({
      bonuses: String(item.bonuses || 0),
      salaryAdjustment: String(item.salaryAdjustment || 0),
      unpaidDays: String(item.unpaidDays || 0),
      loanDeduction: String(item.loanDeduction || 0),
      otherDeductions: String(item.otherDeductions || 0),
    });
  };

  const handleSaveItemVariables = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRun || !editingItem) return;
    const res = await fetch("/api/hr/payroll", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: selectedRun.id,
        action: "update_item",
        itemId: editingItem.id,
        itemPatch: {
          bonuses: Number(itemForm.bonuses) || 0,
          salaryAdjustment: Number(itemForm.salaryAdjustment) || 0,
          unpaidDays: Number(itemForm.unpaidDays) || 0,
          loanDeduction: Number(itemForm.loanDeduction) || 0,
          otherDeductions: Number(itemForm.otherDeductions) || 0,
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toastError("Update Failed", data.error || "Failed to recalculate item.");
      return;
    }
    toastSuccess("Recalculated", `NTA 2025 PAYE & Net Pay updated for ${editingItem.employeeName}.`);
    setEditingItem(null);
    await loadData();
    onRefreshOverview();
  };

  const handleCreateCompliance = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hr/lifecycle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "compliance",
        title: compForm.title,
        category: compForm.category,
        dueDate: compForm.dueDate,
        amount: Number(compForm.amount) || 0,
        reference: compForm.reference,
      }),
    });
    if (!res.ok) {
      toastError("Error", "Could not create compliance record.");
      return;
    }
    toastSuccess("Created", "Statutory compliance item scheduled.");
    setCompModalOpen(false);
    setCompForm({ title: "", category: "PENSION", dueDate: "", amount: "", reference: "" });
    loadData();
    onRefreshOverview();
  };

  const handleMarkCompliancePaid = async (id: string) => {
    const res = await fetch("/api/hr/lifecycle", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "compliance", id, status: "PAID" }),
    });
    if (res.ok) {
      toastSuccess("Remittance Logged", "Statutory compliance marked as remitted.");
      loadData();
      onRefreshOverview();
    }
  };

  const filteredItems = React.useMemo(() => {
    if (!selectedRun?.items) return [];
    if (registerFilter === "ALL") return selectedRun.items;
    return selectedRun.items.filter((i: any) =>
      registerFilter === "CONTRACT"
        ? i.employmentCategory === "CONTRACT"
        : i.employmentCategory !== "CONTRACT"
    );
  }, [selectedRun, registerFilter]);

  const splitSum =
    Number(splitConfig.basicPct || 0) +
    Number(splitConfig.housingPct || 0) +
    Number(splitConfig.transportPct || 0) +
    Number(splitConfig.feedingPct || 0) +
    Number(splitConfig.clothingPct || 0) +
    Number(splitConfig.otherPct || 0);

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-red-500/10 text-red-600 text-[10px] font-extrabold uppercase tracking-wider mb-1">
            <ShieldCheck className="w-3 h-3" /> Nigeria Tax Act 2025 Engine
          </div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Automated Monthly Payroll Studio
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            40/20/15/10/5/10 split • 8%/10% PRA Pension • 1% NSITF • 20% Rent Relief (max ₦500k) • 5% Contract WHT • Leave Sync (÷ 22)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {scope?.isHr && (
            <>
              <a
                href="/api/hr/payroll/template"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600" />
                <span>Excel Template</span>
              </a>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportRoster}
                className="hidden"
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 text-red-600" />
                <span>{importing ? "Importing..." : "Import Excel Roster"}</span>
              </button>
              <button
                type="button"
                onClick={() => setNewRunOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ED2618] px-4 py-2 text-xs font-bold text-white hover:bg-red-700 shadow-sm cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Payroll Sheet</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.04] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Run Selector Cards */}
      {runs.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {runs.map((run) => {
            const isSelected = selectedRun?.id === run.id;
            return (
              <div
                key={run.id}
                onClick={() => setSelectedRun(run)}
                className={`rounded-2xl border p-4 cursor-pointer transition-all ${
                  isSelected
                    ? "border-red-500 bg-red-50/40 dark:bg-red-500/10 shadow-sm"
                    : "border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] hover:border-slate-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-red-600">
                      {run.period}
                    </span>
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {run.title}
                    </h4>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                    {run.status.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-white/10 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Gross</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {fmtNaira(run.totalGross)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">PAYE + WHT</span>
                    <span className="font-mono font-bold text-amber-600">
                      {fmtNaira((run.totalPaye || 0) + (run.totalWht || 0))}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Net Pay</span>
                    <span className="font-mono font-bold text-emerald-600">
                      {fmtNaira(run.totalNet)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected Run Workspace */}
      {selectedRun ? (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-5 shadow-xs">
          {/* Top Bar & 3-Stage Approval Buttons */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 dark:border-white/10 pb-4">
            <div>
              <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                {selectedRun.title} ({selectedRun.period})
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Prepared by {selectedRun.preparedBy}
                {selectedRun.financeReviewedBy ? ` • Finance: ${selectedRun.financeReviewedBy}` : ""}
                {selectedRun.approvedBy ? ` • MD: ${selectedRun.approvedBy}` : ""}
                {selectedRun.paidBy ? ` • Paid by: ${selectedRun.paidBy}` : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`/api/hr/payroll/export?runId=${encodeURIComponent(selectedRun.id)}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.04]"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                Export .xlsx Workbook
              </a>

              {scope?.isHr && selectedRun.status === "DRAFT" && (
                <>
                  <button
                    type="button"
                    onClick={() => handlePayrollAction(selectedRun.id, "submit_for_finance")}
                    className="rounded-xl bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Submit to Finance
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteRun(selectedRun.id)}
                    className="rounded-xl border border-red-200 text-red-600 hover:bg-red-50 px-3 py-2 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Draft
                  </button>
                </>
              )}

              {(scope?.isFinance || scope?.isManagement) &&
                selectedRun.status === "PENDING_FINANCE_REVIEW" && (
                  <button
                    type="button"
                    onClick={() => handlePayrollAction(selectedRun.id, "finance_approve")}
                    className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Finance Endorse → MD
                  </button>
                )}

              {scope?.isManagement &&
                (selectedRun.status === "PENDING_MANAGEMENT_APPROVAL" ||
                  selectedRun.status === "PENDING_FINANCE_REVIEW") && (
                  <button
                    type="button"
                    onClick={() => handlePayrollAction(selectedRun.id, "management_approve")}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    MD Final Approve
                  </button>
                )}

              {(scope?.isFinance || scope?.isManagement) &&
                selectedRun.status === "APPROVED_FOR_PAYMENT" && (
                  <button
                    type="button"
                    onClick={() => handlePayrollAction(selectedRun.id, "finance_mark_paid")}
                    className="rounded-xl bg-slate-900 dark:bg-white dark:text-slate-900 text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
                  >
                    Mark Disbursed / Paid
                  </button>
                )}
            </div>
          </div>

          {/* Remittance Schedule Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <SummaryCard label="Total Gross" value={fmtNaira(selectedRun.totalGross)} />
            <SummaryCard label="Total Net Pay" value={fmtNaira(selectedRun.totalNet)} accent="emerald" />
            <SummaryCard label="PAYE Tax" value={fmtNaira(selectedRun.totalPaye)} accent="amber" />
            <SummaryCard label="PRA Pension (18%)" value={fmtNaira(selectedRun.totalPension)} />
            <SummaryCard label="NSITF (1% Emp)" value={fmtNaira(selectedRun.totalNsitf)} />
            <SummaryCard
              label="NHF / WHT"
              value={fmtNaira((selectedRun.totalNhf || 0) + (selectedRun.totalWht || 0))}
            />
          </div>

          {/* Accounts Leave Deduction Audit Banner */}
          {selectedRun.items?.some((i: any) => Number(i.leaveDeduction || 0) > 0) && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 dark:bg-amber-500/10 dark:border-amber-500/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Accounts Leave Sync Active:{" "}
                  {selectedRun.items.filter((i: any) => Number(i.leaveDeduction || 0) > 0).length} staff
                  with synced unpaid/overstay leave deductions (Monthly Gross ÷ 22) totaling{" "}
                  <strong className="font-mono">
                    {fmtNaira(
                      selectedRun.items.reduce(
                        (s: number, i: any) => s + Number(i.leaveDeduction || 0),
                        0
                      )
                    )}
                  </strong>
                  .
                </span>
              </div>
            </div>
          )}

          {/* Register Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-white/[0.05] p-1">
              {(["ALL", "STAFF", "CONTRACT"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setRegisterFilter(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    registerFilter === tab
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {tab === "ALL"
                    ? `All (${selectedRun.items?.length || 0})`
                    : tab === "STAFF"
                      ? "Regular Staff (PAYE)"
                      : "Contract Staff (WHT)"}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500">
              {selectedRun.status === "DRAFT"
                ? "Excel Worksheet Mode: Edit Bonus, Adj, Unpaid Days, or Loan cells directly and press Tab/Enter to auto-recalculate."
                : "Read-only locked ledger. Export .xlsx or print/resend individual staff PDF payslips."}
            </p>
          </div>

          {/* Interactive Excel-Style Payroll Worksheet Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
            <table className="w-full text-left text-xs min-w-[980px]">
              <thead className="bg-slate-50 dark:bg-white/[0.03] text-[10px] font-extrabold uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-white/10">
                <tr>
                  <th className="px-4 py-3">Staff &amp; Bank</th>
                  <th className="px-3 py-3 text-right">Gross (₦)</th>
                  <th className="px-2 py-3 text-right">Bonus (₦)</th>
                  <th className="px-2 py-3 text-right">Adj (₦)</th>
                  <th className="px-2 py-3 text-right">Unpaid Days</th>
                  <th className="px-2 py-3 text-right">Loan (₦)</th>
                  <th className="px-3 py-3 text-right">Pension (8%)</th>
                  <th className="px-3 py-3 text-right">PAYE / WHT</th>
                  <th className="px-3 py-3 text-right">Net Pay (₦)</th>
                  <th className="px-3 py-3 text-center">Payslip Email</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filteredItems.map((item: any) => {
                  const isDraftEditable =
                    selectedRun.status === "DRAFT" && (scope?.isHr || scope?.isManagement);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900 dark:text-white">{item.employeeName}</p>
                        <p className="text-[10px] text-slate-500">
                          {item.department} • {item.employmentCategory || "STAFF"}
                          {item.bankName ? ` • ${item.bankName} (${item.bankAccountNumber || "—"})` : ""}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-mono">{fmtNaira(item.grossPay)}</td>
                      <td className="px-2 py-2 text-right">
                        {isDraftEditable ? (
                          <input
                            type="number"
                            defaultValue={item.bonuses || 0}
                            onBlur={(e) => {
                              if (Number(e.target.value) !== Number(item.bonuses || 0)) {
                                handleInlineCellUpdate(item.id, "bonuses", e.target.value);
                              }
                            }}
                            className="w-20 text-right font-mono rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2 py-1 text-xs focus:border-red-500 focus:outline-none"
                          />
                        ) : (
                          <span className="font-mono text-emerald-600">{fmtNaira(item.bonuses)}</span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right">
                        {isDraftEditable ? (
                          <input
                            type="number"
                            defaultValue={item.salaryAdjustment || 0}
                            onBlur={(e) => {
                              if (Number(e.target.value) !== Number(item.salaryAdjustment || 0)) {
                                handleInlineCellUpdate(item.id, "salaryAdjustment", e.target.value);
                              }
                            }}
                            className="w-20 text-right font-mono rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2 py-1 text-xs focus:border-red-500 focus:outline-none"
                          />
                        ) : (
                          <span className="font-mono">{fmtNaira(item.salaryAdjustment)}</span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right">
                        {isDraftEditable ? (
                          <div className="inline-flex flex-col items-end">
                            <input
                              type="number"
                              min={0}
                              defaultValue={item.unpaidDays || 0}
                              onBlur={(e) => {
                                if (Number(e.target.value) !== Number(item.unpaidDays || 0)) {
                                  handleInlineCellUpdate(item.id, "unpaidDays", e.target.value);
                                }
                              }}
                              className="w-14 text-right font-mono rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2 py-1 text-xs focus:border-red-500 focus:outline-none"
                            />
                            {item.leaveDeduction > 0 && (
                              <span className="text-[9px] text-amber-600 font-mono mt-0.5">
                                -{fmtNaira(item.leaveDeduction)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="font-mono text-amber-600">
                            {item.unpaidDays || 0}d ({fmtNaira(item.leaveDeduction)})
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right">
                        {isDraftEditable ? (
                          <input
                            type="number"
                            min={0}
                            defaultValue={item.loanDeduction || 0}
                            onBlur={(e) => {
                              if (Number(e.target.value) !== Number(item.loanDeduction || 0)) {
                                handleInlineCellUpdate(item.id, "loanDeduction", e.target.value);
                              }
                            }}
                            className="w-20 text-right font-mono rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2 py-1 text-xs focus:border-red-500 focus:outline-none"
                          />
                        ) : (
                          <span className="font-mono text-red-600">{fmtNaira(item.loanDeduction)}</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono">{fmtNaira(item.employeePension)}</td>
                      <td className="px-3 py-3 text-right font-mono text-amber-600">
                        {fmtNaira((item.payeTax || 0) + (item.whtDeduction || 0))}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-extrabold text-slate-900 dark:text-white">
                        {fmtNaira(item.netPay)}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.payslipEmailStatus === "SENT"
                              ? "bg-emerald-50 text-emerald-700"
                              : item.payslipEmailStatus === "FAILED"
                                ? "bg-red-50 text-red-700"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {item.payslipEmailStatus || "PENDING"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {isDraftEditable && (
                          <button
                            type="button"
                            onClick={() => openEditItem(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 px-2 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                        )}
                        {selectedRun.status === "PAID" && (
                          <button
                            type="button"
                            onClick={() => handleResendPayslip(item.id, item.employeeName)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 px-2 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                            title="Email PDF Payslip"
                          >
                            <Mail className="w-3 h-3 text-red-600" /> Email
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPayslipTarget({ run: selectedRun, item })}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-white dark:text-slate-900 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                        >
                          <Printer className="w-3 h-3" /> Payslip
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center space-y-2">
          <Banknote className="w-9 h-9 text-red-600 mx-auto" />
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
            No Payroll Runs Yet
          </h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Import your Excel payroll roster or click <strong>Run Monthly Payroll</strong> to automatically compute NTA 2025 PAYE, Pension, NSITF, and Leave Deductions.
          </p>
        </div>
      )}

      {/* Statutory Compliance Calendar */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Statutory Remittance & Compliance Tracker
            </h4>
            <p className="text-xs text-slate-500">
              Track PAYE, PENCOM, NSITF, NHF, and WHT filing deadlines.
            </p>
          </div>
          {scope?.isHr && (
            <button
              type="button"
              onClick={() => setCompModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Remittance
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {compliance.map((c: any) => (
            <div
              key={c.id}
              className="rounded-2xl border border-slate-200/80 dark:border-white/10 p-3.5 flex items-center justify-between gap-3"
            >
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-red-600">
                  {c.category}
                </span>
                <p className="text-xs font-bold text-slate-900 dark:text-white">{c.title}</p>
                <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                  <Calendar className="w-3 h-3" /> Due {formatDate(c.dueDate)} • {fmtNaira(c.amount)}
                </p>
              </div>
              {c.status === "PAID" ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Paid
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleMarkCompliancePaid(c.id)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 cursor-pointer"
                >
                  Mark Paid
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Modal: Prepare New Payroll Run */}
      <Modal
        isOpen={newRunOpen}
        onClose={() => setNewRunOpen(false)}
        title="Prepare NTA 2025 Monthly Payroll"
        description="Configure period and Gross Pay split percentages before generating."
      >
        <form onSubmit={handlePrepareRun} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Period (YYYY-MM)</span>
              <input
                type="month"
                required
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Run Title</span>
              <input
                type="text"
                placeholder={`Payroll Schedule ${period}`}
                value={runTitle}
                onChange={(e) => setRunTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </label>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                <Sliders className="w-3.5 h-3.5 text-red-600" /> Gross Pay Split (%)
              </span>
              <span className={`text-[11px] font-bold ${Math.abs(splitSum - 100) < 0.01 ? "text-emerald-600" : "text-amber-600"}`}>
                Total: {splitSum}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              {(
                [
                  ["basicPct", "Basic %"],
                  ["housingPct", "Housing %"],
                  ["transportPct", "Transport %"],
                  ["feedingPct", "Feeding %"],
                  ["clothingPct", "Clothing %"],
                  ["otherPct", "Other %"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="block">
                  <span className="text-[10px] text-slate-500">{label}</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={splitConfig[key]}
                    onChange={(e) =>
                      setSplitConfig((prev) => ({ ...prev, [key]: Number(e.target.value) || 0 }))
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewRunOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={preparing}
              className="px-4 py-2 rounded-xl bg-[#ED2618] text-white text-xs font-bold hover:bg-red-700 disabled:opacity-60"
            >
              {preparing ? "Calculating..." : "Generate Payroll"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Edit Item Monthly Variable Inputs */}
      <Modal
        isOpen={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title={`Adjust Monthly Inputs — ${editingItem?.employeeName || ""}`}
        description="Bonuses & Salary Adjustments are taxed at the employee's marginal NTA 2025 rate."
      >
        <form onSubmit={handleSaveItemVariables} className="space-y-3">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="block space-y-1">
              <span className="font-bold">Bonus (₦)</span>
              <input
                type="number"
                value={itemForm.bonuses}
                onChange={(e) => setItemForm((p) => ({ ...p, bonuses: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Salary Adjustment (₦)</span>
              <input
                type="number"
                value={itemForm.salaryAdjustment}
                onChange={(e) => setItemForm((p) => ({ ...p, salaryAdjustment: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Unpaid Leave Days (÷ 22)</span>
              <input
                type="number"
                min={0}
                value={itemForm.unpaidDays}
                onChange={(e) => setItemForm((p) => ({ ...p, unpaidDays: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Loan / Advance Deduction (₦)</span>
              <input
                type="number"
                min={0}
                value={itemForm.loanDeduction}
                onChange={(e) => setItemForm((p) => ({ ...p, loanDeduction: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="font-bold">Other Deductions (₦)</span>
            <input
              type="number"
              min={0}
              value={itemForm.otherDeductions}
              onChange={(e) => setItemForm((p) => ({ ...p, otherDeductions: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingItem(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700"
            >
              Save & Recalculate
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Compliance Remittance */}
      <Modal
        isOpen={compModalOpen}
        onClose={() => setCompModalOpen(false)}
        title="Schedule Statutory Remittance"
      >
        <form onSubmit={handleCreateCompliance} className="space-y-3 text-xs">
          <input
            type="text"
            required
            placeholder="Title (e.g. December 2026 PAYE Remittance)"
            value={compForm.title}
            onChange={(e) => setCompForm((p) => ({ ...p, title: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={compForm.category}
              onChange={(e) => setCompForm((p) => ({ ...p, category: e.target.value }))}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
            >
              <option value="PENSION">PENCOM Pension</option>
              <option value="PAYE">LIRS / PAYE</option>
              <option value="NSITF">NSITF</option>
              <option value="NHF">NHF</option>
              <option value="WHT">WHT</option>
            </select>
            <input
              type="date"
              required
              value={compForm.dueDate}
              onChange={(e) => setCompForm((p) => ({ ...p, dueDate: e.target.value }))}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
            />
          </div>
          <input
            type="number"
            placeholder="Amount (₦)"
            value={compForm.amount}
            onChange={(e) => setCompForm((p) => ({ ...p, amount: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCompModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-red-600 text-white font-bold"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Payslip Modal */}
      <PayslipPrintableModal
        open={Boolean(payslipTarget)}
        onClose={() => setPayslipTarget(null)}
        period={payslipTarget?.run.period || ""}
        runTitle={payslipTarget?.run.title || ""}
        status={payslipTarget?.run.status || ""}
        item={payslipTarget?.item || null}
      />
    </div>
  );
}

function SummaryCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: "emerald" | "amber";
}) {
  const color =
    accent === "emerald"
      ? "text-emerald-600"
      : accent === "amber"
        ? "text-amber-600"
        : "text-slate-900 dark:text-white";
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`text-sm font-extrabold font-mono mt-1 ${color}`}>{value}</p>
    </div>
  );
}
