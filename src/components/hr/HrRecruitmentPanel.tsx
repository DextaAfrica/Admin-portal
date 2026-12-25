"use client";

import * as React from "react";
import Link from "next/link";
import {
  Briefcase,
  UserPlus,
  CheckCircle2,
  XCircle,
  FileText,
  Plus,
  RefreshCw,
  Copy,
  ExternalLink,
  Sparkles,
  Clock,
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
  "INTERVIEWED",
  "PENDING_ACCOUNTS_APPROVAL",
  "PENDING_MD_OFFER_APPROVAL",
  "OFFER_ISSUED",
  "HIRED",
  "REJECTED",
];

export function HrRecruitmentPanel({ scope, onRefreshOverview }: HrRecruitmentPanelProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [requisitions, setRequisitions] = React.useState<any[]>([]);
  const [candidates, setCandidates] = React.useState<any[]>([]);
  const [interviewedInquiries, setInterviewedInquiries] = React.useState<any[]>([]);
  const [jobOpenings, setJobOpenings] = React.useState<any[]>([]);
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
      const [res, carRes] = await Promise.all([
        fetch("/api/hr/recruitment", { cache: "no-store" }),
        fetch("/api/careers", { cache: "no-store" }).catch(() => null),
      ]);
      if (res.ok) {
        const d = await res.json();
        setRequisitions(d.requisitions || []);
        setCandidates(d.candidates || []);
        setInterviewedInquiries(d.interviewedInquiries || []);
      }
      if (carRes && carRes.ok) {
        const c = await carRes.json();
        setJobOpenings(c.data || []);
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
        action: "propose_offer",
        id: offerModalCand.id,
        offerSalary: Number(offerForm.offerSalary) || 0,
        offerResumption: offerForm.offerResumption || undefined,
        interviewScore: Number(offerForm.interviewScore) || undefined,
        interviewNotes: offerForm.interviewNotes,
      }),
    });
    if (!res.ok) {
      toastError("Error", "Could not submit salary proposition.");
      return;
    }
    toastSuccess(
      "Salary Proposition Sent to Accounts",
      `Proposed ₦${Number(offerForm.offerSalary || 0).toLocaleString()}/mo for ${offerModalCand.fullName}. Accounts & MD have been notified.`
    );
    setOfferModalCand(null);
    loadData();
    onRefreshOverview();
  };

  const handleCandidateWorkflowAction = async (id: string, action: string) => {
    const res = await fetch("/api/hr/recruitment", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "candidate", id, action }),
    });
    const d = await res.json();
    if (!res.ok) {
      toastError("Action Blocked", d.error || "Could not process approval.");
      return;
    }
    toastSuccess(
      action === "mgmt_approve_offer"
        ? "Offer Approved & Congratulations Email Sent"
        : "Salary Budget Approved",
      action === "mgmt_approve_offer"
        ? `Sent official offer + Guarantor onboarding link to ${d.candidate?.email}.`
        : "Salary proposition cleared by Accounts and routed to MD for final offer sign-off."
    );
    loadData();
    onRefreshOverview();
  };

  const handlePromoteInquiry = async (inq: any) => {
    if (!inq.careerOpening?.id) return;
    const res = await fetch(`/api/careers/${inq.careerOpening.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "PROMOTE_TO_OFFER", inquiryId: inq.id }),
    });
    const d = await res.json();
    if (!res.ok) {
      toastError("Error", d.error || "Could not promote applicant.");
      return;
    }
    toastSuccess("Promoted to Offer Pipeline", d.message);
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
              className="h-9 px-3.5 rounded-xl bg-[#ED2618] hover:bg-[#d01f12] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all hover:shadow-md"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add Candidate</span>
            </button>
          )}
          <Link
            href="/careers"
            className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-all"
          >
            <ExternalLink className="h-3.5 w-3.5 text-red-600" />
            <span>Job Openings Studio</span>
          </Link>
        </div>
      </div>

      {/* Live Automated Hiring KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Requisitions</p>
          <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">{requisitions.length}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Headcount requests</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Live Job Links</p>
          <p className="text-xl font-extrabold text-red-600 mt-1">{jobOpenings.length}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Shareable /apply portals</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">ATS Applicants</p>
          <p className="text-xl font-extrabold text-blue-600 mt-1">
            {jobOpenings.reduce((s, j) => s + (j.inquiries?.length || 0), 0)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Auto-scored &amp; acknowledged</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">In Pipeline</p>
          <p className="text-xl font-extrabold text-emerald-600 mt-1">{candidates.length}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Interviews &amp; offers</p>
        </div>
      </div>

      {/* Manpower Requisitions */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-[#ED2618]" />
            <span>Manpower Requisitions ({requisitions.length})</span>
          </h3>
          <span className="text-[11px] text-slate-500">
            Step-by-step approval workflow before opening public applications
          </span>
        </div>
        {requisitions.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">No manpower requisitions submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {requisitions.map((r) => {
              const step =
                r.status === "APPROVED"
                  ? 4
                  : r.status === "PENDING_MANAGEMENT_APPROVAL"
                    ? 3
                    : r.status === "PENDING_HR_REVIEW"
                      ? 2
                      : 1;
              return (
                <div
                  key={r.id}
                  className="p-4 rounded-2xl border border-slate-200/70 dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.015] space-y-3 text-xs transition-all duration-300 hover:border-red-500/30 hover:shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#ED2618]">{r.reference}</span>
                        <span className="font-bold text-slate-900 dark:text-white text-sm">
                          {r.jobTitle} ({r.headcount} slot{r.headcount > 1 ? "s" : ""})
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                          {r.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {r.department} &bull; Requested by {r.requestedBy} &bull; {r.justification}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {r.status === "PENDING_HR_REVIEW" && scope?.isHr && (
                        <button
                          type="button"
                          onClick={() => handleRequisitionAction(r.id, "hr_forward")}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                        >
                          Forward to Management
                        </button>
                      )}
                      {r.status === "PENDING_MANAGEMENT_APPROVAL" && !scope?.isManagement && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/10 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          <Clock className="w-3 h-3" /> Awaiting MD / Management Sign-Off
                        </span>
                      )}
                      {r.status === "PENDING_MANAGEMENT_APPROVAL" && scope?.isManagement && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRequisitionAction(r.id, "mgmt_approve")}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Approve Requisition
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequisitionAction(r.id, "reject")}
                            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="h-3 w-3" /> Reject
                          </button>
                        </>
                      )}
                      {r.status === "APPROVED" && (
                        <Link
                          href="/careers"
                          className="px-3 py-1.5 rounded-lg bg-[#ED2618] text-white text-[11px] font-bold inline-flex items-center gap-1 hover:bg-red-700"
                        >
                          <Sparkles className="w-3 h-3" /> Create /apply Link
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Animated 4-Step Progress Tracker */}
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {["1. Requested", "2. HR Review", "3. MD Approval", "4. Live Hiring"].map(
                      (lbl, idx) => {
                        const active = step >= idx + 1;
                        return (
                          <div key={lbl} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full transition-all duration-500 ${
                                active ? "bg-[#ED2618]" : "bg-slate-200 dark:bg-white/10"
                              }`}
                            />
                            <p
                              className={`text-[10px] font-bold ${
                                active ? "text-slate-800 dark:text-slate-200" : "text-slate-400"
                              }`}
                            >
                              {lbl}
                            </p>
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live ATS Job Links & Applicant Monitor */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#ED2618]" />
            <span>Active Job Links &amp; Applicant Caps ({jobOpenings.length})</span>
          </h3>
          <Link href="/careers" className="text-xs font-bold text-[#ED2618] hover:underline">
            Manage All &amp; Invite Applicants &rarr;
          </Link>
        </div>
        {jobOpenings.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">
            No live job links created yet. Open <strong>Job Openings Studio</strong> to upload an E-Flier, set an applicant cap (e.g. 20), and generate a shareable link.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {jobOpenings.slice(0, 6).map((job) => (
              <div
                key={job.id}
                className="rounded-xl border border-slate-200/70 dark:border-white/[0.08] p-3.5 flex items-center justify-between gap-3 text-xs transition-all hover:border-red-500/30"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{job.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {job.department} &bull; {job.inquiries?.length || 0}
                    {job.maxApplicants ? ` / ${job.maxApplicants} max` : ""} applicants
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const url = `${window.location.origin}/apply/${job.slug}`;
                    navigator.clipboard?.writeText(url);
                    toastSuccess("Apply Link Copied", url);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 font-bold text-[11px] inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-white/[0.05] cursor-pointer shrink-0"
                >
                  <Copy className="w-3 h-3 text-red-600" /> Copy Link
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Interviewed & Shortlisted Applicants from Job Openings */}
      {interviewedInquiries.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              <span>Completed Interviews &amp; Shortlisted from Job Openings ({interviewedInquiries.length})</span>
            </h3>
            <span className="text-[11px] text-slate-500">
              1-click promote to Salary Proposition &amp; Offer Pipeline
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {interviewedInquiries.map((inq) => (
              <div
                key={inq.id}
                className="rounded-xl border border-slate-200/70 dark:border-white/[0.08] p-3.5 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{inq.applicantName}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                      {inq.matchScore || 0}% Match
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {inq.careerOpening?.title} &bull; {inq.stage} &bull; {inq.applicantEmail}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handlePromoteInquiry(inq)}
                  className="px-3 py-1.5 rounded-lg bg-[#ED2618] text-white text-[11px] font-bold hover:bg-red-700 cursor-pointer shrink-0"
                >
                  Move to Offer
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Candidate Pipeline */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-emerald-500" />
          <span>Offer Approval, Salary Proposition &amp; Auto-Onboarding ({candidates.length})</span>
        </h3>
        {candidates.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">No candidates in offer pipeline yet. Promote an interviewed applicant above or add a candidate.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-white/[0.06] text-[11px] text-slate-400 uppercase">
                  <th className="py-2.5 px-3">Candidate</th>
                  <th className="py-2.5 px-3">Role &amp; Proposed Gross</th>
                  <th className="py-2.5 px-3">Stage</th>
                  <th className="py-2.5 px-3 text-right">Workflow Actions</th>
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
                      <p className="font-medium">{c.roleApplied} ({c.department})</p>
                      <p className="text-[11px] font-mono text-emerald-600">
                        {c.offerSalary ? `₦${Number(c.offerSalary).toLocaleString()}/mo` : "Salary not proposed yet"}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={c.stage}
                        onChange={(e) => handleCandidateStage(c.id, e.target.value)}
                        className="h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2 text-[11px] font-bold"
                      >
                        {CANDIDATE_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st.replace(/_/g, " ")}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 text-right space-x-1.5 whitespace-nowrap">
                      {(c.stage === "INTERVIEWED" || c.stage === "APPLIED" || c.stage === "HR_SCREENING" || c.stage === "DEPT_INTERVIEW") && (
                        <button
                          type="button"
                          onClick={() => setOfferModalCand(c)}
                          className="px-3 py-1.5 rounded-lg bg-[#ED2618] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-red-700"
                        >
                          <FileText className="h-3 w-3" /> Propose Salary
                        </button>
                      )}
                      {c.stage === "PENDING_ACCOUNTS_APPROVAL" && (scope?.isFinance || scope?.isManagement) && (
                        <button
                          type="button"
                          onClick={() => handleCandidateWorkflowAction(c.id, "accounts_approve_salary")}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-blue-700"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Accounts Approve Budget
                        </button>
                      )}
                      {(c.stage === "PENDING_MD_OFFER_APPROVAL" || c.stage === "PENDING_ACCOUNTS_APPROVAL") &&
                        (scope?.isManagement || scope?.isHrManager) && (
                          <button
                            type="button"
                            onClick={() => handleCandidateWorkflowAction(c.id, "mgmt_approve_offer")}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-emerald-700"
                          >
                            <Sparkles className="h-3 w-3" /> Approve &amp; Send Congrats Email
                          </button>
                        )}
                      {c.stage === "OFFER_ISSUED" && (scope?.isHr || scope?.isManagement) && (
                        <button
                          type="button"
                          onClick={() => handleCandidateStage(c.id, "HIRED")}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white dark:text-slate-900 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <UserPlus className="h-3 w-3" /> Mark Hired &amp; Auto-Onboard
                        </button>
                      )}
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
