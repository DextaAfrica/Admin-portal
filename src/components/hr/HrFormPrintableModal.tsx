"use client";

import React from "react";
import { Modal } from "@/components/ui/Modal";
import { Printer } from "lucide-react";

export interface HrFormSubmissionRecord {
  id: string;
  formType: string;
  token: string;
  employeeName: string;
  employeeEmail: string;
  status: string;
  payloadJson: string;
  createdAt: string;
}

interface HrFormPrintableModalProps {
  open: boolean;
  onClose: () => void;
  submission: HrFormSubmissionRecord | null;
}

const FORM_TITLES: Record<string, string> = {
  LEAVE_FORM: "EMPLOYEE LEAVE APPLICATION & APPROVAL FORM",
  GUARANTOR_FORM: "EMPLOYEE GUARANTOR'S ATTESTATION FORM",
  POST_TRAINING_FORM: "POST-TRAINING ASSESSMENT FORM (HR/TRN/002)",
};

export function HrFormPrintableModal({
  open,
  onClose,
  submission,
}: HrFormPrintableModalProps) {
  if (!submission) return null;

  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(submission.payloadJson || "{}");
  } catch {
    payload = {};
  }

  const entries = Object.entries(payload).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "");

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={FORM_TITLES[submission.formType] || submission.formType}
      description={`Reference: ${submission.token} • Status: ${submission.status}`}
      maxWidth="3xl"
      footer={
        <div className="flex items-center justify-end gap-3 w-full">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-bold text-zinc-700 dark:text-zinc-300"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 inline-flex items-center gap-2"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
        </div>
      }
    >
      <div className="bg-white text-zinc-900 rounded-2xl border border-zinc-200 p-6 space-y-5 print:border-0 print:p-0">
        <div className="flex items-center justify-between border-b-2 border-red-600 pb-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-red-600">
              DEXTA AFRICA LIMITED — HUMAN RESOURCES
            </p>
            <h3 className="text-lg font-extrabold text-zinc-900 mt-0.5">
              {FORM_TITLES[submission.formType] || submission.formType}
            </h3>
          </div>
          <div className="text-right text-xs">
            <p className="font-mono font-bold text-zinc-800">{submission.token}</p>
            <p className="text-zinc-500">{new Date(submission.createdAt).toLocaleDateString()}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-zinc-50 p-4 rounded-xl border border-zinc-200 text-xs">
          <div>
            <span className="text-zinc-500 block">Staff / Candidate Name</span>
            <span className="font-bold text-zinc-900">{submission.employeeName || "—"}</span>
          </div>
          <div>
            <span className="text-zinc-500 block">Email Address</span>
            <span className="font-semibold text-zinc-800">{submission.employeeEmail || "—"}</span>
          </div>
        </div>

        {entries.length === 0 ? (
          <p className="text-xs text-zinc-500 italic py-4">
            This form has been generated and is awaiting recipient completion.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {entries.map(([key, val]) => (
              <div key={key} className="p-3 rounded-xl border border-zinc-200 bg-white">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block mb-1">
                  {key.replace(/([A-Z])/g, " $1").replace(/_/g, " ").trim()}
                </span>
                <span className="text-zinc-900 font-medium whitespace-pre-wrap break-words">
                  {String(val)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
