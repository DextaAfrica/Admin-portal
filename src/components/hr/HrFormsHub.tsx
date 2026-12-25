"use client";

import * as React from "react";
import {
  FileText,
  Copy,
  ExternalLink,
  Printer,
  CheckCircle2,
  XCircle,
  Plus,
  RefreshCw,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";
import {
  HrFormPrintableModal,
  type HrFormSubmissionRecord,
} from "@/components/hr/HrFormPrintableModal";

interface HrFormsHubProps {
  scope: any;
  employees: any[];
}

export function HrFormsHub({ scope, employees }: HrFormsHubProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [submissions, setSubmissions] = React.useState<HrFormSubmissionRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [formType, setFormType] = React.useState("GUARANTOR_FORM");
  const [selectedEmpId, setSelectedEmpId] = React.useState("");
  const [recipientName, setRecipientName] = React.useState("");
  const [recipientEmail, setRecipientEmail] = React.useState("");
  const [previewSubmission, setPreviewSubmission] =
    React.useState<HrFormSubmissionRecord | null>(null);

  const loadForms = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hr/forms", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setSubmissions(d.submissions || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadForms();
  }, [loadForms]);

  const handleGenerateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === selectedEmpId);
    const res = await fetch("/api/hr/forms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        formType,
        employeeId: emp?.id || null,
        employeeName: recipientName || emp?.fullName || "",
        employeeEmail: recipientEmail || emp?.workEmail || "",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toastError("Failed", data.error || "Could not create form link.");
      return;
    }
    const url = `${window.location.origin}/hr/forms/${data.submission.token}`;
    await navigator.clipboard?.writeText(url).catch(() => {});
    toastSuccess("Form Link Created", "Shareable link copied to clipboard.");
    setCreateOpen(false);
    setRecipientName("");
    setRecipientEmail("");
    loadForms();
  };

  const handleReview = async (id: string, status: "APPROVED" | "DECLINED") => {
    const res = await fetch("/api/hr/forms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      toastSuccess("Updated", `Form marked ${status}.`);
      loadForms();
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-red-600" /> Digital HR Forms & Shareable Links
          </h3>
          <p className="text-xs text-slate-500">
            Generate shareable links & printable PDFs for Leave Forms (A–H), Guarantor Forms, and Post-Training Assessments (HR/TRN/002).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadForms}
            className="rounded-xl border border-slate-200 dark:border-white/10 p-2 text-xs hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#ED2618] px-4 py-2 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Generate Form Link
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {submissions.map((sub) => {
          const shareUrl =
            typeof window !== "undefined"
              ? `${window.location.origin}/hr/forms/${sub.token}`
              : `/hr/forms/${sub.token}`;
          return (
            <div
              key={sub.id}
              className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-red-600">
                    {sub.formType.replace(/_/g, " ")}
                  </span>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {sub.employeeName || "Unassigned Recipient"}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {sub.token} • {formatDate(sub.createdAt)}
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10">
                  {sub.status}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(shareUrl);
                    toastSuccess("Copied", "Shareable form link copied.");
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Copy Link
                </button>
                <a
                  href={`/hr/forms/${sub.token}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-bold inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3 h-3" /> Open
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewSubmission(sub)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white dark:text-slate-900 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3 h-3" /> PDF
                </button>
                {(scope?.isHr || scope?.isManagement) && sub.status === "SUBMITTED" && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleReview(sub.id, "APPROVED")}
                      className="p-1.5 rounded-lg bg-emerald-600 text-white cursor-pointer"
                      title="Approve"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(sub.id, "DECLINED")}
                      className="p-1.5 rounded-lg bg-red-600 text-white cursor-pointer"
                      title="Decline"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Generate Digital HR Form Link"
      >
        <form onSubmit={handleGenerateLink} className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="font-bold">Official Form Template</span>
            <select
              value={formType}
              onChange={(e) => setFormType(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
            >
              <option value="GUARANTOR_FORM">Guarantor&apos;s Attestation Form</option>
              <option value="POST_TRAINING_FORM">Post-Training Assessment (HR/TRN/002)</option>
              <option value="LEAVE_FORM">Employee Leave Application Form (Sections A–H)</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="font-bold">Link to Staff Profile (Optional)</span>
            <select
              value={selectedEmpId}
              onChange={(e) => setSelectedEmpId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
            >
              <option value="">-- Select Employee --</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.department})
                </option>
              ))}
            </select>
          </label>
          <input
            type="text"
            placeholder="Recipient / Staff Name"
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <input
            type="email"
            placeholder="Recipient Email"
            value={recipientEmail}
            onChange={(e) => setRecipientEmail(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 text-white font-bold">
              Create & Copy Link
            </button>
          </div>
        </form>
      </Modal>

      <HrFormPrintableModal
        open={Boolean(previewSubmission)}
        onClose={() => setPreviewSubmission(null)}
        submission={previewSubmission}
      />
    </div>
  );
}
