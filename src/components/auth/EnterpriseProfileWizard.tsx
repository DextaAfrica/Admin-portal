"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  User,
  UserPlus,
  Mail,
  Lock,
  Phone,
  Briefcase,
  Building2,
  ShieldCheck,
  KeyRound,
  Check,
  ArrowRight,
  ArrowLeft,
  Camera,
  Sparkles,
  Zap,
  HardHat,
  Cpu,
  Landmark,
  Users,
  Eye,
  EyeOff,
  Copy,
  Download,
  AlertCircle,
  RefreshCw,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { navigateToSubdomainWithSso } from "@/lib/routing";
import { DextaLogo } from "@/components/ui/DextaLogo";
import { evaluatePasswordStrength } from "@/lib/auth/validation";
import {
  SUPPORTED_COUNTRIES,
  CountryDialCode,
  validateCorporateEmail,
  validatePhoneNumber,
} from "@/lib/validation/contact";
import { Modal } from "@/components/ui/Modal";
import { OTPInput } from "@/components/ui/OTPInput";

interface EnterpriseProfileWizardProps {
  initialDepartment?: "OPERATIONS" | "IT" | "EXECUTIVE" | "HR";
  portalType?: "operations" | "systems" | "main";
}

const AVATAR_PRESETS = [
  { id: "crimson", bg: "from-[#ED2618] to-[#991207]", label: "Dexta Crimson" },
  { id: "obsidian", bg: "from-[#1e2330] to-[#0c0d12]", label: "Obsidian Slate" },
  { id: "sapphire", bg: "from-[#2563eb] to-[#1e40af]", label: "Electric Sapphire" },
  { id: "emerald", bg: "from-[#059669] to-[#065f46]", label: "Emerald Green" },
  { id: "imperial", bg: "from-[#7c3aed] to-[#5b21b6]", label: "Imperial Violet" },
  { id: "amber", bg: "from-[#d97706] to-[#b45309]", label: "Amber Gold" },
];

const OPERATIONS_ROLE_OPTIONS = [
  {
    category: "Operations Leadership & Management",
    roles: [
      "Operations Manager",
      "General Manager",
      "Chief Executive Officer (CEO)",
      "Director of Operations",
      "Site Operations Lead",
    ],
  },
  {
    category: "Site Engineering & Ground Execution",
    roles: [
      "Lead Supervising Engineer",
      "Project Civil Engineer",
      "Site Operations Officer",
      "Logistics & Fleet Coordinator",
      "Materials & Procurement Lead",
      "Health, Safety & Environment (HSE) Officer",
    ],
  },
  {
    category: "Corporate, Commercial & Administration",
    roles: [
      "Administrative Officer",
      "Sales & Commercial Lead",
      "Human Resources (HR) Lead",
      "Finance & Site Budget Controller",
      "Field Operations Analyst",
    ],
  },
  {
    category: "Custom Title",
    roles: ["Other / Custom Title..."],
  },
];

const SYSTEMS_ROLE_OPTIONS = [
  {
    category: "Systems Security & Cloud Infrastructure",
    roles: [
      "Systems Security Architect",
      "Systems Administrator",
      "Cloud Infrastructure Engineer",
      "Network & Zero-Trust Engineer",
      "Database & Microservices Architect",
    ],
  },
  {
    category: "Leadership & IT Governance",
    roles: [
      "Chief Technology Officer (CTO)",
      "General Manager",
      "Chief Executive Officer (CEO)",
      "IT Compliance & Security Auditor",
      "DevOps / SRE Lead",
      "IT Administrative Coordinator",
    ],
  },
  {
    category: "Custom Title",
    roles: ["Other / Custom Title..."],
  },
];

const MAIN_ROLE_OPTIONS = [
  {
    category: "Executive Directorate",
    roles: [
      "Chief Executive Officer (CEO)",
      "Managing Director (MD)",
      "General Manager",
      "Executive Director",
    ],
  },
  {
    category: "Operations & Infrastructure",
    roles: [
      "Operations Manager",
      "Site Operations Lead",
      "Project Engineer",
      "Logistics & Fleet Coordinator",
    ],
  },
  {
    category: "Commercial, Admin & HR",
    roles: [
      "Administrative Officer",
      "Sales & Commercial Lead",
      "Human Resources (HR) Lead",
      "Finance & Budget Controller",
    ],
  },
  {
    category: "Technology & Systems",
    roles: [
      "Systems Administrator",
      "Security Architect",
      "Full-Stack Software Engineer",
    ],
  },
  {
    category: "Custom Title",
    roles: ["Other / Custom Title..."],
  },
];

