"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { DextaLogo } from "@/components/ui/DextaLogo";
import { CheckCircle2, FileText, Loader2, Printer, Send } from "lucide-react";

interface FormRecord {
  id: string;
  formType: "LEAVE_FORM" | "GUARANTOR_FORM" | "POST_TRAINING_FORM" | string;
  token: string;
  employeeName: string;
  employeeEmail: string;
  status: string;
  payload: Record<string, string>;
}

const FORM_META: Record<string, { title: string; subtitle: string; code: string }> = {
  LEAVE_FORM: {
    title: "Employee Leave Application & Approval Form",
    subtitle: "Sections A–D Staff Submission (routed to Relief Officer, Line Manager & HR)",
    code: "HR/LEV/001",
  },
  GUARANTOR_FORM: {
    title: "Employee Guarantor's Attestation Form",
    subtitle: "Confidential Guarantor Verification & Legal Undertaking for Dexta Africa Limited",
    code: "HR/GUA/001",
  },
  POST_TRAINING_FORM: {
    title: "Post-Training Assessment Form",
    subtitle: "Evaluation of Training Effectiveness, Key Takeaways & 30–60 Day Action Plan",
    code: "HR/TRN/002",
  },
};

export default function ShareableHrFormPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<FormRecord | null>(null);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!token) return;
    fetch(`/api/hr/forms/${encodeURIComponent(token)}`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok) {
          setError(d.error || "Form not found");
        } else {
          setRecord(d.submission);
          setFormData({
            employeeName: d.submission.employeeName || "",
            employeeEmail: d.submission.employeeEmail || "",
            ...(d.submission.payload || {}),
          });
          if (d.submission.status === "SUBMITTED" || d.submission.status === "APPROVED") {
            setSubmitted(true);
          }
        }
      })
      .catch(() => setError("Unable to load form"))
      .finally(() => setLoading(false));
  }, [token]);

  const updateField = (key: string, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/hr/forms/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeName: formData.employeeName || formData.candidateName || formData.traineeName || "",
          employeeEmail: formData.employeeEmail || "",
          payload: formData,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed");
      setSubmitted(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to submit");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
        <Loader2 className="w-7 h-7 animate-spin text-red-600" />
      </div>
    );
  }

  if (error && !record) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-zinc-200 p-8 text-center space-y-3">
          <FileText className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="text-lg font-extrabold text-zinc-900">Form Unavailable</h1>
          <p className="text-sm text-zinc-500">{error}</p>
        </div>
      </div>
    );
  }

  const meta = FORM_META[record?.formType || ""] || {
    title: "Dexta Africa HR Form",
    subtitle: "Official Human Resources Digital Form",
    code: "HR/DOC",
  };

  return (
    <div className="min-h-screen bg-zinc-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-zinc-200 shadow-sm overflow-hidden">
        {/* Top Banner */}
        <div className="bg-zinc-900 text-white px-6 py-6 sm:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-4 border-red-600">
          <div>
            <DextaLogo forceLightText className="h-8 w-auto mb-3" />
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-red-400">
              DEXTA AFRICA LIMITED • {meta.code}
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-1">{meta.title}</h1>
            <p className="text-xs text-zinc-400 mt-1">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="self-start sm:self-center px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-2 transition-colors print:hidden"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
        </div>

        {submitted ? (
          <div className="p-8 sm:p-10 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7 text-emerald-600" />
            </div>
            <h2 className="text-xl font-extrabold text-zinc-900">Form Submitted Successfully</h2>
            <p className="text-sm text-zinc-600 max-w-md mx-auto">
              Thank you. Your submission (<span className="font-mono font-bold">{record?.token}</span>) has been
              recorded with Dexta Africa Human Resources.
            </p>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-bold text-zinc-700 hover:bg-zinc-50 print:hidden"
            >
              View / Update Details
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}

            {record?.formType === "GUARANTOR_FORM" && (
              <>
                <SectionHeader title="Section A — Candidate / Employee Being Guaranteed" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Employee / Candidate Full Name *" value={formData.candidateName || formData.employeeName || ""} onChange={(v) => { updateField("candidateName", v); updateField("employeeName", v); }} required />
                  <Input label="Candidate Position / Department *" value={formData.candidateRole || ""} onChange={(v) => updateField("candidateRole", v)} required />
                  <Input label="Candidate Email" type="email" value={formData.employeeEmail || ""} onChange={(v) => updateField("employeeEmail", v)} />
                  <Input label="Relationship to Candidate *" value={formData.relationship || ""} onChange={(v) => updateField("relationship", v)} required />
                </div>

                <SectionHeader title="Section B — Guarantor Personal & Employment Details" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Guarantor Full Name *" value={formData.guarantorName || ""} onChange={(v) => updateField("guarantorName", v)} required />
                  <Input label="Guarantor Phone Number *" value={formData.guarantorPhone || ""} onChange={(v) => updateField("guarantorPhone", v)} required />
                  <Input label="Guarantor Email Address *" type="email" value={formData.guarantorEmail || ""} onChange={(v) => updateField("guarantorEmail", v)} required />
                  <Input label="Employer / Business Name *" value={formData.guarantorEmployer || ""} onChange={(v) => updateField("guarantorEmployer", v)} required />
                  <Input label="Occupation / Job Title *" value={formData.guarantorOccupation || ""} onChange={(v) => updateField("guarantorOccupation", v)} required />
                  <Input label="Years Known Candidate *" value={formData.yearsKnown || ""} onChange={(v) => updateField("yearsKnown", v)} required />
                </div>
                <Input label="Guarantor Residential Address *" value={formData.guarantorHomeAddress || ""} onChange={(v) => updateField("guarantorHomeAddress", v)} required />
                <Input label="Guarantor Office / Business Address *" value={formData.guarantorOfficeAddress || ""} onChange={(v) => updateField("guarantorOfficeAddress", v)} required />

                <SectionHeader title="Section C — Identification & Undertaking" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Valid ID Type (NIN / Passport / Driver's License) *" value={formData.idType || ""} onChange={(v) => updateField("idType", v)} required />
                  <Input label="ID Number *" value={formData.idNumber || ""} onChange={(v) => updateField("idNumber", v)} required />
                </div>
                <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-700 leading-relaxed">
                  I hereby confirm that the information provided above is true and accurate, and I stand as guarantor for
                  the named employee/candidate in accordance with Dexta Africa Limited employment policies.
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Guarantor Digital Signature (Full Name) *" value={formData.guarantorSignature || ""} onChange={(v) => updateField("guarantorSignature", v)} required />
                  <Input label="Date Signed *" type="date" value={formData.signedDate || ""} onChange={(v) => updateField("signedDate", v)} required />
                </div>
              </>
            )}

            {record?.formType === "POST_TRAINING_FORM" && (
              <>
                <SectionHeader title="Section A & B — Trainee & Training Details" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Trainee Full Name *" value={formData.traineeName || formData.employeeName || ""} onChange={(v) => { updateField("traineeName", v); updateField("employeeName", v); }} required />
                  <Input label="Work Email *" type="email" value={formData.employeeEmail || ""} onChange={(v) => updateField("employeeEmail", v)} required />
                  <Input label="Department *" value={formData.department || ""} onChange={(v) => updateField("department", v)} required />
                  <Input label="Program / Course Title *" value={formData.trainingTitle || ""} onChange={(v) => updateField("trainingTitle", v)} required />
                  <Input label="Facilitator / Provider *" value={formData.facilitator || ""} onChange={(v) => updateField("facilitator", v)} required />
                  <Input label="Training Completion Date *" type="date" value={formData.trainingDate || ""} onChange={(v) => updateField("trainingDate", v)} required />
                </div>

                <SectionHeader title="Section C–E — Evaluation Ratings (1 = Poor, 5 = Excellent)" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <SelectRating label="Content Relevance (1–5) *" value={formData.contentRating || "5"} onChange={(v) => updateField("contentRating", v)} />
                  <SelectRating label="Facilitator Delivery (1–5) *" value={formData.trainerRating || "5"} onChange={(v) => updateField("trainerRating", v)} />
                  <SelectRating label="Objectives Met (1–5) *" value={formData.objectivesRating || "5"} onChange={(v) => updateField("objectivesRating", v)} />
                </div>

                <SectionHeader title="Section F–H — Key Takeaways & 30–60 Day Action Plan" />
                <TextArea label="Key Takeaways & Skills Acquired *" value={formData.keyTakeaways || ""} onChange={(v) => updateField("keyTakeaways", v)} required />
                <TextArea label="30–60 Day Workplace Application Plan *" value={formData.actionPlan || ""} onChange={(v) => updateField("actionPlan", v)} required />
                <Input label="Line Manager Name for 30–60 Day Follow-up" value={formData.managerName || ""} onChange={(v) => updateField("managerName", v)} />
              </>
            )}

            {record?.formType === "LEAVE_FORM" && (
              <>
                <SectionHeader title="Section A & B — Staff & Leave Schedule" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Employee Full Name *" value={formData.employeeName || ""} onChange={(v) => updateField("employeeName", v)} required />
                  <Input label="Work Email *" type="email" value={formData.employeeEmail || ""} onChange={(v) => updateField("employeeEmail", v)} required />
                  <Input label="Department *" value={formData.department || ""} onChange={(v) => updateField("department", v)} required />
                  <Input label="Leave Type (Annual/Sick/Casual/Unpaid) *" value={formData.leaveType || "ANNUAL"} onChange={(v) => updateField("leaveType", v)} required />
                  <Input label="Start Date *" type="date" value={formData.startDate || ""} onChange={(v) => updateField("startDate", v)} required />
                  <Input label="End Date *" type="date" value={formData.endDate || ""} onChange={(v) => updateField("endDate", v)} required />
                </div>
                <SectionHeader title="Section C & D — Reason & Relief Officer Handover" />
                <TextArea label="Reason for Leave *" value={formData.reason || ""} onChange={(v) => updateField("reason", v)} required />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Relief Officer Name *" value={formData.reliefOfficerName || ""} onChange={(v) => updateField("reliefOfficerName", v)} required />
                  <Input label="Contact Phone / Address While Away *" value={formData.contactWhileAway || ""} onChange={(v) => updateField("contactWhileAway", v)} required />
                </div>
                <TextArea label="Handover Notes *" value={formData.handoverNotes || ""} onChange={(v) => updateField("handoverNotes", v)} required />
              </>
            )}

            <div className="pt-4 border-t border-zinc-200 flex justify-end print:hidden">
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-60 inline-flex items-center gap-2 shadow-sm"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Submit Completed Form
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function SectionHeader({ title }: { title: string }) {
  return (
    <div className="border-b border-zinc-200 pb-2">
      <h2 className="text-xs font-extrabold uppercase tracking-wider text-red-600">{title}</h2>
    </div>
  );
}

function Input({
  label,
  value,
  onChange,
  type = "text",
  required = false,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-bold text-zinc-700">{label}</span>
      <input
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
      />
    </label>
  );
}

function TextArea({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-bold text-zinc-700">{label}</span>
      <textarea
        rows={3}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
      />
    </label>
  );
}

function SelectRating({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-bold text-zinc-700">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm text-zinc-900 bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
      >
        <option value="5">5 — Excellent</option>
        <option value="4">4 — Very Good</option>
        <option value="3">3 — Satisfactory</option>
        <option value="2">2 — Needs Improvement</option>
        <option value="1">1 — Poor</option>
      </select>
    </label>
  );
}
