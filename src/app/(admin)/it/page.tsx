"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  KeyRound,
  UserPlus,
  Lock,
  Unlock,
  Clock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Terminal,
  Fingerprint,
  RefreshCw,
  Search,
  Filter,
  UserCheck,
  Send,
  Eye,
  Copy,
  Info,
  ShieldAlert,
  Bell,
  AlertOctagon,
  EyeOff,
  Flame,
  HardHat,
  Cpu,
  Landmark,
  ExternalLink,
  Mail,
  Link2,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";
import { DashboardProvisioningStudio } from "@/components/it/DashboardProvisioningStudio";

interface CredentialRequestItem {
  id: string;
  ticketNumber: string;
  userId?: string | null;
  requesterEmail: string;
  requesterName: string;
  department: string;
  requestType: "PASSWORD_RESET" | "ACCOUNT_PROVISION" | "MFA_RESET" | "ROLE_ELEVATION";
  status: "PENDING" | "APPROVED" | "REJECTED" | "FULFILLED";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  reason: string;
  temporaryCode?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  itNotes?: string | null;
  reviewedBy?: { fullName: string; email: string } | null;
  resolvedAt?: string | null;
  createdAt: string;
  user?: {
    fullName: string;
    email: string;
    department: string;
    role: string;
    status: string;
    twoFactorEnabled: boolean;
    lastLoginAt?: string | null;
  } | null;
}

interface PolicyAlertItem {
  id: string;
  severity: "INFO" | "WARNING" | "CRITICAL" | "BREACH_ATTEMPT";
  eventType: string;
  title: string;
  description: string;
  actorEmail?: string | null;
  targetResource?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  status: "OPEN" | "INVESTIGATING" | "RESOLVED" | "DISMISSED";
  resolvedAt?: string | null;
  resolutionNotes?: string | null;
  createdAt: string;
}

interface ProductionReleaseItem {
  id: string;
  ticketNumber: string;
  title: string;
  targetSystem: string;
  stage: number;
  status: "PENDING_SUPER_ADMIN" | "APPROVED_LIVE" | "REJECTED";
  adminName: string;
  adminEmail: string;
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  justification: string;
  rollBackPlan: string;
  diffSummary?: string | null;
  superAdminNotes?: string | null;
  superAdminName?: string | null;
  superAdminEmail?: string | null;
  approvedAt?: string | null;
  createdAt: string;
}

