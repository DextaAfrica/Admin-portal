"use client";

import * as React from "react";
import {
  Target,
  GraduationCap,
  AlertTriangle,
  ArrowUpRight,
  LogOut,
  Plus,
  RefreshCw,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";

interface HrPerformanceRelationsPanelProps {
  scope: any;
  employees: any[];
  onRefreshOverview: () => void;
}

export function HrPerformanceRelationsPanel({
  scope,
  employees,
  onRefreshOverview,
}: HrPerformanceRelationsPanelProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [kpis, setKpis] = React.useState<any[]>([]);
  const [programs, setPrograms] = React.useState<any[]>([]);
  const [cases, setCases] = React.useState<any[]>([]);
  const [changes, setChanges] = React.useState<any[]>([]);
  const [offboardings, setOffboardings] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [kpiOpen, setKpiOpen] = React.useState(false);
  const [trainOpen, setTrainOpen] = React.useState(false);
  const [caseOpen, setCaseOpen] = React.useState(false);
  const [exitOpen, setExitOpen] = React.useState(false);

  const [kpiForm, setKpiForm] = React.useState({
    employeeId: "",
    title: "",
    target: "",
    cycle: "2026-Q4",
  });
  const [trainForm, setTrainForm] = React.useState({
    title: "",
    department: "ALL",
    facilitator: "",
    scheduledDate: "",
    budget: "",
  });
  const [caseForm, setCaseForm] = React.useState({
    employeeId: "",
    incidentTitle: "",
    description: "",
    issueQuery: true,
  });
  const [exitForm, setExitForm] = React.useState({
    employeeId: "",
    exitType: "RESIGNATION",
    noticePeriodDays: 30,
    lastWorkingDay: "",
  });

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [perfRes, trRes, relRes, lifeRes] = await Promise.all([
        fetch("/api/hr/performance", { cache: "no-store" }),
        fetch("/api/hr/training", { cache: "no-store" }),
        fetch("/api/hr/relations", { cache: "no-store" }),
        fetch("/api/hr/lifecycle", { cache: "no-store" }),
      ]);
      if (perfRes.ok) setKpis((await perfRes.json()).kpis || []);
      if (trRes.ok) setPrograms((await trRes.json()).programs || []);
      if (relRes.ok) setCases((await relRes.json()).cases || []);
      if (lifeRes.ok) {
        const l = await lifeRes.json();
        setChanges(l.changes || []);
        setOffboardings(l.offboardings || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hr/performance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "kpi", ...kpiForm }),
    });
    if (!res.ok) {
      toastError("Error", "Could not assign KPI.");
      return;
    }
    toastSuccess("KPI Assigned", "Performance KPI created for employee.");
    setKpiOpen(false);
    loadData();
  };

  const handleCreateTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hr/training", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(trainForm),
    });
    if (!res.ok) {
      toastError("Error", "Could not create training program.");
      return;
    }
    toastSuccess("Training Created", "Added to training calendar.");
    setTrainOpen(false);
    loadData();
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hr/relations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(caseForm),
    });
    if (!res.ok) {
      toastError("Error", "Could not log disciplinary case.");
      return;
    }
    toastSuccess("Case Logged", "Employee relations case recorded.");
    setCaseOpen(false);
    loadData();
    onRefreshOverview();
  };

  const handleInitiateExit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hr/lifecycle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "offboarding", ...exitForm }),
    });
    if (!res.ok) {
      toastError("Error", "Could not initiate offboarding.");
      return;
    }
    toastSuccess("Offboarding Initiated", "IT, Admin, and Finance clearance checklist created.");
    setExitOpen(false);
    loadData();
    onRefreshOverview();
  };

  const toggleOffboardingClearance = async (record: any, field: "handoverDone" | "itCleared" | "adminCleared" | "financeCleared") => {
    const res = await fetch("/api/hr/lifecycle", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "offboarding",
        id: record.id,
        [field]: !record[field],
      }),
    });
    if (res.ok) {
      toastSuccess("Clearance Updated", "Offboarding checklist updated.");
      loadData();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Performance, Training, Relations &amp; Offboarding
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            KPI tracking, training calendar, disciplinary queries, confirmations, and exit clearance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="h-9 w-9 rounded-xl border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-500 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setKpiOpen(true)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-blue-500" /> KPI
          </button>
          <button
            type="button"
            onClick={() => setTrainOpen(true)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-emerald-500" /> Training
          </button>
          <button
            type="button"
            onClick={() => setCaseOpen(true)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-amber-500" /> Query / Case
          </button>
          <button
            type="button"
            onClick={() => setExitOpen(true)}
            className="h-9 px-3 rounded-xl bg-[#ED2618] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" /> Initiate Exit
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* KPIs */}
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Target className="h-4 w-4 text-blue-500" />
            <span>Performance KPIs ({kpis.length})</span>
          </h3>
          {kpis.length === 0 ? (
            <p className="text-xs text-slate-400">No KPIs assigned yet.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {kpis.map((k) => (
                <div key={k.id} className="p-3 rounded-xl border border-slate-100 dark:border-white/[0.06] text-xs">
                  <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                    <span>{k.title}</span>
                    <span className="font-mono text-blue-500">{k.cycle}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {k.employee?.fullName} &bull; Target: {k.target}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Training */}
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-emerald-500" />
            <span>Training &amp; Development ({programs.length})</span>
          </h3>
          {programs.length === 0 ? (
            <p className="text-xs text-slate-400">No training programs scheduled.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {programs.map((p) => (
                <div key={p.id} className="p-3 rounded-xl border border-slate-100 dark:border-white/[0.06] text-xs">
                  <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                    <span>{p.title}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500">
                      {p.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {p.department} &bull; {p.facilitator || "Internal"} &bull; Budget: ₦{Number(p.budget).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Disciplinary & Relations */}
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span>Employee Relations &amp; Queries ({cases.length})</span>
          </h3>
          {cases.length === 0 ? (
            <p className="text-xs text-slate-400">No disciplinary cases recorded.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {cases.map((c) => (
                <div key={c.id} className="p-3 rounded-xl border border-slate-100 dark:border-white/[0.06] text-xs">
                  <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                    <span>{c.reference}: {c.incidentTitle}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500">
                      {c.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {c.employee?.fullName} ({c.employee?.department})
                  </p>
                  {c.employeeResponse && (
                    <p className="text-[11px] text-slate-500 mt-1 italic">
                      Response: &ldquo;{c.employeeResponse}&rdquo;
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Exit & Offboarding Checklists */}
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ArrowUpRight className="h-4 w-4 text-[#ED2618]" />
            <span>Exit &amp; Offboarding Clearances ({offboardings.length})</span>
          </h3>
          {offboardings.length === 0 && changes.length === 0 ? (
            <p className="text-xs text-slate-400">No active exit or offboarding records.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {offboardings.map((o) => (
                <div key={o.id} className="p-3 rounded-xl border border-slate-100 dark:border-white/[0.06] space-y-2 text-xs">
                  <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                    <span>{o.employee?.fullName} ({o.exitType})</span>
                    <span className="text-[10px] text-slate-400">Last day: {formatDate(o.lastWorkingDay)}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {(
                      [
                        ["handoverDone", "Handover"],
                        ["itCleared", "IT Cleared"],
                        ["adminCleared", "Admin Cleared"],
                        ["financeCleared", "Finance Cleared"],
                      ] as const
                    ).map(([field, label]) => (
                      <button
                        key={field}
                        type="button"
                        onClick={() => toggleOffboardingClearance(o, field)}
                        className={`px-2 py-1 rounded-md border font-semibold cursor-pointer ${
                          o[field]
                            ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-500"
                            : "border-slate-200 dark:border-white/10 text-slate-400"
                        }`}
                      >
                        {o[field] ? "✓ " : ""}
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.04]">
                    <span className="text-[11px] text-slate-400">
                      Status: <strong className="text-slate-700 dark:text-slate-200">{o.status}</strong>
                    </span>
                    {o.status !== "ARCHIVED" && o.handoverDone && o.itCleared && o.adminCleared && o.financeCleared && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch("/api/hr/lifecycle", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ kind: "offboarding", id: o.id, status: "ARCHIVED" }),
                          });
                          if (res.ok) {
                            toastSuccess("Personnel File Archived", `${o.employee?.fullName} marked Exited & archived.`);
                            loadData();
                            onRefreshOverview();
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold cursor-pointer"
                      >
                        Archive Personnel File
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <Modal isOpen={kpiOpen} onClose={() => setKpiOpen(false)} title="Assign Employee KPI">
        <form onSubmit={handleCreateKpi} className="space-y-3 text-xs">
          <select
            required
            value={kpiForm.employeeId}
            onChange={(e) => setKpiForm({ ...kpiForm, employeeId: e.target.value })}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
          >
            <option value="">Select Employee...</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.fullName} ({e.department})</option>
            ))}
          </select>
          <input
            required
            placeholder="KPI Title *"
            value={kpiForm.title}
            onChange={(e) => setKpiForm({ ...kpiForm, title: e.target.value })}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
          />
          <input
            required
            placeholder="Target Metric *"
            value={kpiForm.target}
            onChange={(e) => setKpiForm({ ...kpiForm, target: e.target.value })}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
          />
          <button type="submit" className="w-full h-10 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer">
            Assign KPI
          </button>
        </form>
      </Modal>

      <Modal isOpen={trainOpen} onClose={() => setTrainOpen(false)} title="Schedule Training Program">
        <form onSubmit={handleCreateTraining} className="space-y-3 text-xs">
          <input
            required
            placeholder="Training Program Title *"
            value={trainForm.title}
            onChange={(e) => setTrainForm({ ...trainForm, title: e.target.value })}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              placeholder="Department (or ALL)"
              value={trainForm.department}
              onChange={(e) => setTrainForm({ ...trainForm, department: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            />
            <input
              type="number"
              placeholder="Budget (₦)"
              value={trainForm.budget}
              onChange={(e) => setTrainForm({ ...trainForm, budget: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            />
          </div>
          <button type="submit" className="w-full h-10 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer">
            Save Training Program
          </button>
        </form>
      </Modal>

      <Modal isOpen={caseOpen} onClose={() => setCaseOpen(false)} title="Log Incident / Issue Query">
        <form onSubmit={handleCreateCase} className="space-y-3 text-xs">
          <select
            required
            value={caseForm.employeeId}
            onChange={(e) => setCaseForm({ ...caseForm, employeeId: e.target.value })}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
          >
            <option value="">Select Employee...</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.fullName} ({e.department})</option>
            ))}
          </select>
          <input
            required
            placeholder="Incident / Query Subject *"
            value={caseForm.incidentTitle}
            onChange={(e) => setCaseForm({ ...caseForm, incidentTitle: e.target.value })}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
          />
          <textarea
            required
            rows={3}
            placeholder="Details of incident or query *"
            value={caseForm.description}
            onChange={(e) => setCaseForm({ ...caseForm, description: e.target.value })}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 p-3"
          />
          <button type="submit" className="w-full h-10 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer">
            Issue Query &amp; Log Case
          </button>
        </form>
      </Modal>

      <Modal isOpen={exitOpen} onClose={() => setExitOpen(false)} title="Initiate Employee Exit & Offboarding">
        <form onSubmit={handleInitiateExit} className="space-y-3 text-xs">
          <select
            required
            value={exitForm.employeeId}
            onChange={(e) => setExitForm({ ...exitForm, employeeId: e.target.value })}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
          >
            <option value="">Select Employee...</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.fullName} ({e.department})</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={exitForm.exitType}
              onChange={(e) => setExitForm({ ...exitForm, exitType: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            >
              <option value="RESIGNATION">Resignation</option>
              <option value="TERMINATION">Termination</option>
              <option value="RETIREMENT">Retirement</option>
              <option value="CONTRACT_END">Contract End</option>
            </select>
            <input
              type="date"
              required
              value={exitForm.lastWorkingDay}
              onChange={(e) => setExitForm({ ...exitForm, lastWorkingDay: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            />
          </div>
          <button type="submit" className="w-full h-10 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer">
            Initiate Offboarding &amp; Clearance
          </button>
        </form>
      </Modal>
    </div>
  );
}
