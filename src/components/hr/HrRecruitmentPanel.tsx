"use client";

import * as React from "react";
import {
  Briefcase,
  UserPlus,
  CheckCircle2,
  XCircle,
  FileText,
  Plus,
  RefreshCw,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";

interface HrRecruitmentPanelProps {
  scope: any;
  onRefreshOverview: () => void;
}

const CANDIDATE_STAGES = [
  "APPLIED",
  "HR_SCREENING",
  "DEPT_INTERVIEW",
  "MGMT_APPROVAL",
  "OFFER_ISSUED",
  "HIRED",
  "REJECTED",
];

export function HrRecruitmentPanel({ scope, onRefreshOverview }: HrRecruitmentPanelProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [requisitions, setRequisitions] = React.useState<any[]>([]);
  const [candidates, setCandidates] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [reqModalOpen, setReqModalOpen] = React.useState(false);
  const [candModalOpen, setCandModalOpen] = React.useState(false);
  const [offerModalCand, setOfferModalCand] = React.useState<any | null>(null);

  const [reqForm, setReqForm] = React.useState({
    department: "Operations",
    jobTitle: "",
    headcount: 1,
    employmentType: "FULL_TIME",
    justification: "",
    jobDescription: "",
    salaryRange: "",
  });

  const [candForm, setCandForm] = React.useState({
    requisitionId: "",
    fullName: "",
    email: "",
    phone: "",
    department: "Operations",
    roleApplied: "",
  });

  const [offerForm, setOfferForm] = React.useState({
    offerSalary: "",
    offerResumption: "",
    interviewScore: "8",
    interviewNotes: "",
  });

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hr/recruitment", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setRequisitions(d.requisitions || []);
        setCandidates(d.candidates || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateRequisition = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hr/recruitment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "requisition", ...reqForm }),
    });
    const d = await res.json();
    if (!res.ok) {
      toastError("Error", d.error || "Failed to submit requisition.");
      return;
    }
    toastSuccess("Requisition Submitted", `${d.requisition.reference} sent to HR for review.`);
    setReqModalOpen(false);
    setReqForm({
      department: "Operations",
      jobTitle: "",
      headcount: 1,
      employmentType: "FULL_TIME",
      justification: "",
      jobDescription: "",
      salaryRange: "",
    });
    loadData();
    onRefreshOverview();
  };

  const handleRequisitionAction = async (id: string, action: string) => {
    const res = await fetch("/api/hr/recruitment", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "requisition", id, action }),
    });
    const d = await res.json();
    if (!res.ok) {
      toastError("Action Blocked", d.error || "Could not update requisition.");
      return;
    }
    toastSuccess("Requisition Updated", "Workflow stage updated.");
    loadData();
    onRefreshOverview();
  };

  const handleCreateCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hr/recruitment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "candidate", ...candForm }),
    });
    const d = await res.json();
    if (!res.ok) {
      toastError("Error", d.error || "Failed to add candidate.");
      return;
    }
    toastSuccess("Candidate Added", `${d.candidate.fullName} added to pipeline.`);
    setCandModalOpen(false);
    setCandForm({
      requisitionId: "",
      fullName: "",
      email: "",
      phone: "",
      department: "Operations",
      roleApplied: "",
    });
    loadData();
    onRefreshOverview();
  };

  const handleCandidateStage = async (id: string, stage: string) => {
    const res = await fetch("/api/hr/recruitment", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "candidate", id, stage }),
    });
    const d = await res.json();
    if (!res.ok) {
      toastError("Error", d.error || "Could not update candidate stage.");
      return;
    }
    toastSuccess(
      stage === "HIRED" ? "Candidate Hired & Onboarding Started" : "Stage Updated",
      stage === "HIRED"
        ? "Employee profile auto-created in Onboarding status."
        : `Moved to ${stage}`
    );
    loadData();
    onRefreshOverview();
  };

  const handleIssueOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerModalCand) return;
    const res = await fetch("/api/hr/recruitment", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "candidate",
        id: offerModalCand.id,
        stage: "OFFER_ISSUED",
        offerStatus: "ISSUED",
        offerSalary: Number(offerForm.offerSalary) || 0,
        offerResumption: offerForm.offerResumption || undefined,
        interviewScore: Number(offerForm.interviewScore) || undefined,
        interviewNotes: offerForm.interviewNotes,
      }),
    });
    if (!res.ok) {
      toastError("Error", "Could not issue offer letter.");
      return;
    }
    toastSuccess("Offer Letter Issued", `Offer recorded for ${offerModalCand.fullName}.`);
    setOfferModalCand(null);
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Manpower Planning &amp; Recruitment
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Requisition &rarr; HR Review &rarr; Management Approval &rarr; Candidate Pipeline &rarr; Offer &amp; Auto-Onboarding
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
          <button
            type="button"
            onClick={() => setReqModalOpen(true)}
            className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[#ED2618]" />
            <span>New Requisition</span>
          </button>
          {(scope?.isHr || scope?.isManager) && (
            <button
              type="button"
              onClick={() => setCandModalOpen(true)}
              className="h-9 px-3.5 rounded-xl bg-[#ED2618] hover:bg-[#d01f12] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add Candidate</span>
            </button>
          )}
        </div>
      </div>

      {/* Manpower Requisitions */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Briefcase className="h-4 w-4 text-[#ED2618]" />
          <span>Manpower Requisitions ({requisitions.length})</span>
        </h3>
        {requisitions.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">No manpower requisitions submitted yet.</p>
        ) : (
          <div className="space-y-2.5">
            {requisitions.map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-xl border border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#ED2618]">{r.reference}</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {r.jobTitle} ({r.headcount})
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10">
                      {r.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {r.department} &bull; Requested by {r.requestedBy} &bull; {r.justification}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {r.status === "PENDING_HR_REVIEW" && scope?.isHr && (
                    <button
                      type="button"
                      onClick={() => handleRequisitionAction(r.id, "hr_forward")}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Forward to Management
                    </button>
                  )}
                  {r.status === "PENDING_MANAGEMENT_APPROVAL" && scope?.isManagement && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleRequisitionAction(r.id, "mgmt_approve")}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequisitionAction(r.id, "reject")}
                        className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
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

      {/* Candidate Pipeline */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-emerald-500" />
          <span>Candidate Pipeline &amp; Interviews ({candidates.length})</span>
        </h3>
        {candidates.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">No candidates in pipeline.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-white/[0.06] text-[11px] text-slate-400 uppercase">
                  <th className="py-2.5 px-3">Candidate</th>
                  <th className="py-2.5 px-3">Role &amp; Dept</th>
                  <th className="py-2.5 px-3">Stage</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {candidates.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-900 dark:text-white">{c.fullName}</p>
                      <p className="text-[11px] text-slate-400">{c.email}</p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-medium">{c.roleApplied}</p>
                      <p className="text-[11px] text-slate-400">{c.department}</p>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={c.stage}
                        onChange={(e) => handleCandidateStage(c.id, e.target.value)}
                        className="h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2 text-[11px] font-bold"
                      >
                        {CANDIDATE_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => setOfferModalCand(c)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer hover:border-[#ED2618]"
                      >
                        <FileText className="h-3 w-3 text-[#ED2618]" />
                        <span>Issue Offer</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Requisition Modal */}
      <Modal isOpen={reqModalOpen} onClose={() => setReqModalOpen(false)} title="Submit Manpower Requisition">
        <form onSubmit={handleCreateRequisition} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Department *</label>
              <input
                required
                value={reqForm.department}
                onChange={(e) => setReqForm({ ...reqForm, department: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Headcount *</label>
              <input
                type="number"
                min={1}
                required
                value={reqForm.headcount}
                onChange={(e) => setReqForm({ ...reqForm, headcount: Number(e.target.value) || 1 })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Job Title *</label>
            <input
              required
              value={reqForm.jobTitle}
              onChange={(e) => setReqForm({ ...reqForm, jobTitle: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Justification *</label>
            <textarea
              required
              rows={2}
              value={reqForm.justification}
              onChange={(e) => setReqForm({ ...reqForm, justification: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 p-3"
            />
          </div>
          <button type="submit" className="w-full h-10 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer">
            Submit Requisition
          </button>
        </form>
      </Modal>

      {/* Add Candidate Modal */}
      <Modal isOpen={candModalOpen} onClose={() => setCandModalOpen(false)} title="Add Job Candidate">
        <form onSubmit={handleCreateCandidate} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Full Name *</label>
            <input
              required
              value={candForm.fullName}
              onChange={(e) => setCandForm({ ...candForm, fullName: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Email *</label>
              <input
                type="email"
                required
                value={candForm.email}
                onChange={(e) => setCandForm({ ...candForm, email: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Phone</label>
              <input
                value={candForm.phone}
                onChange={(e) => setCandForm({ ...candForm, phone: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Role Applied *</label>
              <input
                required
                value={candForm.roleApplied}
                onChange={(e) => setCandForm({ ...candForm, roleApplied: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Department</label>
              <input
                value={candForm.department}
                onChange={(e) => setCandForm({ ...candForm, department: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
              />
            </div>
          </div>
          <button type="submit" className="w-full h-10 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer">
            Add to Pipeline
          </button>
        </form>
      </Modal>

      {/* Offer Letter Modal */}
      <Modal
        isOpen={Boolean(offerModalCand)}
        onClose={() => setOfferModalCand(null)}
        title={offerModalCand ? `Issue Offer • ${offerModalCand.fullName}` : "Issue Offer"}
      >
        <form onSubmit={handleIssueOffer} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Monthly Base Salary (₦) *</label>
              <input
                type="number"
                required
                value={offerForm.offerSalary}
                onChange={(e) => setOfferForm({ ...offerForm, offerSalary: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Resumption Date *</label>
              <input
                type="date"
                required
                value={offerForm.offerResumption}
                onChange={(e) => setOfferForm({ ...offerForm, offerResumption: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Interview Evaluation Notes</label>
            <textarea
              rows={2}
              value={offerForm.interviewNotes}
              onChange={(e) => setOfferForm({ ...offerForm, interviewNotes: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 p-3"
            />
          </div>
          <button type="submit" className="w-full h-10 rounded-xl bg-[#ED2618] text-white font-bold cursor-pointer">
            Generate &amp; Issue Offer Letter
          </button>
        </form>
      </Modal>
    </div>
  );
}
