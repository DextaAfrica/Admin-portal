"use client";

import * as React from "react";
import { Clock, Calendar, CheckCircle2, XCircle, RefreshCw } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";

interface HrAttendanceLeavePanelProps {
  scope: any;
  onRefreshOverview: () => void;
  mode?: "all" | "attendance" | "leave";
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

  const handleLeaveAction = async (id: string, action: string) => {
    const res = await fetch("/api/hr/leaves", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    const d = await res.json();
    if (!res.ok) {
      toastError("Action Failed", d.error || "Could not update leave request.");
      return;
    }
    toastSuccess("Leave Updated", `Leave status updated to ${d.leave.status}.`);
    loadData();
    onRefreshOverview();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            {mode === "leave"
              ? "Leave Management"
              : mode === "attendance"
              ? "Attendance & Time"
              : "Attendance & Leave Management"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {mode === "leave"
              ? "Review team leave requests, check the department leave calendar, and track balances."
              : mode === "attendance"
              ? "Daily clock-in/out logs, late arrivals, and manager sign-off."
              : "Daily clock-in/out logs, manager confirmation, and leave approvals."}
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="h-9 w-9 rounded-xl border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-500 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Attendance Table */}
      {(mode === "all" || mode === "attendance") && (
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Clock className="h-4 w-4 text-emerald-500" />
          <span>Attendance Log ({records.length})</span>
        </h3>
        {records.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">No attendance records logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-white/[0.06] text-[11px] text-slate-400 uppercase">
                  <th className="py-2.5 px-3">Staff</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Clock In / Out</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Manager Sign-Off</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {r.employee?.fullName || "Staff"}
                      </p>
                      <p className="text-[11px] text-slate-400">{r.employee?.department}</p>
                    </td>
                    <td className="py-3 px-3 font-mono">{r.date}</td>
                    <td className="py-3 px-3 font-mono text-[11px]">
                      <div>
                        In:{" "}
                        {r.clockInAt
                          ? new Date(r.clockInAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                          : "—"}
                      </div>
                      {r.clockOutAt && (
                        <div className="text-slate-400">
                          Out:{" "}
                          {new Date(r.clockOutAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.status === "LATE"
                            ? "bg-amber-500/15 text-amber-500"
                            : "bg-emerald-500/15 text-emerald-500"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      {r.managerConfirmed ? (
                        <span className="text-[11px] text-emerald-500 font-bold">Confirmed</span>
                      ) : (
                        (scope?.isManager || scope?.isHr) && (
                          <button
                            type="button"
                            onClick={() => handleConfirmAttendance(r)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-bold cursor-pointer hover:border-emerald-500"
                          >
                            Confirm
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* 2-Stage Leave Queue & Calendar */}
      {(mode === "all" || mode === "leave") && (
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#ED2618]" />
            <span>Leave Management ({leaves.length})</span>
          </h3>
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/10 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setLeaveView("queue")}
              className={`px-3 py-1 rounded-lg cursor-pointer ${
                leaveView === "queue"
                  ? "bg-[#ED2618] text-white"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Approval Queue
            </button>
            <button
              type="button"
              onClick={() => setLeaveView("calendar")}
              className={`px-3 py-1 rounded-lg cursor-pointer ${
                leaveView === "calendar"
                  ? "bg-[#ED2618] text-white"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Leave Calendar
            </button>
          </div>
        </div>
        {leaves.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">No leave applications in queue.</p>
        ) : leaveView === "calendar" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {leaves
              .filter((l) => l.status !== "REJECTED" && l.status !== "CANCELLED")
              .map((l) => (
                <div
                  key={l.id}
                  className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{l.employeeName}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        l.status === "APPROVED"
                          ? "bg-emerald-500/15 text-emerald-600"
                          : "bg-amber-500/15 text-amber-600"
                      }`}
                    >
                      {l.status === "APPROVED" ? "Approved" : "Pending"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {l.department} &bull; {l.leaveType} ({l.daysCount}d)
                  </p>
                  <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    {formatDate(l.startDate)} &rarr; {formatDate(l.endDate)}
                  </p>
                </div>
              ))}
          </div>
        ) : (
          <div className="space-y-2.5">
            {leaves.map((l) => (
              <div
                key={l.id}
                className="p-4 rounded-xl border border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{l.employeeName}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10">
                      {l.leaveType} &bull; {l.daysCount}d
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-500">
                      {l.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {formatDate(l.startDate)} &rarr; {formatDate(l.endDate)} &bull; {l.reason}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {(l.status === "PENDING_MANAGER" || l.status === "PENDING") &&
                    (scope?.isManager || scope?.isHr) && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleLeaveAction(l.id, "manager_recommend")}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Manager Recommend
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLeaveAction(l.id, "manager_reject")}
                          className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Decline
                        </button>
                      </>
                    )}
                  {(l.status === "MANAGER_RECOMMENDED" || l.status === "PENDING") && scope?.isHr && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleLeaveAction(l.id, "hr_approve")}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3 w-3" /> HR Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLeaveAction(l.id, "hr_reject")}
                        className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="h-3 w-3" /> Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
