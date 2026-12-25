"use client";

import * as React from "react";
import {
  Clock,
  Calendar,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Plus,
  UserCheck,
  AlertTriangle,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";

interface HrAttendanceLeavePanelProps {
  scope: any;
  onRefreshOverview: () => void;
  mode?: "all" | "attendance" | "leave";
}

function countWorkingDays(start: string, end: string): number {
  if (!start || !end) return 0;
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0;
  let count = 0;
  const cur = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()));
  const lim = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate()));
  while (cur <= lim) {
    const d = cur.getUTCDay();
    if (d !== 0 && d !== 6) count += 1;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return count;
}

export function HrAttendanceLeavePanel({
  scope,
  onRefreshOverview,
  mode = "all",
}: HrAttendanceLeavePanelProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [records, setRecords] = React.useState<any[]>([]);
  const [leaves, setLeaves] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [leaveView, setLeaveView] = React.useState<"queue" | "calendar">("queue");

  // New Leave Modal (Sections A–D)
  const [newLeaveOpen, setNewLeaveOpen] = React.useState(false);
  const [leaveForm, setLeaveForm] = React.useState({
    leaveType: "ANNUAL",
    startDate: "",
    endDate: "",
    reason: "",
    contactWhileAway: "",
    reliefOfficerName: "",
    reliefOfficerEmail: "",
    handoverNotes: "",
  });

  // Section H Resumption Modal
  const [resumptionTarget, setResumptionTarget] = React.useState<any | null>(null);
  const [resumptionForm, setResumptionForm] = React.useState({
    actualResumptionDate: new Date().toISOString().slice(0, 10),
    additionalDaysTaken: "0",
    payrollPeriodSynced: new Date().toISOString().slice(0, 7),
  });

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [attRes, lvRes] = await Promise.all([
        fetch("/api/hr/attendance", { cache: "no-store" }),
        fetch("/api/hr/leaves", { cache: "no-store" }),
      ]);
      if (attRes.ok) {
        const a = await attRes.json();
        setRecords(a.records || []);
      }
      if (lvRes.ok) {
        const l = await lvRes.json();
        setLeaves(l.leaves || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const handleConfirmAttendance = async (r: any) => {
    const res = await fetch("/api/hr/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "manager_confirm",
        employeeId: r.employeeId,
        date: r.date,
      }),
    });
    if (!res.ok) {
      toastError("Error", "Could not confirm attendance.");
      return;
    }
    toastSuccess("Confirmed", "Attendance confirmed by Line Manager.");
    loadData();
    onRefreshOverview();
  };

  const handleLeaveAction = async (id: string, action: string, extra?: Record<string, unknown>) => {
    const res = await fetch("/api/hr/leaves", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action, ...(extra || {}) }),
    });
    const data = await res.json();
    if (!res.ok) {
      toastError("Error", data.error || "Failed to process leave action.");
      return;
    }
    if (data.queuedForHrApproval) {
      toastSuccess(
        "Queued for HR Manager",
        "Your action has been sent to the HR Manager Approval Queue before concluding."
      );
    } else {
      toastSuccess("Leave Updated", `Action ${action.replace(/_/g, " ")} completed.`);
    }
    loadData();
    onRefreshOverview();
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    const daysCount = Math.max(1, countWorkingDays(leaveForm.startDate, leaveForm.endDate));
    const res = await fetch("/api/hr/leaves", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...leaveForm,
        daysCount,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toastError("Submission Failed", data.error || "Could not submit leave request.");
      return;
    }
    toastSuccess("Leave Submitted", `Submitted ${daysCount} working days for Sections D–H workflow.`);
    setNewLeaveOpen(false);
    setLeaveForm({
      leaveType: "ANNUAL",
      startDate: "",
      endDate: "",
      reason: "",
      contactWhileAway: "",
      reliefOfficerName: "",
      reliefOfficerEmail: "",
      handoverNotes: "",
    });
    loadData();
    onRefreshOverview();
  };

  const handleConfirmResumption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resumptionTarget) return;
    await handleLeaveAction(resumptionTarget.id, "confirm_resumption", {
      actualResumptionDate: resumptionForm.actualResumptionDate,
      additionalDaysTaken: Number(resumptionForm.additionalDaysTaken) || 0,
      payrollPeriodSynced: resumptionForm.payrollPeriodSynced,
    });
    setResumptionTarget(null);
  };

  const computedDays = countWorkingDays(leaveForm.startDate, leaveForm.endDate);

  return (
    <div className="space-y-6">
      {(mode === "all" || mode === "attendance") && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-red-600" /> Attendance & Daily Clock-In Log
              </h3>
              <p className="text-xs text-slate-500">
                Real-time staff attendance verification and Line Manager sign-off.
              </p>
            </div>
            <button
              type="button"
              onClick={loadData}
              className="rounded-xl border border-slate-200 dark:border-white/10 p-2 text-xs hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-white/[0.03] text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Staff</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                      No attendance logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  records.slice(0, 20).map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono">{r.date}</td>
                      <td className="px-4 py-3 font-bold">{r.employee?.fullName || r.employeeId}</td>
                      <td className="px-4 py-3">{r.status}</td>
                      <td className="px-4 py-3 text-right">
                        {r.managerConfirmed ? (
                          <span className="text-emerald-600 font-bold text-[11px]">Confirmed</span>
                        ) : (
                          (scope?.isManager || scope?.isHr) && (
                            <button
                              type="button"
                              onClick={() => handleConfirmAttendance(r)}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Confirm
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(mode === "all" || mode === "leave") && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-red-600" /> Automated Leave & Deduction Controller (Sections A–H)
              </h3>
              <p className="text-xs text-slate-500">
                Working-day auto calculation • Balance check • Unpaid/Overstay syncs to Payroll at Monthly Gross ÷ 22.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-white/[0.05] p-1">
                <button
                  type="button"
                  onClick={() => setLeaveView("queue")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    leaveView === "queue" ? "bg-white dark:bg-slate-800 shadow-xs" : "text-slate-500"
                  }`}
                >
                  Queue ({leaves.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLeaveView("calendar")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    leaveView === "calendar" ? "bg-white dark:bg-slate-800 shadow-xs" : "text-slate-500"
                  }`}
                >
                  Approved Schedule
                </button>
              </div>
              <button
                type="button"
                onClick={() => setNewLeaveOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ED2618] px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Apply for Leave
              </button>
            </div>
          </div>

          {/* Inline Staff Leave Application Form Editor (Sections A–D) */}
          <form
            onSubmit={handleSubmitLeave}
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 pb-2.5">
              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-red-600">
                  Employee Leave Application Form (Sections A–D)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Fill directly below — routes to Relief Officer → Line Manager → HR Manager → Accounts Payroll Sync.
                </p>
              </div>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Working Days: <strong className="text-red-600">{computedDays}</strong>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <select
                value={leaveForm.leaveType}
                onChange={(e) => setLeaveForm((p) => ({ ...p, leaveType: e.target.value }))}
                className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="ANNUAL">Annual Leave</option>
                <option value="SICK">Sick Leave</option>
                <option value="CASUAL">Casual Leave</option>
                <option value="MATERNITY">Maternity Leave</option>
                <option value="PATERNITY">Paternity Leave</option>
                <option value="STUDY">Study / Exam Leave</option>
                <option value="COMPASSIONATE">Compassionate</option>
                <option value="UNPAID">Unpaid Leave (÷ 22)</option>
              </select>
              <input
                type="date"
                required
                value={leaveForm.startDate}
                onChange={(e) => setLeaveForm((p) => ({ ...p, startDate: e.target.value }))}
                className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
              <input
                type="date"
                required
                value={leaveForm.endDate}
                onChange={(e) => setLeaveForm((p) => ({ ...p, endDate: e.target.value }))}
                className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
              <input
                type="text"
                placeholder="Relief Officer Name"
                value={leaveForm.reliefOfficerName}
                onChange={(e) => setLeaveForm((p) => ({ ...p, reliefOfficerName: e.target.value }))}
                className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="Section C: Reason for leave..."
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm((p) => ({ ...p, reason: e.target.value }))}
                className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
              <input
                type="text"
                placeholder="Contact Phone / Address While Away"
                value={leaveForm.contactWhileAway}
                onChange={(e) => setLeaveForm((p) => ({ ...p, contactWhileAway: e.target.value }))}
                className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Section D: Handover notes..."
                  value={leaveForm.handoverNotes}
                  onChange={(e) => setLeaveForm((p) => ({ ...p, handoverNotes: e.target.value }))}
                  className="flex-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#ED2618] text-white font-bold hover:bg-red-700 shrink-0 cursor-pointer"
                >
                  Submit
                </button>
              </div>
            </div>
          </form>

          <div className="space-y-3">
            {(leaveView === "calendar"
              ? leaves.filter((l) => l.status === "APPROVED")
              : leaves
            ).map((lv) => (
              <div
                key={lv.id}
                className="rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {lv.employeeName}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/10 text-red-600">
                      {lv.leaveType} • {lv.daysCount} working days
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                      {lv.status.replace(/_/g, " ")}
                    </span>
                    {lv.unpaidDays > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700">
                        <AlertTriangle className="w-3 h-3" />
                        {lv.unpaidDays} Unpaid Days → ₦{Number(lv.payrollDeductionAmount || 0).toLocaleString()} Payroll Deduction
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {lv.department} • {formatDate(lv.startDate)} → {formatDate(lv.endDate)}
                    {lv.reliefOfficerName ? ` • Relief: ${lv.reliefOfficerName} (${lv.reliefAccepted ? "Accepted" : "Pending"})` : ""}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300">{lv.reason}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!lv.reliefAccepted && lv.reliefOfficerName && (
                    <button
                      type="button"
                      onClick={() => handleLeaveAction(lv.id, "relief_accept")}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-blue-600" /> Relief Accept
                    </button>
                  )}

                  {(scope?.isManager || scope?.isHr) && lv.managerStatus === "PENDING" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleLeaveAction(lv.id, "manager_recommend")}
                        className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 cursor-pointer"
                      >
                        Mgr Recommend
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLeaveAction(lv.id, "manager_reject")}
                        className="px-3 py-1.5 rounded-xl border border-red-200 text-red-600 text-xs font-bold cursor-pointer"
                      >
                        Decline
                      </button>
                    </>
                  )}

                  {(scope?.isHr || scope?.isManagement) &&
                    lv.status !== "APPROVED" &&
                    lv.status !== "REJECTED" && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleLeaveAction(lv.id, "hr_approve")}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> HR Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLeaveAction(lv.id, "hr_reject")}
                          className="px-3 py-1.5 rounded-xl border border-red-200 text-red-600 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Decline
                        </button>
                      </>
                    )}

                  {lv.status === "APPROVED" && !lv.actualResumptionDate && (scope?.isHr || scope?.isManager) && (
                    <button
                      type="button"
                      onClick={() => {
                        setResumptionTarget(lv);
                        setResumptionForm({
                          actualResumptionDate: new Date().toISOString().slice(0, 10),
                          additionalDaysTaken: "0",
                          payrollPeriodSynced: new Date().toISOString().slice(0, 7),
                        });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white dark:text-slate-900 text-white text-xs font-bold cursor-pointer"
                    >
                      Confirm Resumption (Sec H)
                    </button>
                  )}
                </div>
              </div>
            ))}
            {leaves.length === 0 && (
              <p className="text-xs text-slate-500 text-center py-6">No leave requests found.</p>
            )}
          </div>
        </div>
      )}

      {/* Modal: New Leave Application (Sections A–D) */}
      <Modal
        isOpen={newLeaveOpen}
        onClose={() => setNewLeaveOpen(false)}
        title="Employee Leave Application (Sections A–D)"
        description="Working days are automatically calculated excluding weekends."
      >
        <form onSubmit={handleSubmitLeave} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="font-bold">Leave Type</span>
              <select
                value={leaveForm.leaveType}
                onChange={(e) => setLeaveForm((p) => ({ ...p, leaveType: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="ANNUAL">Annual Leave</option>
                <option value="SICK">Sick Leave</option>
                <option value="CASUAL">Casual Leave</option>
                <option value="MATERNITY">Maternity Leave</option>
                <option value="PATERNITY">Paternity Leave</option>
                <option value="STUDY">Study / Exam Leave</option>
                <option value="COMPASSIONATE">Compassionate</option>
                <option value="UNPAID">Unpaid Leave (Deducted ÷ 22)</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Start Date</span>
              <input
                type="date"
                required
                value={leaveForm.startDate}
                onChange={(e) => setLeaveForm((p) => ({ ...p, startDate: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">End Date</span>
              <input
                type="date"
                required
                value={leaveForm.endDate}
                onChange={(e) => setLeaveForm((p) => ({ ...p, endDate: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 flex items-center justify-between">
            <span>Calculated Working Days:</span>
            <span className="font-extrabold text-red-600">{computedDays} working day(s)</span>
          </div>

          <textarea
            required
            rows={2}
            placeholder="Section C: Reason for leave..."
            value={leaveForm.reason}
            onChange={(e) => setLeaveForm((p) => ({ ...p, reason: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Contact Phone / Address While Away"
              value={leaveForm.contactWhileAway}
              onChange={(e) => setLeaveForm((p) => ({ ...p, contactWhileAway: e.target.value }))}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
            />
            <input
              type="text"
              placeholder="Section D: Relief Officer Full Name"
              value={leaveForm.reliefOfficerName}
              onChange={(e) => setLeaveForm((p) => ({ ...p, reliefOfficerName: e.target.value }))}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
            />
          </div>

          <textarea
            rows={2}
            placeholder="Section D: Handover Notes & Pending Deliverables"
            value={leaveForm.handoverNotes}
            onChange={(e) => setLeaveForm((p) => ({ ...p, handoverNotes: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewLeaveOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 text-white font-bold">
              Submit Application
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Section H Resumption & Payroll Sync */}
      <Modal
        isOpen={Boolean(resumptionTarget)}
        onClose={() => setResumptionTarget(null)}
        title={`Section H: Resumption Confirmation — ${resumptionTarget?.employeeName || ""}`}
        description="Any additional overstay days are automatically posted to Payroll at Monthly Gross ÷ 22."
      >
        <form onSubmit={handleConfirmResumption} className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="font-bold">Actual Resumption Date</span>
            <input
              type="date"
              required
              value={resumptionForm.actualResumptionDate}
              onChange={(e) =>
                setResumptionForm((p) => ({ ...p, actualResumptionDate: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="font-bold">Additional Overstay Days</span>
              <input
                type="number"
                min={0}
                value={resumptionForm.additionalDaysTaken}
                onChange={(e) =>
                  setResumptionForm((p) => ({ ...p, additionalDaysTaken: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Sync to Payroll Period</span>
              <input
                type="month"
                value={resumptionForm.payrollPeriodSynced}
                onChange={(e) =>
                  setResumptionForm((p) => ({ ...p, payrollPeriodSynced: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setResumptionTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold">
              Confirm & Sync Deduction
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