export default function ItGovernancePage() {
  const { success: toastSuccess, error: toastError } = useToast();
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = React.useState<
    "requests" | "provision" | "alerts" | "sessions" | "production" | "dashboards"
  >("requests");

  React.useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (
      tabParam === "production" ||
      tabParam === "requests" ||
      tabParam === "provision" ||
      tabParam === "alerts" ||
      tabParam === "sessions" ||
      tabParam === "dashboards"
    ) {
      setActiveTab(tabParam as any);
    }
  }, [searchParams]);

  // Production Releases State (2-Level Approval)
  const [productionReleases, setProductionReleases] = React.useState<ProductionReleaseItem[]>([]);
  const [releaseStats, setReleaseStats] = React.useState({
    pendingCount: 0,
    approvedCount: 0,
    rejectedCount: 0,
    totalCount: 0,
  });
  const [isSuperAdminRole, setIsSuperAdminRole] = React.useState(false);
  const [isSubmittingRelease, setIsSubmittingRelease] = React.useState(false);
  const [newReleaseModalOpen, setNewReleaseModalOpen] = React.useState(false);
  const [selectedReleaseForReview, setSelectedReleaseForReview] = React.useState<ProductionReleaseItem | null>(null);
  const [superAdminDecisionNotes, setSuperAdminDecisionNotes] = React.useState("");
  const [isDecidingRelease, setIsDecidingRelease] = React.useState(false);

  // Stage 1 proposal form
  const [releaseForm, setReleaseForm] = React.useState({
    title: "",
    targetSystem: "Core Cloud API Cluster",
    riskLevel: "MEDIUM" as "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
    justification: "",
    rollBackPlan: "",
    diffSummary: "",
  });
  const [requests, setRequests] = React.useState<CredentialRequestItem[]>([]);
  const [stats, setStats] = React.useState({
    pendingCount: 0,
    approvedCount: 0,
    totalCount: 0,
  });
  const [isLoading, setIsLoading] = React.useState(true);

  // Policy Watchdog Alerts State
  const [alerts, setAlerts] = React.useState<PolicyAlertItem[]>([]);
  const [alertStats, setAlertStats] = React.useState({
    openCount: 0,
    criticalCount: 0,
    totalCount: 0,
  });
  const [selectedAlert, setSelectedAlert] = React.useState<PolicyAlertItem | null>(null);
  const [alertResolutionNotes, setAlertResolutionNotes] = React.useState("");
  const [isResolvingAlert, setIsResolvingAlert] = React.useState(false);
  const [alertSeverityFilter, setAlertSeverityFilter] = React.useState("ALL");

  // Filters
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");
  const [typeFilter, setTypeFilter] = React.useState<string>("ALL");

  // Review / Decision Modal
  const [selectedTicket, setSelectedTicket] = React.useState<CredentialRequestItem | null>(null);
  const [reviewAction, setReviewAction] = React.useState<"APPROVE" | "REJECT">("APPROVE");
  const [itNotes, setItNotes] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [isSubmittingReview, setIsSubmittingReview] = React.useState(false);
  const [generatedAuthCode, setGeneratedAuthCode] = React.useState<string | null>(null);

  // New Ticket Modal (Self-service / internal escalation)
  const [newTicketModalOpen, setNewTicketModalOpen] = React.useState(false);
  const [ticketForm, setTicketForm] = React.useState({
    requesterName: "",
    requesterEmail: "",
    department: "Executive",
    requestType: "PASSWORD_RESET",
    priority: "MEDIUM",
    reason: "",
  });
  const [isSubmittingTicket, setIsSubmittingTicket] = React.useState(false);

  // Provision Account Form (Executive IT Onboarding Engine)
  const [provisionForm, setProvisionForm] = React.useState({
    fullName: "",
    email: "",
    targetDomain: "ops.dextaafrica.org",
    department: "OPERATIONS",
    primaryWorkspace: "operations",
    role: "ADMIN",
    seniorityLevel: "SENIOR",
    jobTitle: "Operations Manager",
    phone: "+234 800 000 0000",
    temporaryPassword: "",
    sendWelcomeEmail: true,
  });
  const [isProvisioning, setIsProvisioning] = React.useState(false);
  const [provisionSuccessCode, setProvisionSuccessCode] = React.useState<string | null>(null);
  const [provisionSuccessData, setProvisionSuccessData] = React.useState<{
    activationKey: string;
    activationUrl?: string;
    targetDomain: string;
    fullName: string;
    email: string;
    jobTitle: string;
  } | null>(null);

  // Inactivity Policy & Active Sessions State
  const [inactivityTimeout, setInactivityTimeout] = React.useState<number>(15);
  const [selectedTimeoutOption, setSelectedTimeoutOption] = React.useState<number>(15);
  const [isSavingInactivity, setIsSavingInactivity] = React.useState(false);
  const [liveSessions, setLiveSessions] = React.useState<any[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = React.useState(false);
  const [issuedKeys, setIssuedKeys] = React.useState<any[]>([]);
  const [isLoadingIssuedKeys, setIsLoadingIssuedKeys] = React.useState(false);

  const fetchInactivityPolicy = React.useCallback(async () => {
    try {
      const res = await fetch("/api/auth/inactivity-policy");
      if (res.ok) {
        const data = await res.json();
        if (data.timeoutMinutes) {
          setInactivityTimeout(data.timeoutMinutes);
          setSelectedTimeoutOption(data.timeoutMinutes);
        }
      }
    } catch {}
  }, []);

  const fetchLiveSessions = React.useCallback(async () => {
    setIsLoadingSessions(true);
    try {
      const res = await fetch("/api/it/sessions");
      if (res.ok) {
        const data = await res.json();
        setLiveSessions(data.sessions || []);
      }
    } catch {} finally {
      setIsLoadingSessions(false);
    }
  }, []);

  const handleSaveInactivity = async (newMinutes: number) => {
    setIsSavingInactivity(true);
    try {
      const res = await fetch("/api/auth/inactivity-policy", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timeoutMinutes: newMinutes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update inactivity policy");
      setInactivityTimeout(newMinutes);
      setSelectedTimeoutOption(newMinutes);
      toastSuccess(`Inactivity Auto-Logout updated to ${newMinutes} minutes across all portals.`);
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : "Failed to update policy");
    } finally {
      setIsSavingInactivity(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const res = await fetch(`/api/it/sessions?id=${sessionId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to revoke session");
      toastSuccess("Session revoked immediately.");
      fetchLiveSessions();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : "Failed to revoke session");
    }
  };

  const fetchRequests = React.useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await fetch("/api/it/credentials");
      if (!res.ok) throw new Error("Failed to load credential authorization requests");
      const data = await res.json();
      setRequests(data.requests || []);
      setStats(data.stats || { pendingCount: 0, approvedCount: 0, totalCount: 0 });
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : "Error connecting to IT service");
    } finally {
      setIsLoading(false);
    }
  }, [toastError]);

  const fetchAlerts = React.useCallback(async () => {
    try {
      const res = await fetch("/api/it/alerts");
      if (res.ok) {
        const data = await res.json();
        setAlerts(data.alerts || []);
        setAlertStats(data.stats || { openCount: 0, criticalCount: 0, totalCount: 0 });
      }
    } catch {
      // non-blocking
    }
  }, []);

  const fetchProductionReleases = React.useCallback(async () => {
    try {
      const res = await fetch("/api/it/production-approvals");
      if (res.ok) {
        const data = await res.json();
        setProductionReleases(data.requests || []);
        setReleaseStats(
          data.stats || { pendingCount: 0, approvedCount: 0, rejectedCount: 0, totalCount: 0 }
        );
        setIsSuperAdminRole(Boolean(data.isSuperAdmin));
      }
    } catch {
      // non-blocking
    }
  }, []);

  const fetchIssuedKeys = React.useCallback(async () => {
    setIsLoadingIssuedKeys(true);
    try {
      const res = await fetch("/api/it/provision");
      if (res.ok) {
        const data = await res.json();
        setIssuedKeys(data.issuedKeys || []);
      }
    } catch {
      // non-blocking
    } finally {
      setIsLoadingIssuedKeys(false);
    }
  }, []);

  React.useEffect(() => {
    fetchRequests();
    fetchAlerts();
    fetchInactivityPolicy();
    fetchLiveSessions();
    fetchProductionReleases();
    fetchIssuedKeys();

    // Live 15s monitor polling so IT sees new password change requests immediately
    const monitorInterval = setInterval(() => {
      fetchRequests();
      fetchAlerts();
    }, 15000);
    return () => clearInterval(monitorInterval);
  }, [fetchRequests, fetchAlerts, fetchInactivityPolicy, fetchLiveSessions, fetchProductionReleases, fetchIssuedKeys]);

  React.useEffect(() => {
    if (activeTab === "sessions") {
      fetchLiveSessions();
      fetchInactivityPolicy();
    } else if (activeTab === "production") {
      fetchProductionReleases();
    }
  }, [activeTab, fetchLiveSessions, fetchInactivityPolicy, fetchProductionReleases]);

  // Stage 1: Admin proposes production release
  const handleProposeRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingRelease(true);
    try {
      const res = await fetch("/api/it/production-approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(releaseForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit release proposal");
      toastSuccess(
        `Production release ticket #${data.request?.ticketNumber || "PRD"} staged for Super Admin authorization.`
      );
      setNewReleaseModalOpen(false);
      setReleaseForm({
        title: "",
        targetSystem: "Core Cloud API Cluster",
        riskLevel: "MEDIUM",
        justification: "",
        rollBackPlan: "",
        diffSummary: "",
      });
      fetchProductionReleases();
    } catch (err: any) {
      toastError(err.message || "Failed to submit release request");
    } finally {
      setIsSubmittingRelease(false);
    }
  };

  // Stage 2: Super Admin authorizes or rejects production release
  const handleDecideRelease = async (action: "APPROVE" | "REJECT") => {
    if (!selectedReleaseForReview) return;
    setIsDecidingRelease(true);
    try {
      const res = await fetch(`/api/it/production-approvals/${selectedReleaseForReview.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          notes: superAdminDecisionNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to finalize production decision");
      toastSuccess(
        action === "APPROVE"
          ? `Stage 2 Complete: Ticket #${selectedReleaseForReview.ticketNumber} deployed live to production! Initiator notified.`
          : `Ticket #${selectedReleaseForReview.ticketNumber} rejected.`
      );
      setSelectedReleaseForReview(null);
      setSuperAdminDecisionNotes("");
      fetchProductionReleases();
    } catch (err: any) {
      toastError(err.message || "Failed to finalize decision");
    } finally {
      setIsDecidingRelease(false);
    }
  };

  // Handle Review Submission (Grant Access / Reject)
  const handleSubmitReview = async () => {
    if (!selectedTicket) return;
    setIsSubmittingReview(true);
    try {
      const res = await fetch("/api/it/credentials", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedTicket.id,
          status: reviewAction === "APPROVE" ? "APPROVED" : "REJECTED",
          itNotes,
          newPassword: newPassword.trim() ? newPassword.trim() : undefined,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to process authorization request");
      }

      const data = await res.json();
      toastSuccess(
        reviewAction === "APPROVE"
          ? `Authorization granted for Ticket ${selectedTicket.ticketNumber}. Activation code issued.`
          : `Request ${selectedTicket.ticketNumber} rejected.`
      );

      if (data.request?.temporaryCode) {
        setGeneratedAuthCode(data.request.temporaryCode);
      } else {
        setSelectedTicket(null);
        setItNotes("");
        setNewPassword("");
      }

      fetchRequests();
      fetchIssuedKeys();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : "Review submission failed");
    } finally {
      setIsSubmittingReview(false);
    }
  };

  // Handle Provisioning New Account
  const handleProvisionAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!provisionForm.fullName.trim() || !provisionForm.email.trim()) {
      toastError("Full Name and Corporate Email are mandatory");
      return;
    }

    setIsProvisioning(true);
    try {
      const res = await fetch("/api/it/provision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(provisionForm),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Account provisioning failed");
      }

      const code = data.activationKey || data.user?.activationKey || provisionForm.temporaryPassword;
      toastSuccess(`Account successfully provisioned for ${provisionForm.fullName}! Activation key issued.`);
      setProvisionSuccessCode(code);
      setProvisionSuccessData({
        activationKey: code,
        activationUrl: data.activationUrl,
        targetDomain: provisionForm.targetDomain,
        fullName: provisionForm.fullName,
        email: provisionForm.email,
        jobTitle: provisionForm.jobTitle,
      });

      setProvisionForm({
        fullName: "",
        email: "",
        targetDomain: "ops.dextaafrica.org",
        department: "OPERATIONS",
        primaryWorkspace: "operations",
        role: "ADMIN",
        seniorityLevel: "SENIOR",
        jobTitle: "Operations Manager",
        phone: "+234 800 000 0000",
        temporaryPassword: "",
        sendWelcomeEmail: true,
      });
      fetchRequests();
      fetchIssuedKeys();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : "Failed to provision account");
    } finally {
      setIsProvisioning(false);
    }
  };

  // Handle New Ticket Submission
  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketForm.requesterEmail || !ticketForm.reason) {
      toastError("Email and reason are mandatory");
      return;
    }

    setIsSubmittingTicket(true);
    try {
      const res = await fetch("/api/it/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ticketForm),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to submit credential request");
      }

      const data = await res.json();
      toastSuccess(`Security ticket ${data.request?.ticketNumber} logged for IT review`);
      setNewTicketModalOpen(false);
      setTicketForm({
        requesterName: "",
        requesterEmail: "",
        department: "Executive",
        requestType: "PASSWORD_RESET",
        priority: "MEDIUM",
        reason: "",
      });
      fetchRequests();
      fetchIssuedKeys();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : "Failed to create security ticket");
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  // Resolve Policy Alert
  const handleResolveAlert = async (status: "RESOLVED" | "INVESTIGATING" | "DISMISSED") => {
    if (!selectedAlert) return;
    setIsResolvingAlert(true);
    try {
      const res = await fetch("/api/it/alerts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedAlert.id,
          status,
          resolutionNotes: alertResolutionNotes,
        }),
      });

      if (!res.ok) throw new Error("Failed to update security alert");
      toastSuccess(`Policy alert marked as ${status}`);
      setSelectedAlert(null);
      setAlertResolutionNotes("");
      fetchAlerts();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : "Error resolving alert");
    } finally {
      setIsResolvingAlert(false);
    }
  };

  // Trigger test policy violation watchdog alert
  const handleTriggerWatchdogTest = async () => {
    try {
      const res = await fetch("/api/it/alerts/test", { method: "POST" });
      if (res.ok) {
        toastSuccess("Simulated boundary breach recorded in Policy Watchdog queue");
        fetchAlerts();
      }
    } catch {
      toastError("Could not trigger watchdog test");
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toastSuccess("Authorization key copied to clipboard");
  };

  const filteredRequests = requests.filter((req) => {
    const matchesSearch =
      req.ticketNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.requesterName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.requesterEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.department.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "ALL" || req.status === statusFilter;
    const matchesType = typeFilter === "ALL" || req.requestType === typeFilter;
    return matchesSearch && matchesStatus && matchesType;
  });

  const filteredAlerts = alerts.filter((a) => {
    return alertSeverityFilter === "ALL" || a.severity === alertSeverityFilter;
  });

  return (
    <div className="w-full min-w-0 space-y-8 animate-fade-in">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-500 border border-red-500/20">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                IT Security & Access Governance
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Staff account provisioning, privileged role governance, and policy violation watchdog monitoring.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              fetchRequests();
      fetchIssuedKeys();
              fetchAlerts();
            }}
            className="flex items-center gap-2 border-slate-200 dark:border-white/10"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Refresh Queue</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setNewTicketModalOpen(true)}
            className="flex items-center gap-2 border-slate-200 dark:border-white/10"
          >
            <ShieldAlert className="h-4 w-4" />
            <span>Submit Security Ticket</span>
          </Button>

          <Button
            size="sm"
            onClick={() => setActiveTab("provision")}
            className="flex items-center gap-2 bg-[#ED2618] hover:bg-[#d02013] text-white shadow-sm font-bold"
          >
            <KeyRound className="h-4 w-4" />
            <span>Issue IT Access Key</span>
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-red-500/20 bg-red-500/[0.04] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider uppercase text-red-700 dark:text-red-400">
              Pending Authorization
            </span>
            <div className="relative flex h-3 w-3">
              {stats.pendingCount > 0 && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#ED2618] opacity-75"></span>
              )}
              <span className="relative inline-flex rounded-full h-3 w-3 bg-[#ED2618]"></span>
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {stats.pendingCount}
            </span>
            <span className="text-xs text-red-700 dark:text-red-400/90 font-medium">
              awaiting IT grant
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Credential rotation & password change tickets
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider uppercase text-emerald-700 dark:text-emerald-400">
              Granted & Authorized
            </span>
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {stats.approvedCount}
            </span>
            <span className="text-xs text-emerald-700 dark:text-emerald-400/90 font-medium">
              verified keys issued
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Users set preferred personal passwords
          </p>
        </div>

        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider uppercase text-rose-700 dark:text-rose-400">
              Policy Violations & Alerts
            </span>
            <div className="relative flex h-3 w-3">
              {alertStats.openCount > 0 && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75"></span>
              )}
              <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-600"></span>
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {alertStats.openCount}
            </span>
            <span className="text-xs text-rose-700 dark:text-rose-400 font-medium">
              {alertStats.criticalCount > 0 ? `${alertStats.criticalCount} Critical` : "Active incidents"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Automated corporate policy watchdog feed
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider uppercase text-slate-500 dark:text-slate-400">
              Access Governance
            </span>
            <Terminal className="h-5 w-5 text-red-500" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {stats.totalCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              tickets tracked
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Immutable audit trail across all operations
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200/80 dark:border-white/[0.08] overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab("requests")}
          className={`relative pb-3 text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap ${
            activeTab === "requests"
              ? "text-[#ED2618] border-b-2 border-[#ED2618]"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
          }`}
        >
          <Lock className="h-4 w-4" />
          <span>Credential Requests & Authorizations</span>
          {stats.pendingCount > 0 && (
            <span className="ml-1 rounded-full bg-red-500/10 text-red-700 dark:text-red-400 px-2 py-0.5 text-xs font-bold border border-red-500/20">
              {stats.pendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("provision")}
          className={`relative pb-3 text-sm font-semibold transition-colors flex items-center gap-2 ml-4 whitespace-nowrap ${
            activeTab === "provision"
              ? "text-[#ED2618] border-b-2 border-[#ED2618]"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
          }`}
        >
          <KeyRound className="h-4 w-4" />
          <span>IT Access Keys &amp; Onboarding</span>
          {issuedKeys.length > 0 && (
            <span className="ml-1 rounded-full bg-red-500/10 text-[#ED2618] px-2 py-0.5 text-xs font-bold border border-red-500/20">
              {issuedKeys.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("alerts")}
          className={`relative pb-3 text-sm font-semibold transition-colors flex items-center gap-2 ml-4 whitespace-nowrap ${
            activeTab === "alerts"
              ? "text-[#ED2618] border-b-2 border-[#ED2618]"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          <span>Policy Watchdog & Violations</span>
          {alertStats.openCount > 0 && (
            <span className="ml-1 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-400 px-2 py-0.5 text-xs font-bold border border-rose-500/20">
              {alertStats.openCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("sessions")}
          className={`relative pb-3 text-sm font-semibold transition-colors flex items-center gap-2 ml-4 whitespace-nowrap ${
            activeTab === "sessions"
              ? "text-[#ED2618] border-b-2 border-[#ED2618]"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
          }`}
        >
          <EyeOff className="h-4 w-4" />
          <span>Zero-Dashboard Access Policy</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("production")}
          className={`relative pb-3 text-sm font-semibold transition-colors flex items-center gap-2 ml-4 whitespace-nowrap ${
            activeTab === "production"
              ? "text-[#ED2618] border-b-2 border-[#ED2618]"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
          }`}
        >
          <Cpu className="h-4 w-4" />
          <span>2-Level Production Approvals</span>
          {releaseStats.pendingCount > 0 && (
            <span className="ml-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 px-2 py-0.5 text-xs font-bold border border-amber-500/20">
              {releaseStats.pendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("dashboards")}
          className={`relative pb-3 text-sm font-semibold transition-colors flex items-center gap-2 ml-4 whitespace-nowrap ${
            activeTab === "dashboards"
              ? "text-[#ED2618] border-b-2 border-[#ED2618]"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span>Dashboard Provisioning & Signatures</span>
        </button>
      </div>

      {/* TAB 1: Credential Requests Queue */}
      {activeTab === "requests" && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search ticket #, staff name, email or department..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 text-sm"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Filter by request status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING">Pending Authorization</option>
                <option value="APPROVED">Approved / Issued</option>
                <option value="REJECTED">Rejected</option>
              </select>

              <select
                aria-label="Filter by request type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="ALL">All Types</option>
                <option value="PASSWORD_RESET">Password Reset</option>
                <option value="ACCOUNT_PROVISION">Account Provision</option>
                <option value="MFA_RESET">MFA Reset</option>
                <option value="ROLE_ELEVATION">Role Elevation</option>
              </select>
            </div>
          </div>

          {/* Requests Table */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] overflow-hidden shadow-sm">
            {isLoading ? (
              <div className="p-12 text-center">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto text-slate-400 mb-3" />
                <p className="text-sm text-slate-500">Loading IT security queue...</p>
              </div>
            ) : filteredRequests.length === 0 ? (
              <div className="p-12 text-center">
                <ShieldCheck className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
                <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
                  No credential authorization tickets found
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  All employee password changes and security authorizations are up to date.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[750px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-white/[0.06] bg-slate-50/50 dark:bg-white/[0.02] text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3.5 px-4">Ticket</th>
                      <th className="py-3.5 px-4">Requester</th>
                      <th className="py-3.5 px-4">Request Type</th>
                      <th className="py-3.5 px-4">Priority</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Submitted</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.04] text-sm">
                    {filteredRequests.map((req) => (
                      <tr
                        key={req.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-xs text-slate-900 dark:text-white bg-slate-100 dark:bg-white/10 px-2 py-1 rounded-md">
                              {req.ticketNumber}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-900 dark:text-white">
                              {req.requesterName}
                            </span>
                            <span className="text-xs text-slate-500">
                              {req.requesterEmail} • {req.department}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                            {req.requestType === "PASSWORD_RESET" && <KeyRound className="h-3 w-3 text-[#ED2618]" />}
                            {req.requestType === "ACCOUNT_PROVISION" && <UserPlus className="h-3 w-3 text-indigo-500" />}
                            {req.requestType === "MFA_RESET" && <Fingerprint className="h-3 w-3 text-red-500" />}
                            {req.requestType === "ROLE_ELEVATION" && <Lock className="h-3 w-3 text-purple-500" />}
                            {req.requestType.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-xs font-bold tracking-wide uppercase ${
                              req.priority === "URGENT"
                                ? "bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/20"
                                : req.priority === "HIGH"
                                ? "bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20"
                                : "bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {req.priority}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                              req.status === "PENDING"
                                ? "bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/20"
                                : req.status === "APPROVED" || req.status === "FULFILLED"
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                                : "bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20"
                            }`}
                          >
                            {req.status === "PENDING" && <Clock className="h-3 w-3 animate-pulse" />}
                            {req.status === "APPROVED" && <CheckCircle2 className="h-3 w-3" />}
                            {req.status === "REJECTED" && <XCircle className="h-3 w-3" />}
                            {req.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                          {formatDate(req.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {req.status === "PENDING" ? (
                            <Button
                              size="sm"
                              onClick={() => {
                                setSelectedTicket(req);
                                setReviewAction("APPROVE");
                                setItNotes("");
                                setNewPassword("");
                                setGeneratedAuthCode(null);
                              }}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 px-3 font-medium shadow-sm"
                            >
                              <Unlock className="h-3.5 w-3.5 mr-1" />
                              Review & Authorize
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedTicket(req);
                                setReviewAction("APPROVE");
                                setItNotes(req.itNotes || "");
                                setGeneratedAuthCode(req.temporaryCode || null);
                              }}
                              className="text-xs h-8 px-2.5 border-slate-200 dark:border-white/10"
                            >
                              <Eye className="h-3.5 w-3.5 mr-1" />
                              View Audit
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Provision Staff Account Form (Executive IT Onboarding Engine) */}
      {activeTab === "provision" && (
        <div className="max-w-4xl rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-white/[0.08] pb-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ED2618]/10 text-[#ED2618] border border-[#ED2618]/20 shadow-sm">
                <UserPlus className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                    Create Team Profile &amp; Login Credentials
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-500/20 text-[#ED2618] text-[10px] font-bold">
                    Admin Provisioned
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Create a staff member&apos;s profile, assign their dedicated role dashboard, and share their login details directly. No separate sign-up required.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Live IT Monitor Active</span>
            </div>
          </div>

          {/* Success Banner */}
          {provisionSuccessData && (
            <div className="p-5 rounded-2xl bg-emerald-500/10 border-2 border-emerald-500/30 text-slate-900 dark:text-white space-y-3 animate-fade-in">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <span>Account Ready: {provisionSuccessData.fullName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const loginUrl =
                      provisionSuccessData.targetDomain === "admin.dextafrica.org"
                        ? `${window.location.origin}/login`
                        : `${window.location.origin}/ops/login`;
                    const msg = `Dexta Africa Login Details\nEmail: ${provisionSuccessData.email}\nTemporary Password: ${provisionSuccessData.activationKey}\nSign In: ${loginUrl}`;
                    copyToClipboard(msg);
                    toastSuccess("Login Details Copied", "Ready to paste and share with your colleague.");
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Login Details to Share</span>
                </button>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300">
                Share the email and temporary password below with <strong>{provisionSuccessData.fullName}</strong> ({provisionSuccessData.jobTitle}). They can sign in directly and request a password change anytime.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-xl bg-white dark:bg-black/40 border border-emerald-500/30 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                    Temporary Login Password
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-base font-black text-[#ED2618] tracking-widest select-all">
                      {provisionSuccessData.activationKey}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        copyToClipboard(provisionSuccessData.activationKey);
                        toastSuccess("Key Copied to clipboard");
                      }}
                      className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      title="Copy Key"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white dark:bg-black/40 border border-emerald-500/30 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                    Onboarding Portal Link
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-300 truncate max-w-[220px]">
                      {provisionSuccessData.activationUrl || "ops.dextaafrica.org/register"}
                    </span>
                    <div className="flex items-center gap-1">
                      {provisionSuccessData.activationUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            copyToClipboard(provisionSuccessData.activationUrl!);
                            toastSuccess("Direct link copied to clipboard");
                          }}
                          className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
                          title="Copy Link"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                      )}
                      {provisionSuccessData.activationUrl && (
                        <a
                          href={provisionSuccessData.activationUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1 rounded text-[#ED2618] hover:opacity-80"
                          title="Open Link"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Activation instructions dispatched to employee via Mailpit &bull; SMTP</span>
                </span>
                <a
                  href="http://localhost:8025"
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-[#ED2618] hover:underline flex items-center gap-1"
                >
                  <span>Open Mailpit Inbox</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          )}

          <form onSubmit={handleProvisionAccount} className="space-y-5">
            {/* 1. Target Workspace Domain Selection */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Target Workspace Domain *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    id: "ops.dextaafrica.org",
                    title: "Operations Workspace",
                    sub: "ops.dextaafrica.org",
                    dept: "OPERATIONS",
                    defaultRole: "Operations Manager",
                    icon: HardHat,
                  },
                  {
                    id: "admin.dextafrica.org",
                    title: "Systems IT Command",
                    sub: "admin.dextafrica.org",
                    dept: "IT",
                    defaultRole: "Systems Security Architect",
                    icon: Cpu,
                  },
                  {
                    id: "dextafrica.org",
                    title: "Corporate Executive",
                    sub: "dextafrica.org",
                    dept: "EXECUTIVE",
                    defaultRole: "General Manager",
                    icon: Landmark,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  const isSelected = provisionForm.targetDomain === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setProvisionForm({
                          ...provisionForm,
                          targetDomain: item.id,
                          department: item.dept,
                          jobTitle: item.defaultRole,
                        })
                      }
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
                              : "bg-slate-100 dark:bg-white/10 text-slate-500"
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        {isSelected && <CheckCircle2 className="h-4 w-4 text-[#ED2618]" />}
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </h4>
                      <p className="text-[10px] text-slate-400 font-mono truncate">
                        {item.sub}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Employee Identity Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Full Legal Name *
                </label>
                <Input
                  required
                  placeholder="e.g. Ogba Peter"
                  value={provisionForm.fullName}
                  onChange={(e) => setProvisionForm({ ...provisionForm, fullName: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Corporate Work Email *
                </label>
                <Input
                  type="email"
                  required
                  placeholder="e.g. peter.ogba@dextaafrica.com"
                  value={provisionForm.email}
                  onChange={(e) => setProvisionForm({ ...provisionForm, email: e.target.value })}
                />
              </div>
            </div>

            {/* 3. Job Role & Department Hierarchy */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Official Job Role *
                </label>
                <select
                  value={provisionForm.jobTitle}
                  onChange={(e) => setProvisionForm({ ...provisionForm, jobTitle: e.target.value })}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 text-xs font-medium text-slate-900 dark:text-white"
                >
                  <optgroup label="Operations Leadership & Management">
                    <option value="Operations Manager">Operations Manager</option>
                    <option value="General Manager">General Manager</option>
                    <option value="Chief Executive Officer (CEO)">Chief Executive Officer (CEO)</option>
                    <option value="Director of Operations">Director of Operations</option>
                    <option value="Site Operations Lead">Site Operations Lead</option>
                  </optgroup>
                  <optgroup label="Site Engineering & Field Execution">
                    <option value="Lead Supervising Engineer">Lead Supervising Engineer</option>
                    <option value="Project Civil Engineer">Project Civil Engineer</option>
                    <option value="Site Operations Officer">Site Operations Officer</option>
                    <option value="Logistics & Fleet Coordinator">Logistics & Fleet Coordinator</option>
                    <option value="Health, Safety & Environment (HSE) Officer">HSE Officer</option>
                    <option value="Materials & Procurement Lead">Materials & Procurement Lead</option>
                  </optgroup>
                  <optgroup label="Corporate, Commercial & Admin">
                    <option value="Administrative Officer">Administrative Officer</option>
                    <option value="Sales & Commercial Lead">Sales & Commercial Lead</option>
                    <option value="Human Resources (HR) Lead">Human Resources (HR) Lead</option>
                    <option value="Finance & Site Budget Controller">Finance Controller</option>
                  </optgroup>
                  <optgroup label="Systems & Technology">
                    <option value="Systems Security Architect">Systems Security Architect</option>
                    <option value="Systems Administrator">Systems Administrator</option>
                    <option value="Cloud Infrastructure Engineer">Cloud Infrastructure Engineer</option>
                  </optgroup>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Directorate / Department *
                </label>
                <select
                  value={provisionForm.department}
                  onChange={(e) => {
                    const dept = e.target.value;
                    const wsMap: Record<string, string> = {
                      HR: "hr",
                      FINANCE: "finance",
                      IT: "systems",
                      COMMERCIAL: "crm",
                      EXECUTIVE: "executive",
                      OPERATIONS: "operations",
                    };
                    setProvisionForm({
                      ...provisionForm,
                      department: dept,
                      primaryWorkspace: wsMap[dept] || "operations",
                    });
                  }}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 text-xs font-medium text-slate-900 dark:text-white"
                >
                  <option value="OPERATIONS">OPERATIONS</option>
                  <option value="EXECUTIVE">EXECUTIVE</option>
                  <option value="IT">IT &amp; SECURITY</option>
                  <option value="HR">HR DEPARTMENT</option>
                  <option value="FINANCE">FINANCE</option>
                  <option value="COMMERCIAL">COMMERCIAL / SALES</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Role Level *
                </label>
                <select
                  value={provisionForm.seniorityLevel}
                  onChange={(e) => setProvisionForm({ ...provisionForm, seniorityLevel: e.target.value })}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 text-xs font-medium text-slate-900 dark:text-white"
                >
                  <option value="SENIOR">Senior Department Lead</option>
                  <option value="EXECUTIVE">Executive Leadership</option>
                  <option value="MID">Mid-Level Specialist</option>
                  <option value="JUNIOR">Team Associate</option>
                </select>
              </div>
            </div>

            {/* Unique Role-Based Dashboard Target */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Role Dashboard Access *
              </label>
              <select
                value={provisionForm.primaryWorkspace}
                onChange={(e) => setProvisionForm({ ...provisionForm, primaryWorkspace: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="operations">Operations &amp; Projects Desk</option>
                <option value="hr">People &amp; HR Command Center</option>
                <option value="crm">Sales &amp; CRM Pipeline Desk</option>
                <option value="clan">Dexta Clan Academy Desk</option>
                <option value="finance">Finance &amp; Treasury Desk</option>
                <option value="executive">Executive Leadership Suite</option>
                <option value="systems">IT Administration Desk</option>
              </select>
            </div>

            {/* 4. Phone & Activation Key */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Direct Mobile Phone
                </label>
                <Input
                  type="tel"
                  placeholder="+234 800 000 0000"
                  value={provisionForm.phone}
                  onChange={(e) => setProvisionForm({ ...provisionForm, phone: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Temporary Login Password *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const randomCode = `DXT-${Math.floor(1000 + Math.random() * 9000)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
                      setProvisionForm({ ...provisionForm, temporaryPassword: randomCode });
                    }}
                    className="text-[11px] font-bold text-[#ED2618] hover:underline"
                  >
                    Generate Password
                  </button>
                </div>
                <Input
                  type="text"
                  required
                  placeholder="e.g. DXT-8492-K9LP"
                  value={provisionForm.temporaryPassword}
                  onChange={(e) =>
                    setProvisionForm({ ...provisionForm, temporaryPassword: e.target.value })
                  }
                  className="font-mono text-xs"
                />
              </div>
            </div>

            {/* 5. Automated Email Notification Checkbox */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-[#ED2618]" />
                <div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    Dispatch Automated Onboarding Welcome Email
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Sends activation key &amp; direct onboarding URL to employee inbox via Mailpit / SMTP.
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={provisionForm.sendWelcomeEmail}
                onChange={(e) => setProvisionForm({ ...provisionForm, sendWelcomeEmail: e.target.checked })}
                className="h-4 w-4 rounded accent-[#ED2618] cursor-pointer"
              />
            </div>

            {/* 6. Submit Button */}
            <div className="pt-4 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between">
              <div className="text-xs text-slate-500 font-mono">
                Assigned: <strong className="text-slate-900 dark:text-white">{provisionForm.targetDomain}</strong> &bull; {provisionForm.department}
              </div>

              <Button
                type="submit"
                disabled={isProvisioning}
                className="bg-[#ED2618] hover:bg-[#d02013] text-white px-6 font-bold shadow-md shadow-red-500/20"
              >
                {isProvisioning ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                    Generating Access Key...
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4 mr-2" />
                    Create Account &amp; Generate Login Details
                  </>
                )}
              </Button>
            </div>
          </form>

          {/* Issued IT Access Keys Registry */}
          <div className="pt-6 border-t border-slate-100 dark:border-white/[0.08] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Pending IT Access Keys ({issuedKeys.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Share the access key and setup link with your team member so they can activate their dedicated role dashboard.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchIssuedKeys}
                className="text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isLoadingIssuedKeys ? "animate-spin" : ""}`} />
                Refresh Keys
              </Button>
            </div>

            {issuedKeys.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-white/10 p-6 text-center text-xs text-slate-500">
                No pending IT Access Keys. Use the form above to generate an access key for HR, Finance, Sales, or Operations staff.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {issuedKeys.map((item) => {
                  const setupLink = `${typeof window !== "undefined" ? window.location.origin : ""}/register?action=activate&email=${encodeURIComponent(item.email)}&key=${encodeURIComponent(item.activationKey || "")}`;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {item.fullName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{item.email}</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-bold shrink-0">
                          Pending Activation
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>{item.jobTitle || item.department}</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {item.dashboardLabel}
                        </span>
                      </div>

                      {item.activationKey && (
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-white/10">
                          <span className="font-mono text-xs font-black text-[#ED2618] tracking-wider select-all">
                            {item.activationKey}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => copyToClipboard(item.activationKey)}
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 text-[11px] font-bold text-slate-700 dark:text-white hover:border-[#ED2618] transition-colors cursor-pointer"
                            >
                              Copy Key
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(setupLink);
                                toastSuccess("Setup link copied to clipboard");
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#ED2618] text-white text-[11px] font-bold hover:bg-[#d02013] transition-colors cursor-pointer"
                            >
                              Copy Setup Link
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Policy Violations & Watchdog Alerts Feed */}
      {activeTab === "alerts" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-2xl bg-rose-500/[0.04] border border-rose-500/20">
            <div>
              <h3 className="text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4" />
                Active Company Policy Watchdog Engine
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Automatically detects unwanted operations, boundary breaches, and policy violations against corporate regulations.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleTriggerWatchdogTest}
                className="text-xs border-rose-500/30 text-rose-600 hover:bg-rose-500/10"
              >
                <Flame className="h-3.5 w-3.5 mr-1" />
                Simulate Watchdog Breach
              </Button>
              <select
                aria-label="Filter alerts by severity"
                value={alertSeverityFilter}
                onChange={(e) => setAlertSeverityFilter(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                <option value="ALL">All Severities</option>
                <option value="CRITICAL">Critical Breaches</option>
                <option value="WARNING">Warnings</option>
                <option value="INFO">Informational</option>
              </select>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] overflow-hidden shadow-sm">
            {filteredAlerts.length === 0 ? (
              <div className="p-12 text-center">
                <CheckCircle2 className="h-10 w-10 mx-auto text-emerald-500 mb-3" />
                <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
                  Zero Open Policy Violations
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  All user activity and operations conform to company governance policies.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[750px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-white/[0.06] bg-slate-50/50 dark:bg-white/[0.02] text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3.5 px-4">Severity</th>
                      <th className="py-3.5 px-4">Incident Title</th>
                      <th className="py-3.5 px-4">Suspected Actor</th>
                      <th className="py-3.5 px-4">Target Resource</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Detected</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.04] text-sm">
                    {filteredAlerts.map((alert) => (
                      <tr
                        key={alert.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-bold ${
                              alert.severity === "CRITICAL" || alert.severity === "BREACH_ATTEMPT"
                                ? "bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/20"
                                : alert.severity === "WARNING"
                                ? "bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20"
                                : "bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20"
                            }`}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            {alert.severity}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {alert.title}
                            </span>
                            <span className="text-xs text-slate-500 line-clamp-1">
                              {alert.description}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-400 font-mono">
                          {alert.actorEmail || "Anonymous / External"}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-500">
                          {alert.targetResource || "General System"}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-xs font-semibold ${
                              alert.status === "OPEN"
                                ? "bg-red-500/10 text-red-700 dark:text-red-400"
                                : alert.status === "INVESTIGATING"
                                ? "bg-rose-500/10 text-rose-700 dark:text-rose-400"
                                : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            }`}
                          >
                            {alert.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                          {formatDate(alert.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedAlert(alert);
                              setAlertResolutionNotes(alert.resolutionNotes || "");
                            }}
                            className="text-xs h-8 border-slate-200 dark:border-white/10"
                          >
                            <Eye className="h-3.5 w-3.5 mr-1" />
                            Investigate
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Enterprise Inactivity Timeout & Session Governance */}
      {activeTab === "sessions" && (
        <div className="space-y-6">
          {/* Section 1: Inactivity Policy Control Card */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] p-6 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-white/[0.06] pb-5">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-100 dark:bg-red-500/15 text-[#ED2618] border border-red-200 dark:border-red-500/25">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Global Session Inactivity &amp; Auto-Logout Policy
                  </h3>
                  <p className="text-xs text-slate-500">
                    Enforced by backend session verification and real-time client heartbeat across all portals
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">Active Threshold:</span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-1 text-xs font-bold text-[#ED2618] dark:text-red-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#ED2618] animate-pulse" />
                  {inactivityTimeout} Minutes Inactivity
                </span>
              </div>
            </div>

            {/* Inactivity Threshold Tier Options */}
            <div className="space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Select Enterprise Inactivity Timeout Threshold
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  {
                    minutes: 5,
                    title: "5 Minutes",
                    badge: "High Security",
                    desc: "Optimal for high-risk field sites & public workstations",
                  },
                  {
                    minutes: 15,
                    title: "15 Minutes",
                    badge: "Recommended",
                    desc: "Standard corporate policy for balance of security & productivity",
                  },
                  {
                    minutes: 30,
                    title: "30 Minutes",
                    badge: "Extended Ops",
                    desc: "Recommended for operations desks managing live site dispatches",
                  },
                  {
                    minutes: 60,
                    title: "60 Minutes",
                    badge: "Supervisory",
                    desc: "For command center wallboards and executive oversight suites",
                  },
                ].map((tier) => {
                  const isSelected = selectedTimeoutOption === tier.minutes;
                  return (
                    <button
                      key={tier.minutes}
                      type="button"
                      onClick={() => setSelectedTimeoutOption(tier.minutes)}
                      className={`p-4 rounded-xl border text-left transition-all cursor-pointer relative ${
                        isSelected
                          ? "border-[#ED2618] bg-red-50/70 dark:bg-red-500/10 ring-1 ring-[#ED2618]"
                          : "border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] hover:border-slate-300 dark:hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {tier.title}
                        </span>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                            isSelected
                              ? "bg-red-200/80 dark:bg-red-500/20 text-[#ED2618] dark:text-red-300"
                              : "bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {tier.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {tier.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-[#ED2618] shrink-0" />
                <span>
                  Includes 60-second in-app grace period countdown before auto-signing out.
                </span>
              </div>

              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => handleSaveInactivity(selectedTimeoutOption)}
                isLoading={isSavingInactivity}
                leftIcon={<RefreshCw className="h-4 w-4" />}
                className="bg-[#ED2618] hover:bg-[#c91e12] text-xs font-bold"
              >
                Save &amp; Apply Policy Across All Portals
              </Button>
            </div>
          </div>

          {/* Section 2: Live Active Sessions Monitor */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300">
                  <Fingerprint className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Live Active User Sessions &amp; Idle Watchdog
                  </h4>
                  <p className="text-xs text-slate-500">
                    {liveSessions.length} active sessions tracked across ops.dextaafrica.org and admin.dextafrica.org
                  </p>
                </div>
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={fetchLiveSessions}
                isLoading={isLoadingSessions}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                className="text-xs"
              >
                Refresh Sessions
              </Button>
            </div>

            {liveSessions.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No active sessions found.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-white/[0.03] text-slate-500 border-b border-slate-200/80 dark:border-white/[0.08]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">User &amp; Department</th>
                      <th className="px-4 py-3 font-semibold">IP &amp; Device</th>
                      <th className="px-4 py-3 font-semibold">Last Active</th>
                      <th className="px-4 py-3 font-semibold">Inactivity Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                    {liveSessions.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.01]">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {s.user?.fullName || "Active User"}
                            {s.isCurrent && (
                              <span className="ml-2 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                                This Device
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {s.user?.email} &bull; {s.user?.department || "OPERATIONS"}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {s.ipAddress || "127.0.0.1"}
                          </span>
                          <p className="text-[10px] text-slate-400 truncate max-w-[200px]">
                            {s.userAgent || "Desktop Browser"}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                          {s.inactiveMinutes === 0
                            ? "Active just now"
                            : `${s.inactiveMinutes} min${s.inactiveMinutes > 1 ? "s" : ""} ago`}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              s.isIdle
                                ? "bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300"
                                : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                s.isIdle ? "bg-slate-400" : "bg-emerald-500 animate-pulse"
                              }`}
                            />
                            {s.isIdle ? `Idle (${s.remainingMinutes}m left)` : "Actively Working"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {!s.isCurrent && (
                            <button
                              type="button"
                              onClick={() => handleRevokeSession(s.id)}
                              className="text-xs font-bold text-red-500 hover:text-red-700 hover:underline cursor-pointer"
                            >
                              Terminate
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

          {/* Section 3: Architecture & Privacy Isolation Boundaries */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10">
                  <EyeOff className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Zero-Access User Dashboard Boundary
                  </h3>
                  <p className="text-xs text-slate-500">
                    Strict cryptographic and architectural isolation
                  </p>
                </div>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                In strict accordance with Dexta Africa privacy rules, the IT department manages credentials and security, but **IT personnel have zero access to private user dashboards**.
              </p>

              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span><strong>No Payroll &amp; Document Access:</strong> IT is restricted from browsing private HR staff contracts, tax returns, or executive reviews.</span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span><strong>No Deal Memo Snooping:</strong> IT cannot view investor conversations or confidential real estate escrow memos.</span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span><strong>Automated Inactivity Revocation:</strong> Inactive sessions are cleared from the database immediately when the threshold expires.</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                  <Fingerprint className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Two-Factor Authentication &amp; Hardware Security
                  </h3>
                  <p className="text-xs text-slate-500">
                    Time-based OTP &amp; Inactivity Guard Integration
                  </p>
                </div>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Every staff member with Administrative privileges enforces hardware-backed TOTP verification. IT retains full capability to revoke compromised sessions remotely in case of device loss.
              </p>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/[0.06] flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-800 dark:text-white">Zero External Cloud Leakage</span>
                  <p className="text-xs text-slate-500">All credentials and session records remain isolated in dedicated database storage.</p>
                </div>
                <Badge variant="success" className="text-xs">Active</Badge>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: 2-Level Production Approvals Gate */}
      {activeTab === "production" && (
        <div className="space-y-6">
          {/* Header Action Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-zinc-900 via-slate-900 to-black border border-slate-200/80 dark:border-white/[0.08] shadow-lg">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-mono uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/20 font-bold">
                  2-STAGE RELEASE GATE
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  Production Infrastructure Governance
                </span>
              </div>
              <h3 className="text-xl font-bold text-white">
                Production Release Control & Dual-Key Authorization
              </h3>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                Stage 1: System Admin drafts code diff, target cluster, and automated rollback plan.
                Stage 2: Super Admin reviews change impact and authorizes live deployment. The initiating Admin is instantly notified.
              </p>
            </div>

            <Button
              onClick={() => setNewReleaseModalOpen(true)}
              className="bg-[#ED2618] hover:bg-[#d02013] text-white self-start sm:self-auto shrink-0 shadow-lg shadow-red-600/20"
            >
              <Cpu className="h-4 w-4 mr-1.5" />
              Propose Production Release
            </Button>
          </div>

          {/* Statistics Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] shadow-sm">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Awaiting Super Admin</span>
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-2xl font-bold font-mono text-amber-500">
                {releaseStats.pendingCount}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Stage 1 Staged • Pending final key</p>
            </div>

            <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] shadow-sm">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Live In Production</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-2xl font-bold font-mono text-emerald-500">
                {releaseStats.approvedCount}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Stage 2 Authorized & Deployed</p>
            </div>

            <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] shadow-sm">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Declined / Re-Staged</span>
                <XCircle className="w-4 h-4 text-rose-500" />
              </div>
              <div className="text-2xl font-bold font-mono text-slate-700 dark:text-slate-300">
                {releaseStats.rejectedCount}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Returned for revisions</p>
            </div>

            <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] shadow-sm">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Rollback Compliance</span>
                <ShieldCheck className="w-4 h-4 text-blue-500" />
              </div>
              <div className="text-2xl font-bold font-mono text-blue-500">
                100.0%
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Zero unverified live rollouts</p>
            </div>
          </div>

          {/* Release Queue Table */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] overflow-hidden shadow-sm">
            <div className="p-4 border-b border-slate-200/60 dark:border-white/[0.06] flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Production Deployment Queue
                </h4>
                <p className="text-xs text-slate-500">
                  Dual-gate authorization registry for all live cloud workloads.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchProductionReleases}
                className="text-xs"
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1" />
                Refresh
              </Button>
            </div>

            {productionReleases.length === 0 ? (
              <div className="p-12 text-center">
                <Cpu className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
                <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
                  No Production Releases in Flight
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  All production clusters are stable. Use &quot;Propose Production Release&quot; when deploying new features or infrastructure patches.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-white/[0.02] text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200/60 dark:border-white/[0.06]">
                    <tr>
                      <th className="px-5 py-3">Ticket / Release Title</th>
                      <th className="px-4 py-3">Target Workload</th>
                      <th className="px-4 py-3">Initiating Admin</th>
                      <th className="px-4 py-3">Risk Assessment</th>
                      <th className="px-4 py-3">Release Stage</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                    {productionReleases.map((rel) => (
                      <tr
                        key={rel.id}
                        className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <td className="px-5 py-4">
                          <div className="font-mono text-[11px] font-bold text-red-600 dark:text-red-400">
                            {rel.ticketNumber}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white text-xs mt-0.5">
                            {rel.title}
                          </div>
                          <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                            {rel.justification}
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          <span className="font-mono text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-white/[0.05] px-2 py-1 rounded">
                            {rel.targetSystem}
                          </span>
                        </td>

                        <td className="px-4 py-4">
                          <div className="text-slate-800 dark:text-slate-200 font-medium">
                            {rel.adminName}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {rel.adminEmail}
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                              rel.riskLevel === "CRITICAL"
                                ? "bg-red-500/10 text-red-500 border border-red-500/20"
                                : rel.riskLevel === "HIGH"
                                ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                                : "bg-blue-500/10 text-blue-500 border border-blue-500/20"
                            }`}
                          >
                            {rel.riskLevel} RISK
                          </span>
                        </td>

                        <td className="px-4 py-4">
                          {rel.status === "PENDING_SUPER_ADMIN" ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[11px] font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                              <span>Stage 1 Staged • Awaiting Super Admin</span>
                            </span>
                          ) : rel.status === "APPROVED_LIVE" ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[11px] font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Stage 2 Authorized • Live in Production</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-[11px] font-semibold">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rejected</span>
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4 text-right">
                          {rel.status === "PENDING_SUPER_ADMIN" ? (
                            <Button
                              size="sm"
                              onClick={() => {
                                setSelectedReleaseForReview(rel);
                                setSuperAdminDecisionNotes("");
                              }}
                              className="text-xs bg-[#ED2618] hover:bg-[#d02013] text-white"
                            >
                              {isSuperAdminRole ? "Review & Authorize" : "Inspect Staged Spec"}
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedReleaseForReview(rel);
                                setSuperAdminDecisionNotes(rel.superAdminNotes || "");
                              }}
                              className="text-xs"
                            >
                              Inspect Audit Log
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: Dashboard Feature Provisioning & Verified Digital Signatures */}
      {activeTab === "dashboards" && (
        <div className="space-y-6">
          <DashboardProvisioningStudio />
        </div>
      )}

      {/* MODAL 1: Review & Grant Authorization Modal */}
      <Modal
        isOpen={!!selectedTicket}
        onClose={() => {
          setSelectedTicket(null);
          setGeneratedAuthCode(null);
          setItNotes("");
          setNewPassword("");
        }}
        title={`Security Ticket: ${selectedTicket?.ticketNumber || ""}`}
        description="IT Verification & Access Authorization Review"
        maxWidth="3xl"
      >
        {selectedTicket && (
          <div className="space-y-4 pt-2">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08] space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500">Requester:</span>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {selectedTicket.requesterName} ({selectedTicket.requesterEmail})
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Department:</span>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {selectedTicket.department}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Request Type:</span>
                  <p className="font-semibold text-[#ED2618] dark:text-red-400">
                    {selectedTicket.requestType.replace(/_/g, " ")}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Priority:</span>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {selectedTicket.priority}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/50 dark:border-white/[0.05]">
                <span className="text-xs text-slate-500">Employee Stated Reason:</span>
                <p className="text-xs text-slate-800 dark:text-slate-200 font-medium mt-1 bg-white dark:bg-black/30 p-2.5 rounded-lg border border-slate-200/50 dark:border-white/5">
                  &ldquo;{selectedTicket.reason}&rdquo;
                </p>
              </div>

              {selectedTicket.ipAddress && (
                <div className="text-[11px] text-slate-400 font-mono">
                  Origin IP: {selectedTicket.ipAddress}
                </div>
              )}
            </div>

            {generatedAuthCode ? (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-900 dark:text-emerald-300 space-y-3">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  Authorization Granted & Key Issued
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Transmit this one-time secure activation key to the employee. They will enter this key to establish their preferred confidential password:
                </p>
                <div className="flex items-center justify-between bg-black/80 text-white font-mono text-sm px-4 py-3 rounded-lg border border-emerald-500/40">
                  <span className="tracking-widest font-bold">{generatedAuthCode}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copyToClipboard(generatedAuthCode)}
                    className="h-8 text-xs bg-white/10 hover:bg-white/20 text-white border-white/20"
                  >
                    <Copy className="h-3.5 w-3.5 mr-1" />
                    Copy
                  </Button>
                </div>
              </div>
            ) : selectedTicket.status === "PENDING" ? (
              <div className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    IT Security Action
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setReviewAction("APPROVE")}
                      className={`p-3 rounded-xl border text-left text-xs font-semibold transition-all ${
                        reviewAction === "APPROVE"
                          ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/20"
                          : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        Grant Access & Issue Key
                      </div>
                      <p className="text-[11px] font-normal text-slate-500">
                        Issues verified key allowing employee to set their preferred password
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReviewAction("REJECT")}
                      className={`p-3 rounded-xl border text-left text-xs font-semibold transition-all ${
                        reviewAction === "REJECT"
                          ? "border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300 ring-2 ring-rose-500/20"
                          : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <XCircle className="h-4 w-4 text-rose-500" />
                        Deny / Reject Request
                      </div>
                      <p className="text-[11px] font-normal text-slate-500">
                        Reject authorization due to policy or verification failure
                      </p>
                    </button>
                  </div>
                </div>

                {reviewAction === "APPROVE" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Direct Password Override (Optional)
                    </label>
                    <Input
                      type="text"
                      placeholder="Leave blank to auto-generate activation key"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="font-mono text-xs"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      If left blank, a single-use key is generated so the employee establishes their own password.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    IT Security Log Remarks
                  </label>
                  <textarea
                    rows={3}
                    placeholder="e.g. Identity verified via internal video call. Access granted."
                    value={itNotes}
                    onChange={(e) => setItNotes(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ED2618]"
                  />
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/50 dark:border-white/[0.05] text-xs">
                <span className="text-slate-500">IT Remarks:</span>
                <p className="text-slate-800 dark:text-slate-200 mt-0.5 font-medium">
                  {selectedTicket.itNotes || "No specific notes logged."}
                </p>
                {selectedTicket.reviewedBy && (
                  <p className="text-slate-400 text-[11px] mt-2">
                    Processed by {selectedTicket.reviewedBy.fullName} ({selectedTicket.reviewedBy.email})
                  </p>
                )}
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedTicket(null);
                  setGeneratedAuthCode(null);
                }}
              >
                Close
              </Button>

              {selectedTicket.status === "PENDING" && !generatedAuthCode && (
                <Button
                  size="sm"
                  disabled={isSubmittingReview}
                  onClick={handleSubmitReview}
                  className={
                    reviewAction === "APPROVE"
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : "bg-rose-600 hover:bg-rose-700 text-white"
                  }
                >
                  {isSubmittingReview ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin mr-1.5" />
                      Executing...
                    </>
                  ) : reviewAction === "APPROVE" ? (
                    <>
                      <Unlock className="h-4 w-4 mr-1.5" />
                      Confirm & Issue Key
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 mr-1.5" />
                      Reject Security Ticket
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 2: Submit New Security Request */}
      <Modal
        isOpen={newTicketModalOpen}
        onClose={() => setNewTicketModalOpen(false)}
        title="Log IT Credential & Access Ticket"
        description="Submit employee credential rotation or account request to the IT queue."
        maxWidth="2xl"
      >
        <form onSubmit={handleCreateTicket} className="space-y-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Staff Requester Name
            </label>
            <Input
              placeholder="e.g. Samuel Adeleke"
              value={ticketForm.requesterName}
              onChange={(e) => setTicketForm({ ...ticketForm, requesterName: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Employee Work Email *
            </label>
            <Input
              type="email"
              required
              placeholder="e.g. samuel.adeleke@dextaafrica.com"
              value={ticketForm.requesterEmail}
              onChange={(e) => setTicketForm({ ...ticketForm, requesterEmail: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Department
              </label>
              <select
                aria-label="Staff department"
                value={ticketForm.department}
                onChange={(e) => setTicketForm({ ...ticketForm, department: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 text-xs text-slate-900 dark:text-white"
              >
                <option value="Executive">Executive</option>
                <option value="Engineering">Engineering</option>
                <option value="Architecture">Architecture</option>
                <option value="Operations">Operations</option>
                <option value="Finance">Finance</option>
                <option value="Legal">Legal</option>
                <option value="HR">HR</option>
                <option value="IT">IT</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Priority
              </label>
              <select
                aria-label="Ticket priority"
                value={ticketForm.priority}
                onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 text-xs text-slate-900 dark:text-white"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent (Lockout)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Request Type
            </label>
            <select
              aria-label="Request type"
              value={ticketForm.requestType}
              onChange={(e) => setTicketForm({ ...ticketForm, requestType: e.target.value })}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 text-xs text-slate-900 dark:text-white"
            >
              <option value="PASSWORD_RESET">Password Reset / Rotation</option>
              <option value="ACCOUNT_PROVISION">New Account Provisioning</option>
              <option value="MFA_RESET">2FA / MFA Reset</option>
              <option value="ROLE_ELEVATION">Role Elevation</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Reason / Business Justification *
            </label>
            <textarea
              required
              rows={3}
              placeholder="e.g. Periodic quarterly password rotation or device change..."
              value={ticketForm.reason}
              onChange={(e) => setTicketForm({ ...ticketForm, reason: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ED2618]"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setNewTicketModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmittingTicket}
              className="bg-[#ED2618] hover:bg-[#d02013] text-white"
            >
              {isSubmittingTicket ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin mr-1.5" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-1.5" />
                  Submit to IT Queue
                </>
              )}
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 3: Investigate Policy Alert Modal */}
      <Modal
        isOpen={!!selectedAlert}
        onClose={() => setSelectedAlert(null)}
        title={`Incident: ${selectedAlert?.title || "Policy Violation"}`}
        description="Company Policy Watchdog Incident Investigation"
        maxWidth="3xl"
      >
        {selectedAlert && (
          <div className="space-y-4 pt-2">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08] space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500">Severity:</span>
                  <p className="font-bold text-red-600 dark:text-red-400">
                    {selectedAlert.severity}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Event Classification:</span>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {selectedAlert.eventType}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Suspected Account:</span>
                  <p className="font-mono text-slate-900 dark:text-white">
                    {selectedAlert.actorEmail || "Unidentified"}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Target Protected Resource:</span>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {selectedAlert.targetResource || "Core System"}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/50 dark:border-white/[0.05]">
                <span className="text-xs text-slate-500">Watchdog Telemetry Description:</span>
                <p className="text-xs text-slate-800 dark:text-slate-200 font-medium mt-1 bg-white dark:bg-black/30 p-2.5 rounded-lg border border-slate-200/50 dark:border-white/5">
                  {selectedAlert.description}
                </p>
              </div>

              {selectedAlert.ipAddress && (
                <div className="text-[11px] text-slate-400 font-mono">
                  Recorded IP: {selectedAlert.ipAddress} • Detected at: {formatDate(selectedAlert.createdAt)}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Remediation / Resolution Notes
              </label>
              <textarea
                rows={3}
                placeholder="Record action taken: e.g. Session revoked, policy violation warning issued..."
                value={alertResolutionNotes}
                onChange={(e) => setAlertResolutionNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ED2618]"
              />
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setSelectedAlert(null)}>
                Close
              </Button>

              <Button
                size="sm"
                variant="outline"
                disabled={isResolvingAlert}
                onClick={() => handleResolveAlert("INVESTIGATING")}
                className="text-xs border-red-500/30 text-red-600 hover:bg-red-500/10"
              >
                Mark Investigating
              </Button>

              <Button
                size="sm"
                disabled={isResolvingAlert}
                onClick={() => handleResolveAlert("RESOLVED")}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
              >
                {isResolvingAlert ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin mr-1" />
                    Saving...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 mr-1" />
                    Resolve Incident
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 4: Stage 1 - Propose Production Release */}
      <Modal
        isOpen={newReleaseModalOpen}
        onClose={() => setNewReleaseModalOpen(false)}
        title="Stage 1: Propose Production Release"
        description="Dual-key release gate: System Admin stages change proposal for Super Admin authorization"
        maxWidth="2xl"
      >
        <form onSubmit={handleProposeRelease} className="space-y-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Release Title / Patch Summary *
            </label>
            <Input
              required
              placeholder="e.g. v2.4.0 Core Infrastructure & Executive Cockpit Deployment"
              value={releaseForm.title}
              onChange={(e) => setReleaseForm({ ...releaseForm, title: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Target Cloud Workload / Cluster *
              </label>
              <select
                aria-label="Target cloud workload or cluster"
                value={releaseForm.targetSystem}
                onChange={(e) => setReleaseForm({ ...releaseForm, targetSystem: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 text-xs text-slate-900 dark:text-white"
              >
                <option value="Core Cloud API Cluster">Core Cloud API Cluster</option>
                <option value="Next.js Admin & Ops Web">Next.js Admin & Ops Web</option>
                <option value="Enterprise Database Engine">Enterprise Database Engine</option>
                <option value="Payment & Treasury Service">Payment & Treasury Service</option>
                <option value="Edge CDN & Firewall">Edge CDN & Firewall</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Risk Assessment *
              </label>
              <select
                aria-label="Risk assessment"
                value={releaseForm.riskLevel}
                onChange={(e) => setReleaseForm({ ...releaseForm, riskLevel: e.target.value as any })}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 text-xs text-slate-900 dark:text-white"
              >
                <option value="LOW">Low (Non-breaking additive update)</option>
                <option value="MEDIUM">Medium (Service restart required)</option>
                <option value="HIGH">High (Schema migration / Core logic)</option>
                <option value="CRITICAL">Critical (Zero-downtime hotfix)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Business Justification / Architectural Context *
            </label>
            <textarea
              required
              rows={2}
              placeholder="Explain why this change is required and what business directorate benefits..."
              value={releaseForm.justification}
              onChange={(e) => setReleaseForm({ ...releaseForm, justification: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ED2618]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Automated Rollback & Contingency Plan *
            </label>
            <textarea
              required
              rows={2}
              placeholder="e.g. Automated Kubernetes pod rollback to SHA 4a7c8d with DB backward-compatible schema"
              value={releaseForm.rollBackPlan}
              onChange={(e) => setReleaseForm({ ...releaseForm, rollBackPlan: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ED2618]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Git Commit Hashes / Diff Summary (Optional)
            </label>
            <textarea
              rows={2}
              placeholder="e.g. commit 9a8c12f... (add MD & GM dashboards, dual-key release gate)"
              value={releaseForm.diffSummary}
              onChange={(e) => setReleaseForm({ ...releaseForm, diffSummary: e.target.value })}
              className="w-full font-mono text-[11px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 p-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ED2618]"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setNewReleaseModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmittingRelease}
              className="bg-[#ED2618] hover:bg-[#d02013] text-white"
            >
              {isSubmittingRelease ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin mr-1.5" />
                  Staging Proposal...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-1.5" />
                  Submit for Super Admin Sign-off
                </>
              )}
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 5: Stage 2 - Super Admin Review & Dual-Key Authorization */}
      <Modal
        isOpen={!!selectedReleaseForReview}
        onClose={() => setSelectedReleaseForReview(null)}
        title={
          selectedReleaseForReview
            ? `Release: ${selectedReleaseForReview.ticketNumber}`
            : "Production Release Review"
        }
        description="Stage 2 Dual-Key Production Review & Authorization Gate"
        maxWidth="2xl"
      >
        {selectedReleaseForReview && (
          <div className="space-y-4 pt-2">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-red-600 dark:text-red-400">
                  {selectedReleaseForReview.ticketNumber}
                </span>
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                    selectedReleaseForReview.riskLevel === "CRITICAL"
                      ? "bg-red-500/10 text-red-500 border border-red-500/20"
                      : "bg-blue-500/10 text-blue-500 border border-blue-500/20"
                  }`}
                >
                  {selectedReleaseForReview.riskLevel} RISK
                </span>
              </div>

              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {selectedReleaseForReview.title}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Target Workload:{" "}
                  <strong className="text-slate-800 dark:text-slate-200 font-mono">
                    {selectedReleaseForReview.targetSystem}
                  </strong>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs border-t border-slate-200/50 dark:border-white/[0.05] pt-2">
                <div>
                  <span className="text-slate-400">Initiating Admin:</span>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedReleaseForReview.adminName} ({selectedReleaseForReview.adminEmail})
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Current Gate:</span>
                  <p className="font-semibold text-amber-500">
                    {selectedReleaseForReview.status === "PENDING_SUPER_ADMIN"
                      ? "Stage 1 Complete • Awaiting Super Admin"
                      : selectedReleaseForReview.status}
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-200/50 dark:border-white/[0.05] pt-2 space-y-2 text-xs">
                <div>
                  <span className="text-slate-400 font-medium">Business Justification:</span>
                  <p className="text-slate-800 dark:text-slate-200 mt-0.5">
                    {selectedReleaseForReview.justification}
                  </p>
                </div>

                <div>
                  <span className="text-slate-400 font-medium">Automated Rollback Plan:</span>
                  <p className="text-slate-800 dark:text-slate-200 mt-0.5 font-mono text-[11px] bg-white dark:bg-black/30 p-2 rounded-lg border border-slate-200/50 dark:border-white/5">
                    {selectedReleaseForReview.rollBackPlan}
                  </p>
                </div>

                {selectedReleaseForReview.diffSummary && (
                  <div>
                    <span className="text-slate-400 font-medium">Diff / Changelog Summary:</span>
                    <pre className="text-slate-800 dark:text-slate-200 mt-0.5 font-mono text-[11px] bg-white dark:bg-black/30 p-2 rounded-lg border border-slate-200/50 dark:border-white/5 overflow-x-auto whitespace-pre-wrap">
                      {selectedReleaseForReview.diffSummary}
                    </pre>
                  </div>
                )}
              </div>
            </div>

            {selectedReleaseForReview.status === "PENDING_SUPER_ADMIN" ? (
              isSuperAdminRole ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Super Admin Review Notes / Authorization Decree *
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Authorized for immediate rolling rollout. Rollback plan verified."
                      value={superAdminDecisionNotes}
                      onChange={(e) => setSuperAdminDecisionNotes(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ED2618]"
                    />
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedReleaseForReview(null)}
                    >
                      Close
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isDecidingRelease}
                      onClick={() => handleDecideRelease("REJECT")}
                      className="border-red-500/30 text-red-600 hover:bg-red-500/10 text-xs"
                    >
                      Reject Release
                    </Button>
                    <Button
                      size="sm"
                      disabled={isDecidingRelease}
                      onClick={() => handleDecideRelease("APPROVE")}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {isDecidingRelease ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin mr-1.5" />
                          Deploying Live...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4 mr-1.5" />
                          Stage 2: Authorize & Deploy Live
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-500 text-xs flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 shrink-0" />
                  <span>
                    This ticket has cleared Stage 1 and is currently awaiting dual-key signoff by a Super Admin. You will receive an instant in-app notification once authorized.
                  </span>
                </div>
              )
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08] space-y-1 text-xs">
                <span className="text-slate-400">Decision Audit:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  {selectedReleaseForReview.status === "APPROVED_LIVE" ? "Authorized Live by" : "Reviewed by"}:{" "}
                  {selectedReleaseForReview.superAdminName || "Super Admin"} (
                  {selectedReleaseForReview.superAdminEmail || "superadmin@dextaafrica.org"})
                </p>
                {selectedReleaseForReview.superAdminNotes && (
                  <p className="text-slate-600 dark:text-slate-400 italic">
                    &quot;{selectedReleaseForReview.superAdminNotes}&quot;
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
