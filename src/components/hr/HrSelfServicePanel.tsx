"use client";

import * as React from "react";
import {
  Clock,
  Calendar,
  FileText,
  Target,
  LogIn,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Send,
  Download,
  User,
} from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { Modal } from "@/components/ui/Modal";
import { formatDate } from "@/lib/utils";

interface HrSelfServicePanelProps {
  myProfile: any;
  selfService: any;
  onRefresh: () => void;
}

const LEAVE_CATEGORIES = [
  "ANNUAL",
  "SICK",
  "EXAMINATION",
  "MATERNITY",
  "PATERNITY",
  "COMPASSIONATE",
  "UNPAID",
  "OTHER",
];

export function HrSelfServicePanel({
  myProfile,
  selfService,
  onRefresh,
}: HrSelfServicePanelProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [clockLoading, setClockLoading] = React.useState(false);
  const [leaveOpen, setLeaveOpen] = React.useState(false);
  const [leaveSubmitting, setLeaveSubmitting] = React.useState(false);
  const [leaveForm, setLeaveForm] = React.useState({
    leaveType: "ANNUAL",
    startDate: "",
    endDate: "",
    daysCount: 1,
    reason: "",
    handoverNotes: "",
  });

  const [queryRespondId, setQueryRespondId] = React.useState<string | null>(null);
  const [queryResponseText, setQueryResponseText] = React.useState("");

  const todayAtt = selfService?.myTodayAttendance;
  const myLeaves = selfService?.myLeaves || [];
  const myPayslips = selfService?.myPayslips || [];
  const myKpis = selfService?.myKpis || [];
  const myCases = selfService?.myCases || [];

  const handleClock = async (action: "clock_in" | "clock_out") => {
    setClockLoading(true);
    try {
      const res = await fetch("/api/hr/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        toastError("Attendance Error", data.error || "Could not record attendance.");
        return;
      }
      toastSuccess(
        action === "clock_in" ? "Clocked In" : "Clocked Out",
        action === "clock_in"
          ? "Your arrival time has been recorded."
          : "Your departure time has been recorded."
      );
      onRefresh();
    } catch {
      toastError("Error", "Network error recording attendance.");
    } finally {
      setClockLoading(false);
    }
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeaveSubmitting(true);
    try {
      const res = await fetch("/api/hr/leaves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(leaveForm),
      });
      const data = await res.json();
      if (!res.ok) {
        toastError("Leave Request Error", data.error || "Could not submit leave request.");
        return;
      }
      toastSuccess("Leave Submitted", "Forwarded to your Line Manager for Stage 1 review.");
      setLeaveOpen(false);
      setLeaveForm({
        leaveType: "ANNUAL",
        startDate: "",
        endDate: "",
        daysCount: 1,
        reason: "",
        handoverNotes: "",
      });
      onRefresh();
    } catch {
      toastError("Error", "Network error submitting leave.");
    } finally {
      setLeaveSubmitting(false);
    }
  };

  const handleQueryResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryRespondId || !queryResponseText.trim()) return;
    try {
      const res = await fetch("/api/hr/relations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: queryRespondId,
          action: "employee_respond",
          employeeResponse: queryResponseText,
        }),
      });
      if (!res.ok) {
        toastError("Error", "Failed to submit response.");
        return;
      }
      toastSuccess("Response Submitted", "Your written response has been recorded for HR review.");
      setQueryRespondId(null);
      setQueryResponseText("");
      onRefresh();
    } catch {
      toastError("Error", "Network error.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Self-Service Action Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Profile Summary */}
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              <User className="h-4 w-4 text-[#ED2618]" />
              <span>My Profile</span>
            </div>
            {myProfile?.employeeNumber && (
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 font-mono text-[10px] font-bold text-slate-600 dark:text-slate-300">
                {myProfile.employeeNumber}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-red-50 dark:bg-red-500/15 text-[#ED2618] font-extrabold text-sm flex items-center justify-center shrink-0">
              {(myProfile?.fullName || "S").charAt(0)}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {myProfile?.fullName || "Staff Member"}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {myProfile?.jobTitle || "Team Member"} &bull; {myProfile?.department || "Operations"}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.06] text-[11px]">
            <div className="truncate">
              <span className="text-slate-400 block">Work Email</span>
              <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                {myProfile?.workEmail || "—"}
              </span>
            </div>
            <div className="truncate">
              <span className="text-slate-400 block">Location</span>
              <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                {myProfile?.location || "Lagos, Nigeria"}
              </span>
            </div>
            <div className="truncate">
              <span className="text-slate-400 block">Emergency Contact</span>
              <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                {myProfile?.emergencyContact || "Not set"}
              </span>
            </div>
            <div className="truncate">
              <span className="text-slate-400 block">Bank / Pension</span>
              <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                {myProfile?.bankName ? `${myProfile.bankName}` : "Pending"}
              </span>
            </div>
          </div>
          <div className="pt-2 space-y-1 border-t border-slate-100 dark:border-white/[0.06]">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Annual Leave Remaining</span>
              <span className="font-mono font-bold text-emerald-500">
                {Math.max(0, (myProfile?.annualLeaveBalance ?? 20) - (myProfile?.usedLeaveDays ?? 0))} / {myProfile?.annualLeaveBalance ?? 20} days
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      (Math.max(0, (myProfile?.annualLeaveBalance ?? 20) - (myProfile?.usedLeaveDays ?? 0)) /
                        Math.max(1, myProfile?.annualLeaveBalance ?? 20)) *
                        100
                    )
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Attendance Clock-In / Clock-Out */}
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-emerald-500" />
              <span>Today&apos;s Attendance</span>
            </span>
            {todayAtt && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500">
                {todayAtt.status}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {todayAtt?.clockInAt
              ? `Clocked in at ${new Date(todayAtt.clockInAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
              : "You have not clocked in today."}
            {todayAtt?.clockOutAt && (
              <span className="block text-slate-400">
                Clocked out at{" "}
                {new Date(todayAtt.clockOutAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={clockLoading || Boolean(todayAtt?.clockInAt)}
              onClick={() => handleClock("clock_in")}
              className="flex-1 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Clock In</span>
            </button>
            <button
              type="button"
              disabled={clockLoading || !todayAtt?.clockInAt || Boolean(todayAtt?.clockOutAt)}
              onClick={() => handleClock("clock_out")}
              className="flex-1 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Clock Out</span>
            </button>
          </div>
        </div>

        {/* Leave Request CTA */}
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] flex flex-col justify-between space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            <Calendar className="h-4 w-4 text-[#ED2618]" />
            <span>Leave &amp; Time Off</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Submit Annual, Sick, Exam, Maternity, Paternity, or Compassionate leave for Line Manager &amp; HR approval.
          </p>
          <button
            type="button"
            onClick={() => setLeaveOpen(true)}
            className="h-9 rounded-xl bg-[#ED2618] hover:bg-[#d01f12] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Apply for Leave</span>
          </button>
        </div>
      </div>

      {/* Payslips & KPIs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#ED2618]" />
            <span>My Payslips</span>
          </h3>
          {myPayslips.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">No approved payslips issued yet.</p>
          ) : (
            <div className="space-y-2">
              {myPayslips.map((p: any) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl border border-slate-100 dark:border-white/[0.06] flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {p.payrollRun?.title || p.payrollRun?.period}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Gross: ₦{Number(p.grossPay).toLocaleString()} &bull; Deductions: ₦{Number(p.totalDeductions).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-bold text-emerald-500">
                      ₦{Number(p.netPay).toLocaleString()}
                    </p>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="text-[10px] text-[#ED2618] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="h-3 w-3" /> Print Slip
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Target className="h-4 w-4 text-blue-500" />
            <span>My Performance KPIs</span>
          </h3>
          {myKpis.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">No KPIs assigned for the current cycle.</p>
          ) : (
            <div className="space-y-2">
              {myKpis.map((k: any) => (
                <div
                  key={k.id}
                  className="p-3 rounded-xl border border-slate-100 dark:border-white/[0.06] space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">{k.title}</span>
                    <span className="font-mono text-[11px] text-blue-500 font-bold">
                      {k.progress}% ({k.cycle})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">Target: {k.target}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* My Leave History & Pending Queries */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">My Leave Applications</h3>
          {myLeaves.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">No leave applications submitted.</p>
          ) : (
            <div className="space-y-2">
              {myLeaves.map((l: any) => (
                <div
                  key={l.id}
                  className="p-3 rounded-xl border border-slate-100 dark:border-white/[0.06] flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {l.leaveType} ({l.daysCount} days)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatDate(l.startDate)} &rarr; {formatDate(l.endDate)}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                    {l.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-500" />
            <span>HR Queries &amp; Notices</span>
          </h3>
          {myCases.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              <span>No active HR queries on your record.</span>
            </p>
          ) : (
            <div className="space-y-2">
              {myCases.map((c: any) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl border border-amber-500/20 bg-amber-500/5 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {c.reference}: {c.incidentTitle}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300">
                      {c.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {c.queryDetails || c.description}
                  </p>
                  {c.status === "QUERY_ISSUED" && (
                    <button
                      type="button"
                      onClick={() => setQueryRespondId(c.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#ED2618] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Submit Written Response
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Leave Application Modal */}
      <Modal
        isOpen={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title="Submit Leave Application"
      >
        <form onSubmit={handleLeaveSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold mb-1">Leave Category *</label>
            <select
              value={leaveForm.leaveType}
              onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            >
              {LEAVE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={leaveForm.startDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">End Date *</label>
              <input
                type="date"
                required
                value={leaveForm.endDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Number of Working Days *</label>
            <input
              type="number"
              min={1}
              required
              value={leaveForm.daysCount}
              onChange={(e) => setLeaveForm({ ...leaveForm, daysCount: Number(e.target.value) || 1 })}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Reason *</label>
            <textarea
              required
              rows={2}
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 p-3"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Handover Notes</label>
            <input
              type="text"
              value={leaveForm.handoverNotes}
              onChange={(e) => setLeaveForm({ ...leaveForm, handoverNotes: e.target.value })}
              placeholder="Colleague covering your duties"
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            />
          </div>
          <button
            type="submit"
            disabled={leaveSubmitting}
            className="w-full h-11 rounded-xl bg-[#ED2618] hover:bg-[#d01f12] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {leaveSubmitting ? "Submitting..." : "Submit Leave Request"}
          </button>
        </form>
      </Modal>

      {/* Query Response Modal */}
      <Modal
        isOpen={Boolean(queryRespondId)}
        onClose={() => setQueryRespondId(null)}
        title="Submit Written Query Response"
      >
        <form onSubmit={handleQueryResponse} className="space-y-3 text-xs">
          <textarea
            required
            rows={4}
            value={queryResponseText}
            onChange={(e) => setQueryResponseText(e.target.value)}
            placeholder="Write your formal explanation for HR review..."
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 p-3"
          />
          <button
            type="submit"
            className="w-full h-10 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer"
          >
            Submit Response
          </button>
        </form>
      </Modal>
    </div>
  );
}
