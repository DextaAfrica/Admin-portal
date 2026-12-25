"use client";

import * as React from "react";
import { CheckCircle2, XCircle, Clock, RefreshCw, ShieldCheck } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";

interface HrApprovalsQueuePanelProps {
  scope: any;
  onRefreshOverview: () => void;
}

export function HrApprovalsQueuePanel({
  scope,
  onRefreshOverview,
}: HrApprovalsQueuePanelProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [requests, setRequests] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [reviewTarget, setReviewTarget] = React.useState<{
    req: any;
    decision: "APPROVED" | "REJECTED";
  } | null>(null);
  const [reviewNotes, setReviewNotes] = React.useState("");

  const loadRequests = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hr/approvals", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setRequests(d.requests || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleConclude = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    const res = await fetch("/api/hr/approvals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: reviewTarget.req.id,
        decision: reviewTarget.decision,
        reviewNotes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toastError("Action Failed", data.error || "Could not conclude request.");
      return;
    }
    toastSuccess(
      reviewTarget.decision === "APPROVED" ? "Approved & Concluded" : "Request Declined",
      `${reviewTarget.req.title} has been ${reviewTarget.decision.toLowerCase()}.`
    );
    setReviewTarget(null);
    setReviewNotes("");
    await loadRequests();
    onRefreshOverview();
  };

  const canApprove = Boolean(scope?.isHrManager || scope?.isManagement || scope?.isSuperAdmin);
  const pendingCount = requests.filter((r) => r.status === "PENDING_HR_MANAGER").length;

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500/10 text-red-600 text-[10px] font-extrabold uppercase tracking-wider mb-1">
            <ShieldCheck className="w-3 h-3" /> HR Governance Gate
          </div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            {canApprove
              ? `HR Manager Approval Queue (${pendingCount} Pending)`
              : `My Queued HR Requests (${pendingCount} Awaiting HR Manager)`}
          </h3>
          <p className="text-xs text-slate-500">
            All HR Assistant actions (staff onboarding, profile edits, leave approvals, payroll submissions, and form reviews) require HR Manager sign-off before concluding.
          </p>
        </div>
        <button
          type="button"
          onClick={loadRequests}
          className="self-start sm:self-center rounded-xl border border-slate-200 dark:border-white/10 p-2 text-xs hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="space-y-3">
        {requests.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center text-xs text-slate-500">
            No HR Assistant approval requests recorded yet.
          </div>
        ) : (
          requests.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                    {r.requestType.replace(/_/g, " ")}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      r.status === "APPROVED"
                        ? "bg-emerald-50 text-emerald-700"
                        : r.status === "REJECTED"
                          ? "bg-red-50 text-red-700"
                          : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    {r.status.replace(/_/g, " ")}
                  </span>
                </div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{r.title}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">{r.summary}</p>
                <p className="text-[11px] text-slate-500">
                  Requested by <strong>{r.requestedByName}</strong> ({r.requestedByEmail}) •{" "}
                  {formatDate(r.createdAt)}
                  {r.reviewedByName ? ` • Reviewed by ${r.reviewedByName}` : ""}
                </p>
              </div>

              {canApprove && r.status === "PENDING_HR_MANAGER" && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setReviewTarget({ req: r, decision: "APPROVED" })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Conclude
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewTarget({ req: r, decision: "REJECTED" })}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-bold text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Decline
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={
          reviewTarget?.decision === "APPROVED"
            ? `Approve Request — ${reviewTarget?.req.title}`
            : `Decline Request — ${reviewTarget?.req.title}`
        }
        description="This decision is logged in the HR audit trail and notifies the HR Assistant."
      >
        <form onSubmit={handleConclude} className="space-y-3 text-xs">
          <textarea
            rows={3}
            placeholder="Optional HR Manager review notes..."
            value={reviewNotes}
            onChange={(e) => setReviewNotes(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`px-4 py-2 rounded-xl text-white font-bold ${
                reviewTarget?.decision === "APPROVED"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-red-600 hover:bg-red-700"
              }`}
            >
              Confirm {reviewTarget?.decision === "APPROVED" ? "Approval" : "Decline"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
