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
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";

interface HrPayrollCompliancePanelProps {
  scope: any;
  onRefreshOverview: () => void;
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
  const [selectedRun, setSelectedRun] = React.useState<any | null>(null);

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
        setRuns(p.runs || []);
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

  const handlePreparePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (preparing) return;
    setPreparing(true);
    try {
      const res = await fetch("/api/hr/payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          period,
          title: runTitle || `Monthly Payroll ${period}`,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toastError("Payroll Notice", d.error || "Could not prepare payroll.");
        return;
      }
      toastSuccess("Payroll Prepared", `${d.run.title} generated with PAYE, Pension & NSITF.`);
      setNewRunOpen(false);
      loadData();
      onRefreshOverview();
    } catch {
      toastError("Payroll Error", "Network issue while preparing payroll.");
    } finally {
      setPreparing(false);
    }
  };

  const handlePayrollAction = async (id: string, action: string) => {
    const res = await fetch("/api/hr/payroll", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    const d = await res.json();
    if (!res.ok) {
      toastError("Authorization Error", d.error || "Could not update payroll status.");
      return;
    }
    toastSuccess("Payroll Updated", `Status is now ${d.run.status}.`);
    setSelectedRun(d.run);
    loadData();
    onRefreshOverview();
  };

  const handleAddCompliance = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hr/lifecycle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "compliance", ...compForm }),
    });
    if (!res.ok) {
      toastError("Error", "Could not add compliance obligation.");
      return;
    }
    toastSuccess("Compliance Added", "Added to HR statutory compliance calendar.");
    setCompModalOpen(false);
    setCompForm({ title: "", category: "PENSION", dueDate: "", amount: "", reference: "" });
    loadData();
    onRefreshOverview();
  };

  const handleComplianceStatus = async (id: string, status: string) => {
    const res = await fetch("/api/hr/lifecycle", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "compliance", id, status }),
    });
    if (res.ok) {
      toastSuccess("Updated", `Compliance item marked ${status}.`);
      loadData();
      onRefreshOverview();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Payroll, Statutory Deductions &amp; Compliance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Strict separation of duties: HR Preparation &rarr; Management Approval &rarr; Finance Payment Processing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="h-9 w-9 rounded-xl border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-500 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          {(scope?.isHr || scope?.isFinance) && (
            <button
              type="button"
              onClick={() => setCompModalOpen(true)}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Calendar className="h-3.5 w-3.5 text-[#ED2618]" />
              <span>Add Statutory Filing</span>
            </button>
          )}
          {scope?.isHr && (
            <button
              type="button"
              onClick={() => setNewRunOpen(true)}
              className="h-9 px-3.5 rounded-xl bg-[#ED2618] hover:bg-[#d01f12] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Prepare Monthly Payroll</span>
            </button>
          )}
        </div>
      </div>

      {/* Payroll Runs */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Banknote className="h-4 w-4 text-emerald-500" />
          <span>Monthly Payroll Schedules ({runs.length})</span>
        </h3>
        {runs.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">No payroll schedules prepared yet.</p>
        ) : (
          <div className="space-y-3">
            {runs.map((run) => (
              <div
                key={run.id}
                className="p-4 rounded-xl border border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#ED2618]">{run.period}</span>
                    <span className="font-bold text-slate-900 dark:text-white">{run.title}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10">
                      {run.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 font-mono">
                    Gross: ₦{Number(run.totalGross).toLocaleString()} &bull; PAYE: ₦{Number(run.totalPaye).toLocaleString()} &bull; Pension: ₦{Number(run.totalPension).toLocaleString()} &bull; Net: <strong className="text-emerald-500">₦{Number(run.totalNet).toLocaleString()}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedRun(run)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-bold cursor-pointer"
                  >
                    Inspect Breakdown ({run.items?.length || 0})
                  </button>
                  {run.status === "DRAFT" && scope?.isHr && (
                    <button
                      type="button"
                      onClick={() => handlePayrollAction(run.id, "submit_for_approval")}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Submit for Management Approval
                    </button>
                  )}
                  {run.status === "PENDING_MANAGEMENT_APPROVAL" && scope?.isManagement && (
                    <button
                      type="button"
                      onClick={() => handlePayrollAction(run.id, "management_approve")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Approve for Payment
                    </button>
                  )}
                  {run.status === "APPROVED_FOR_PAYMENT" && scope?.isFinance && (
                    <button
                      type="button"
                      onClick={() => handlePayrollAction(run.id, "finance_mark_paid")}
                      className="px-3 py-1.5 rounded-lg bg-[#ED2618] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Finance: Mark Paid
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Statutory Compliance Calendar */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-blue-500" />
          <span>HR Statutory Compliance Calendar (Pension, NSITF, PAYE)</span>
        </h3>
        {compliance.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">No statutory compliance items logged yet.</p>
        ) : (
          <div className="space-y-2">
            {compliance.map((c) => (
              <div
                key={c.id}
                className="p-3.5 rounded-xl border border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-500 font-bold text-[10px]">
                      {c.category}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">{c.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Due: {formatDate(c.dueDate)} &bull; Amount: ₦{Number(c.amount).toLocaleString()} &bull; Status: {c.status}
                  </p>
                </div>
                {c.status !== "PAID" && (scope?.isHr || scope?.isFinance) && (
                  <button
                    type="button"
                    onClick={() => handleComplianceStatus(c.id, "PAID")}
                    className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3 w-3" /> Mark Remitted
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Prepare Payroll Modal */}
      <Modal isOpen={newRunOpen} onClose={() => setNewRunOpen(false)} title="Prepare Monthly Payroll Schedule">
        <form onSubmit={handlePreparePayroll} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Payroll Period (YYYY-MM) *</label>
            <input
              type="month"
              required
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Schedule Title</label>
            <input
              value={runTitle}
              onChange={(e) => setRunTitle(e.target.value)}
              placeholder={`Payroll Schedule ${period}`}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            />
          </div>
          <p className="text-[11px] text-slate-400">
            Automatically calculates Gross Pay, 8% Employee / 10% Employer Pension, 1% NSITF, and PAYE across all active staff.
          </p>
          <button type="submit" className="w-full h-10 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer">
            Generate Payroll Schedule
          </button>
        </form>
      </Modal>

      {/* Payroll Breakdown & Payslip Modal */}
      <Modal
        isOpen={Boolean(selectedRun)}
        onClose={() => setSelectedRun(null)}
        title={selectedRun ? `${selectedRun.title} (${selectedRun.status})` : "Payroll Breakdown"}
        maxWidth="2xl"
      >
        {selectedRun && (
          <div className="space-y-4 text-xs">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> Print Schedule
              </button>
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-slate-400 uppercase">
                    <th className="py-2 px-2">Employee</th>
                    <th className="py-2 px-2">Gross</th>
                    <th className="py-2 px-2">Pension (8%)</th>
                    <th className="py-2 px-2">PAYE</th>
                    <th className="py-2 px-2">NSITF</th>
                    <th className="py-2 px-2 text-right">Net Pay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                  {(selectedRun.items || []).map((item: any) => (
                    <tr key={item.id}>
                      <td className="py-2 px-2">
                        <span className="font-bold text-slate-900 dark:text-white">{item.employeeName}</span>
                        <span className="block text-[10px] text-slate-400">{item.department}</span>
                      </td>
                      <td className="py-2 px-2 font-mono">₦{Number(item.grossPay).toLocaleString()}</td>
                      <td className="py-2 px-2 font-mono">₦{Number(item.employeePension).toLocaleString()}</td>
                      <td className="py-2 px-2 font-mono">₦{Number(item.payeTax).toLocaleString()}</td>
                      <td className="py-2 px-2 font-mono">₦{Number(item.nsitf).toLocaleString()}</td>
                      <td className="py-2 px-2 font-mono font-bold text-emerald-500 text-right">
                        ₦{Number(item.netPay).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Add Compliance Modal */}
      <Modal isOpen={compModalOpen} onClose={() => setCompModalOpen(false)} title="Log Statutory Compliance Obligation">
        <form onSubmit={handleAddCompliance} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Title *</label>
            <input
              required
              value={compForm.title}
              onChange={(e) => setCompForm({ ...compForm, title: e.target.value })}
              placeholder="e.g. December 2026 Pension Remittance"
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Category *</label>
              <select
                value={compForm.category}
                onChange={(e) => setCompForm({ ...compForm, category: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
              >
                <option value="PENSION">PENSION</option>
                <option value="NSITF">NSITF</option>
                <option value="PAYE">PAYE</option>
                <option value="ITF">ITF</option>
                <option value="POLICY_AUDIT">POLICY_AUDIT</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Due Date *</label>
              <input
                type="date"
                required
                value={compForm.dueDate}
                onChange={(e) => setCompForm({ ...compForm, dueDate: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Estimated Amount (₦)</label>
            <input
              type="number"
              value={compForm.amount}
              onChange={(e) => setCompForm({ ...compForm, amount: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            />
          </div>
          <button type="submit" className="w-full h-10 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer">
            Save Statutory Item
          </button>
        </form>
      </Modal>
    </div>
  );
}