export function EnterpriseProfileWizard({
  initialDepartment = "OPERATIONS",
  portalType = "main",
}: EnterpriseProfileWizardProps) {
  const router = useRouter();
  const { success: toastSuccess, error: toastError } = useToast();

  const [currentStep, setCurrentStep] = React.useState<1 | 2 | 3 | 4>(1);

  const roleOptions = React.useMemo(() => {
    if (portalType === "operations") return OPERATIONS_ROLE_OPTIONS;
    if (portalType === "systems") return SYSTEMS_ROLE_OPTIONS;
    return MAIN_ROLE_OPTIONS;
  }, [portalType]);

  const defaultRole = React.useMemo(() => {
    if (portalType === "operations") return "Operations Manager";
    if (portalType === "systems") return "Systems Security Architect";
    return "Operations Manager";
  }, [portalType]);

  // Profile Identity State
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [selectedCountry, setSelectedCountry] = React.useState<CountryDialCode>(SUPPORTED_COUNTRIES[0]);
  const [department, setDepartment] = React.useState<string>(
    portalType === "operations" ? "OPERATIONS" : portalType === "systems" ? "IT" : initialDepartment
  );
  const [selectedRole, setSelectedRole] = React.useState<string>(defaultRole);
  const [customJobTitle, setCustomJobTitle] = React.useState<string>("");
  const [jobTitle, setJobTitle] = React.useState<string>(defaultRole);
  const [bio, setBio] = React.useState("");
  const [avatarUrl, setAvatarUrl] = React.useState<string>("");
  const [selectedAvatarPreset, setSelectedAvatarPreset] = React.useState<string>("crimson");

  const isCustomRole = selectedRole === "OTHER" || selectedRole === "Other / Custom Title...";
  const effectiveJobTitle = isCustomRole ? customJobTitle.trim() : (jobTitle || selectedRole);

  const handleRoleChange = (newRole: string) => {
    setSelectedRole(newRole);
    if (newRole !== "OTHER" && newRole !== "Other / Custom Title...") {
      setJobTitle(newRole);
    } else {
      setJobTitle(customJobTitle.trim());
    }
  };

  // Contact Verification State (Zero-Trust OTP Gate)
  const [isEmailVerified, setIsEmailVerified] = React.useState(false);
  const [verificationToken, setVerificationToken] = React.useState<string | null>(null);
  const [isContactOtpModalOpen, setIsContactOtpModalOpen] = React.useState(false);
  const [contactOtpCode, setContactOtpCode] = React.useState("");
  const [isSendingOtp, setIsSendingOtp] = React.useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = React.useState(false);
  const [otpCooldown, setOtpCooldown] = React.useState(0);
  const [otpModalError, setOtpModalError] = React.useState("");

  // IT Governance & Operations Activation State
  const [onboardingMode, setOnboardingMode] = React.useState<"ACTIVATION" | "DIRECT_PROVISION">(
    portalType === "operations" ? "ACTIVATION" : "DIRECT_PROVISION"
  );
  const [activationKey, setActivationKey] = React.useState("");
  const [isVerifyingKey, setIsVerifyingKey] = React.useState(false);
  const [isKeyVerified, setIsKeyVerified] = React.useState(false);
  const [verifiedProfile, setVerifiedProfile] = React.useState<any | null>(null);

  // Credentials State
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);

  // Security / 2FA State
  const [enable2FA, setEnable2FA] = React.useState(false);
  const [mfaSecret, setMfaSecret] = React.useState("");
  const [mfaQrUrl, setMfaQrUrl] = React.useState("");
  const [mfaCode, setMfaCode] = React.useState("");
  const [recoveryCodes, setRecoveryCodes] = React.useState<string[]>([]);
  const [isSettingUpMfa, setIsSettingUpMfa] = React.useState(false);

  // Submission & Loading State
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState("");
  const [createdUser, setCreatedUser] = React.useState<any | null>(null);

  const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
  const initials = firstName && lastName
    ? `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase()
    : firstName
    ? firstName.charAt(0).toUpperCase()
    : "D";

  // Real-time Email & Phone Validation
  const emailValidation = React.useMemo(() => {
    return validateCorporateEmail(email);
  }, [email]);

  const phoneValidation = React.useMemo(() => {
    if (!phone.trim()) {
      return { isValid: false, formatted: "", cleanDigits: "", error: "Direct mobile phone number is required." };
    }
    return validatePhoneNumber(phone, selectedCountry.dialCode);
  }, [phone, selectedCountry.dialCode]);

  // Handle email changes (resets verification status if edited)
  const handleEmailChange = (val: string) => {
    setEmail(val);
    if (isEmailVerified) {
      setIsEmailVerified(false);
      setVerificationToken(null);
    }
  };

  // Auto-parse URL Search Params for IT Activation Key on Mount
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const emailParam = params.get("email");
    const keyParam = params.get("key");
    const actionParam = params.get("action");

    if (emailParam) {
      setEmail(emailParam);
    }
    if (keyParam) {
      setActivationKey(keyParam);
    }
    if (actionParam === "activate" || portalType === "operations") {
      setOnboardingMode("ACTIVATION");
    }
    if (emailParam && keyParam) {
      handleVerifyActivationKey(emailParam, keyParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portalType]);

  // Real-time IT Activation Key Verification
  const handleVerifyActivationKey = async (targetEmail = email, targetKey = activationKey) => {
    const cleanEmail = targetEmail.toLowerCase().trim();
    const cleanKey = targetKey.trim();

    if (!cleanEmail || !cleanKey) {
      toastError("Verification Error", "Please provide both Corporate Email and IT Activation Key");
      return;
    }

    setIsVerifyingKey(true);
    try {
      const res = await fetch("/api/it/verify-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          activationKey: cleanKey,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "IT activation key verification failed");
      }

      setIsKeyVerified(true);
      setVerifiedProfile(data.user);

      if (data.user.fullName) {
        const parts = data.user.fullName.trim().split(" ");
        setFirstName(parts[0] || "");
        setLastName(parts.slice(1).join(" ") || "");
      }
      if (data.user.phone) setPhone(data.user.phone);
      if (data.user.department) setDepartment(data.user.department);
      if (data.user.jobTitle) {
        setJobTitle(data.user.jobTitle);
        setSelectedRole(data.user.jobTitle);
      }

      toastSuccess(
        "IT Clearance Verified",
        `Welcome ${data.user.fullName}! Profile pre-provisioned as ${data.user.jobTitle || "Operations Manager"}.`
      );

      setCurrentStep(2);
    } catch (err: unknown) {
      toastError("Verification Failed", err instanceof Error ? err.message : "Invalid activation key");
    } finally {
      setIsVerifyingKey(false);
    }
  };

  // OTP Resend Cooldown Timer
  React.useEffect(() => {
    if (otpCooldown <= 0) return;
    const interval = setInterval(() => {
      setOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [otpCooldown]);

  // Dispatch 6-digit OTP via API / Mailpit
  const handleSendOtp = async (overrideEmail?: string, overridePhone?: string) => {
    const targetEmail = (overrideEmail || email).toLowerCase().trim();
    const targetPhone = overridePhone || phoneValidation.formatted;

    setOtpModalError("");
    setIsSendingOtp(true);
    try {
      const res = await fetch("/api/auth/verify-contact/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: targetEmail,
          phone: targetPhone,
          countryDialCode: selectedCountry.dialCode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to dispatch verification code.");
      }

      setOtpCooldown(60);
      toastSuccess(
        "Verification Code Sent",
        `We dispatched a 6-digit corporate verification code to ${targetEmail}.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to dispatch verification code.";
      setOtpModalError(msg);
      toastError("Verification Dispatch Error", msg);
    } finally {
      setIsSendingOtp(false);
    }
  };

  // Verify OTP code & obtain verificationToken
  const handleVerifyOtp = async (codeToVerify?: string) => {
    const code = (codeToVerify || contactOtpCode).trim();
    if (code.length !== 6) {
      setOtpModalError("Please enter all 6 digits of your verification code.");
      return;
    }

    setOtpModalError("");
    setIsVerifyingOtp(true);
    try {
      const res = await fetch("/api/auth/verify-contact/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.toLowerCase().trim(),
          code,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invalid or expired verification code.");
      }

      setVerificationToken(data.verificationToken);
      setIsEmailVerified(true);
      setIsContactOtpModalOpen(false);
      setContactOtpCode("");
      toastSuccess(
        "Contact Verified",
        "Your corporate email & phone have been cryptographically verified under Zero-Trust protocols."
      );
      // Advance to Step 2
      setCurrentStep(2);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to verify code.";
      setOtpModalError(msg);
      toastError("Verification Failed", msg);
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // Proceed from Step 1 handler
  const handleStep1Proceed = async () => {
    setErrorMessage("");

    if (!firstName.trim() || !lastName.trim()) {
      setErrorMessage("Please enter both First Name and Last Name.");
      return;
    }

    if (!emailValidation.isValid) {
      setErrorMessage(emailValidation.error || "Please enter a valid corporate email.");
      return;
    }

    if (!phoneValidation.isValid) {
      setErrorMessage(phoneValidation.error || "Please provide a valid corporate mobile phone.");
      return;
    }

    // Zero-Trust: Require OTP verification before proceeding to Step 2
    if (!isEmailVerified || !verificationToken) {
      setIsContactOtpModalOpen(true);
      await handleSendOtp();
      return;
    }

    setCurrentStep(2);
  };

  // Real-time Password Evaluation
  const passwordAnalysis = React.useMemo(() => {
    return evaluatePasswordStrength(password);
  }, [password]);

  // Handle Photo Upload via DataURL
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toastError("Image Too Large", "Please select a profile image under 2MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Step 1 Validation
  const canProceedStep1 =
    firstName.trim().length >= 2 &&
    lastName.trim().length >= 2 &&
    emailValidation.isValid &&
    phoneValidation.isValid &&
    (isCustomRole ? customJobTitle.trim().length >= 2 : Boolean(effectiveJobTitle));

  // Step 2 Validation
  const canProceedStep2 =
    passwordAnalysis.checks.minLength &&
    passwordAnalysis.checks.hasUppercase &&
    passwordAnalysis.checks.hasLowercase &&
    passwordAnalysis.checks.hasNumber &&
    password === confirmPassword;

  // Initialize MFA Setup if requested
  const handleToggle2FA = async (enable: boolean) => {
    setEnable2FA(enable);
    if (enable && !mfaSecret) {
      setIsSettingUpMfa(true);
      try {
        const res = await fetch("/api/auth/register-mfa-init", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.toLowerCase().trim() || "user@dextaafrica.com" }),
        });
        const data = await res.json();
        if (data.secret) {
          setMfaSecret(data.secret);
          setMfaQrUrl(data.qrCodeUrl || "");
        }
      } catch {
        // Fallback gracefully
      } finally {
        setIsSettingUpMfa(false);
      }
    }
  };

  // Submit Profile Creation or Activation
  const handleCreateProfile = async () => {
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      if (isKeyVerified) {
        // High-End IT-Provisioned Account Activation
        const res = await fetch("/api/auth/activate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.toLowerCase().trim(),
            activationKey: activationKey.trim(),
            preferredPassword: password,
            phone: phoneValidation.formatted || phone,
            avatarUrl: avatarUrl || undefined,
            bio: bio || undefined,
            ...(enable2FA && mfaSecret ? { mfaSecret, mfaCode } : {}),
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Profile activation failed");
        }

        setCreatedUser(data.user);
        if (data.recoveryCodes && data.recoveryCodes.length > 0) {
          setRecoveryCodes(data.recoveryCodes);
        }

        toastSuccess(
          "Profile Activated Successfully",
          `Welcome to Dexta Africa, ${data.user.fullName}! Your Operations profile is active.`
        );

        setCurrentStep(4);
        return;
      }

      // Direct Identity Registration
      const payload = {
        fullName,
        email: email.toLowerCase().trim(),
        password,
        confirmPassword,
        department,
        jobTitle: effectiveJobTitle || (portalType === "operations" ? "Operations Manager" : "Team Member"),
        phone: phoneValidation.formatted || phone,
        avatarUrl: avatarUrl || undefined,
        bio: bio || undefined,
        verificationToken: verificationToken || undefined,
        ...(enable2FA && mfaSecret ? { mfaSecret, mfaCode } : {}),
      };

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Profile creation failed");
      }

      setCreatedUser(data.user);
      if (data.recoveryCodes && data.recoveryCodes.length > 0) {
        setRecoveryCodes(data.recoveryCodes);
      }

      toastSuccess(
        "Profile Created Successfully",
        `Welcome to Dexta Africa, ${data.user.fullName}! Your workspace profile is active.`
      );

      setCurrentStep(4);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Error creating profile");
      toastError("Registration Error", err instanceof Error ? err.message : "Error creating profile");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Launch Target Workspace Dashboard
  const handleLaunchWorkspace = () => {
    const targetRoute = createdUser?.redirectUrl;
    if (targetRoute && typeof targetRoute === "string") {
      if (portalType === "operations" || (createdUser?.department || department) !== "IT") {
        navigateToSubdomainWithSso("ops", targetRoute);
        return;
      }
      if (portalType === "systems" || (createdUser?.department || department) === "IT") {
        navigateToSubdomainWithSso("admin", targetRoute);
        return;
      }
      router.push(targetRoute);
      router.refresh();
      return;
    }

    if (portalType === "operations" || department === "OPERATIONS") {
      navigateToSubdomainWithSso("ops", "/dashboard?tab=operations");
      return;
    } else if (portalType === "systems" || department === "IT") {
      navigateToSubdomainWithSso("admin", "/dashboard?tab=systems");
      return;
    }

    router.push("/dashboard");
    router.refresh();
  };

  return (
    <div className="w-full max-w-2xl mx-auto space-y-6">
      {/* Brand Header */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center justify-center py-1">
          <DextaLogo className="h-10 w-auto" />
        </div>
        <div className="space-y-1.5">
          {portalType === "operations" ? (
            <>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-100 dark:bg-red-500/20 text-[#ED2618] text-xs font-bold">
                <span className="h-2 w-2 rounded-full bg-[#ED2618] animate-pulse" />
                <span>Operations Fleet Portal &bull; ops.dextaafrica.org</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Operations Workspace Onboarding
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
                Dedicated profile onboarding for site operations, field logistics, engineering, and corporate delivery roles.
              </p>
            </>
          ) : portalType === "systems" ? (
            <>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-100 dark:bg-red-500/20 text-[#ED2618] text-xs font-bold">
                <span className="h-2 w-2 rounded-full bg-[#ED2618] animate-pulse" />
                <span>Systems IT Command &bull; admin.dextafrica.org</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Systems IT Administration Provisioning
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
                Zero-trust identity access for IT administrators, cybersecurity, and infrastructure governance.
              </p>
            </>
          ) : (
            <>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 text-xs font-bold">
                <span>Dexta Africa Enterprise Workspace</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Create Your Enterprise Profile
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
                High-trust identity provisioning across Dexta Africa infrastructure command portals.
              </p>
            </>
          )}
        </div>
      </div>

      {/* Step Progress Tracker */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] p-4 shadow-sm">
        <div className="grid grid-cols-4 gap-2">
          {[
            { step: 1, title: "Identity", icon: User },
            { step: 2, title: "Security", icon: Lock },
            { step: 3, title: "Zero-Trust", icon: ShieldCheck },
            { step: 4, title: "Launch", icon: Zap },
          ].map((item) => {
            const Icon = item.icon;
            const isCompleted = currentStep > item.step;
            const isCurrent = currentStep === item.step;
            return (
              <div
                key={item.step}
                className={`flex flex-col sm:flex-row items-center gap-2 p-2 rounded-xl transition-all ${
                  isCurrent
                    ? "bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-[#ED2618]"
                    : isCompleted
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-400"
                }`}
              >
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                    isCurrent
                      ? "bg-[#ED2618] text-white shadow-sm"
                      : isCompleted
                      ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                      : "bg-slate-100 dark:bg-white/[0.06] text-slate-400"
                  }`}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" /> : item.step}
                </div>
                <span className="text-[11px] font-bold truncate hidden sm:inline">
                  {item.title}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-xs text-rose-700 dark:text-rose-400 flex items-start gap-2.5 animate-shake">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed font-semibold">{errorMessage}</p>
        </div>
      )}

      {/* ===================================================================== */}
      {/* STEP 1: IDENTITY & PROFILE DETAILS */}
      {/* ===================================================================== */}
      {currentStep === 1 && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] p-6 sm:p-8 shadow-sm space-y-6 animate-fade-in">
          {/* Corporate Onboarding Mode Switcher */}
          <div className="space-y-4">
            <div className="flex p-1 rounded-2xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => setOnboardingMode("ACTIVATION")}
                className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 ${
                  onboardingMode === "ACTIVATION"
                    ? "bg-white dark:bg-[#12141c] text-[#ED2618] shadow-sm"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>I Have an IT Activation Key</span>
              </button>
              <button
                type="button"
                onClick={() => setOnboardingMode("DIRECT_PROVISION")}
                className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 ${
                  onboardingMode === "DIRECT_PROVISION"
                    ? "bg-white dark:bg-[#12141c] text-[#ED2618] shadow-sm"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Self-Service Corporate Registration</span>
              </button>
            </div>

            {onboardingMode === "ACTIVATION" && (
              <div className="p-5 rounded-2xl bg-red-50/40 dark:bg-red-500/10 border-2 border-[#ED2618]/30 space-y-4 animate-fade-in">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-[#ED2618] text-white shadow-sm shrink-0">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>Enterprise Identity Activation</span>
                      <span className="px-2 py-0.5 rounded-md bg-white dark:bg-white/10 text-[10px] font-mono font-bold text-[#ED2618]">
                        IT Pre-Provisioned
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      If your corporate account was provisioned by Dexta Systems IT Command, enter your work email and the one-time activation key (e.g. <code>DXT-ACT-XXXX</code>) to initialize your credentials.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Corporate Work Email <span className="text-[#ED2618]">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="e.g. yourname@dextaafrica.com"
                        className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12141c] pl-10 pr-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ED2618]/30 focus:border-[#ED2618]"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        IT Activation Key <span className="text-[#ED2618]">*</span>
                      </label>
                      <span className="text-[10px] text-slate-400 font-mono">Issued by IT Command</span>
                    </div>
                    <div className="relative">
                      <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={activationKey}
                        onChange={(e) => setActivationKey(e.target.value.toUpperCase())}
                        placeholder="e.g. DXT-ACT-9821"
                        className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12141c] pl-10 pr-3.5 py-2.5 text-xs font-mono font-bold text-[#ED2618] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ED2618]/30 focus:border-[#ED2618]"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-red-200/50 dark:border-red-500/20">
                  <Link
                    href="/login"
                    className="text-xs font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    Already activated? Sign In &rarr;
                  </Link>

                  <Button
                    type="button"
                    variant="primary"
                    isLoading={isVerifyingKey}
                    disabled={!email.trim() || !activationKey.trim() || isVerifyingKey}
                    onClick={() => handleVerifyActivationKey(email, activationKey)}
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                  >
                    Verify IT Clearance &amp; Continue
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Direct Profile Input Fields (Shown when Direct Registration is active) */}
          {onboardingMode === "DIRECT_PROVISION" && (
            <>
              {/* Avatar Setup Studio */}
              <div className="flex flex-col sm:flex-row items-center gap-6 p-4 rounded-2xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/[0.05]">
                <div className="relative group shrink-0">
                  <div
                    className={`flex h-20 w-20 items-center justify-center rounded-2xl text-2xl font-black text-white shadow-md overflow-hidden bg-gradient-to-br ${
                      avatarUrl
                        ? ""
                        : AVATAR_PRESETS.find((p) => p.id === selectedAvatarPreset)?.bg || "from-[#ED2618] to-[#991207]"
                    }`}
                  >
                    {avatarUrl ? (
                      <Image
                        src={avatarUrl}
                        alt="Avatar Preview"
                        width={80}
                        height={80}
                        className="h-full w-full object-cover"
                        unoptimized
                      />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>

                  <label
                    htmlFor="avatar-upload"
                    className="absolute -bottom-1.5 -right-1.5 p-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-sm text-slate-700 dark:text-slate-200 hover:text-[#ED2618] cursor-pointer transition-colors"
                    title="Upload custom photo"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <input
                      id="avatar-upload"
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="space-y-2 text-center sm:text-left flex-1 min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Personal Avatar &amp; Photo
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Upload your company headshot or choose an executive palette preset.
                  </p>
                  <div className="flex items-center gap-2 pt-1 justify-center sm:justify-start flex-wrap">
                    {AVATAR_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setAvatarUrl("");
                          setSelectedAvatarPreset(preset.id);
                        }}
                        className={`h-6 w-6 rounded-lg bg-gradient-to-br ${preset.bg} transition-transform cursor-pointer ${
                          selectedAvatarPreset === preset.id && !avatarUrl
                            ? "scale-110 ring-2 ring-[#ED2618] ring-offset-2 dark:ring-offset-slate-950"
                            : "hover:scale-105 opacity-80"
                        }`}
                        title={preset.label}
                      />
                    ))}
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarUrl("")}
                        className="text-[10px] text-slate-400 hover:text-rose-500 font-semibold underline ml-1 cursor-pointer"
                      >
                        Reset Photo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Names Input (Facebook Style side-by-side) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                First Name <span className="text-[#ED2618]">*</span>
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="e.g. Peter"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.03] pl-10 pr-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ED2618]/30 focus:border-[#ED2618] transition-all"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Last Name <span className="text-[#ED2618]">*</span>
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="e.g. Ogba"
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ED2618]/30 focus:border-[#ED2618] transition-all"
                required
              />
            </div>
          </div>

          {/* Corporate Email & Mobile Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Corporate Email */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Corporate Email Address <span className="text-[#ED2618]">*</span>
                </label>
                {isEmailVerified ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                    <Check className="h-3 w-3" /> Verified via OTP
                  </span>
                ) : email.trim() && emailValidation.isValid ? (
                  <span className="text-[10px] font-medium text-slate-400">
                    Domain Format OK
                  </span>
                ) : null}
              </div>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  placeholder="e.g. peter.ogba@dextaafrica.com"
                  className={`w-full rounded-xl border bg-slate-50/50 dark:bg-white/[0.03] pl-10 pr-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${
                    isEmailVerified
                      ? "border-emerald-500/50 focus:ring-emerald-500/30 focus:border-emerald-500"
                      : email.trim() && !emailValidation.isValid
                      ? "border-rose-400 focus:ring-rose-500/30 focus:border-rose-500"
                      : "border-slate-200 dark:border-white/10 focus:ring-[#ED2618]/30 focus:border-[#ED2618]"
                  }`}
                  required
                />
              </div>
              {email.trim() && !emailValidation.isValid && (
                <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1 mt-1">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  <span>{emailValidation.error}</span>
                </p>
              )}
            </div>

            {/* Direct Mobile Phone */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Direct Mobile Phone <span className="text-[#ED2618]">*</span>
                </label>
                {phone.trim() && phoneValidation.isValid ? (
                  <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    E.164: {phoneValidation.formatted}
                  </span>
                ) : null}
              </div>
              <div className="flex gap-2">
                <select
                  value={selectedCountry.code}
                  onChange={(e) => {
                    const found = SUPPORTED_COUNTRIES.find((c) => c.code === e.target.value);
                    if (found) setSelectedCountry(found);
                  }}
                  className="w-28 sm:w-32 shrink-0 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.03] px-2 py-2.5 text-xs text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-[#ED2618]/30 focus:border-[#ED2618] transition-all cursor-pointer"
                  title="Select Country Dial Code"
                >
                  {SUPPORTED_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                      {c.flag} {c.dialCode}
                    </option>
                  ))}
                </select>

                <div className="relative flex-1">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={selectedCountry.placeholder}
                    className={`w-full rounded-xl border bg-slate-50/50 dark:bg-white/[0.03] pl-10 pr-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${
                      phone.trim() && !phoneValidation.isValid
                        ? "border-rose-400 focus:ring-rose-500/30 focus:border-rose-500"
                        : phone.trim() && phoneValidation.isValid
                        ? "border-emerald-500/50 focus:ring-emerald-500/30 focus:border-emerald-500"
                        : "border-slate-200 dark:border-white/10 focus:ring-[#ED2618]/30 focus:border-[#ED2618]"
                    }`}
                    required
                  />
                </div>
              </div>
              {phone.trim() && !phoneValidation.isValid && (
                <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1 mt-1">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  <span>{phoneValidation.error}</span>
                </p>
              )}
            </div>
          </div>

          {/* Workspace Department & Domain Section */}
          {portalType === "operations" ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Assigned Workspace &amp; Domain
                </label>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold border border-emerald-200 dark:border-emerald-500/20">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Verified Operations Domain
                </span>
              </div>
              <div className="p-4 rounded-2xl border-2 border-[#ED2618] bg-red-50/40 dark:bg-red-500/10 shadow-sm space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-[#ED2618] text-white shadow-sm shadow-red-500/20">
                      <HardHat className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>Dexta Operations Workspace</span>
                        <span className="px-2 py-0.5 rounded-md bg-white dark:bg-white/10 text-[10px] font-mono font-bold text-[#ED2618]">
                          ops.dextaafrica.org
                        </span>
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Dedicated operations portal for site developments, logistics procurement, and operational reports.
                      </p>
                    </div>
                  </div>
                  <div className="p-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
                    <Check className="h-4 w-4" />
                  </div>
                </div>
                <div className="pt-2 border-t border-red-200/50 dark:border-red-500/20 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="font-medium">
                    Workspace Routing: <strong className="text-slate-900 dark:text-white font-semibold">Operations Command Hub</strong>
                  </span>
                  <span className="text-[#ED2618] font-bold">Standard Operations Access</span>
                </div>
              </div>
            </div>
          ) : portalType === "systems" ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Assigned Systems Command Domain
                </label>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold border border-emerald-200 dark:border-emerald-500/20">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Verified IT Domain
                </span>
              </div>
              <div className="p-4 rounded-2xl border-2 border-[#ED2618] bg-red-50/40 dark:bg-red-500/10 shadow-sm space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-[#ED2618] text-white shadow-sm shadow-red-500/20">
                      <Cpu className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>Systems IT Command Hub</span>
                        <span className="px-2 py-0.5 rounded-md bg-white dark:bg-white/10 text-[10px] font-mono font-bold text-[#ED2618]">
                          admin.dextafrica.org
                        </span>
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Privileged access for cloud infrastructure, identity governance, firewall watchdog, and audit logging.
                      </p>
                    </div>
                  </div>
                  <div className="p-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
                    <Check className="h-4 w-4" />
                  </div>
                </div>
                <div className="pt-2 border-t border-red-200/50 dark:border-red-500/20 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="font-medium">
                    Command Routing: <strong className="text-slate-900 dark:text-white font-semibold">Systems Architecture</strong>
                  </span>
                  <span className="text-[#ED2618] font-bold">Zero-Trust Enforced</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Primary Directorate &amp; Workspace Domain
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    id: "OPERATIONS",
                    title: "Operations Fleet Desk",
                    domain: "ops.dextaafrica.org",
                    desc: "Site deliveries & field contractor operations",
                    icon: HardHat,
                  },
                  {
                    id: "IT",
                    title: "Systems IT Command",
                    domain: "admin.dextafrica.org",
                    desc: "Identity governance & cloud firewalls",
                    icon: Cpu,
                  },
                  {
                    id: "EXECUTIVE",
                    title: "Corporate Executive Suite",
                    domain: "dextaafrica.org",
                    desc: "Corporate governance & executive management",
                    icon: Landmark,
                  },
                ].map((dept) => {
                  const DIcon = dept.icon;
                  const isSelected = department === dept.id;
                  return (
                    <button
                      key={dept.id}
                      type="button"
                      onClick={() => {
                        setDepartment(dept.id);
                        if (dept.id === "OPERATIONS") handleRoleChange("Operations Manager");
                        else if (dept.id === "IT") handleRoleChange("Systems Security Architect");
                        else handleRoleChange("Executive Director");
                      }}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                        isSelected
                          ? "border-[#ED2618] bg-red-50/50 dark:bg-red-500/10 shadow-sm"
                          : "border-slate-200/80 dark:border-white/[0.08] bg-slate-50/40 dark:bg-white/[0.02] hover:border-slate-300 dark:hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div
                          className={`p-1.5 rounded-lg ${
                            isSelected
                              ? "bg-[#ED2618] text-white"
                              : "bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          <DIcon className="h-4 w-4" />
                        </div>
                        {isSelected && <Check className="h-4 w-4 text-[#ED2618]" />}
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        {dept.title}
                      </h4>
                      <p className="text-[10px] text-slate-400 font-mono truncate">
                        {dept.domain}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Job Title & Bio */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Official Job Role <span className="text-[#ED2618]">*</span>
                </label>
                <span className="text-[10px] text-slate-400 font-medium">Standardized Directorate Role</span>
              </div>
              <div className="relative">
                <Briefcase className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                <select
                  value={selectedRole}
                  onChange={(e) => handleRoleChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#12141c] pl-10 pr-9 py-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ED2618]/30 focus:border-[#ED2618] transition-all cursor-pointer appearance-none"
                >
                  {roleOptions.map((group) => (
                    <optgroup
                      key={group.category}
                      label={group.category}
                      className="font-bold text-slate-500 dark:text-slate-400 bg-white dark:bg-[#0c0d12]"
                    >
                      {group.roles.map((role) => (
                        <option
                          key={role}
                          value={role === "Other / Custom Title..." ? "OTHER" : role}
                          className="font-normal text-slate-900 dark:text-white py-1"
                        >
                          {role}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
              </div>

              {isCustomRole && (
                <div className="pt-1.5 animate-fade-in">
                  <input
                    type="text"
                    value={customJobTitle}
                    onChange={(e) => {
                      setCustomJobTitle(e.target.value);
                      setJobTitle(e.target.value);
                    }}
                    placeholder="Enter official corporate title..."
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ED2618]/30 focus:border-[#ED2618] transition-all"
                    required
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Professional Bio / Focus
              </label>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder={
                  portalType === "operations"
                    ? "e.g. Managing ground site deliverables & contractor schedules"
                    : portalType === "systems"
                    ? "e.g. Overseeing IAM security architecture & zero-trust protocols"
                    : "e.g. Strategic growth, infrastructure financing & operational oversight"
                }
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ED2618]/30 focus:border-[#ED2618] transition-all"
              />
            </div>
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-white/[0.06]">
            <Link
              href="/login"
              className="text-xs font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              Already have an account? Sign In &rarr;
            </Link>

            <Button
              type="button"
              variant="primary"
              disabled={!canProceedStep1 || isSendingOtp}
              isLoading={isSendingOtp}
              onClick={handleStep1Proceed}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              {isEmailVerified ? "Continue to Security" : "Verify Email & Continue"}
            </Button>
          </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* STEP 2: CREDENTIALS & PASSWORD SECURITY */}
      {/* ===================================================================== */}
      {currentStep === 2 && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] p-6 sm:p-8 shadow-sm space-y-6 animate-fade-in">
          {/* IT Clearance Verification Seal (Shown if activated via IT Key) */}
          {isKeyVerified && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border-2 border-emerald-500/30 flex flex-wrap items-center justify-between gap-3 text-xs animate-fade-in">
              <div className="flex items-center gap-2.5">
                <div className="p-1 rounded-lg bg-emerald-500 text-white shrink-0">
                  <Check className="h-4 w-4" />
                </div>
                <div>
                  <span className="font-extrabold text-slate-900 dark:text-white block">
                    IT Provisioning Clearance Confirmed: {firstName} {lastName}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                    Role: <strong className="text-[#ED2618]">{jobTitle || "Operations Manager"}</strong> &bull; Workspace: <strong className="text-slate-900 dark:text-white">ops.dextaafrica.org</strong>
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-bold">
                Clearance: Level 2 &bull; Active
              </span>
            </div>
          )}

          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isKeyVerified ? "Establish Your Confidential Password" : "Choose an Executive Secure Password"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isKeyVerified
                ? "Your Operations identity has been pre-verified by Systems IT Command. Establish your private permanent passphrase."
                : "Zero-trust defense standard requiring military-grade entropy for administrative clearance."}
            </p>
          </div>

          {/* Password Fields */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Password <span className="text-[#ED2618]">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter strong corporate passphrase"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.03] pl-10 pr-10 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ED2618]/30 focus:border-[#ED2618] transition-all"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Confirm Password <span className="text-[#ED2618]">*</span>
              </label>
              <input
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-type your password"
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ED2618]/30 focus:border-[#ED2618] transition-all"
                required
              />
              {confirmPassword && password !== confirmPassword && (
                <p className="text-[11px] font-semibold text-rose-500">
                  Passwords do not match yet.
                </p>
              )}
            </div>
          </div>

          {/* Live Entropy Criteria Checklist */}
          <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/[0.05] space-y-3">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-700 dark:text-slate-300">Security Score:</span>
              <span
                className={
                  passwordAnalysis.score >= 3
                    ? "text-emerald-500 font-bold"
                    : passwordAnalysis.score === 2
                    ? "text-amber-500 font-bold"
                    : "text-rose-500 font-bold"
                }
              >
                {passwordAnalysis.label}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { label: "8+ characters", met: passwordAnalysis.checks.minLength },
                { label: "Uppercase letter (A-Z)", met: passwordAnalysis.checks.hasUppercase },
                { label: "Lowercase letter (a-z)", met: passwordAnalysis.checks.hasLowercase },
                { label: "Number (0-9)", met: passwordAnalysis.checks.hasNumber },
                { label: "Special symbol (!@#$)", met: passwordAnalysis.checks.hasSpecial },
                { label: "Passwords match", met: Boolean(password && password === confirmPassword) },
              ].map((crit, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${
                      crit.met
                        ? "bg-emerald-500 text-white"
                        : "bg-slate-200 dark:bg-white/10 text-slate-400"
                    }`}
                  >
                    {crit.met ? "✓" : "×"}
                  </span>
                  <span className={`text-[11px] ${crit.met ? "text-slate-900 dark:text-white font-medium" : "text-slate-400"}`}>
                    {crit.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-white/[0.06]">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCurrentStep(1)}
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Back to Identity
            </Button>

            <Button
              type="button"
              variant="primary"
              disabled={!canProceedStep2}
              onClick={() => setCurrentStep(3)}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Continue to Two-Factor
            </Button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* STEP 3: TWO-FACTOR VERIFICATION & ZERO-TRUST */}
      {/* ===================================================================== */}
      {currentStep === 3 && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] p-6 sm:p-8 shadow-sm space-y-6 animate-fade-in">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Identity Verification &amp; Account Protection
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure multi-factor authentication (MFA) to enforce zero-trust defense on your account.
            </p>
          </div>

          {/* 2FA Option Toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => handleToggle2FA(false)}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-2 ${
                !enable2FA
                  ? "border-[#ED2618] bg-red-50/50 dark:bg-red-500/10 shadow-sm"
                  : "border-slate-200/80 dark:border-white/[0.08] bg-slate-50/40 dark:bg-white/[0.02]"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="p-2 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                  <Mail className="h-4 w-4" />
                </div>
                {!enable2FA && <Check className="h-4 w-4 text-[#ED2618]" />}
              </div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                Email Sign-In Verification
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Receive instant 6-digit OTP verification codes to your corporate inbox upon sign-in.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleToggle2FA(true)}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-2 ${
                enable2FA
                  ? "border-[#ED2618] bg-red-50/50 dark:bg-red-500/10 shadow-sm"
                  : "border-slate-200/80 dark:border-white/[0.08] bg-slate-50/40 dark:bg-white/[0.02]"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="p-2 rounded-xl bg-red-100 dark:bg-red-500/10 text-[#ED2618]">
                  <KeyRound className="h-4 w-4" />
                </div>
                {enable2FA && <Check className="h-4 w-4 text-[#ED2618]" />}
              </div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                Authenticator App (TOTP)
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Use Google Authenticator, 1Password, or Apple Keychain for military-grade protection.
              </p>
            </button>
          </div>

          {/* Authenticator QR Code Setup */}
          {enable2FA && (
            <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/[0.05] space-y-4 animate-fade-in">
              {isSettingUpMfa ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="h-4 w-4 animate-spin text-[#ED2618]" />
                  <span>Generating cryptographic secret key...</span>
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    {mfaQrUrl && (
                      <div className="p-2 rounded-xl bg-white shadow-sm shrink-0">
                        <Image
                          src={mfaQrUrl}
                          alt="Authenticator QR"
                          width={112}
                          height={112}
                          className="h-28 w-28"
                          unoptimized
                        />
                      </div>
                    )}
                    <div className="space-y-1 text-center sm:text-left">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        Scan QR Code in Authenticator App
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Scan with Google Authenticator, Microsoft Authenticator, or 1Password.
                      </p>
                      {mfaSecret && (
                        <div className="pt-2">
                          <span className="text-[10px] text-slate-400">Secret Key:</span>
                          <p className="font-mono text-xs font-bold text-[#ED2618] select-all">
                            {mfaSecret}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Enter 6-Digit Authenticator Code to Confirm
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
                      placeholder="e.g. 123456"
                      className="w-full text-center font-mono tracking-widest text-lg rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12141c] py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ED2618]/30 focus:border-[#ED2618]"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {/* Action Row */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-white/[0.06]">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCurrentStep(2)}
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Back to Security
            </Button>

            <Button
              type="button"
              variant="primary"
              isLoading={isSubmitting}
              onClick={handleCreateProfile}
              rightIcon={<Sparkles className="h-4 w-4" />}
            >
              Finalize &amp; Create Profile
            </Button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* STEP 4: PROFILE SUMMARY & LAUNCH WORKSPACE (FACEBOOK STYLE) */}
      {/* ===================================================================== */}
      {currentStep === 4 && createdUser && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] p-6 sm:p-8 shadow-sm space-y-6 animate-fade-in">
          {/* Welcome Badge */}
          <div className="text-center space-y-2">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Check className="h-6 w-6" />
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Profile Provisioned &amp; Ready
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Your Dexta Africa corporate credentials have been verified and settled in the immutable identity ledger.
            </p>
          </div>

          {/* Top-Tier Facebook/LinkedIn Style Profile Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
              <div
                className={`relative flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl text-2xl font-black text-white shadow-md overflow-hidden bg-gradient-to-br ${
                  createdUser.avatarUrl
                    ? ""
                    : AVATAR_PRESETS.find((p) => p.id === selectedAvatarPreset)?.bg || "from-[#ED2618] to-[#991207]"
                }`}
              >
                {createdUser.avatarUrl ? (
                  <Image
                    src={createdUser.avatarUrl}
                    alt={createdUser.fullName}
                    width={80}
                    height={80}
                    className="h-full w-full object-cover"
                    unoptimized
                  />
                ) : (
                  <span>{initials}</span>
                )}
                <span className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900" />
              </div>

              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                    {createdUser.fullName}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-500/20 text-[#ED2618] text-[10px] font-bold">
                    {createdUser.role || "ADMIN"}
                  </span>
                </div>

                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {createdUser.jobTitle || "Team Member"} &bull;{" "}
                  <span className="text-[#ED2618]">{createdUser.department} Directorate</span>
                </p>

                <p className="text-xs text-slate-400 font-mono truncate">
                  {createdUser.email}
                </p>
              </div>
            </div>

            {/* Profile Metrics Ribbon */}
            <div className="grid grid-cols-3 gap-2 pt-4 border-t border-slate-200/60 dark:border-white/[0.05] text-center text-xs">
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#12141c] border border-slate-200/60 dark:border-white/[0.04]">
                <span className="text-[10px] text-slate-400 block">Workspace</span>
                <span className="font-bold text-slate-900 dark:text-white text-[11px] truncate block">
                  {createdUser.department}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#12141c] border border-slate-200/60 dark:border-white/[0.04]">
                <span className="text-[10px] text-slate-400 block">Status</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 text-[11px] block">
                  ACTIVE
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#12141c] border border-slate-200/60 dark:border-white/[0.04]">
                <span className="text-[10px] text-slate-400 block">Zero-Trust</span>
                <span className="font-bold text-slate-900 dark:text-white text-[11px] block">
                  {createdUser.twoFactorEnabled ? "2FA TOTP" : "Email OTP"}
                </span>
              </div>
            </div>
          </div>

          {/* Backup Recovery Codes (if generated) */}
          {recoveryCodes.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Backup Emergency Recovery Codes</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(recoveryCodes.join("\n"));
                    toastSuccess("Copied", "Recovery codes copied to clipboard.");
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> Copy All
                </button>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Save these emergency codes in a safe vault in case you lose access to your device.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                {recoveryCodes.map((code, idx) => (
                  <div key={idx} className="p-1.5 rounded bg-white dark:bg-black/40 text-center font-bold">
                    {code}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Launch Workspace Button */}
          <div className="pt-2">
            <Button
              type="button"
              variant="primary"
              className="w-full py-3.5 text-sm font-bold shadow-lg shadow-red-500/20"
              onClick={handleLaunchWorkspace}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Launch {createdUser?.workspaceLabel || (department === "OPERATIONS" ? "Operations Fleet Desk" : department === "IT" ? "Systems IT Command" : "My Unique Workspace")} &rarr;
            </Button>
          </div>
        </div>
      )}

      {/* Zero-Trust Contact Verification OTP Modal */}
      <Modal
        isOpen={isContactOtpModalOpen}
        onClose={() => setIsContactOtpModalOpen(false)}
        title="Zero-Trust Contact Verification"
        description="Verify corporate email identity before workspace provisioning"
        maxWidth="md"
      >
        <div className="space-y-5 pt-1">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
              <Mail className="h-4 w-4 text-[#ED2618]" />
              <span>Target Corporate Email:</span>
            </div>
            <p className="font-mono text-xs font-semibold text-[#ED2618] break-all">
              {email.toLowerCase().trim()}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              We dispatched an authorized 6-digit one-time passcode to confirm this address belongs to you. Please check your corporate email inbox.
            </p>
          </div>

          {/* OTP Code Input */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block text-center">
              Enter 6-Digit Authorization Code
            </label>
            <div className="flex justify-center py-2">
              <OTPInput
                length={6}
                value={contactOtpCode}
                onChange={setContactOtpCode}
                onComplete={(code) => handleVerifyOtp(code)}
                error={!!otpModalError}
                autoFocus
              />
            </div>
          </div>

          {/* Error Message */}
          {otpModalError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-xs text-rose-600 dark:text-rose-400 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{otpModalError}</span>
            </div>
          )}

          {/* Resend & Action Buttons */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/[0.06]">
            <button
              type="button"
              disabled={otpCooldown > 0 || isSendingOtp}
              onClick={() => handleSendOtp()}
              className="text-xs font-bold text-slate-500 hover:text-[#ED2618] disabled:opacity-40 disabled:hover:text-slate-500 transition-colors cursor-pointer"
            >
              {otpCooldown > 0 ? `Resend code in ${otpCooldown}s` : "Resend 6-digit code"}
            </button>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsContactOtpModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={contactOtpCode.trim().length !== 6 || isVerifyingOtp}
                isLoading={isVerifyingOtp}
                onClick={() => handleVerifyOtp()}
              >
                Verify &amp; Continue
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

