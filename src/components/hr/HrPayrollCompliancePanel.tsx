"use client";

import * as React from "react";
import {
  Banknote,
  ShieldCheck,
  CheckCircle2,
  Plus,
  RefreshCw,
  Printer,
  FileText,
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
  const [copyFromRunId, setCopyFromRunId] = React.useState("");
  const [splitConfig, setSplitConfig] = React.useState(DEFAULT_SPLIT);
  const [selectedRun, setSelectedRun] = React.useState<any | null>(null);
  const [workbookSheet, setWorkbookSheet] = React.useState<
    "inputs" | "staff" | "contract" | "summary"
  >("inputs");
  const [addLineOpen, setAddLineOpen] = React.useState(false);
  const [addingLine, setAddingLine] = React.useState(false);
  const [newLineForm, setNewLineForm] = React.useState({
    employeeName: "",
    department: "Operations",
    jobTitle: "Staff",
    workEmail: "",
    employmentCategory: "STAFF",
    monthlyGross: "",
    bonuses: "0",
    loanDeduction: "0",
    otherDeductions: "0",
    bankName: "",
    bankAccountNumber: "",
    annualRentPaid: "0",
  });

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
          ...(copyFromRunId ? { copyFromRunId } : {}),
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
    field:
      | "monthlyGross"
      | "employmentCategory"
      | "bonuses"
      | "salaryAdjustment"
      | "unpaidDays"
      | "loanDeduction"
      | "otherDeductions"
      | "prorationFactor",
    rawValue: string
  ) => {
    if (!selectedRun) return;
    const isStringField = field === "employmentCategory";
    const parsedVal = isStringField ? rawValue : Number(rawValue);
    if (!isStringField && Number.isNaN(parsedVal)) return;
    const res = await fetch("/api/hr/payroll", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: selectedRun.id,
        action: "update_item",
        itemId,
        itemPatch: { [field]: parsedVal },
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

  const summaryMetrics = React.useMemo(() => {
    const items = selectedRun?.items || [];
    const staffItems = items.filter((i: any) => i.employmentCategory !== "CONTRACT");
    const contractItems = items.filter((i: any) => i.employmentCategory === "CONTRACT");

    const sumBy = (arr: any[], fn: (i: any) => number) =>
      arr.reduce((acc, item) => acc + Number(fn(item) || 0), 0);

    const calcGroup = (arr: any[]) => ({
      headcount: arr.length,
      basic: sumBy(arr, (i) => i.basicSalary),
      housing: sumBy(arr, (i) => i.housingAllowance),
      transport: sumBy(arr, (i) => i.transportAllowance),
      feeding: sumBy(arr, (i) => i.feedingAllowance),
      clothing: sumBy(arr, (i) => i.clothingAllowance),
      otherAllow: sumBy(arr, (i) => i.otherAllowance),
      adjustments: sumBy(arr, (i) => i.salaryAdjustment),
      bonuses: sumBy(arr, (i) => i.bonuses),
      gross: sumBy(arr, (i) => i.grossPay),
      empPension: sumBy(arr, (i) => i.employeePension),
      nhf: sumBy(arr, (i) => i.nhfDeduction),
      paye: sumBy(arr, (i) => i.payeTax),
      wht: sumBy(arr, (i) => i.whtDeduction),
      otherDed: sumBy(arr, (i) => (i.leaveDeduction || 0) + (i.loanDeduction || 0) + (i.otherDeductions || 0)),
      totalDed: sumBy(arr, (i) => i.totalDeductions),
      net: sumBy(arr, (i) => i.netPay),
      emprPension: sumBy(arr, (i) => i.employerPension),
      nsitf: sumBy(arr, (i) => i.nsitf),
    });

    const staff = calcGroup(staffItems);
    const contract = calcGroup(contractItems);
    const consolidated = calcGroup(items);

    const deptMap = new Map<
      string,
      {
        department: string;
        staffCount: number;
        staffGross: number;
        staffNet: number;
        contractCount: number;
        contractGross: number;
        totalCost: number;
      }
    >();
    for (const item of items) {
      const dept = item.department || "General";
      const cur = deptMap.get(dept) || {
        department: dept,
        staffCount: 0,
        staffGross: 0,
        staffNet: 0,
        contractCount: 0,
        contractGross: 0,
        totalCost: 0,
      };
      const itemCost =
        Number(item.grossPay || 0) +
        Number(item.employerPension || 0) +
        Number(item.nsitf || 0);
      if (item.employmentCategory === "CONTRACT") {
        cur.contractCount += 1;
        cur.contractGross += Number(item.grossPay || 0);
      } else {
        cur.staffCount += 1;
        cur.staffGross += Number(item.grossPay || 0);
        cur.staffNet += Number(item.netPay || 0);
      }
      cur.totalCost += itemCost;
      deptMap.set(dept, cur);
    }

    return {
      staffItems,
      contractItems,
      staff,
      contract,
      consolidated,
      departments: Array.from(deptMap.values()).sort((a, b) =>
        a.department.localeCompare(b.department)
      ),
    };
  }, [selectedRun]);

  const handleAddLineItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRun) return;
    setAddingLine(true);
    try {
      const res = await fetch("/api/hr/payroll", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedRun.id,
          action: "add_item",
          newItem: {
            ...newLineForm,
            monthlyGross: Number(newLineForm.monthlyGross) || 0,
            bonuses: Number(newLineForm.bonuses) || 0,
            loanDeduction: Number(newLineForm.loanDeduction) || 0,
            otherDeductions: Number(newLineForm.otherDeductions) || 0,
            annualRentPaid: Number(newLineForm.annualRentPaid) || 0,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not add payroll line item");
      setSelectedRun(data.run);
      setRuns((prev) => prev.map((r) => (r.id === data.run.id ? data.run : r)));
      toastSuccess("Line Item Added", `${newLineForm.employeeName} added and saved to master roster.`);
      setAddLineOpen(false);
      setNewLineForm({
        employeeName: "",
        department: "Operations",
        jobTitle: "Staff",
        workEmail: "",
        employmentCategory: "STAFF",
        monthlyGross: "",
        bonuses: "0",
        loanDeduction: "0",
        otherDeductions: "0",
        bankName: "",
        bankAccountNumber: "",
        annualRentPaid: "0",
      });
      onRefreshOverview();
    } catch (err: any) {
      toastError("Add Line Failed", err.message);
    } finally {
      setAddingLine(false);
    }
  };

  const handleRemoveLineItem = async (itemId: string, name: string) => {
    if (!selectedRun) return;
    const res = await fetch("/api/hr/payroll", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selectedRun.id, action: "remove_item", itemId }),
    });
    const data = await res.json();
    if (!res.ok) {
      toastError("Remove Failed", data.error || "Could not remove line item.");
      return;
    }
    setSelectedRun(data.run);
    setRuns((prev) => prev.map((r) => (r.id === data.run.id ? data.run : r)));
    toastSuccess("Removed", `${name} removed from this payroll sheet.`);
  };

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
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Monthly Payroll Studio
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Create monthly payroll, add or edit staff line items, review Staff &amp; Contract registers, generate PDFs, and send to Accounts for approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {scope?.isHr && (
            <>
              <button
                type="button"
                onClick={() => {
                  setCopyFromRunId(runs[0]?.id || "");
                  setNewRunOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ED2618] px-4 py-2 text-xs font-bold text-white hover:bg-red-700 shadow-sm cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create New Payroll</span>
              </button>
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
                <span>{importing ? "Importing..." : "Import Excel Payroll"}</span>
              </button>
              <a
                href="/api/hr/payroll/template"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600" />
                <span>Template</span>
              </a>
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
              {scope?.isHr && (selectedRun.status === "DRAFT" || selectedRun.status === "REJECTED") && (
                <button
                  type="button"
                  onClick={() => setAddLineOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Staff / Line Item
                </button>
              )}
              <a
                href={`/api/hr/payroll/pdf?runId=${encodeURIComponent(selectedRun.id)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08]"
              >
                <FileText className="w-3.5 h-3.5 text-red-600" />
                Generate Payroll PDF
              </a>
              <a
                href={`/api/hr/payroll/export?runId=${encodeURIComponent(selectedRun.id)}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.04]"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                Export .xlsx
              </a>

              {scope?.isHr && (selectedRun.status === "DRAFT" || selectedRun.status === "REJECTED") && (
                <>
                  <button
                    type="button"
                    onClick={() => handlePayrollAction(selectedRun.id, "submit_for_finance")}
                    className="rounded-xl bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Send to Accounts for Approval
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

          {/* 4-Stage Excel-Aligned Workbook Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap rounded-xl bg-slate-100 dark:bg-white/[0.05] p-1 gap-1">
              {[
                { id: "inputs", label: `1. Monthly Inputs (${selectedRun.items?.length || 0})` },
                { id: "staff", label: `2. Staff Payroll (${summaryMetrics.staffItems.length})` },
                { id: "contract", label: `3. Contract Payroll (${summaryMetrics.contractItems.length})` },
                { id: "summary", label: "4. Summary & Remittances" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorkbookSheet(tab.id as any)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    workbookSheet === tab.id
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500">
              {workbookSheet === "inputs"
                ? selectedRun.status === "DRAFT" || selectedRun.status === "REJECTED"
                  ? "Stage 1 (Editable): Add staff line items or edit monthly salary, bonuses, adjustments, unpaid leave days, or loans."
                  : "Stage 1 (Locked): Monthly variable inputs are locked after submission."
                : workbookSheet === "staff"
                  ? "Stage 2A: Permanent Staff Register with computed PenCom, PAYE, deductions, and Net Pay."
                  : workbookSheet === "contract"
                    ? "Stage 2B: Separate Contract Staff Register (never mixed with Permanent Staff)."
                    : "Stage 3: Consolidated Summary, Statutory Remittances & Departmental Cost for Accounts & Management."}
            </p>
          </div>

          {/* SHEET 1: MONTHLY VARIABLE INPUTS */}
          {workbookSheet === "inputs" && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
              <table className="w-full text-left text-xs min-w-[1020px]">
                <thead className="bg-[#1F3864] text-white text-[10px] font-extrabold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Employee &amp; Bank</th>
                    <th className="px-2 py-3">Category</th>
                    <th className="px-2 py-3 text-right">Monthly Gross (₦)</th>
                    <th className="px-2 py-3 text-right">Proration</th>
                    <th className="px-2 py-3 text-right">Salary Adj (+/-)</th>
                    <th className="px-2 py-3 text-right">Bonus (₦)</th>
                    <th className="px-2 py-3 text-right">Unpaid Days</th>
                    <th className="px-2 py-3 text-right">Loan Ded. (₦)</th>
                    <th className="px-2 py-3 text-right">Other Ded. (₦)</th>
                    <th className="px-3 py-3 text-right">Computed Net Pay</th>
                    <th className="px-2 py-3 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {(selectedRun.items || []).map((item: any) => {
                    const isDraftEditable =
                      (selectedRun.status === "DRAFT" || selectedRun.status === "REJECTED") &&
                      (scope?.isHr || scope?.isManagement);
                    const baseMonthlyGross = Number(item.baseSalary || 0) + Number(item.allowances || 0);
                    return (
                      <tr key={item.id} className="hover:bg-amber-50/40 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900 dark:text-white">{item.employeeName}</p>
                          <p className="text-[10px] text-slate-500">
                            {item.department}
                            {item.bankName ? ` • ${item.bankName} (${item.bankAccountNumber || "—"})` : ""}
                          </p>
                        </td>
                        <td className="px-2 py-2">
                          {isDraftEditable ? (
                            <select
                              value={item.employmentCategory || "STAFF"}
                              onChange={(e) =>
                                handleInlineCellUpdate(item.id, "employmentCategory", e.target.value)
                              }
                              className="rounded-lg border border-amber-300 dark:border-white/10 bg-amber-50/60 dark:bg-slate-900 px-2 py-1 text-xs font-semibold"
                            >
                              <option value="STAFF">Staff</option>
                              <option value="CONTRACT">Contract</option>
                            </select>
                          ) : (
                            <span className="font-semibold">{item.employmentCategory || "STAFF"}</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {isDraftEditable ? (
                            <input
                              type="number"
                              min={0}
                              defaultValue={baseMonthlyGross || item.grossPay || 0}
                              onBlur={(e) => {
                                const nextVal = Number(e.target.value);
                                if (!Number.isNaN(nextVal) && nextVal !== baseMonthlyGross) {
                                  handleInlineCellUpdate(item.id, "monthlyGross", e.target.value);
                                }
                              }}
                              className="w-24 text-right font-mono rounded-lg border border-amber-300 dark:border-white/10 bg-amber-50/60 dark:bg-slate-900 px-2 py-1 text-xs focus:border-red-500 focus:outline-none"
                            />
                          ) : (
                            <span className="font-mono">{fmtNaira(baseMonthlyGross)}</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {isDraftEditable ? (
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              max={1}
                              defaultValue={item.prorationFactor ?? 1}
                              onBlur={(e) => {
                                if (Number(e.target.value) !== Number(item.prorationFactor ?? 1)) {
                                  handleInlineCellUpdate(item.id, "prorationFactor", e.target.value);
                                }
                              }}
                              className="w-16 text-right font-mono rounded-lg border border-amber-300 dark:border-white/10 bg-amber-50/60 dark:bg-slate-900 px-2 py-1 text-xs"
                            />
                          ) : (
                            <span className="font-mono">{Math.round((item.prorationFactor ?? 1) * 100)}%</span>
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
                              className="w-20 text-right font-mono rounded-lg border border-amber-300 dark:border-white/10 bg-amber-50/60 dark:bg-slate-900 px-2 py-1 text-xs"
                            />
                          ) : (
                            <span className="font-mono">{fmtNaira(item.salaryAdjustment)}</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {isDraftEditable ? (
                            <input
                              type="number"
                              min={0}
                              defaultValue={item.bonuses || 0}
                              onBlur={(e) => {
                                if (Number(e.target.value) !== Number(item.bonuses || 0)) {
                                  handleInlineCellUpdate(item.id, "bonuses", e.target.value);
                                }
                              }}
                              className="w-20 text-right font-mono rounded-lg border border-amber-300 dark:border-white/10 bg-amber-50/60 dark:bg-slate-900 px-2 py-1 text-xs"
                            />
                          ) : (
                            <span className="font-mono">{fmtNaira(item.bonuses)}</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {isDraftEditable ? (
                            <input
                              type="number"
                              min={0}
                              defaultValue={item.unpaidDays || 0}
                              onBlur={(e) => {
                                if (Number(e.target.value) !== Number(item.unpaidDays || 0)) {
                                  handleInlineCellUpdate(item.id, "unpaidDays", e.target.value);
                                }
                              }}
                              className="w-16 text-right font-mono rounded-lg border border-amber-300 dark:border-white/10 bg-amber-50/60 dark:bg-slate-900 px-2 py-1 text-xs"
                            />
                          ) : (
                            <span className="font-mono">{item.unpaidDays || 0}d</span>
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
                              className="w-20 text-right font-mono rounded-lg border border-amber-300 dark:border-white/10 bg-amber-50/60 dark:bg-slate-900 px-2 py-1 text-xs"
                            />
                          ) : (
                            <span className="font-mono">{fmtNaira(item.loanDeduction)}</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {isDraftEditable ? (
                            <input
                              type="number"
                              min={0}
                              defaultValue={item.otherDeductions || 0}
                              onBlur={(e) => {
                                if (Number(e.target.value) !== Number(item.otherDeductions || 0)) {
                                  handleInlineCellUpdate(item.id, "otherDeductions", e.target.value);
                                }
                              }}
                              className="w-20 text-right font-mono rounded-lg border border-amber-300 dark:border-white/10 bg-amber-50/60 dark:bg-slate-900 px-2 py-1 text-xs"
                            />
                          ) : (
                            <span className="font-mono">{fmtNaira(item.otherDeductions)}</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-extrabold text-emerald-700 dark:text-emerald-400">
                          {fmtNaira(item.netPay)}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {isDraftEditable && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLineItem(item.id, item.employeeName)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
                              title="Remove line item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* SHEET 2 & 3: STAFF PAYROLL (PERMANENT) OR CONTRACT PAYROLL */}
          {(workbookSheet === "staff" || workbookSheet === "contract") && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
              {(() => {
                const sheetRows =
                  workbookSheet === "staff"
                    ? summaryMetrics.staffItems
                    : summaryMetrics.contractItems;
                const totals =
                  workbookSheet === "staff" ? summaryMetrics.staff : summaryMetrics.contract;
                if (sheetRows.length === 0) {
                  return (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No active {workbookSheet === "staff" ? "Permanent Staff" : "Contract Staff"} in this payroll run. Switch an employee&apos;s category in <strong>1. Monthly Inputs</strong> if needed.
                    </div>
                  );
                }
                return (
                  <table className="w-full text-left text-xs min-w-[1250px]">
                    <thead className="bg-[#1F3864] text-white text-[10px] font-extrabold uppercase tracking-wider">
                      <tr>
                        <th className="px-3 py-3">Staff Name</th>
                        <th className="px-2 py-3 text-right">Basic</th>
                        <th className="px-2 py-3 text-right">Housing</th>
                        <th className="px-2 py-3 text-right">Transport</th>
                        <th className="px-2 py-3 text-right">Other Allow.</th>
                        <th className="px-2 py-3 text-right">Gross Pay</th>
                        <th className="px-2 py-3 text-right">Emp Pension</th>
                        <th className="px-2 py-3 text-right">PAYE / WHT</th>
                        <th className="px-2 py-3 text-right">Other / Leave</th>
                        <th className="px-2 py-3 text-right">Total Ded.</th>
                        <th className="px-2 py-3 text-right bg-emerald-900/60">Net Pay</th>
                        <th className="px-2 py-3 text-right">Empr Pension</th>
                        <th className="px-2 py-3 text-right">NSITF</th>
                        <th className="px-2 py-3 text-right">Total Cost</th>
                        <th className="px-3 py-3 text-right">Payslip</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {sheetRows.map((item: any) => {
                        const othAllow =
                          Number(item.feedingAllowance || 0) +
                          Number(item.clothingAllowance || 0) +
                          Number(item.otherAllowance || 0);
                        const otherDedTotal =
                          Number(item.leaveDeduction || 0) +
                          Number(item.loanDeduction || 0) +
                          Number(item.otherDeductions || 0);
                        const taxTotal = Number(item.payeTax || 0) + Number(item.whtDeduction || 0);
                        const totalCost =
                          Number(item.grossPay || 0) +
                          Number(item.employerPension || 0) +
                          Number(item.nsitf || 0);
                        return (
                          <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                            <td className="px-3 py-2.5">
                              <p className="font-bold text-slate-900 dark:text-white">{item.employeeName}</p>
                              <p className="text-[10px] text-slate-500">{item.department}</p>
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono">{fmtNaira(item.basicSalary)}</td>
                            <td className="px-2 py-2.5 text-right font-mono">{fmtNaira(item.housingAllowance)}</td>
                            <td className="px-2 py-2.5 text-right font-mono">{fmtNaira(item.transportAllowance)}</td>
                            <td className="px-2 py-2.5 text-right font-mono">{fmtNaira(othAllow)}</td>
                            <td className="px-2 py-2.5 text-right font-mono font-bold">{fmtNaira(item.grossPay)}</td>
                            <td className="px-2 py-2.5 text-right font-mono">{fmtNaira(item.employeePension)}</td>
                            <td className="px-2 py-2.5 text-right font-mono text-amber-600">{fmtNaira(taxTotal)}</td>
                            <td className="px-2 py-2.5 text-right font-mono text-red-600">{fmtNaira(otherDedTotal)}</td>
                            <td className="px-2 py-2.5 text-right font-mono font-semibold">{fmtNaira(item.totalDeductions)}</td>
                            <td className="px-2 py-2.5 text-right font-mono font-extrabold text-emerald-700 dark:text-emerald-400">
                              {fmtNaira(item.netPay)}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono">{fmtNaira(item.employerPension)}</td>
                            <td className="px-2 py-2.5 text-right font-mono">{fmtNaira(item.nsitf)}</td>
                            <td className="px-2 py-2.5 text-right font-mono font-semibold">{fmtNaira(totalCost)}</td>
                            <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                              {selectedRun.status === "PAID" && (
                                <button
                                  type="button"
                                  onClick={() => handleResendPayslip(item.id, item.employeeName)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 px-2 py-1 text-[11px] font-bold cursor-pointer"
                                  title="Email PDF Payslip"
                                >
                                  <Mail className="w-3 h-3 text-red-600" />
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
                    <tfoot className="bg-slate-100 dark:bg-white/[0.05] font-extrabold text-slate-900 dark:text-white border-t border-slate-300 dark:border-white/15">
                      <tr>
                        <td className="px-3 py-3">TOTAL ({totals.headcount})</td>
                        <td className="px-2 py-3 text-right font-mono">{fmtNaira(totals.basic)}</td>
                        <td className="px-2 py-3 text-right font-mono">{fmtNaira(totals.housing)}</td>
                        <td className="px-2 py-3 text-right font-mono">{fmtNaira(totals.transport)}</td>
                        <td className="px-2 py-3 text-right font-mono">
                          {fmtNaira(totals.feeding + totals.clothing + totals.otherAllow)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono">{fmtNaira(totals.gross)}</td>
                        <td className="px-2 py-3 text-right font-mono">{fmtNaira(totals.empPension)}</td>
                        <td className="px-2 py-3 text-right font-mono text-amber-700 dark:text-amber-400">
                          {fmtNaira(totals.paye + totals.wht)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono text-red-600">{fmtNaira(totals.otherDed)}</td>
                        <td className="px-2 py-3 text-right font-mono">{fmtNaira(totals.totalDed)}</td>
                        <td className="px-2 py-3 text-right font-mono text-emerald-700 dark:text-emerald-400">
                          {fmtNaira(totals.net)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono">{fmtNaira(totals.emprPension)}</td>
                        <td className="px-2 py-3 text-right font-mono">{fmtNaira(totals.nsitf)}</td>
                        <td className="px-2 py-3 text-right font-mono">
                          {fmtNaira(totals.gross + totals.emprPension + totals.nsitf)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                );
              })()}
            </div>
          )}

          {/* SHEET 4: SUMMARY & STATUTORY REMITTANCE SCHEDULE (FOR ACCOUNTS & MANAGEMENT) */}
          {workbookSheet === "summary" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* Register Summary Table */}
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#1F3864] text-white text-[10px] font-extrabold uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-3">Payroll Item</th>
                        <th className="px-3 py-3 text-right">Staff Payroll</th>
                        <th className="px-3 py-3 text-right">Contract Payroll</th>
                        <th className="px-4 py-3 text-right">Consolidated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {[
                        { label: "Headcount", s: summaryMetrics.staff.headcount, c: summaryMetrics.contract.headcount, t: summaryMetrics.consolidated.headcount, isCount: true },
                        { label: "Basic", s: summaryMetrics.staff.basic, c: summaryMetrics.contract.basic, t: summaryMetrics.consolidated.basic },
                        { label: "Housing", s: summaryMetrics.staff.housing, c: summaryMetrics.contract.housing, t: summaryMetrics.consolidated.housing },
                        { label: "Transport", s: summaryMetrics.staff.transport, c: summaryMetrics.contract.transport, t: summaryMetrics.consolidated.transport },
                        { label: "Feeding", s: summaryMetrics.staff.feeding, c: summaryMetrics.contract.feeding, t: summaryMetrics.consolidated.feeding },
                        { label: "Clothing", s: summaryMetrics.staff.clothing, c: summaryMetrics.contract.clothing, t: summaryMetrics.consolidated.clothing },
                        { label: "Other Allowance", s: summaryMetrics.staff.otherAllow, c: summaryMetrics.contract.otherAllow, t: summaryMetrics.consolidated.otherAllow },
                        { label: "Salary Adjustments", s: summaryMetrics.staff.adjustments, c: summaryMetrics.contract.adjustments, t: summaryMetrics.consolidated.adjustments },
                        { label: "Bonuses", s: summaryMetrics.staff.bonuses, c: summaryMetrics.contract.bonuses, t: summaryMetrics.consolidated.bonuses },
                        { label: "GROSS PAY", s: summaryMetrics.staff.gross, c: summaryMetrics.contract.gross, t: summaryMetrics.consolidated.gross, bold: true },
                        { label: "Employee Pension", s: summaryMetrics.staff.empPension, c: summaryMetrics.contract.empPension, t: summaryMetrics.consolidated.empPension },
                        { label: "NHF (Employee)", s: summaryMetrics.staff.nhf, c: summaryMetrics.contract.nhf, t: summaryMetrics.consolidated.nhf },
                        { label: "PAYE Tax", s: summaryMetrics.staff.paye, c: summaryMetrics.contract.paye, t: summaryMetrics.consolidated.paye },
                        { label: "Withholding Tax (WHT)", s: summaryMetrics.staff.wht, c: summaryMetrics.contract.wht, t: summaryMetrics.consolidated.wht },
                        { label: "Leave, Loan & Other Ded.", s: summaryMetrics.staff.otherDed, c: summaryMetrics.contract.otherDed, t: summaryMetrics.consolidated.otherDed },
                        { label: "TOTAL DEDUCTIONS", s: summaryMetrics.staff.totalDed, c: summaryMetrics.contract.totalDed, t: summaryMetrics.consolidated.totalDed, bold: true },
                        { label: "NET PAY", s: summaryMetrics.staff.net, c: summaryMetrics.contract.net, t: summaryMetrics.consolidated.net, bold: true, accent: "emerald" },
                        { label: "Employer Pension", s: summaryMetrics.staff.emprPension, c: summaryMetrics.contract.emprPension, t: summaryMetrics.consolidated.emprPension },
                        { label: "NSITF (Employer)", s: summaryMetrics.staff.nsitf, c: summaryMetrics.contract.nsitf, t: summaryMetrics.consolidated.nsitf },
                        { label: "TOTAL COST TO COMPANY", s: summaryMetrics.staff.gross + summaryMetrics.staff.emprPension + summaryMetrics.staff.nsitf, c: summaryMetrics.contract.gross + summaryMetrics.contract.emprPension + summaryMetrics.contract.nsitf, t: summaryMetrics.consolidated.gross + summaryMetrics.consolidated.emprPension + summaryMetrics.consolidated.nsitf, bold: true },
                      ].map((row) => (
                        <tr
                          key={row.label}
                          className={
                            row.bold
                              ? "bg-sky-50/70 dark:bg-sky-500/10 font-extrabold text-slate-900 dark:text-white"
                              : ""
                          }
                        >
                          <td className="px-4 py-2">{row.label}</td>
                          <td className="px-3 py-2 text-right font-mono">
                            {row.isCount ? row.s : fmtNaira(row.s)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            {row.isCount ? row.c : fmtNaira(row.c)}
                          </td>
                          <td className={`px-4 py-2 text-right font-mono ${row.accent === "emerald" ? "text-emerald-600" : ""}`}>
                            {row.isCount ? row.t : fmtNaira(row.t)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Statutory Remittance Schedule */}
                <div className="space-y-4">
                  <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#1F3864] text-white text-[10px] font-extrabold uppercase tracking-wider">
                        <tr>
                          <th className="px-4 py-3">Statutory Remittance</th>
                          <th className="px-3 py-3 text-right">Amount (₦)</th>
                          <th className="px-4 py-3">Payable To / Deadline</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                        {[
                          { name: "PAYE Tax", amount: summaryMetrics.consolidated.paye, dest: "Lagos State Internal Revenue Service (LIRS) • 10th of next month" },
                          { name: "Withholding Tax (WHT)", amount: summaryMetrics.consolidated.wht, dest: "Relevant tax authority • Monthly WHT remittance" },
                          { name: "Pension: Employee (8%)", amount: summaryMetrics.consolidated.empPension, dest: "Employees' PFAs via PFC • Within 7 working days" },
                          { name: "Pension: Employer (10%)", amount: summaryMetrics.consolidated.emprPension, dest: "Employees' PFAs via PFC • Within 7 working days" },
                          { name: "Total PenCom Remittance (18%)", amount: summaryMetrics.consolidated.empPension + summaryMetrics.consolidated.emprPension, dest: "Combined PenCom schedule", bold: true },
                          { name: "NSITF (1% Employer)", amount: summaryMetrics.consolidated.nsitf, dest: "Nigeria Social Insurance Trust Fund • Monthly" },
                          { name: "NHF (Employee)", amount: summaryMetrics.consolidated.nhf, dest: "Federal Mortgage Bank of Nigeria • Monthly" },
                          { name: "Net Salaries to Bank", amount: summaryMetrics.consolidated.net, dest: "Employees' bank accounts • On pay date", bold: true },
                        ].map((rem) => (
                          <tr
                            key={rem.name}
                            className={
                              rem.bold
                                ? "bg-emerald-50/60 dark:bg-emerald-500/10 font-extrabold text-slate-900 dark:text-white"
                                : ""
                            }
                          >
                            <td className="px-4 py-2.5">{rem.name}</td>
                            <td className="px-3 py-2.5 text-right font-mono">{fmtNaira(rem.amount)}</td>
                            <td className="px-4 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">{rem.dest}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Cost by Department */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#1F3864] text-white text-[10px] font-extrabold uppercase tracking-wider">
                        <tr>
                          <th className="px-4 py-2.5">Department</th>
                          <th className="px-2 py-2.5 text-right">Staff</th>
                          <th className="px-2 py-2.5 text-right">Contract</th>
                          <th className="px-4 py-2.5 text-right">Total Cost to Company</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                        {summaryMetrics.departments.map((d) => (
                          <tr key={d.department}>
                            <td className="px-4 py-2 font-semibold">{d.department}</td>
                            <td className="px-2 py-2 text-right font-mono">{d.staffCount}</td>
                            <td className="px-2 py-2 text-right font-mono">{d.contractCount}</td>
                            <td className="px-4 py-2 text-right font-mono font-bold">{fmtNaira(d.totalCost)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#121318] p-10 text-center space-y-4">
          <Banknote className="w-10 h-10 text-red-600 mx-auto" />
          <div className="space-y-1">
            <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
              Open {period} Live Payroll Worksheet
            </h4>
            <p className="text-xs text-slate-500 max-w-lg mx-auto">
              Open the interactive spreadsheet directly inside the portal to edit salaries, bonuses, and deductions with automatic NTA 2025 PAYE, Pension, NSITF, and Leave Sync — then generate a PDF and send to Accounts for approval.
            </p>
          </div>
          {scope?.isHr && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                disabled={preparing}
                onClick={async () => {
                  setPreparing(true);
                  try {
                    const res = await fetch("/api/hr/payroll", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        period,
                        title: `Dexta Africa Payroll — ${period}`,
                        splitConfig,
                      }),
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error || "Failed to open payroll worksheet");
                    toastSuccess(
                      "Payroll Worksheet Ready",
                      `Loaded ${data.run.items?.length || 0} staff into the live NTA 2025 worksheet.`
                    );
                    await loadData();
                    setSelectedRun(data.run);
                    onRefreshOverview();
                  } catch (err: any) {
                    toastError("Could Not Open Worksheet", err.message);
                  } finally {
                    setPreparing(false);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#ED2618] hover:bg-red-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
              >
                <FileSpreadsheet className="w-4 h-4" />
                {preparing ? "Opening Worksheet..." : `Open ${period} Payroll Worksheet`}
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-red-600" />
                Or Import Excel Roster
              </button>
            </div>
          )}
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
        title="Create Monthly Payroll"
        description="Start from your active staff roster or copy a previous month's payroll as your template."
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

          {runs.length > 0 && (
            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Use Previous Month as Template (Optional)
              </span>
              <select
                value={copyFromRunId}
                onChange={(e) => setCopyFromRunId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">Master Employee Roster (Default)</option>
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    Copy from {r.period} — {r.title} ({r.items?.length || 0} staff)
                  </option>
                ))}
              </select>
            </label>
          )}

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
              {preparing ? "Creating..." : "Create Payroll Sheet"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Staff / Line Item */}
      <Modal
        isOpen={addLineOpen}
        onClose={() => !addingLine && setAddLineOpen(false)}
        title="Add Staff / Payroll Line Item"
        description="Adds this staff member to the current payroll sheet and saves them to the master roster for future months."
      >
        <form onSubmit={handleAddLineItem} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="font-bold">Staff Full Name *</span>
              <input
                type="text"
                required
                placeholder="e.g. Chidinma Okafor"
                value={newLineForm.employeeName}
                onChange={(e) => setNewLineForm((p) => ({ ...p, employeeName: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Department</span>
              <input
                type="text"
                placeholder="Operations"
                value={newLineForm.department}
                onChange={(e) => setNewLineForm((p) => ({ ...p, department: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Job Title / Role</span>
              <input
                type="text"
                placeholder="Project Coordinator"
                value={newLineForm.jobTitle}
                onChange={(e) => setNewLineForm((p) => ({ ...p, jobTitle: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Employment Category</span>
              <select
                value={newLineForm.employmentCategory}
                onChange={(e) => setNewLineForm((p) => ({ ...p, employmentCategory: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="STAFF">Permanent Staff (PAYE + PenCom)</option>
                <option value="CONTRACT">Contract Staff (WHT)</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Monthly Gross Salary (₦) *</span>
              <input
                type="number"
                required
                min={0}
                placeholder="450000"
                value={newLineForm.monthlyGross}
                onChange={(e) => setNewLineForm((p) => ({ ...p, monthlyGross: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Work Email (for Payslip)</span>
              <input
                type="email"
                placeholder="staff@dextaafrica.com"
                value={newLineForm.workEmail}
                onChange={(e) => setNewLineForm((p) => ({ ...p, workEmail: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Bank Name</span>
              <input
                type="text"
                placeholder="GTBank"
                value={newLineForm.bankName}
                onChange={(e) => setNewLineForm((p) => ({ ...p, bankName: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Account Number (NUBAN)</span>
              <input
                type="text"
                maxLength={10}
                placeholder="0123456789"
                value={newLineForm.bankAccountNumber}
                onChange={(e) => setNewLineForm((p) => ({ ...p, bankAccountNumber: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Bonus (₦)</span>
              <input
                type="number"
                min={0}
                value={newLineForm.bonuses}
                onChange={(e) => setNewLineForm((p) => ({ ...p, bonuses: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Annual Rent Paid (₦, Rent Relief)</span>
              <input
                type="number"
                min={0}
                value={newLineForm.annualRentPaid}
                onChange={(e) => setNewLineForm((p) => ({ ...p, annualRentPaid: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddLineOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={addingLine}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 disabled:opacity-60"
            >
              {addingLine ? "Adding..." : "Add to Payroll"}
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
