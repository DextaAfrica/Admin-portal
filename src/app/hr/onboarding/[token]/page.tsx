"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { DextaLogo } from "@/components/ui/DextaLogo";
import { BIRTHDAY_MONTHS } from "@/lib/hr/birthday";
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  FileText,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Upload,
  UserCheck,
} from "lucide-react";

type ChecklistSpec = {
  category: string;
  label: string;
  required: boolean;
  purpose: string;
};

type OnboardingDoc = {
  id: string;
  title: string;
  category: string;
  fileUrl: string;
  verificationStatus: string;
  scanNotes?: string | null;
  sha256Hash?: string | null;
  updatedAt: string;
};

type PolicySection = {
  heading: string;
  body: string;
};

type OnboardingPayload = {
  locked: boolean;
  daysRemaining: number;
  onboardingExpiresAt?: string;
  completionPct?: number;
  employee: {
    id?: string;
    employeeNumber?: string;
    fullName: string;
    workEmail?: string;
    personalEmail?: string;
    phone?: string;
    dateOfBirth?: string;
    maritalStatus?: string;
    weddingAnniversary?: string;
    location?: string;
    nextOfKinName?: string;
    nextOfKinPhone?: string;
    emergencyContact?: string;
    bankName?: string;
    bankAccountNumber?: string;
    pfaName?: string;
    pensionPin?: string;
    taxId?: string;
    annualRentPaid?: number;
    department: string;
    jobTitle: string;
    maskedEmail?: string;
    privacyPolicyAcceptedAt?: string | null;
    privacyPolicyVersion?: string | null;
  };
  policy?: {
    title: string;
    version: string;
    sections: PolicySection[];
  };
  checklist?: ChecklistSpec[];
  documents?: OnboardingDoc[];
  submission?: {
    referenceId: string;
    submittedAt: string;
    passedCount: number;
    totalFiles: number;
    allPassed: boolean;
    status: string;
  } | null;
  error?: string;
};

function getSubTypeOptions(category: string, fallbackLabel: string): string[] {
  const norm = category.toUpperCase();
  if (norm.includes("ACADEMIC") || norm.includes("CERT")) {
    return [
      "B.Sc / HND Degree Certificate",
      "NYSC Discharge / Exemption Certificate",
      "Professional Certification",
      "O'Level / WAEC / NECO",
      "Other",
    ];
  }
  if (norm.includes("ID") || norm.includes("IDENTITY") || norm.includes("KYC")) {
    return [
      "National Identity Number (NIN Slip / Card)",
      "International Passport",
      "Driver's License",
      "Voter's Card",
      "Other",
    ];
  }
  if (norm.includes("GUARANTOR")) {
    return [
      "Signed Guarantor Attestation Form",
      "Guarantor Valid Government ID",
      "Guarantor Proof of Address",
      "Other",
    ];
  }
  if (norm.includes("CONTRACT") || norm.includes("OFFER")) {
    return [
      "Countersigned Offer Letter",
      "Signed Employment Contract",
      "NDA / Confidentiality Agreement",
      "Other",
    ];
  }
  if (norm.includes("BANK") || norm.includes("TAX") || norm.includes("PENSION")) {
    return [
      "Bank Account Confirmation / Statement Header",
      "PFA / RSA Welcome Letter",
      "Tax ID (TIN) Certificate",
      "Other",
    ];
  }
  if (norm.includes("BIODATA")) {
    return [
      "Signed Staff Biodata & Next-of-Kin Form",
      "Passport Photograph",
      "Other",
    ];
  }
  return [fallbackLabel, "Supporting Document", "Other"];
}

function StatusBadge({ status }: { status: string }) {
  const s = (status || "").toUpperCase();
  if (s === "VERIFIED" || s === "APPROVED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Verified
      </span>
    );
  }
  if (s === "REJECTED" || s === "REUPLOAD_REQUIRED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300 border border-rose-500/30">
        <AlertTriangle className="h-3.5 w-3.5" />
        Re-upload Required
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300 border border-amber-500/30">
      <Clock className="h-3.5 w-3.5" />
      Pending HR Scan
    </span>
  );
}

export default function EmployeeOnboardingPortalPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || "";

  const [data, setData] = useState<OnboardingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);

  // OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);

  // Privacy policy state
  const [policyChecked, setPolicyChecked] = useState(false);
  const [policyBusy, setPolicyBusy] = useState(false);
  const [showPolicyModal, setShowPolicyModal] = useState(false);

  // Biodata form state
  const [personalEmail, setPersonalEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [maritalStatus, setMaritalStatus] = useState("");
  const [weddingAnniversary, setWeddingAnniversary] = useState("");
  const [location, setLocation] = useState("");
  const [nextOfKinName, setNextOfKinName] = useState("");
  const [nextOfKinPhone, setNextOfKinPhone] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [savingBiodata, setSavingBiodata] = useState(false);
  const [biodataSavedMsg, setBiodataSavedMsg] = useState<string | null>(null);

  // Bank & Statutory form state
  const [bankName, setBankName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [pfaName, setPfaName] = useState("");
  const [pensionPin, setPensionPin] = useState("");
  const [taxId, setTaxId] = useState("");
  const [annualRentPaid, setAnnualRentPaid] = useState("");
  const [savingBank, setSavingBank] = useState(false);
  const [bankSavedMsg, setBankSavedMsg] = useState<string | null>(null);

  // Upload state per category
  const [selectedSubType, setSelectedSubType] = useState<Record<string, string>>({});
  const [customTitle, setCustomTitle] = useState<Record<string, string>>({});
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [submittingPackage, setSubmittingPackage] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const fetchPortal = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setFatalError(null);
    try {
      const res = await fetch(`/api/hr/onboarding/${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as OnboardingPayload;
      if (!res.ok) {
        setFatalError(json.error || "This onboarding link is invalid or has expired.");
        setData(null);
        return;
      }
      setData(json);

      if (!json.locked && json.employee) {
        setPersonalEmail(json.employee.personalEmail || "");
        setPhone(json.employee.phone || "");
        setDateOfBirth(
          json.employee.dateOfBirth
            ? json.employee.dateOfBirth.length === 5
              ? json.employee.dateOfBirth
              : json.employee.dateOfBirth.slice(5, 10)
            : ""
        );
        setMaritalStatus(json.employee.maritalStatus || "");
        setWeddingAnniversary(
          json.employee.weddingAnniversary ? json.employee.weddingAnniversary.slice(0, 10) : ""
        );
        setLocation(json.employee.location || "");
        setNextOfKinName(json.employee.nextOfKinName || "");
        setNextOfKinPhone(json.employee.nextOfKinPhone || "");
        setEmergencyContact(json.employee.emergencyContact || "");
        setBankName(json.employee.bankName || "");
        setBankAccountNumber(json.employee.bankAccountNumber || "");
        setPfaName(json.employee.pfaName || "");
        setPensionPin(json.employee.pensionPin || "");
        setTaxId(json.employee.taxId || "");
        setAnnualRentPaid(
          typeof json.employee.annualRentPaid === "number" && json.employee.annualRentPaid > 0
            ? String(json.employee.annualRentPaid)
            : ""
        );
      }
    } catch {
      setFatalError("Unable to reach the Dexta Africa Onboarding Vault. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void fetchPortal();
  }, [fetchPortal]);

  const handleRequestOtp = async () => {
    setOtpBusy(true);
    setOtpMessage(null);
    setActionError(null);
    try {
      const res = await fetch(`/api/hr/onboarding/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_otp" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Failed to send verification code.");
        return;
      }
      setOtpSent(true);
      setOtpMessage("A 6-digit one-time access code has been sent to your registered email.");
    } catch {
      setActionError("Network error while requesting verification code.");
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim()) return;
    setOtpBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/hr/onboarding/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_otp", code: otpCode.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Invalid or expired verification code.");
        return;
      }
      setOtpCode("");
      await fetchPortal();
    } catch {
      setActionError("Network error while verifying code.");
    } finally {
      setOtpBusy(false);
    }
  };

  const handleAcceptPolicy = async () => {
    if (!policyChecked) return;
    setPolicyBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/hr/onboarding/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "accept_privacy_policy" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Could not record policy acceptance.");
        return;
      }
      await fetchPortal();
    } catch {
      setActionError("Network error while recording policy acceptance.");
    } finally {
      setPolicyBusy(false);
    }
  };

  const saveProfileSection = async (section: "biodata" | "bank") => {
    setActionError(null);
    setActionSuccess(null);
    if (section === "biodata") {
      setSavingBiodata(true);
      setBiodataSavedMsg(null);
    } else {
      setSavingBank(true);
      setBankSavedMsg(null);
    }

    try {
      const details =
        section === "biodata"
          ? {
              personalEmail: personalEmail.trim(),
              phone: phone.trim(),
              dateOfBirth: dateOfBirth.trim(),
              maritalStatus: maritalStatus.trim(),
              weddingAnniversary: weddingAnniversary.trim(),
              location: location.trim(),
              nextOfKinName: nextOfKinName.trim(),
              nextOfKinPhone: nextOfKinPhone.trim(),
              emergencyContact: emergencyContact.trim(),
            }
          : {
              bankName: bankName.trim(),
              bankAccountNumber: bankAccountNumber.trim(),
              pfaName: pfaName.trim(),
              pensionPin: pensionPin.trim(),
              taxId: taxId.trim(),
              annualRentPaid: annualRentPaid.trim() ? Number(annualRentPaid) : 0,
            };

      const res = await fetch(`/api/hr/onboarding/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_profile_details", details }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Failed to save profile details.");
        return;
      }

      if (section === "biodata") {
        setBiodataSavedMsg("Biodata & emergency contacts saved.");
      } else {
        setBankSavedMsg("Salary account & statutory details saved.");
      }
      await fetchPortal();
    } catch {
      setActionError("Network error while saving profile details.");
    } finally {
      setSavingBiodata(false);
      setSavingBank(false);
    }
  };

  const handleFileUpload = async (
    category: string,
    fallbackLabel: string,
    file: File | undefined,
    replaceDocId?: string,
    existingTitle?: string
  ) => {
    if (!file) return;
    setActionError(null);
    setActionSuccess(null);

    const options = getSubTypeOptions(category, fallbackLabel);
    const chosenSubType = selectedSubType[category] || options[0];
    const resolvedTitle = existingTitle
      ? existingTitle
      : chosenSubType === "Other"
      ? (customTitle[category] || "").trim() || `${fallbackLabel} (Other)`
      : chosenSubType;

    const busyKey = replaceDocId ? `replace:${replaceDocId}` : `add:${category}`;
    setUploadingKey(busyKey);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", category);
      formData.append("title", resolvedTitle);
      if (replaceDocId) {
        formData.append("replaceDocId", replaceDocId);
      }

      const res = await fetch(`/api/hr/onboarding/${encodeURIComponent(token)}`, {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Encrypted upload failed.");
        return;
      }
      setActionSuccess(
        replaceDocId
          ? `Replaced "${resolvedTitle}" in the encrypted vault.`
          : `Encrypted & uploaded "${resolvedTitle}" (pending HR scan).`
      );
      if (!replaceDocId && chosenSubType === "Other") {
        setCustomTitle((prev) => ({ ...prev, [category]: "" }));
      }
      await fetchPortal();
    } catch {
      setActionError("Network error during encrypted upload.");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSubmitOnboardingPackage = async () => {
    setSubmittingPackage(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/hr/onboarding/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_onboarding",
          details: {
            personalEmail: personalEmail.trim(),
            phone: phone.trim(),
            dateOfBirth: dateOfBirth.trim(),
            maritalStatus: maritalStatus.trim(),
            weddingAnniversary: weddingAnniversary.trim(),
            location: location.trim(),
            nextOfKinName: nextOfKinName.trim(),
            nextOfKinPhone: nextOfKinPhone.trim(),
            emergencyContact: emergencyContact.trim(),
            bankName: bankName.trim(),
            bankAccountNumber: bankAccountNumber.trim(),
            pfaName: pfaName.trim(),
            pensionPin: pensionPin.trim(),
            taxId: taxId.trim(),
            annualRentPaid: annualRentPaid.trim() ? Number(annualRentPaid) : 0,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const missingList = Array.isArray(json.missingItems) && json.missingItems.length > 0
          ? ` Missing: ${json.missingItems.join(" • ")}`
          : "";
        setActionError(`${json.error || "Could not submit onboarding package."}${missingList}`);
        return;
      }
      setActionSuccess(
        `Onboarding package submitted! Automated scan verified ${json.submission?.passedCount ?? 0}/${json.submission?.totalFiles ?? 0} encrypted files (Ref: ${json.submission?.referenceId || "ONB"}).`
      );
      await fetchPortal();
    } catch {
      setActionError("Network error while submitting onboarding package.");
    } finally {
      setSubmittingPackage(false);
    }
  };

  const completionPct = useMemo(() => {
    if (typeof data?.completionPct === "number") return Math.max(0, Math.min(100, data.completionPct));
    return 0;
  }, [data?.completionPct]);

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          <p className="text-sm text-slate-300">Connecting to Dexta Africa Encrypted Onboarding Vault...</p>
        </div>
      </div>
    );
  }

  if (fatalError || !data) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-rose-500/30 bg-slate-900/90 p-7 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-white">Onboarding Link Unavailable</h1>
          <p className="mt-2 text-sm text-slate-300">
            {fatalError || "This onboarding link has expired or is invalid. Please contact Dexta Africa HR for a fresh 5-day onboarding link."}
          </p>
        </div>
      </div>
    );
  }

  const { locked, daysRemaining, onboardingExpiresAt, employee, policy, checklist = [], documents = [] } = data;
  const policyAccepted = Boolean(employee.privacyPolicyAcceptedAt);

  if (locked) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900/95 p-7 shadow-2xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <DextaLogo forceLightText className="h-8 w-auto" />
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium border ${
                daysRemaining <= 1
                  ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                  : "bg-sky-500/15 text-sky-300 border-sky-500/30"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {daysRemaining}d left
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                DEXTA AFRICA LIMITED • SECURE ONBOARDING VAULT
              </p>
              <h1 className="text-lg font-bold text-white">Identity Verification</h1>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-1">
            <p className="text-sm font-medium text-white">{employee.fullName}</p>
            <p className="text-xs text-slate-400">
              {employee.jobTitle} • {employee.department}
            </p>
            {employee.maskedEmail && (
              <p className="text-xs text-slate-400 pt-1">
                Registered Inbox: <span className="text-slate-200 font-mono">{employee.maskedEmail}</span>
              </p>
            )}
          </div>

          {actionError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {actionError}
            </div>
          )}

          {otpMessage && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              {otpMessage}
            </div>
          )}

          <div className="space-y-4">
            <button
              type="button"
              onClick={handleRequestOtp}
              disabled={otpBusy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2.5 text-sm font-medium text-white border border-slate-700 transition disabled:opacity-60"
            >
              {otpBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4 text-emerald-400" />}
              {otpSent ? "Resend 6-Digit Access Code" : "Send 6-Digit Access Code"}
            </button>

            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <label className="block text-xs font-medium text-slate-300">
                Enter 6-Digit Verification Code
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000"
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-white focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={otpBusy || otpCode.length < 6}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white transition disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4" />
                  Unlock
                </button>
              </div>
            </form>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-400 text-center">
            All files and personal records are protected with AES-256-GCM encryption and NDPA 2023 safeguards.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16">
      {/* Top Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="shrink-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2">
              <DextaLogo className="h-7 sm:h-8 w-auto" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#ED2618]">
                DEXTA AFRICA LIMITED • SECURE ONBOARDING VAULT
              </p>
              <h1 className="text-lg font-bold tracking-tight">Welcome, {employee.fullName}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {employee.jobTitle} • {employee.department}
                {employee.employeeNumber ? ` • Staff ID: ${employee.employeeNumber}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                  daysRemaining <= 1
                    ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30"
                    : daysRemaining <= 2
                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
                    : "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {daysRemaining} {daysRemaining === 1 ? "day" : "days"} remaining
                {onboardingExpiresAt ? ` (expires ${new Date(onboardingExpiresAt).toLocaleDateString()})` : ""}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                {completionPct}% Complete
              </span>
            </div>
            <div className="w-full sm:w-64 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 pt-6 space-y-6">
        {actionError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {actionSuccess && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {/* Step 1: NDPA Privacy & Retention Policy */}
        {!policyAccepted && policy ? (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Step 1 • Mandatory Compliance
                </span>
                <h2 className="mt-2 text-xl font-bold">{policy.title}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Policy Version {policy.version}</p>
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 max-h-[380px] overflow-y-auto">
              {policy.sections.map((sec, idx) => (
                <div key={idx} className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{sec.heading}</h3>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{sec.body}</p>
                </div>
              ))}
            </div>

            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={policyChecked}
                onChange={(e) => setPolicyChecked(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-sm text-slate-700 dark:text-slate-200">
                I have read and agree to Dexta Africa Limited&apos;s NDPA 2023 Data Privacy &amp; Post-Employment 3-Month Retention Policy, and consent to encrypted storage of my onboarding records.
              </span>
            </label>

            <button
              type="button"
              disabled={!policyChecked || policyBusy}
              onClick={handleAcceptPolicy}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white transition disabled:opacity-50"
            >
              {policyBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
              Accept Policy &amp; Continue Onboarding
            </button>
          </section>
        ) : (
          <>
            {/* Compact Policy Verified Banner */}
            {policy && (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                  <BadgeCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    <strong>{policy.title}</strong> ({employee.privacyPolicyVersion || policy.version}) accepted
                    {employee.privacyPolicyAcceptedAt
                      ? ` on ${new Date(employee.privacyPolicyAcceptedAt).toLocaleDateString()}`
                      : ""}.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPolicyModal((v) => !v)}
                  className="text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:underline"
                >
                  {showPolicyModal ? "Hide Policy" : "Review Policy"}
                </button>
              </div>
            )}

            {showPolicyModal && policy && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                {policy.sections.map((sec, idx) => (
                  <div key={idx}>
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">{sec.heading}</h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{sec.body}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Step 2: Interactive Biodata & Emergency Contact Form */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
                    <UserCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold">1. Staff Biodata &amp; Next-of-Kin Details</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Enter or update your personal contact, date of birth, residential address, and emergency contact.
                    </p>
                  </div>
                </div>
                {biodataSavedMsg && (
                  <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {biodataSavedMsg}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Personal Email
                  </label>
                  <input
                    type="email"
                    value={personalEmail}
                    onChange={(e) => setPersonalEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+234 800 000 0000"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Birthday (Month &amp; Day only)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={dateOfBirth ? dateOfBirth.split("-")[0] || "" : ""}
                      onChange={(e) => {
                        const m = e.target.value;
                        const d = dateOfBirth.split("-")[1] || "01";
                        setDateOfBirth(m ? `${m}-${d}` : "");
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                    >
                      <option value="">Month</option>
                      {BIRTHDAY_MONTHS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={dateOfBirth ? dateOfBirth.split("-")[1] || "" : ""}
                      onChange={(e) => {
                        const d = e.target.value;
                        const m = dateOfBirth.split("-")[0] || "01";
                        setDateOfBirth(d ? `${m}-${d}` : "");
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                    >
                      <option value="">Day</option>
                      {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")).map((d) => (
                        <option key={d} value={d}>
                          {Number(d)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Marital Status
                  </label>
                  <select
                    value={maritalStatus}
                    onChange={(e) => setMaritalStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">Select status...</option>
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Wedding Anniversary (Optional)
                  </label>
                  <input
                    type="date"
                    value={weddingAnniversary}
                    onChange={(e) => setWeddingAnniversary(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Current Residential Address
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Street address, estate, city, state"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Next of Kin Full Name
                  </label>
                  <input
                    type="text"
                    value={nextOfKinName}
                    onChange={(e) => setNextOfKinName(e.target.value)}
                    placeholder="Full name & relationship"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Next of Kin Phone
                  </label>
                  <input
                    type="tel"
                    value={nextOfKinPhone}
                    onChange={(e) => setNextOfKinPhone(e.target.value)}
                    placeholder="+234 ..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Emergency Contact
                  </label>
                  <input
                    type="text"
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                    placeholder="Name & phone number"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingBiodata}
                  onClick={() => void saveProfileSection("biodata")}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-60"
                >
                  {savingBiodata ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  Save Biodata &amp; Contacts
                </button>
              </div>
            </section>

            {/* Step 3: Interactive Salary Bank Account, PFA & Tax Details */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <Landmark className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold">2. Salary Bank Account, Pension &amp; Tax (TIN) Details</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Used for monthly payroll disbursement, PRA 2014 pension remittance, and NTA 2025 PAYE rent relief.
                    </p>
                  </div>
                </div>
                {bankSavedMsg && (
                  <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {bankSavedMsg}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. GTBank, Access Bank, Zenith"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    NUBAN Account Number
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value.replace(/\D/g, ""))}
                    placeholder="10-digit account number"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Pension Fund Administrator (PFA)
                  </label>
                  <input
                    type="text"
                    value={pfaName}
                    onChange={(e) => setPfaName(e.target.value)}
                    placeholder="e.g. Stanbic IBTC, ARM Pension"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    RSA / Pension PIN
                  </label>
                  <input
                    type="text"
                    value={pensionPin}
                    onChange={(e) => setPensionPin(e.target.value)}
                    placeholder="PEN100..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Tax Identification Number (TIN)
                  </label>
                  <input
                    type="text"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    placeholder="FIRS / State TIN"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Annual Rent Paid (NGN, Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={annualRentPaid}
                    onChange={(e) => setAnnualRentPaid(e.target.value)}
                    placeholder="For NTA 2025 rent relief"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingBank}
                  onClick={() => void saveProfileSection("bank")}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-60"
                >
                  {savingBank ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  Save Salary &amp; Statutory Details
                </button>
              </div>
            </section>

            {/* Step 4: Multi-Document Encrypted Credential Vault */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <FileCheck2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold">3. Encrypted Onboarding Document Vault</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Accepted formats: PDF, PNG, JPG, WebP (max 10MB). Upload multiple documents per category using the document type selector.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <Building2 className="h-3.5 w-3.5 text-emerald-500" />
                  AES-256-GCM + SHA-256
                </span>
              </div>

              <div className="space-y-4">
                {checklist.map((spec) => {
                  const categoryDocs = documents.filter((d) => d.category === spec.category);
                  const subTypes = getSubTypeOptions(spec.category, spec.label);
                  const currentSubType = selectedSubType[spec.category] || subTypes[0];
                  const isAdding = uploadingKey === `add:${spec.category}`;

                  return (
                    <div
                      key={spec.category}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                              {spec.label}
                            </h3>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                spec.required
                                  ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                                  : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              {spec.required ? "Required" : "Optional"}
                            </span>
                            {categoryDocs.length > 0 && (
                              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                {categoryDocs.length} uploaded
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Purpose: {spec.purpose}
                          </p>
                        </div>
                      </div>

                      {/* List ALL uploaded documents for this category */}
                      {categoryDocs.length > 0 && (
                        <div className="space-y-2">
                          {categoryDocs.map((doc) => {
                            const isReplacing = uploadingKey === `replace:${doc.id}`;
                            return (
                              <div
                                key={doc.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <FileText className="h-4 w-4 text-emerald-500 shrink-0" />
                                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                      {doc.title}
                                    </span>
                                    <StatusBadge status={doc.verificationStatus} />
                                  </div>
                                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                                    <span>Updated {new Date(doc.updatedAt).toLocaleDateString()}</span>
                                    {doc.sha256Hash && (
                                      <span className="font-mono">SHA-256: {doc.sha256Hash.slice(0, 12)}…</span>
                                    )}
                                  </div>
                                  {doc.scanNotes && (
                                    <p className="text-[11px] text-amber-700 dark:text-amber-300 pt-0.5">
                                      HR Note: {doc.scanNotes}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center gap-2">
                                  <a
                                    href={doc.fileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    View
                                  </a>

                                  <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition">
                                    {isReplacing ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <RefreshCw className="h-3.5 w-3.5" />
                                    )}
                                    Replace File
                                    <input
                                      type="file"
                                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                                      className="hidden"
                                      disabled={Boolean(uploadingKey)}
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        e.target.value = "";
                                        void handleFileUpload(
                                          spec.category,
                                          spec.label,
                                          file,
                                          doc.id,
                                          doc.title
                                        );
                                      }}
                                    />
                                  </label>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Add New Document with Sub-Type Dropdown */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                        <select
                          value={currentSubType}
                          onChange={(e) =>
                            setSelectedSubType((prev) => ({
                              ...prev,
                              [spec.category]: e.target.value,
                            }))
                          }
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none sm:min-w-[250px]"
                        >
                          {subTypes.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>

                        {currentSubType === "Other" && (
                          <input
                            type="text"
                            value={customTitle[spec.category] || ""}
                            onChange={(e) =>
                              setCustomTitle((prev) => ({
                                ...prev,
                                [spec.category]: e.target.value,
                              }))
                            }
                            placeholder="Specify document title..."
                            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                          />
                        )}

                        <label className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer transition shrink-0">
                          {isAdding ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : categoryDocs.length > 0 ? (
                            <Plus className="h-3.5 w-3.5" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          {categoryDocs.length > 0 ? "Add Another Document" : "Upload Document"}
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,.webp"
                            className="hidden"
                            disabled={Boolean(uploadingKey)}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              void handleFileUpload(spec.category, spec.label, file);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Step 4: Final Review, Automated Vault Scan & Submission */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h2 className="text-base font-bold">4. Final Review, Automated Vault Scan &amp; Submission</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Submitting runs an automated AES-256-GCM &amp; SHA-256 integrity scan across all uploaded files and dispatches your complete package to HR.
                  </p>
                </div>
                {data.submission && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Submitted • {data.submission.referenceId}
                  </span>
                )}
              </div>

              {data.submission && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-900 dark:text-emerald-100 space-y-1">
                  <p className="font-semibold">
                    Onboarding Package Submitted on {new Date(data.submission.submittedAt).toLocaleString()}
                  </p>
                  <p>
                    Automated Integrity Scan: <strong>{data.submission.passedCount}/{data.submission.totalFiles}</strong> encrypted documents verified • Reference: <span className="font-mono">{data.submission.referenceId}</span>
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between">
                  <span className="font-medium">NDPA Privacy Policy</span>
                  <span className={policyAccepted ? "text-emerald-600 font-semibold" : "text-amber-600 font-semibold"}>
                    {policyAccepted ? "Accepted" : "Pending"}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between">
                  <span className="font-medium">Biodata &amp; Next of Kin</span>
                  <span className={phone && location && nextOfKinName && nextOfKinPhone ? "text-emerald-600 font-semibold" : "text-amber-600 font-semibold"}>
                    {phone && location && nextOfKinName && nextOfKinPhone ? "Ready" : "Incomplete"}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between">
                  <span className="font-medium">Bank Account (NUBAN)</span>
                  <span className={bankName && /^\d{10}$/.test(bankAccountNumber) ? "text-emerald-600 font-semibold" : "text-amber-600 font-semibold"}>
                    {bankName && /^\d{10}$/.test(bankAccountNumber) ? "Ready" : "Incomplete"}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between">
                  <span className="font-medium">Required Documents</span>
                  <span className={checklist.filter((c) => c.required).every((c) => documents.some((d) => d.category === c.category)) ? "text-emerald-600 font-semibold" : "text-amber-600 font-semibold"}>
                    {checklist.filter((c) => c.required && documents.some((d) => d.category === c.category)).length}/{checklist.filter((c) => c.required).length} Ready
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Clicking submit automatically saves any unsaved form edits and verifies all uploaded vault files.
                </p>
                <button
                  type="button"
                  disabled={submittingPackage}
                  onClick={() => void handleSubmitOnboardingPackage()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#ED2618] hover:bg-red-700 px-6 py-3 text-sm font-bold text-white shadow-sm transition disabled:opacity-60 cursor-pointer"
                >
                  {submittingPackage ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <BadgeCheck className="h-4 w-4" />
                  )}
                  {data.submission ? "Re-Scan & Resubmit Onboarding Package" : "Submit Onboarding & Run Automated Scan"}
                </button>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
