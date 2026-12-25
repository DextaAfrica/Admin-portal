"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  ShieldCheck,
  Upload,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Loader2,
  Lock,
} from "lucide-react";

interface DocSpec {
  category: string;
  label: string;
  required: boolean;
  purpose: string;
}

interface UploadedDoc {
  id: string;
  title: string;
  category: string;
  fileUrl: string;
  verificationStatus: "PENDING_HR_REVIEW" | "VERIFIED" | "REJECTED_REUPLOAD" | string;
  scanNotes?: string | null;
  sha256Hash?: string | null;
}

export default function EmployeeOnboardingVaultPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(true);
  const [maskedEmail, setMaskedEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [employee, setEmployee] = useState<any>(null);
  const [policy, setPolicy] = useState<any>(null);
  const [checklist, setChecklist] = useState<DocSpec[]>([]);
  const [documents, setDocuments] = useState<UploadedDoc[]>([]);

  const [consentChecked, setConsentChecked] = useState(false);
  const [acceptingPolicy, setAcceptingPolicy] = useState(false);
  const [uploadingCat, setUploadingCat] = useState<string | null>(null);

  const loadPortal = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/hr/onboarding/${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid onboarding link");
      setLocked(Boolean(data.locked));
      setMaskedEmail(data.employee?.maskedEmail || "");
      setEmployee(data.employee);
      setPolicy(data.policy);
      setChecklist(data.checklist || []);
      setDocuments(data.documents || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Unable to load onboarding portal");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPortal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleRequestOtp = async () => {
    if (!token) return;
    setRequestingOtp(true);
    setError(null);
    try {
      const res = await fetch(`/api/hr/onboarding/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_otp" }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to send access code");
      setOtpSent(true);
      if (d.maskedEmail) setMaskedEmail(d.maskedEmail);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not send code");
    } finally {
      setRequestingOtp(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !otpCode.trim()) return;
    setVerifyingOtp(true);
    setError(null);
    try {
      const res = await fetch(`/api/hr/onboarding/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_otp", code: otpCode.trim() }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Invalid access code");
      await loadPortal();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleAcceptPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !consentChecked) return;
    setAcceptingPolicy(true);
    setError(null);
    try {
      const res = await fetch(`/api/hr/onboarding/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "accept_privacy_policy" }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not record consent");
      await loadPortal();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to accept policy");
    } finally {
      setAcceptingPolicy(false);
    }
  };

  const handleUpload = async (spec: DocSpec, file: File) => {
    if (!token) return;
    setUploadingCat(spec.category);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("category", spec.category);
      fd.append("title", spec.label);

      const res = await fetch(`/api/hr/onboarding/${encodeURIComponent(token)}`, {
        method: "POST",
        body: fd,
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Upload failed");
      await loadPortal();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingCat(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
        <Loader2 className="w-8 h-8 animate-spin text-red-600" />
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-zinc-200 p-8 text-center space-y-3">
          <Lock className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="text-lg font-extrabold text-zinc-900">Onboarding Vault Unavailable</h1>
          <p className="text-sm text-zinc-500">{error || "This onboarding link is invalid or expired."}</p>
        </div>
      </div>
    );
  }

  if (locked) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-zinc-200 p-7 sm:p-8 shadow-sm space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center">
            <Lock className="w-6 h-6 text-red-600" />
          </div>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-red-600">
              AES-256 ENCRYPTED ONBOARDING VAULT
            </p>
            <h1 className="text-xl font-extrabold text-zinc-900 mt-1">
              Verify Your Identity, {employee.fullName}
            </h1>
            <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
              To protect your personal documents under NDPA 2023, request a 6-digit one-time passcode sent to your registered email ({maskedEmail || "on file"}).
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
              {error}
            </div>
          )}

          {!otpSent ? (
            <button
              type="button"
              disabled={requestingOtp}
              onClick={handleRequestOtp}
              className="w-full py-3 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
            >
              {requestingOtp ? "Sending One-Time Code..." : "Send 6-Digit One-Time Code"}
            </button>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <p className="text-xs text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                A 6-digit encrypted access code has been sent to <strong>{maskedEmail}</strong>.
              </p>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                placeholder="Enter 6-digit code"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                className="w-full text-center font-mono text-xl font-extrabold tracking-[0.35em] rounded-xl border border-zinc-200 px-4 py-3"
              />
              <button
                type="submit"
                disabled={verifyingOtp}
                className="w-full py-3 rounded-xl bg-zinc-900 text-white text-xs font-bold hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
              >
                {verifyingOtp ? "Decrypting Vault..." : "Unlock Encrypted Vault"}
              </button>
              <button
                type="button"
                onClick={handleRequestOtp}
                className="w-full text-xs font-semibold text-zinc-500 hover:text-zinc-900 cursor-pointer"
              >
                Resend Code
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const policyAccepted = Boolean(employee.privacyPolicyAcceptedAt);

  return (
    <div className="min-h-screen bg-zinc-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-zinc-900 text-white rounded-3xl p-6 sm:p-8 border-b-4 border-red-600 shadow-sm">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-red-400">
            DEXTA AFRICA LIMITED • SECURE ONBOARDING VAULT
          </p>
          <h1 className="text-2xl font-extrabold mt-1">Welcome, {employee.fullName}</h1>
          <p className="text-xs text-zinc-300 mt-1">
            {employee.jobTitle} • {employee.department} • Staff ID: {employee.employeeNumber}
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
            {error}
          </div>
        )}

        {/* Step 1: NDPA Data Privacy & 3-Month Retention Policy */}
        <div className="bg-white rounded-3xl border border-zinc-200 p-6 sm:p-8 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-red-600" />
              <h2 className="text-base font-extrabold text-zinc-900">
                {policy?.title || "Employee Data Privacy & Retention Policy (NDPA 2023)"}
              </h2>
            </div>
            {policyAccepted && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> Policy Accepted ({policy?.version})
              </span>
            )}
          </div>

          <div className="space-y-3 text-xs text-zinc-600 leading-relaxed">
            {(policy?.sections || []).map((sec: any, idx: number) => (
              <div key={idx} className="p-3.5 rounded-2xl bg-zinc-50 border border-zinc-200/80">
                <p className="font-extrabold text-zinc-900 mb-1">{sec.heading}</p>
                <p>{sec.body}</p>
              </div>
            ))}
          </div>

          {!policyAccepted && (
            <form onSubmit={handleAcceptPolicy} className="pt-2 space-y-3">
              <label className="flex items-start gap-2.5 text-xs text-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-red-600"
                />
                <span>
                  I confirm that I have read and consent to Dexta Africa Limited&apos;s{" "}
                  <strong>Employee Data Privacy &amp; 3-Month Post-Termination Retention Policy (NDPA 2023)</strong>,
                  and authorize HR to verify my uploaded onboarding documents.
                </span>
              </label>
              <button
                type="submit"
                disabled={!consentChecked || acceptingPolicy}
                className="px-5 py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {acceptingPolicy ? "Recording Consent..." : "Accept Policy & Unlock Document Uploads"}
              </button>
            </form>
          )}
        </div>

        {/* Step 2: Required Documents Checklist */}
        {policyAccepted && (
          <div className="bg-white rounded-3xl border border-zinc-200 p-6 sm:p-8 space-y-4 shadow-xs">
            <div>
              <h2 className="text-base font-extrabold text-zinc-900">
                Required Onboarding Documents
              </h2>
              <p className="text-xs text-zinc-500">
                Accepted formats: PDF, PNG, JPG, WebP (max 10MB per file). Every file is checksummed (SHA-256) and scanned by HR.
              </p>
            </div>

            <div className="space-y-3">
              {checklist.map((spec) => {
                const uploaded = documents.find((d) => d.category === spec.category);
                const status = uploaded?.verificationStatus;
                return (
                  <div
                    key={spec.category}
                    className="rounded-2xl border border-zinc-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <FileText className="w-4 h-4 text-red-600 shrink-0" />
                        <p className="text-sm font-bold text-zinc-900">{spec.label}</p>
                        {status === "VERIFIED" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold">
                            <CheckCircle2 className="w-3 h-3" /> Verified by HR
                          </span>
                        )}
                        {status === "PENDING_HR_REVIEW" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-extrabold">
                            <Clock className="w-3 h-3" /> Pending HR Scan
                          </span>
                        )}
                        {status === "REJECTED_REUPLOAD" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-extrabold">
                            <AlertTriangle className="w-3 h-3" /> Re-upload Required
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500">Purpose: {spec.purpose}</p>
                      {uploaded?.scanNotes && (
                        <p className="text-xs font-semibold text-red-600">
                          HR Note: {uploaded.scanNotes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {uploaded?.fileUrl && (
                        <a
                          href={uploaded.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-2 rounded-xl border border-zinc-200 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
                        >
                          View
                        </a>
                      )}
                      {status !== "VERIFIED" && (
                        <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold hover:bg-zinc-800 cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>
                            {uploadingCat === spec.category
                              ? "Uploading..."
                              : uploaded
                                ? "Replace File"
                                : "Upload File"}
                          </span>
                          <input
                            type="file"
                            accept=".pdf,image/png,image/jpeg,image/webp"
                            className="hidden"
                            disabled={uploadingCat === spec.category}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUpload(spec, f);
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
