"use client";

import * as React from "react";
import {
  KeyRound,
  UserPlus,
  Users,
  Bell,
  Copy,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Search,
  Building2,
  Briefcase,
  Check,
  ChevronDown,
  Globe,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import {
  ROLE_BLUEPRINTS,
  RoleBlueprintId,
  GranularPermission,
  DIVISION_LABELS,
  OrganogramDivision,
} from "@/lib/auth/rbac";

const ALL_BLUEPRINTS = Object.values(ROLE_BLUEPRINTS);

const PERMISSION_LABELS: Record<GranularPermission, string> = {
  "hr.view_directory": "View Staff Directory",
  "hr.onboard_staff": "Onboard New Staff",
  "hr.approve_leaves": "Final Leave Approvals",
  "hr.recommend_leaves": "Leave Intake & Recommend",
  "hr.run_payroll": "Run Monthly Payroll",
  "hr.view_salaries": "View Compensation & Salaries",
  "hr.disciplinary": "Disciplinary & Offboarding",
  "hr.recruitment_approve": "Final Offer Sign-Off",
  "hr.recruitment_screen": "Candidate Screening",
  "ops.create_projects": "Create & Manage Projects",
  "ops.approve_clearances": "Approve Site Clearances",
  "ops.approve_budgets": "Approve Operational Budgets",
  "ops.field_logs": "Daily Site Logs & Tasks",
  "ops.draft_reports": "Draft Field Reports",
  "ops.procurement": "Procurement & Vendor Orders",
  "crm.view_all_deals": "View Team-Wide Deals",
  "crm.manage_own_deals": "Manage Personal Deals & Leads",
  "crm.approve_contracts": "Approve Client Contracts",
  "support.view_enquiries": "View Customer Enquiries",
  "support.resolve_tickets": "Respond & Resolve Tickets",
  "support.manage_sla": "Manage Support SLA Rules",
  "support.recovery": "Client Recovery & Follow-Ups",
  "visitors.checkin_checkout": "Visitor Check-In / Check-Out",
  "visitors.export_reports": "Export Visitor Reports",
  "finance.view_treasury": "View Treasury & Cash Flow",
  "finance.approve_disbursements": "Approve Disbursements",
  "finance.enter_records": "Enter Invoices & Expenses",
  "finance.tax_compliance": "Tax & Statutory Compliance",
  "marketing.send_campaigns": "Send Bulk Email Campaigns",
  "marketing.draft_campaigns": "Draft Email Templates",
  "marketing.editorial": "Publish Content & Articles",
  "certificates.issue_batches": "Issue & Send Certificates",
  "academy.manage_cohorts": "Manage Clan Cohorts",
  "legal.manage_contracts": "Manage Legal Contracts",
  "legal.compliance_audit": "Regulatory & Compliance Audit",
  "legal.approve_docs": "Final Legal Document Sign-Off",
  "it.provision_users": "Create & Provision Staff",
  "it.approve_password_resets": "Approve Password Changes",
  "it.security_policies": "Manage Security Policies",
  "client.view_projects": "View Assigned Project Updates",
  "client.view_documents": "Access Client Documents & Contracts",
  "client.submit_enquiries": "Submit Support & Inspection Requests",
};

export function AccessKeysStudio() {
  const { success: toastSuccess, error: toastError } = useToast();

  const [activeTab, setActiveTab] = React.useState<"create" | "directory" | "monitor">("create");
  const [portalMode, setPortalMode] = React.useState<"ops" | "admin">("admin");
  const [accountKind, setAccountKind] = React.useState<"staff" | "external">("staff");
  const [divisionFilter, setDivisionFilter] = React.useState<OrganogramDivision | "ALL">("ALL");
  const [roleSearch, setRoleSearch] = React.useState("");
  const [selectedBlueprintId, setSelectedBlueprintId] = React.useState<RoleBlueprintId>("OPS_MANAGER");
  const [customPermissions, setCustomPermissions] = React.useState<GranularPermission[]>(
    ROLE_BLUEPRINTS.OPS_MANAGER.permissions
  );
  const [showAdvancedPerms, setShowAdvancedPerms] = React.useState(false);

  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("+234 800 000 0000");
  const [temporaryPassword, setTemporaryPassword] = React.useState("");
  const [sendWelcomeEmail, setSendWelcomeEmail] = React.useState(true);
  const [isCreating, setIsCreating] = React.useState(false);

  const [createdCredentials, setCreatedCredentials] = React.useState<{
    fullName: string;
    email: string;
    password: string;
    dashboardLabel: string;
    loginUrl: string;
    isExternal?: boolean;
  } | null>(null);

  const [issuedKeys, setIssuedKeys] = React.useState<any[]>([]);
  const [credRequests, setCredRequests] = React.useState<any[]>([]);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isLoadingLists, setIsLoadingLists] = React.useState(false);

  React.useEffect(() => {
    const isOps = window.location.hostname.toLowerCase().startsWith("ops.");
    setPortalMode(isOps ? "ops" : "admin");
    setDivisionFilter("ALL");
    const defaultBlueprint = isOps
      ? ROLE_BLUEPRINTS.OPS_MANAGER
      : ROLE_BLUEPRINTS.HR_MANAGER || ROLE_BLUEPRINTS.OPS_MANAGER;
    if (defaultBlueprint) {
      setSelectedBlueprintId(defaultBlueprint.id);
      setCustomPermissions(defaultBlueprint.permissions);
    }
  }, []);

  const baseBlueprints = React.useMemo(
    () =>
      portalMode === "ops"
        ? ALL_BLUEPRINTS.filter((bp) => bp.department !== "IT" && bp.department !== "EXECUTIVE")
        : ALL_BLUEPRINTS,
    [portalMode]
  );

  const kindFilteredBlueprints = React.useMemo(() => {
    return baseBlueprints.filter((bp) =>
      accountKind === "external" ? bp.positionTier === "CLIENT" : bp.positionTier !== "CLIENT"
    );
  }, [baseBlueprints, accountKind]);

  const availableDivisions = React.useMemo(() => {
    return (Object.keys(DIVISION_LABELS) as OrganogramDivision[]).filter((divKey) =>
      kindFilteredBlueprints.some((bp) => bp.division === divKey)
    );
  }, [kindFilteredBlueprints]);

  const visibleBlueprints = React.useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    return kindFilteredBlueprints.filter((bp) => {
      const matchesDiv = divisionFilter === "ALL" || bp.division === divisionFilter;
      const matchesSearch =
        !q ||
        bp.label.toLowerCase().includes(q) ||
        bp.dashboardTitle.toLowerCase().includes(q) ||
        DIVISION_LABELS[bp.division].toLowerCase().includes(q);
      return matchesDiv && matchesSearch;
    });
  }, [kindFilteredBlueprints, divisionFilter, roleSearch]);

  const selectedBlueprint = ROLE_BLUEPRINTS[selectedBlueprintId];

  const handleAccountKindChange = (kind: "staff" | "external") => {
    setAccountKind(kind);
    setDivisionFilter("ALL");
    setRoleSearch("");
    const firstMatch = baseBlueprints.find((bp) =>
      kind === "external" ? bp.positionTier === "CLIENT" : bp.positionTier !== "CLIENT"
    );
    if (firstMatch) {
      setSelectedBlueprintId(firstMatch.id);
      setCustomPermissions(firstMatch.permissions);
    }
  };

  const handleSelectBlueprint = (id: RoleBlueprintId) => {
    setSelectedBlueprintId(id);
    setCustomPermissions(ROLE_BLUEPRINTS[id].permissions);
  };

  const generatePassword = () => {
    const code = `DXT-${Math.floor(1000 + Math.random() * 9000)}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
    setTemporaryPassword(code);
  };

  const fetchData = React.useCallback(async () => {
    setIsLoadingLists(true);
    try {
      const provisionEndpoint = portalMode === "ops" ? "/api/ops/provision" : "/api/it/provision";
      const keysRes = await fetch(provisionEndpoint);
      if (keysRes.ok) {
        const d = await keysRes.json();
        setIssuedKeys(d.issuedKeys || []);
      }
      if (portalMode === "admin") {
        const reqRes = await fetch("/api/it/credentials");
        if (reqRes.ok) {
          const r = await reqRes.json();
          setCredRequests(r.requests || []);
        }
      } else {
        setCredRequests([]);
      }
    } catch {
      // non-blocking
    } finally {
      setIsLoadingLists(false);
    }
  }, [portalMode]);

  React.useEffect(() => {
    fetchData();
    const timer = setInterval(fetchData, 15000);
    return () => clearInterval(timer);
  }, [fetchData]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) {
      toastError("Missing Information", "Please enter the person's full name and email address.");
      return;
    }

    const pwd =
      temporaryPassword.trim() ||
      `DXT-${Math.floor(1000 + Math.random() * 9000)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    setIsCreating(true);
    try {
      const bp = selectedBlueprint;
      const seniority =
        bp.positionTier === "EXECUTIVE"
          ? "EXECUTIVE"
          : bp.positionTier === "MANAGER"
            ? "SENIOR"
            : bp.positionTier === "OFFICER"
              ? "MID"
              : "JUNIOR";

      const modulesWithPerms = [
        ...bp.assignedModules,
        ...customPermissions.map((p) => `perm:${p}`),
      ];

      const res = await fetch(portalMode === "ops" ? "/api/ops/provision" : "/api/it/provision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          targetDomain: bp.department === "IT" ? "admin.dextaafrica.com" : "ops.dextaafrica.com",
          department: bp.department,
          role:
            bp.positionTier === "CLIENT"
              ? bp.department === "INVESTOR"
                ? "INVESTOR"
                : "CLIENT"
              : bp.positionTier === "EXECUTIVE" && bp.id === "EXECUTIVE_MD"
                ? "SUPER_ADMIN"
                : "ADMIN",
          seniorityLevel: seniority,
          jobTitle: bp.label,
          phone,
          primaryWorkspace: bp.primaryWorkspace,
          roleBlueprint: bp.id,
          assignedModules: modulesWithPerms,
          temporaryPassword: pwd,
          sendWelcomeEmail,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create account");

      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const opsOrigin = origin.includes("admin.")
        ? origin.replace("admin.", "ops.")
        : origin;
      const loginUrl =
        bp.department === "IT"
          ? `${origin}/login`
          : `${opsOrigin}/login`;

      setCreatedCredentials({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password: data.activationKey || pwd,
        dashboardLabel: bp.dashboardTitle,
        loginUrl: data.activationUrl || loginUrl,
        isExternal: accountKind === "external",
      });

      toastSuccess("Account Created", `${fullName} (${bp.label}) is ready to sign in.`);
      setFullName("");
      setEmail("");
      setTemporaryPassword("");
      fetchData();
    } catch (err: unknown) {
      toastError("Creation Failed", err instanceof Error ? err.message : "Could not create account");
    } finally {
      setIsCreating(false);
    }
  };

  const handlePasswordDecision = async (id: string, status: "APPROVED" | "REJECTED") => {
    try {
      const res = await fetch("/api/it/credentials", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) throw new Error("Failed to update request");
      toastSuccess(
        status === "APPROVED" ? "Reset Link Sent" : "Request Declined",
        status === "APPROVED"
          ? "A secure password reset link has been emailed."
          : "The request was declined."
      );
      fetchData();
    } catch (err: unknown) {
      toastError("Action Failed", err instanceof Error ? err.message : "Could not process request");
    }
  };

  const pendingRequestsCount = credRequests.filter((r) => r.status === "PENDING_IT_APPROVAL").length;
  const portalDestination =
    selectedBlueprint.positionTier === "CLIENT"
      ? "Client & Investor Portal"
      : selectedBlueprint.department === "IT"
        ? "admin.dextaafrica.com"
        : "ops.dextaafrica.com";

  return (
    <div className="w-full min-w-0 space-y-6 animate-fade-in">
      {/* Clean Hero Header */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 sm:p-7 shadow-xs">
        <div className="pointer-events-none absolute -top-24 -right-24 h-60 w-60 rounded-full bg-[#ED2618]/[0.05] blur-3xl" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#ED2618]/10 border border-[#ED2618]/20 px-3 py-1 text-[11px] font-semibold text-[#ED2618]">
              <KeyRound className="h-3.5 w-3.5" />
              Team &amp; Partner Onboarding
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Invite &amp; Manage Team Access
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
              Create accounts for staff or external partners, choose their role, and automatically send login details.
            </p>
          </div>

          <Button
            size="sm"
            variant="secondary"
            onClick={fetchData}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${isLoadingLists ? "animate-spin" : ""}`} />}
            className="self-start sm:self-auto"
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Modern Segmented Navigation Bar */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-slate-100/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08]">
        <button
          type="button"
          onClick={() => setActiveTab("create")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "create"
              ? "bg-white dark:bg-[#151923] text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/80 dark:ring-white/10"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <UserPlus className="h-3.5 w-3.5 text-[#ED2618]" />
          <span>Invite &amp; Create Account</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("directory")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "directory"
              ? "bg-white dark:bg-[#151923] text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/80 dark:ring-white/10"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Users className="h-3.5 w-3.5 text-[#ED2618]" />
          <span>Active Team &amp; Keys</span>
          <span className="px-1.5 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/10 text-[10px] font-bold">
            {issuedKeys.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("monitor")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "monitor"
              ? "bg-white dark:bg-[#151923] text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/80 dark:ring-white/10"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Bell className="h-3.5 w-3.5 text-[#ED2618]" />
          <span>Password Requests</span>
          {pendingRequestsCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#ED2618] text-white text-[10px] font-bold">
              {pendingRequestsCount}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: GUIDED ACCOUNT CREATION */}
      {activeTab === "create" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form (7 cols) */}
          <form
            onSubmit={handleCreateAccount}
            className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 sm:p-7 space-y-6 shadow-xs"
          >
            {createdCredentials && (
              <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-5 w-5" />
                    <span>
                      {createdCredentials.isExternal
                        ? `Portal Invite Ready: ${createdCredentials.fullName}`
                        : `Account Ready: ${createdCredentials.fullName}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const text = createdCredentials.isExternal
                        ? `Dexta Africa Client Portal Invitation\nWorkspace: ${createdCredentials.dashboardLabel}\nEmail: ${createdCredentials.email}\nSet Up Your Account: ${createdCredentials.loginUrl}`
                        : `Dexta Africa Login Details\nWorkspace: ${createdCredentials.dashboardLabel}\nEmail: ${createdCredentials.email}\nTemporary Password: ${createdCredentials.password}\nSign In: ${createdCredentials.loginUrl}`;
                      navigator.clipboard.writeText(text);
                      toastSuccess(
                        createdCredentials.isExternal ? "Invite Link Copied" : "Login Details Copied",
                        "Paste and share with the recipient."
                      );
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{createdCredentials.isExternal ? "Copy Invite Link" : "Copy Login Details"}</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-white dark:bg-black/40 border border-emerald-500/20">
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">
                      {createdCredentials.isExternal ? "Client Email" : "Work Email"}
                    </span>
                    <span className="font-mono font-semibold truncate block mt-0.5">{createdCredentials.email}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-black/40 border border-emerald-500/20">
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">
                      {createdCredentials.isExternal ? "Activation" : "Temporary Password"}
                    </span>
                    <span className="font-mono font-bold text-[#ED2618] select-all block mt-0.5">
                      {createdCredentials.isExternal ? "Self-Service Invite Sent" : createdCredentials.password}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-black/40 border border-emerald-500/20">
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">Portal</span>
                    <span className="font-semibold truncate block mt-0.5">{createdCredentials.dashboardLabel}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Step 1: Account Type Toggle */}
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                1. Who are you creating this account for?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleAccountKindChange("staff")}
                  className={`flex items-center gap-3 p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                    accountKind === "staff"
                      ? "border-[#ED2618] bg-[#ED2618]/[0.04] ring-1 ring-[#ED2618]"
                      : "border-slate-200/80 dark:border-white/10 hover:border-slate-300"
                  }`}
                >
                  <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                    accountKind === "staff" ? "bg-[#ED2618] text-white" : "bg-slate-100 dark:bg-white/[0.06] text-slate-500"
                  }`}>
                    <Briefcase className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Internal Staff Member</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Managers, officers, HR, finance &amp; IT team</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleAccountKindChange("external")}
                  className={`flex items-center gap-3 p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                    accountKind === "external"
                      ? "border-[#ED2618] bg-[#ED2618]/[0.04] ring-1 ring-[#ED2618]"
                      : "border-slate-200/80 dark:border-white/10 hover:border-slate-300"
                  }`}
                >
                  <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                    accountKind === "external" ? "bg-[#ED2618] text-white" : "bg-slate-100 dark:bg-white/[0.06] text-slate-500"
                  }`}>
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">External Client / Investor</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Property clients, investors &amp; partners</p>
                  </div>
                </button>
              </div>
            </div>

            {/* Step 2: Person Details */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                2. Contact Details
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label={accountKind === "external" ? "Client / Investor Full Name *" : "Staff Full Name *"}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Chidinma Okafor"
                  required
                />
                <Input
                  label={accountKind === "external" ? "Client / Partner Email *" : "Corporate Work Email *"}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={accountKind === "external" ? "client@company.com" : "chidinma@dextaafrica.com"}
                  required
                />
              </div>
            </div>

            {/* Step 3: Clean Department & Role Picker (Staff) OR Portal Relationship (External Client/Investor) */}
            {accountKind === "staff" ? (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  3. Choose Department &amp; Job Role *
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={divisionFilter}
                    onChange={(e) => setDivisionFilter(e.target.value as OrganogramDivision | "ALL")}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-[#ED2618]"
                  >
                    <option value="ALL">All Departments ({kindFilteredBlueprints.length} roles)</option>
                    {availableDivisions.map((divKey) => (
                      <option key={divKey} value={divKey}>
                        {DIVISION_LABELS[divKey]}
                      </option>
                    ))}
                  </select>

                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={roleSearch}
                      onChange={(e) => setRoleSearch(e.target.value)}
                      placeholder="Search role title..."
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] pl-9 pr-3.5 py-2.5 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-[#ED2618]"
                    />
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-2xl border border-slate-200/80 dark:border-white/10 max-h-64 overflow-y-auto">
                  {visibleBlueprints.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      No matching roles found. Try clearing your search filter.
                    </div>
                  ) : (
                    visibleBlueprints.map((bp) => {
                      const active = bp.id === selectedBlueprintId;
                      return (
                        <button
                          key={bp.id}
                          type="button"
                          onClick={() => handleSelectBlueprint(bp.id)}
                          className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                            active
                              ? "bg-[#ED2618]/[0.06]"
                              : "hover:bg-slate-50 dark:hover:bg-white/[0.02]"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-xs font-bold ${active ? "text-[#ED2618]" : "text-slate-900 dark:text-white"}`}>
                                {bp.label}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                {DIVISION_LABELS[bp.division]}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                              {bp.summary}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="hidden sm:inline-block text-[10px] font-mono font-semibold uppercase text-slate-400">
                              {bp.positionTier}
                            </span>
                            <span
                              className={`h-5 w-5 rounded-full flex items-center justify-center border ${
                                active
                                  ? "bg-[#ED2618] border-[#ED2618] text-white"
                                  : "border-slate-300 dark:border-white/20"
                              }`}
                            >
                              {active && <Check className="h-3 w-3" />}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  3. Select Portal Relationship *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {kindFilteredBlueprints.map((bp) => {
                    const active = bp.id === selectedBlueprintId;
                    const isInvestor = bp.department === "INVESTOR";
                    return (
                      <button
                        key={bp.id}
                        type="button"
                        onClick={() => handleSelectBlueprint(bp.id)}
                        className={`flex items-start justify-between gap-3 p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                          active
                            ? "border-[#ED2618] bg-[#ED2618]/[0.04] ring-1 ring-[#ED2618]"
                            : "border-slate-200/80 dark:border-white/10 hover:border-slate-300"
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <span className={`text-xs font-bold block ${active ? "text-[#ED2618]" : "text-slate-900 dark:text-white"}`}>
                            {isInvestor ? "Investor / Capital Partner" : "Property Client / Buyer"}
                          </span>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                            {isInvestor
                              ? "Portfolio statements, capital milestones, and project updates."
                              : "Property progress tracking, purchase documents, and inspections."}
                          </p>
                        </div>
                        <span
                          className={`h-5 w-5 rounded-full flex items-center justify-center border shrink-0 mt-0.5 ${
                            active
                              ? "bg-[#ED2618] border-[#ED2618] text-white"
                              : "border-slate-300 dark:border-white/20"
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 4: Security & Delivery */}
            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
              {accountKind === "staff" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Phone Number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Temporary Password
                      </label>
                      <button
                        type="button"
                        onClick={generatePassword}
                        className="text-[11px] font-semibold text-[#ED2618] hover:underline cursor-pointer"
                      >
                        Auto-generate
                      </button>
                    </div>
                    <Input
                      value={temporaryPassword}
                      onChange={(e) => setTemporaryPassword(e.target.value)}
                      placeholder="Auto-generated if left blank"
                      className="font-mono text-xs"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <Input
                    label="Phone Number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-500/25 bg-emerald-50/50 dark:bg-emerald-500/[0.06] p-3.5 text-xs">
                    <p className="font-bold text-emerald-800 dark:text-emerald-300">
                      Self-Service Password Setup
                    </p>
                    <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 mt-0.5 leading-relaxed">
                      No need to create a password. We&apos;ll email a secure invite link so they can set their own password and view their properties.
                    </p>
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendWelcomeEmail}
                  onChange={(e) => setSendWelcomeEmail(e.target.checked)}
                  className="accent-[#ED2618] h-4 w-4 rounded"
                />
                <span>
                  {accountKind === "external"
                    ? "Send welcome & portal setup link to their email automatically"
                    : "Email login instructions automatically to their inbox"}
                </span>
              </label>

              <div className="pt-2 flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isCreating}
                  leftIcon={<Sparkles className="h-4 w-4" />}
                  className="w-full sm:w-auto justify-center"
                >
                  {accountKind === "external"
                    ? "Invite Client & Send Portal Link"
                    : "Create Account & Send Invite"}
                </Button>
              </div>
            </div>
          </form>

          {/* Right: Human-Friendly Workspace Access Summary (5 cols) */}
          <div className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 sm:p-6 space-y-5 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#ED2618]/10 text-[#ED2618] flex items-center justify-center shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {accountKind === "external" ? "Client Portal Experience" : "Workspace Access Summary"}
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {selectedBlueprint.dashboardTitle}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {accountKind === "external"
                    ? selectedBlueprint.department === "INVESTOR"
                      ? "Investor & Capital Partner"
                      : "Property Client / Buyer"
                    : `${selectedBlueprint.label} • ${selectedBlueprint.positionTier}`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/[0.06] text-xs">
              <span className="text-slate-500 flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5" />
                Sign-in Portal
              </span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {portalDestination}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {accountKind === "external"
                ? selectedBlueprint.department === "INVESTOR"
                  ? "Dedicated investor portal to review project milestones, capital statements, and official updates."
                  : "Dedicated client portal to track property progress, access purchase documents, and request inspections."
                : selectedBlueprint.summary}
            </p>

            {/* Clean Active Capabilities List */}
            <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Included Capabilities ({customPermissions.length})
              </p>
              {customPermissions.length === 0 ? (
                <p className="text-xs text-slate-400">Standard portal access only.</p>
              ) : (
                <ul className="space-y-2">
                  {customPermissions.map((perm) => (
                    <li
                      key={perm}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200"
                    >
                      <span className="h-4 w-4 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                      <span>{PERMISSION_LABELS[perm] || perm}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Collapsible Advanced Permissions Override (Internal Staff only) */}
            {accountKind === "staff" && (
              <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setShowAdvancedPerms((prev) => !prev)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <span>Customize individual permissions</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${showAdvancedPerms ? "rotate-180" : ""}`}
                  />
                </button>

                {showAdvancedPerms && (
                  <div className="mt-3 space-y-1.5 max-h-60 overflow-y-auto pr-1">
                    {(Object.keys(PERMISSION_LABELS) as GranularPermission[]).map((perm) => {
                      const checked = customPermissions.includes(perm);
                      return (
                        <label
                          key={perm}
                          className={`flex items-center justify-between p-2 rounded-xl border text-[11px] cursor-pointer ${
                            checked
                              ? "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-500/5 text-slate-900 dark:text-white"
                              : "border-slate-100 dark:border-white/5 text-slate-400"
                          }`}
                        >
                          <span className="font-medium">{PERMISSION_LABELS[perm]}</span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setCustomPermissions((prev) =>
                                e.target.checked ? [...prev, perm] : prev.filter((p) => p !== perm)
                              )
                            }
                            className="accent-[#ED2618] cursor-pointer"
                          />
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVE TEAM & KEYS */}
      {activeTab === "directory" && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Provisioned Accounts &amp; Pending Access Keys
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Accounts awaiting first sign-in and their temporary access credentials.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, email, role..."
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 pl-9 pr-3 py-2 text-xs outline-none focus:border-[#ED2618]"
              />
            </div>
          </div>

          {issuedKeys.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Users className="h-7 w-7 text-slate-300 mx-auto" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                No pending access keys
              </p>
              <p className="text-xs text-slate-400">
                Newly invited staff or partners will appear here until they sign in.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {issuedKeys
                .filter((k) =>
                  `${k.fullName} ${k.email} ${k.jobTitle} ${k.department}`
                    .toLowerCase()
                    .includes(searchQuery.toLowerCase())
                )
                .map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.fullName}</p>
                        <p className="text-[11px] text-slate-500 truncate">{item.email}</p>
                      </div>
                      <Badge variant="warning">Pending Sign-In</Badge>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 flex justify-between gap-2">
                      <span className="truncate">{item.jobTitle || item.department}</span>
                      <span className="font-semibold text-[#ED2618] shrink-0">{item.dashboardLabel}</span>
                    </div>
                    {item.activationKey && (
                      <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-white/10">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white select-all">
                          {item.activationKey}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(item.activationKey);
                            toastSuccess("Password Copied");
                          }}
                          className="text-[11px] font-bold text-[#ED2618] hover:underline cursor-pointer"
                        >
                          Copy
                        </button>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PASSWORD REQUESTS */}
      {activeTab === "monitor" && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Password Change Requests
              </h2>
              <p className="text-xs text-slate-500">
                Approve or decline staff password reset requests in real time.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 self-start sm:self-auto">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Monitor
            </span>
          </div>

          {credRequests.length === 0 ? (
            <p className="text-xs text-slate-400 py-10 text-center">No password change requests recorded yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/10">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-slate-50 dark:bg-white/[0.03] text-slate-500 uppercase text-[10px] font-bold">
                  <tr>
                    <th className="px-4 py-3">Ticket</th>
                    <th className="px-4 py-3">Staff Member</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {credRequests.map((req) => (
                    <tr key={req.id}>
                      <td className="px-4 py-3 font-mono font-bold text-[#ED2618]">{req.ticketNumber}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{req.requesterName}</p>
                        <p className="text-[11px] text-slate-500">{req.requesterEmail}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 max-w-xs truncate">{req.reason}</td>
                      <td className="px-4 py-3">
                        <Badge variant={req.status === "PENDING_IT_APPROVAL" ? "warning" : req.status === "REJECTED" ? "danger" : "success"}>
                          {req.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        {req.status === "PENDING_IT_APPROVAL" && (
                          <>
                            <button
                              type="button"
                              onClick={() => handlePasswordDecision(req.id, "APPROVED")}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePasswordDecision(req.id, "REJECTED")}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 cursor-pointer"
                            >
                              <XCircle className="h-3 w-3" /> Decline
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
