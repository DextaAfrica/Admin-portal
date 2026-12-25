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
  Award,
  TrendingUp,
  Users,
  CheckCircle2,
  Sliders,
  Trash2,
  ShieldCheck,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";

interface HrPerformanceRelationsPanelProps {
  scope: any;
  employees: any[];
  onRefreshOverview: () => void;
}

const CYCLES = ["2026-Q4", "2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"];

export function HrPerformanceRelationsPanel({
  scope,
  employees,
  onRefreshOverview,
}: HrPerformanceRelationsPanelProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [activeSubTab, setActiveSubTab] = React.useState<
    "monitor" | "kpis" | "appraisals" | "relations"
  >("monitor");
  const [cycle, setCycle] = React.useState("2026-Q4");
  const [deptFilter, setDeptFilter] = React.useState("ALL");

  const [kpis, setKpis] = React.useState<any[]>([]);
  const [appraisals, setAppraisals] = React.useState<any[]>([]);
  const [scorecards, setScorecards] = React.useState<any[]>([]);
  const [departmentSummary, setDepartmentSummary] = React.useState<any[]>([]);
  const [hrOpsTelemetry, setHrOpsTelemetry] = React.useState<any | null>(null);
  const [programs, setPrograms] = React.useState<any[]>([]);
  const [cases, setCases] = React.useState<any[]>([]);
  const [changes, setChanges] = React.useState<any[]>([]);
  const [offboardings, setOffboardings] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [kpiOpen, setKpiOpen] = React.useState(false);
  const [templateOpen, setTemplateOpen] = React.useState(false);
  const [appraisalOpen, setAppraisalOpen] = React.useState(false);
  const [reviewAppraisal, setReviewAppraisal] = React.useState<any | null>(null);
  const [trainOpen, setTrainOpen] = React.useState(false);
  const [caseOpen, setCaseOpen] = React.useState(false);
  const [exitOpen, setExitOpen] = React.useState(false);

  const [kpiForm, setKpiForm] = React.useState({
    employeeId: "",
    title: "",
    target: "",
    weight: "25",
    cycle: "2026-Q4",
  });
  const [templateForm, setTemplateForm] = React.useState({
    employeeId: "ALL",
    templateKey: "AUTO",
  });
  const [appraisalForm, setAppraisalForm] = React.useState({
    employeeId: "",
    managerRating: "4",
    managerFeedback: "",
    pipRequired: false,
    pipPlan: "",
  });
  const [reviewForm, setReviewForm] = React.useState({
    hrNotes: "",
    mgmtDecision: "NONE",
    status: "HR_REVIEWED",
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
        fetch(`/api/hr/performance?cycle=${encodeURIComponent(cycle)}`, { cache: "no-store" }),
        fetch("/api/hr/training", { cache: "no-store" }),
        fetch("/api/hr/relations", { cache: "no-store" }),
        fetch("/api/hr/lifecycle", { cache: "no-store" }),
      ]);
      if (perfRes.ok) {
        const p = await perfRes.json();
        setKpis(p.kpis || []);
        setAppraisals(p.appraisals || []);
        setScorecards(p.scorecards || []);
        setDepartmentSummary(p.departmentSummary || []);
        setHrOpsTelemetry(p.hrOpsTelemetry || null);
      }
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
  }, [cycle]);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const canManagePerf = Boolean(scope?.isHr || scope?.isManagement || scope?.isManager);

  const handleCreateKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hr/performance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "kpi",
        ...kpiForm,
        weight: Number(kpiForm.weight) || 25,
        cycle,
      }),
    });
    if (!res.ok) {
      toastError("Error", "Could not assign KPI.");
      return;
    }
    toastSuccess("KPI Assigned", "Performance KPI created and weighted.");
    setKpiOpen(false);
    setKpiForm({ employeeId: "", title: "", target: "", weight: "25", cycle });
    loadData();
  };

  const handleAssignTemplates = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hr/performance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "assign_template",
        cycle,
        ...templateForm,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toastError("Error", d.error || "Could not assign role KPI templates.");
      return;
    }
    toastSuccess(
      "Role KPIs Assigned",
      `Created ${d.createdCount} weighted KPI(s) across ${d.employeeCount} staff profile(s).`
    );
    setTemplateOpen(false);
    loadData();
  };

  const handleUpdateKpiProgress = async (kpiId: string, progress: number) => {
    const res = await fetch("/api/hr/performance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "kpi", id: kpiId, progress }),
    });
    if (res.ok) {
      toastSuccess("Progress Updated", `KPI updated to ${progress}%.`);
      loadData();
    }
  };

  const handleDeleteKpi = async (kpiId: string) => {
    const res = await fetch(`/api/hr/performance?id=${encodeURIComponent(kpiId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toastSuccess("Removed", "KPI deleted.");
      loadData();
    }
  };

  const handleCreateAppraisal = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hr/performance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "appraisal", cycle, ...appraisalForm }),
    });
    if (!res.ok) {
      toastError("Error", "Could not submit appraisal.");
      return;
    }
    toastSuccess("Appraisal Submitted", "Review logged for HR & Management evaluation.");
    setAppraisalOpen(false);
    setAppraisalForm({
      employeeId: "",
      managerRating: "4",
      managerFeedback: "",
      pipRequired: false,
      pipPlan: "",
    });
    loadData();
  };

  const handleFinalizeAppraisal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewAppraisal) return;
    const res = await fetch("/api/hr/performance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "appraisal",
        id: reviewAppraisal.id,
        ...reviewForm,
      }),
    });
    if (!res.ok) {
      toastError("Error", "Could not update appraisal.");
      return;
    }
    toastSuccess("Appraisal Updated", `Review marked ${reviewForm.status.replace(/_/g, " ")}.`);
    setReviewAppraisal(null);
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

  const toggleOffboardingClearance = async (
    record: any,
    field: "handoverDone" | "itCleared" | "adminCleared" | "financeCleared"
  ) => {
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

  const filteredScorecards = React.useMemo(() => {
    if (deptFilter === "ALL") return scorecards;
    return scorecards.filter((s) => s.department === deptFilter);
  }, [scorecards, deptFilter]);

  const companyAvgScore = React.useMemo(() => {
    if (scorecards.length === 0) return 0;
    return Math.round(
      scorecards.reduce((sum, s) => sum + Number(s.compositeScore || 0), 0) / scorecards.length
    );
  }, [scorecards]);

  const achievedTotal = React.useMemo(
    () => kpis.filter((k) => k.status === "ACHIEVED" || k.progress >= 100).length,
    [kpis]
  );

  const atRiskTotal = React.useMemo(
    () => kpis.filter((k) => k.status === "AT_RISK").length,
    [kpis]
  );

  return (
    <div className="space-y-6">
      {/* Header + Sub-Tab Navigation */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Enterprise KPI &amp; Performance Monitor
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Weighted KPIs, live attendance &amp; HR operational metrics, formal appraisals, training, and staff relations across all departments (including HR).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={cycle}
            onChange={(e) => setCycle(e.target.value)}
            className="h-9 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-bold"
          >
            {CYCLES.map((c) => (
              <option key={c} value={c}>
                Cycle: {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={loadData}
            className="h-9 w-9 rounded-xl border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-500 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>

          {canManagePerf && (
            <>
              <button
                type="button"
                onClick={() => setTemplateOpen(true)}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Sliders className="h-3.5 w-3.5 text-emerald-600" /> Apply Role KPIs
              </button>
              <button
                type="button"
                onClick={() => setKpiOpen(true)}
                className="h-9 px-3 rounded-xl bg-[#ED2618] text-white text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-red-700"
              >
                <Plus className="h-3.5 w-3.5" /> Assign KPI
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-Navigation Pills */}
      <div className="inline-flex flex-wrap rounded-2xl bg-slate-100 dark:bg-white/[0.05] p-1 gap-1">
        {[
          { id: "monitor", label: `1. Performance Monitor (${scorecards.length})` },
          { id: "kpis", label: `2. KPI Tracker (${kpis.length})` },
          { id: "appraisals", label: `3. Appraisals & PIPs (${appraisals.length})` },
          { id: "relations", label: "4. Training, Relations & Exit" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveSubTab(t.id as any)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === t.id
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PERFORMANCE MONITOR (ALL STAFF & HR) */}
      {activeSubTab === "monitor" && (
        <div className="space-y-6">
          {/* Executive KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Company Avg Score</span>
                <TrendingUp className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {companyAvgScore}/100
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Staff Monitored</span>
                <Users className="w-4 h-4 text-sky-500" />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {scorecards.length}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>KPIs Achieved</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-2xl font-black text-emerald-600 mt-1">{achievedTotal}</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>At-Risk KPIs</span>
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-2xl font-black text-amber-600 mt-1">{atRiskTotal}</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>HR Vault &amp; SLA</span>
                <ShieldCheck className="w-4 h-4 text-[#ED2618]" />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {hrOpsTelemetry ? `${hrOpsTelemetry.leaveSlaProcessedPct}%` : "—"}
              </p>
            </div>
          </div>

          {/* Live HR Department Operational Metrics + Department Leaderboard */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {hrOpsTelemetry && (
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    HR Department Live Operational Metrics
                  </h3>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#ED2618]">
                    Auto-Synced
                  </span>
                </div>
                <div className="space-y-2.5 text-xs">
                  {[
                    {
                      label: "Staff Onboarding Vault Completion",
                      pct: hrOpsTelemetry.onboardingCompletionPct,
                    },
                    {
                      label: "Uploaded Document Verification Rate",
                      pct: hrOpsTelemetry.vaultVerificationPct,
                    },
                    {
                      label: "Leave & Request Review SLA",
                      pct: hrOpsTelemetry.leaveSlaProcessedPct,
                    },
                  ].map((m) => (
                    <div key={m.label} className="space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>{m.label}</span>
                        <span className="font-mono">{m.pct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#ED2618] transition-all"
                          style={{ width: `${m.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Department Performance Leaderboard ({cycle})
              </h3>
              {departmentSummary.length === 0 ? (
                <p className="text-xs text-slate-500">No active departments scored yet.</p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {departmentSummary.map((d) => (
                    <div key={d.department} className="space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>
                          {d.department}{" "}
                          <span className="text-[10px] text-slate-400">({d.headcount} staff)</span>
                        </span>
                        <span className="font-mono font-bold">{d.avgScore}/100</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${d.avgScore}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* All-Staff Scorecard Table */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                All-Staff Performance Scorecards ({cycle})
              </h3>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs font-bold"
              >
                <option value="ALL">All Departments</option>
                {Array.from(new Set(scorecards.map((s) => s.department))).map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-white/[0.03] text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Staff Member</th>
                    <th className="px-3 py-3">Department</th>
                    <th className="px-3 py-3 text-right">KPIs</th>
                    <th className="px-3 py-3 text-right">Weighted KPI %</th>
                    <th className="px-3 py-3 text-right">Attendance %</th>
                    <th className="px-3 py-3 text-right">Composite Score</th>
                    <th className="px-3 py-3">Rating Tier</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {filteredScorecards.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                        No staff scorecards found. Click <strong>Apply Role KPIs</strong> to initialize weighted KPIs for all staff.
                      </td>
                    </tr>
                  ) : (
                    filteredScorecards.map((sc) => (
                      <tr key={sc.employeeId} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900 dark:text-white">{sc.fullName}</p>
                          <p className="text-[10px] text-slate-500">
                            {sc.jobTitle} • {sc.employeeNumber}
                          </p>
                        </td>
                        <td className="px-3 py-3">{sc.department}</td>
                        <td className="px-3 py-3 text-right font-mono">
                          {sc.kpiCount} ({sc.achievedKpis}✓)
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-bold">
                          {sc.weightedKpiScore}%
                        </td>
                        <td className="px-3 py-3 text-right font-mono">{sc.attendanceScore}%</td>
                        <td className="px-3 py-3 text-right font-mono font-extrabold text-slate-900 dark:text-white">
                          {sc.compositeScore}/100
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              sc.tier.tone === "emerald"
                                ? "bg-emerald-50 text-emerald-700"
                                : sc.tier.tone === "sky"
                                  ? "bg-sky-50 text-sky-700"
                                  : sc.tier.tone === "amber"
                                    ? "bg-amber-50 text-amber-700"
                                    : "bg-red-50 text-red-700"
                            }`}
                          >
                            {sc.tier.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          {canManagePerf && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setKpiForm((p) => ({ ...p, employeeId: sc.employeeId }));
                                  setKpiOpen(true);
                                }}
                                className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                              >
                                + KPI
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAppraisalForm((p) => ({ ...p, employeeId: sc.employeeId }));
                                  setAppraisalOpen(true);
                                }}
                                className="rounded-lg bg-slate-900 dark:bg-white dark:text-slate-900 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                              >
                                Review
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE KPI TRACKER */}
      {activeSubTab === "kpis" && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Target className="h-4 w-4 text-blue-500" /> Weighted KPI Tracker ({cycle})
              </h3>
              <p className="text-xs text-slate-500">
                Adjust progress % directly to update employee composite scores in real time.
              </p>
            </div>
          </div>

          {kpis.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-8 text-center text-xs text-slate-500 space-y-3">
              <p>No KPIs assigned for {cycle} yet.</p>
              {canManagePerf && (
                <button
                  type="button"
                  onClick={() => setTemplateOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#ED2618] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5" /> Apply Role KPI Templates to All Staff
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {kpis.map((k) => (
                <div
                  key={k.id}
                  className="rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {k.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {k.employee?.fullName} ({k.employee?.department}) • Target: {k.target}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 dark:bg-white/10 px-2 py-0.5 text-[10px] font-bold">
                      {k.weight}% wt
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      defaultValue={k.progress}
                      disabled={!canManagePerf}
                      onMouseUp={(e) =>
                        handleUpdateKpiProgress(k.id, Number((e.target as HTMLInputElement).value))
                      }
                      onTouchEnd={(e) =>
                        handleUpdateKpiProgress(k.id, Number((e.target as HTMLInputElement).value))
                      }
                      className="flex-1 accent-[#ED2618]"
                    />
                    <span className="w-12 text-right font-mono text-xs font-bold">
                      {k.progress}%
                    </span>
                    {canManagePerf && (
                      <button
                        type="button"
                        onClick={() => handleDeleteKpi(k.id)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Remove KPI"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: FORMAL APPRAISALS & PIPS */}
      {activeSubTab === "appraisals" && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="h-4 w-4 text-amber-500" /> Formal Appraisals &amp; Management Decisions ({cycle})
              </h3>
              <p className="text-xs text-slate-500">
                Line Manager rating → HR review → Management final decision (Promotion, Reward, Training, or PIP).
              </p>
            </div>
            {canManagePerf && (
              <button
                type="button"
                onClick={() => setAppraisalOpen(true)}
                className="rounded-xl bg-[#ED2618] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                + New Appraisal
              </button>
            )}
          </div>

          {appraisals.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No formal appraisals submitted for {cycle} yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {appraisals.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-200 dark:border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {a.employee?.fullName}
                      </span>
                      <span className="text-[10px] rounded-full bg-slate-100 dark:bg-white/10 px-2 py-0.5 font-bold">
                        {a.status.replace(/_/g, " ")}
                      </span>
                      {a.mgmtDecision && a.mgmtDecision !== "NONE" && (
                        <span className="text-[10px] rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 font-bold">
                          {a.mgmtDecision}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Rating: <strong>{a.managerRating || "—"}/5</strong> • {a.managerFeedback || "No feedback"}
                    </p>
                  </div>
                  {(scope?.isHr || scope?.isManagement) && (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewAppraisal(a);
                        setReviewForm({
                          hrNotes: a.hrNotes || "",
                          mgmtDecision: a.mgmtDecision || "NONE",
                          status: scope?.isManagement ? "FINALIZED" : "HR_REVIEWED",
                        });
                      }}
                      className="rounded-xl border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      HR / MD Decision
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TRAINING, RELATIONS & OFFBOARDING */}
      {activeSubTab === "relations" && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-end gap-2">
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-emerald-500" /> Training &amp; Development ({programs.length})
              </h3>
              {programs.length === 0 ? (
                <p className="text-xs text-slate-500">No training programs scheduled.</p>
              ) : (
                <div className="space-y-2">
                  {programs.map((p) => (
                    <div key={p.id} className="rounded-xl border border-slate-100 dark:border-white/10 p-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold">{p.title}</p>
                        <p className="text-[11px] text-slate-500">{p.department} • {formatDate(p.scheduledDate)}</p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" /> Disciplinary &amp; Relations ({cases.length})
              </h3>
              {cases.length === 0 ? (
                <p className="text-xs text-slate-500">No open disciplinary cases.</p>
              ) : (
                <div className="space-y-2">
                  {cases.slice(0, 6).map((c) => (
                    <div key={c.id} className="rounded-xl border border-slate-100 dark:border-white/10 p-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold">{c.incidentTitle}</p>
                        <p className="text-[11px] text-slate-500">{c.employee?.fullName} • {c.status}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <ArrowUpRight className="h-4 w-4 text-purple-500" /> Promotions, Confirmations &amp; Transfers ({changes.length})
              </h3>
              {changes.length === 0 ? (
                <p className="text-xs text-slate-500">No lifecycle changes logged.</p>
              ) : (
                <div className="space-y-2">
                  {changes.slice(0, 6).map((ch) => (
                    <div key={ch.id} className="rounded-xl border border-slate-100 dark:border-white/10 p-3 text-xs">
                      <p className="font-bold">{ch.employee?.fullName} — {ch.changeType}</p>
                      <p className="text-[11px] text-slate-500">{ch.fromValue} → {ch.toValue}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {offboardings.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Active Exit &amp; Clearance Checklists
              </h3>
              <div className="space-y-2">
                {offboardings.map((o) => (
                  <div key={o.id} className="rounded-xl border border-slate-100 dark:border-white/10 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold">{o.employee?.fullName} ({o.exitType})</p>
                      <p className="text-[11px] text-slate-500">Last day: {formatDate(o.lastWorkingDay)} • Status: {o.status}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(["handoverDone", "itCleared", "adminCleared", "financeCleared"] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => toggleOffboardingClearance(o, f)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                            o[f] ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {f.replace("Done", "").replace("Cleared", "")} {o[f] ? "✓" : "Pending"}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Assign Single Weighted KPI */}
      <Modal isOpen={kpiOpen} onClose={() => setKpiOpen(false)} title={`Assign Weighted KPI (${cycle})`}>
        <form onSubmit={handleCreateKpi} className="space-y-3 text-xs">
          <select
            required
            value={kpiForm.employeeId}
            onChange={(e) => setKpiForm((p) => ({ ...p, employeeId: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          >
            <option value="">Select Employee (including HR)...</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName} — {emp.department}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="KPI Title (e.g. Monthly Payroll Timeliness)"
            value={kpiForm.title}
            onChange={(e) => setKpiForm((p) => ({ ...p, title: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Target (e.g. 100% by 24th)"
              value={kpiForm.target}
              onChange={(e) => setKpiForm((p) => ({ ...p, target: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
            />
            <input
              type="number"
              min={1}
              max={100}
              required
              placeholder="Weight %"
              value={kpiForm.weight}
              onChange={(e) => setKpiForm((p) => ({ ...p, weight: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
            />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer">
            Assign KPI
          </button>
        </form>
      </Modal>

      {/* Modal: 1-Click Apply Role KPI Templates */}
      <Modal
        isOpen={templateOpen}
        onClose={() => setTemplateOpen(false)}
        title={`Apply Standardized Role KPIs (${cycle})`}
        description="Assigns 100%-weighted role KPIs automatically by department (HR, Finance, IT, Sales, Operations)."
      >
        <form onSubmit={handleAssignTemplates} className="space-y-3 text-xs">
          <select
            value={templateForm.employeeId}
            onChange={(e) => setTemplateForm((p) => ({ ...p, employeeId: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          >
            <option value="ALL">All Active Staff ({employees.length})</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName} — {emp.department}
              </option>
            ))}
          </select>
          <select
            value={templateForm.templateKey}
            onChange={(e) => setTemplateForm((p) => ({ ...p, templateKey: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          >
            <option value="AUTO">Auto-Detect by Staff Department (Recommended)</option>
            <option value="HR">Human Resources (HR) Scorecard</option>
            <option value="FINANCE">Finance &amp; Accounts Scorecard</option>
            <option value="IT">IT &amp; Systems Scorecard</option>
            <option value="SALES">Sales &amp; Marketing Scorecard</option>
            <option value="OPERATIONS">Operations &amp; Projects Scorecard</option>
            <option value="GENERAL">General Staff Scorecard</option>
          </select>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer">
            Apply KPI Templates
          </button>
        </form>
      </Modal>

      {/* Modal: Submit Manager Appraisal */}
      <Modal isOpen={appraisalOpen} onClose={() => setAppraisalOpen(false)} title={`Submit Appraisal (${cycle})`}>
        <form onSubmit={handleCreateAppraisal} className="space-y-3 text-xs">
          <select
            required
            value={appraisalForm.employeeId}
            onChange={(e) => setAppraisalForm((p) => ({ ...p, employeeId: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          >
            <option value="">Select Employee...</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName} ({emp.department})
              </option>
            ))}
          </select>
          <select
            value={appraisalForm.managerRating}
            onChange={(e) => setAppraisalForm((p) => ({ ...p, managerRating: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          >
            <option value="5">5 — Exceptional</option>
            <option value="4">4 — Exceeds Expectations</option>
            <option value="3">3 — Meets Expectations</option>
            <option value="2">2 — Needs Improvement</option>
            <option value="1">1 — PIP / Action Required</option>
          </select>
          <textarea
            rows={3}
            required
            placeholder="Manager review & strengths/gaps feedback..."
            value={appraisalForm.managerFeedback}
            onChange={(e) => setAppraisalForm((p) => ({ ...p, managerFeedback: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <label className="flex items-center gap-2 font-bold">
            <input
              type="checkbox"
              checked={appraisalForm.pipRequired}
              onChange={(e) => setAppraisalForm((p) => ({ ...p, pipRequired: e.target.checked }))}
            />
            Require Performance Improvement Plan (PIP)
          </label>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer">
            Submit Appraisal
          </button>
        </form>
      </Modal>

      {/* Modal: HR / Management Finalize Appraisal */}
      <Modal
        isOpen={Boolean(reviewAppraisal)}
        onClose={() => setReviewAppraisal(null)}
        title={`HR / Management Decision: ${reviewAppraisal?.employee?.fullName || ""}`}
      >
        <form onSubmit={handleFinalizeAppraisal} className="space-y-3 text-xs">
          <select
            value={reviewForm.mgmtDecision}
            onChange={(e) => setReviewForm((p) => ({ ...p, mgmtDecision: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          >
            <option value="NONE">Standard Continuation (No Action)</option>
            <option value="REWARD">Bonus / Performance Reward</option>
            <option value="PROMOTION">Recommend Promotion</option>
            <option value="TRAINING">Targeted Training &amp; Coaching</option>
            <option value="PIP">Formal PIP</option>
          </select>
          <textarea
            rows={3}
            placeholder="HR & Management calibration notes..."
            value={reviewForm.hrNotes}
            onChange={(e) => setReviewForm((p) => ({ ...p, hrNotes: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer">
            Save Decision
          </button>
        </form>
      </Modal>

      {/* Modal: Schedule Training */}
      <Modal isOpen={trainOpen} onClose={() => setTrainOpen(false)} title="Schedule Training Program">
        <form onSubmit={handleCreateTraining} className="space-y-3 text-xs">
          <input
            type="text"
            required
            placeholder="Program Title"
            value={trainForm.title}
            onChange={(e) => setTrainForm((p) => ({ ...p, title: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <input
            type="text"
            placeholder="Facilitator"
            value={trainForm.facilitator}
            onChange={(e) => setTrainForm((p) => ({ ...p, facilitator: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <input
            type="date"
            required
            value={trainForm.scheduledDate}
            onChange={(e) => setTrainForm((p) => ({ ...p, scheduledDate: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer">
            Schedule Training
          </button>
        </form>
      </Modal>

      {/* Modal: Disciplinary Case */}
      <Modal isOpen={caseOpen} onClose={() => setCaseOpen(false)} title="Log Employee Relations Case / Query">
        <form onSubmit={handleCreateCase} className="space-y-3 text-xs">
          <select
            required
            value={caseForm.employeeId}
            onChange={(e) => setCaseForm((p) => ({ ...p, employeeId: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          >
            <option value="">Select Employee...</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>{emp.fullName}</option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Incident / Query Title"
            value={caseForm.incidentTitle}
            onChange={(e) => setCaseForm((p) => ({ ...p, incidentTitle: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <textarea
            rows={3}
            required
            placeholder="Description..."
            value={caseForm.description}
            onChange={(e) => setCaseForm((p) => ({ ...p, description: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-600 text-white font-bold cursor-pointer">
            Issue Query
          </button>
        </form>
      </Modal>

      {/* Modal: Initiate Offboarding */}
      <Modal isOpen={exitOpen} onClose={() => setExitOpen(false)} title="Initiate Staff Offboarding & Clearance">
        <form onSubmit={handleInitiateExit} className="space-y-3 text-xs">
          <select
            required
            value={exitForm.employeeId}
            onChange={(e) => setExitForm((p) => ({ ...p, employeeId: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          >
            <option value="">Select Departing Staff...</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>{emp.fullName} ({emp.department})</option>
            ))}
          </select>
          <select
            value={exitForm.exitType}
            onChange={(e) => setExitForm((p) => ({ ...p, exitType: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          >
            <option value="RESIGNATION">Resignation</option>
            <option value="TERMINATION">Termination</option>
            <option value="CONTRACT_END">End of Contract</option>
          </select>
          <input
            type="date"
            required
            value={exitForm.lastWorkingDay}
            onChange={(e) => setExitForm((p) => ({ ...p, lastWorkingDay: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer">
            Initiate Exit Checklist
          </button>
        </form>
      </Modal>
    </div>
  );
}
