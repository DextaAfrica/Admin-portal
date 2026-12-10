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
  const [divisionFilter, setDivisionFilter] = React.useState<OrganogramDivision | "ALL">("IT_GOVERNANCE");
  const [selectedBlueprintId, setSelectedBlueprintId] = React.useState<RoleBlueprintId>("IT_ADMIN");
  const [customPermissions, setCustomPermissions] = React.useState<GranularPermission[]>(
    ROLE_BLUEPRINTS.IT_ADMIN.permissions
  );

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
  } | null>(null);

  const [issuedKeys, setIssuedKeys] = React.useState<any[]>([]);
  const [credRequests, setCredRequests] = React.useState<any[]>([]);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isLoadingLists, setIsLoadingLists] = React.useState(false);

  React.useEffect(() => {
    const isOps = window.location.hostname.toLowerCase().startsWith("ops.");
    setPortalMode(isOps ? "ops" : "admin");
    setDivisionFilter("ALL");
    const firstBlueprint = isOps
      ? ROLE_BLUEPRINTS.OPS_MANAGER
      : ROLE_BLUEPRINTS.CLIENT_PORTAL;
    if (firstBlueprint) {
      setSelectedBlueprintId(firstBlueprint.id);
      setCustomPermissions(firstBlueprint.permissions);
    }
  }, []);

  const blueprintList = React.useMemo(
    () =>
      portalMode === "ops"
        ? ALL_BLUEPRINTS.filter((bp) => bp.department !== "IT" && bp.department !== "EXECUTIVE")
        : ALL_BLUEPRINTS,
    [portalMode]
  );

  const selectedBlueprint = ROLE_BLUEPRINTS[selectedBlueprintId];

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
      toastError("Missing Information", "Please enter the staff member's full name and work email.");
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
      if (!res.ok) throw new Error(data.error || "Could not create team account");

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
        loginUrl,
      });

      toastSuccess("Team Account Created", `${fullName} (${bp.label}) is ready to sign in.`);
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
          ? "The team member has been emailed a secure password reset link."
          : "The request was declined."
      );
      fetchData();
    } catch (err: unknown) {
      toastError("Action Failed", err instanceof Error ? err.message : "Could not process request");
    }
  };

  const pendingRequestsCount = credRequests.filter((r) => r.status === "PENDING_IT_APPROVAL").length;

  return (
    <div className="w-full min-w-0 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-white/10 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-red-200/80 dark:border-red-500/25 bg-red-50/80 dark:bg-red-500/10 px-3 py-1 mb-2">
            <KeyRound className="h-3.5 w-3.5 text-[#ED2618]" />
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#ED2618]">
              Access &amp; Team Onboarding
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Team Access, Roles &amp; Login Credentials
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Create staff accounts, assign exact role dashboards (Manager vs Assistant/Executive), share login credentials, and monitor password change requests.
          </p>
        </div>

        <Button
          size="sm"
          variant="secondary"
          onClick={fetchData}
          leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${isLoadingLists ? "animate-spin" : ""}`} />}
        >
          Refresh
        </Button>
      </div>

      {/* Navigation Pills */}
      <div className="flex items-center gap-2 border-b border-slate-200/80 dark:border-white/10 pb-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab("create")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === "create"
              ? "bg-[#ED2618] text-white shadow-sm"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
          }`}
        >
          <UserPlus className="h-3.5 w-3.5" />
          <span>Create Account &amp; Issue Access Key</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("directory")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === "directory"
              ? "bg-[#ED2618] text-white shadow-sm"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Active Keys &amp; Team Access ({issuedKeys.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("monitor")}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer shrink-0 ${
            activeTab === "monitor"
              ? "bg-[#ED2618] text-white shadow-sm"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
          }`}
        >
          <Bell className="h-3.5 w-3.5" />
          <span>Password Change Monitor</span>
          {pendingRequestsCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold">
              {pendingRequestsCount}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: CREATE ACCOUNT & ISSUE ACCESS KEY */}
      {activeTab === "create" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateAccount}
            className="xl:col-span-2 rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-6 space-y-5 shadow-xs"
          >
            {createdCredentials && (
              <div className="p-5 rounded-2xl bg-emerald-500/10 border-2 border-emerald-500/30 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-5 w-5" />
                    <span>Ready to Share: {createdCredentials.fullName}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const text = `Dexta Africa Login Details\nWorkspace: ${createdCredentials.dashboardLabel}\nEmail: ${createdCredentials.email}\nTemporary Password: ${createdCredentials.password}\nSign In: ${createdCredentials.loginUrl}`;
                      navigator.clipboard.writeText(text);
                      toastSuccess("Login Details Copied", "Paste and share with your team member.");
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Login Details</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-black/40 border border-emerald-500/20">
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">Work Email</span>
                    <span className="font-mono font-semibold truncate block">{createdCredentials.email}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-black/40 border border-emerald-500/20">
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">Temporary Password</span>
                    <span className="font-mono font-bold text-[#ED2618] select-all">{createdCredentials.password}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-black/40 border border-emerald-500/20">
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">Assigned Dashboard</span>
                    <span className="font-semibold truncate block">{createdCredentials.dashboardLabel}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label={
                  selectedBlueprint.positionTier === "CLIENT"
                    ? "Client / Investor Full Name *"
                    : "Staff Full Name *"
                }
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Chidinma Okafor"
                required
              />
              <Input
                label={
                  selectedBlueprint.positionTier === "CLIENT"
                    ? "Client / Partner Email *"
                    : "Corporate Work Email *"
                }
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  selectedBlueprint.positionTier === "CLIENT"
                    ? "client@gmail.com"
                    : "chidinma@dextaafrica.com"
                }
                required
              />
            </div>

            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                Select Organogram Division &amp; Job Role *
              </label>
              <div className="flex flex-wrap gap-1.5 pb-1">
                <button
                  type="button"
                  onClick={() => setDivisionFilter("ALL")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    divisionFilter === "ALL"
                      ? "bg-[#ED2618] text-white border-[#ED2618]"
                      : "border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900"
                  }`}
                >
                  All Roles ({blueprintList.length})
                </button>
                {(Object.keys(DIVISION_LABELS) as OrganogramDivision[]).filter((divKey) => blueprintList.some((bp) => bp.division === divKey)).map((divKey) => (
                  <button
                    key={divKey}
                    type="button"
                    onClick={() => setDivisionFilter(divKey)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      divisionFilter === divKey
                        ? "bg-[#ED2618] text-white border-[#ED2618]"
                        : "border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {DIVISION_LABELS[divKey]}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto p-1">
                {blueprintList.filter((bp) => divisionFilter === "ALL" || bp.division === divisionFilter).map((bp) => {
                  const active = bp.id === selectedBlueprintId;
                  return (
                    <button
                      key={bp.id}
                      type="button"
                      onClick={() => handleSelectBlueprint(bp.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? "border-[#ED2618] bg-red-50/60 dark:bg-red-500/10 ring-1 ring-[#ED2618]"
                          : "border-slate-200/80 dark:border-white/10 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{bp.label}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-[9px] font-bold uppercase text-slate-600 dark:text-slate-300 shrink-0">
                          {bp.positionTier}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1 truncate">{DIVISION_LABELS[bp.division]}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Phone Number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Temporary Login Password
                  </label>
                  <button
                    type="button"
                    onClick={generatePassword}
                    className="text-[11px] font-bold text-[#ED2618] hover:underline cursor-pointer"
                  >
                    Generate Password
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

            <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={sendWelcomeEmail}
                onChange={(e) => setSendWelcomeEmail(e.target.checked)}
                className="accent-[#ED2618] h-4 w-4 rounded"
              />
              <span>Automatically email login details to the staff member&apos;s inbox</span>
            </label>

            <div className="pt-2 flex justify-end">
              <Button
                type="submit"
                variant="primary"
                isLoading={isCreating}
                leftIcon={<Sparkles className="h-4 w-4" />}
              >
                Create Account &amp; Issue Credentials
              </Button>
            </div>
          </form>

          {/* Right: Live Role & Permission Preview */}
          <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-red-50 dark:bg-red-500/10 text-[#ED2618] flex items-center justify-center">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">{selectedBlueprint.dashboardTitle}</p>
                <p className="text-[11px] text-slate-500">{selectedBlueprint.positionTier} Tier &bull; {selectedBlueprint.department}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedBlueprint.summary}
            </p>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/10">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Enabled Role Permissions ({customPermissions.length})
              </p>
              <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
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
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TEAM ACCESS DIRECTORY */}
      {activeTab === "directory" && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Provisioned Accounts &amp; Pending Access Keys
            </h2>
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
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 flex justify-between">
                    <span>{item.jobTitle || item.department}</span>
                    <span className="font-semibold text-[#ED2618]">{item.dashboardLabel}</span>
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
        </div>
      )}

      {/* TAB 3: LIVE PASSWORD CHANGE MONITOR */}
      {activeTab === "monitor" && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Real-Time Password Change Monitor
              </h2>
              <p className="text-xs text-slate-500">
                Automatically refreshes every 15 seconds when staff request a password change from sign-in or security settings.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Monitor
            </span>
          </div>

          {credRequests.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No password change requests recorded yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/10">
              <table className="w-full text-left text-xs">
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
