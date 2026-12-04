export type PositionTier = "EXECUTIVE" | "MANAGER" | "OFFICER" | "ASSISTANT";

export type RoleBlueprintId =
  | "EXECUTIVE_MD"
  | "EXECUTIVE_GM"
  | "HR_MANAGER"
  | "HR_ASSISTANT"
  | "OPS_MANAGER"
  | "OPS_ASSISTANT"
  | "SALES_MANAGER"
  | "SALES_EXECUTIVE"
  | "SUPPORT_LEAD"
  | "CUSTOMER_SERVICE"
  | "INFO_DESK"
  | "FINANCE_MANAGER"
  | "FINANCE_OFFICER"
  | "MARKETING_LEAD"
  | "ACADEMY_COORDINATOR"
  | "IT_ADMIN"
  | "IT_SUPPORT";

export type GranularPermission =
  | "hr.view_directory"
  | "hr.onboard_staff"
  | "hr.approve_leaves"
  | "hr.recommend_leaves"
  | "hr.run_payroll"
  | "hr.view_salaries"
  | "hr.disciplinary"
  | "hr.recruitment_approve"
  | "hr.recruitment_screen"
  | "ops.create_projects"
  | "ops.approve_clearances"
  | "ops.approve_budgets"
  | "ops.field_logs"
  | "ops.draft_reports"
  | "crm.view_all_deals"
  | "crm.manage_own_deals"
  | "crm.approve_contracts"
  | "support.view_enquiries"
  | "support.resolve_tickets"
  | "support.manage_sla"
  | "visitors.checkin_checkout"
  | "visitors.export_reports"
  | "finance.view_treasury"
  | "finance.approve_disbursements"
  | "finance.enter_records"
  | "marketing.send_campaigns"
  | "marketing.draft_campaigns"
  | "certificates.issue_batches"
  | "academy.manage_cohorts"
  | "it.provision_users"
  | "it.approve_password_resets"
  | "it.security_policies";

export interface RoleBlueprint {
  id: RoleBlueprintId;
  label: string;
  department: string;
  positionTier: PositionTier;
  primaryWorkspace: string;
  homeRoute: string;
  dashboardTitle: string;
  dashboardSubtitle: string;
  assignedModules: string[];
  permissions: GranularPermission[];
  summary: string;
}

export const ROLE_BLUEPRINTS: Record<RoleBlueprintId, RoleBlueprint> = {
  EXECUTIVE_MD: {
    id: "EXECUTIVE_MD",
    label: "Managing Director / CEO",
    department: "EXECUTIVE",
    positionTier: "EXECUTIVE",
    primaryWorkspace: "executive",
    homeRoute: "/dashboard/md",
    dashboardTitle: "Executive MD Suite",
    dashboardSubtitle: "Enterprise-wide strategic oversight, approvals, and financial intelligence.",
    assignedModules: ["dashboard", "hr", "crm", "finance", "projects", "reports", "visitors", "certificates", "users", "storage"],
    permissions: [
      "hr.view_directory", "hr.onboard_staff", "hr.approve_leaves", "hr.run_payroll", "hr.view_salaries", "hr.disciplinary", "hr.recruitment_approve",
      "ops.create_projects", "ops.approve_clearances", "ops.approve_budgets", "ops.field_logs", "ops.draft_reports",
      "crm.view_all_deals", "crm.approve_contracts", "support.view_enquiries", "support.resolve_tickets", "support.manage_sla",
      "visitors.checkin_checkout", "visitors.export_reports", "finance.view_treasury", "finance.approve_disbursements",
      "marketing.send_campaigns", "certificates.issue_batches", "academy.manage_cohorts",
      "it.provision_users", "it.approve_password_resets", "it.security_policies",
    ],
    summary: "Full organization-wide executive visibility and final approval authority.",
  },
  EXECUTIVE_GM: {
    id: "EXECUTIVE_GM",
    label: "General Manager",
    department: "EXECUTIVE",
    positionTier: "EXECUTIVE",
    primaryWorkspace: "executive",
    homeRoute: "/dashboard/gm",
    dashboardTitle: "General Manager Operational Command",
    dashboardSubtitle: "Cross-departmental operational oversight, clearances, and execution.",
    assignedModules: ["dashboard", "hr", "crm", "projects", "reports", "visitors", "storage"],
    permissions: [
      "hr.view_directory", "hr.approve_leaves", "hr.recruitment_approve",
      "ops.create_projects", "ops.approve_clearances", "ops.approve_budgets", "ops.field_logs", "ops.draft_reports",
      "crm.view_all_deals", "support.view_enquiries", "visitors.checkin_checkout", "visitors.export_reports",
    ],
    summary: "Cross-directorate operational governance and management approvals.",
  },
  HR_MANAGER: {
    id: "HR_MANAGER",
    label: "HR Manager",
    department: "HR",
    positionTier: "MANAGER",
    primaryWorkspace: "hr",
    homeRoute: "/hr",
    dashboardTitle: "People & HR Command Center",
    dashboardSubtitle: "Full workforce governance, payroll runs, final leave approvals, and HR analytics.",
    assignedModules: ["hr", "visitors", "forms", "storage"],
    permissions: [
      "hr.view_directory", "hr.onboard_staff", "hr.approve_leaves", "hr.recommend_leaves",
      "hr.run_payroll", "hr.view_salaries", "hr.disciplinary", "hr.recruitment_approve", "hr.recruitment_screen",
      "visitors.checkin_checkout",
    ],
    summary: "Full HR authority including Payroll, Salaries, Final Leave Approvals & Disciplinary.",
  },
  HR_ASSISTANT: {
    id: "HR_ASSISTANT",
    label: "HR Assistant",
    department: "HR",
    positionTier: "ASSISTANT",
    primaryWorkspace: "hr",
    homeRoute: "/hr",
    dashboardTitle: "HR Operations & Onboarding Desk",
    dashboardSubtitle: "Staff onboarding checklists, attendance tracking, candidate screening, and leave intake.",
    assignedModules: ["hr", "storage"],
    permissions: [
      "hr.view_directory", "hr.onboard_staff", "hr.recommend_leaves", "hr.recruitment_screen",
    ],
    summary: "Operational HR execution only — salaries, payroll runs, and final approvals are restricted.",
  },
  OPS_MANAGER: {
    id: "OPS_MANAGER",
    label: "Operations Manager",
    department: "OPERATIONS",
    positionTier: "MANAGER",
    primaryWorkspace: "operations",
    homeRoute: "/dashboard?tab=operations",
    dashboardTitle: "Operations Command Center",
    dashboardSubtitle: "Manage infrastructure projects, approve clearances, and oversee site execution.",
    assignedModules: ["operations", "projects", "reports", "visitors", "storage"],
    permissions: [
      "ops.create_projects", "ops.approve_clearances", "ops.approve_budgets", "ops.field_logs", "ops.draft_reports",
      "visitors.checkin_checkout",
    ],
    summary: "Full project creation, budget approval, and site clearance sign-off authority.",
  },
  OPS_ASSISTANT: {
    id: "OPS_ASSISTANT",
    label: "Operations Assistant / Site Coordinator",
    department: "OPERATIONS",
    positionTier: "ASSISTANT",
    primaryWorkspace: "operations",
    homeRoute: "/dashboard?tab=operations",
    dashboardTitle: "Operations Field Execution Desk",
    dashboardSubtitle: "Daily site logs, milestone updates, draft field reports, and clearance requests.",
    assignedModules: ["operations", "projects", "storage"],
    permissions: [
      "ops.field_logs", "ops.draft_reports",
    ],
    summary: "Field execution & reporting only — project deletion, budget approvals, and clearance sign-off restricted.",
  },
  SALES_MANAGER: {
    id: "SALES_MANAGER",
    label: "Sales Manager",
    department: "COMMERCIAL",
    positionTier: "MANAGER",
    primaryWorkspace: "crm",
    homeRoute: "/crm-portal",
    dashboardTitle: "Commercial & Sales Command",
    dashboardSubtitle: "Team-wide deal pipeline, revenue forecasts, and contract approvals.",
    assignedModules: ["crm", "forms", "enquiries", "storage"],
    permissions: [
      "crm.view_all_deals", "crm.manage_own_deals", "crm.approve_contracts", "support.view_enquiries",
    ],
    summary: "Full commercial pipeline visibility, team targets, and contract sign-off.",
  },
  SALES_EXECUTIVE: {
    id: "SALES_EXECUTIVE",
    label: "Sales Executive / Business Development",
    department: "COMMERCIAL",
    positionTier: "OFFICER",
    primaryWorkspace: "crm",
    homeRoute: "/crm-portal",
    dashboardTitle: "Sales Executive Pipeline Desk",
    dashboardSubtitle: "Manage your assigned client leads, follow-ups, proposals, and deal stages.",
    assignedModules: ["crm", "forms", "storage"],
    permissions: [
      "crm.manage_own_deals", "support.view_enquiries",
    ],
    summary: "Scoped to personal leads, client follow-ups, and proposal drafts.",
  },
  SUPPORT_LEAD: {
    id: "SUPPORT_LEAD",
    label: "Customer Support Lead",
    department: "SUPPORT",
    positionTier: "MANAGER",
    primaryWorkspace: "support",
    homeRoute: "/enquiries",
    dashboardTitle: "Customer Support Command",
    dashboardSubtitle: "Client enquiries, SLA escalations, and support team resolution tracking.",
    assignedModules: ["enquiries", "messages", "visitors", "storage"],
    permissions: [
      "support.view_enquiries", "support.resolve_tickets", "support.manage_sla", "visitors.checkin_checkout",
    ],
    summary: "Full customer enquiry queue, SLA escalations, and ticket resolution sign-off.",
  },
  CUSTOMER_SERVICE: {
    id: "CUSTOMER_SERVICE",
    label: "Customer Service Representative",
    department: "SUPPORT",
    positionTier: "OFFICER",
    primaryWorkspace: "support",
    homeRoute: "/enquiries",
    dashboardTitle: "Customer Service Desk",
    dashboardSubtitle: "Respond to client enquiries, log service requests, and coordinate resolutions.",
    assignedModules: ["enquiries", "messages", "storage"],
    permissions: [
      "support.view_enquiries", "support.resolve_tickets",
    ],
    summary: "Client support queue & enquiry handling without administrative SLA overrides.",
  },
  INFO_DESK: {
    id: "INFO_DESK",
    label: "Information Desk / Front Office Officer",
    department: "RECEPTION",
    positionTier: "OFFICER",
    primaryWorkspace: "reception",
    homeRoute: "/visitors",
    dashboardTitle: "Information & Reception Desk",
    dashboardSubtitle: "Visitor check-in/check-out, digital pass verification, and front-desk enquiry routing.",
    assignedModules: ["visitors", "enquiries"],
    permissions: [
      "visitors.checkin_checkout", "support.view_enquiries",
    ],
    summary: "Dedicated front-office desk for visitor management and general enquiry intake.",
  },
  FINANCE_MANAGER: {
    id: "FINANCE_MANAGER",
    label: "Finance Controller / Manager",
    department: "FINANCE",
    positionTier: "MANAGER",
    primaryWorkspace: "finance",
    homeRoute: "/reports",
    dashboardTitle: "Finance & Treasury Command",
    dashboardSubtitle: "Treasury oversight, payroll disbursements, and executive financial reporting.",
    assignedModules: ["finance", "reports", "hr", "storage"],
    permissions: [
      "finance.view_treasury", "finance.approve_disbursements", "finance.enter_records", "hr.run_payroll",
    ],
    summary: "Full financial reporting, disbursement approvals, and payroll settlement.",
  },
  FINANCE_OFFICER: {
    id: "FINANCE_OFFICER",
    label: "Accounts / Finance Officer",
    department: "FINANCE",
    positionTier: "ASSISTANT",
    primaryWorkspace: "finance",
    homeRoute: "/reports",
    dashboardTitle: "Accounts & Ledger Desk",
    dashboardSubtitle: "Expense intake, invoice logging, and draft financial reconciliations.",
    assignedModules: ["finance", "reports", "storage"],
    permissions: [
      "finance.enter_records",
    ],
    summary: "Accounting entry and reconciliations only — treasury approvals restricted.",
  },
  MARKETING_LEAD: {
    id: "MARKETING_LEAD",
    label: "Marketing & Comms Lead",
    department: "MARKETING",
    positionTier: "MANAGER",
    primaryWorkspace: "marketing",
    homeRoute: "/marketing/campaigns",
    dashboardTitle: "Marketing & Broadcast Studio",
    dashboardSubtitle: "Bulk email campaigns, audience segmentation, forms, and certificate issuance.",
    assignedModules: ["campaigns", "forms", "certificates", "storage"],
    permissions: [
      "marketing.send_campaigns", "marketing.draft_campaigns", "certificates.issue_batches",
    ],
    summary: "Full campaign dispatch, audience management, and certificate batch issuance.",
  },
  ACADEMY_COORDINATOR: {
    id: "ACADEMY_COORDINATOR",
    label: "Clan Academy & Certificate Coordinator",
    department: "CLAN",
    positionTier: "OFFICER",
    primaryWorkspace: "clan",
    homeRoute: "/clan",
    dashboardTitle: "Dexta Clan Academy Desk",
    dashboardSubtitle: "Cohort admissions, participant rosters, and automated certificate dispatch.",
    assignedModules: ["clan", "certificates", "forms", "storage"],
    permissions: [
      "academy.manage_cohorts", "certificates.issue_batches", "marketing.draft_campaigns",
    ],
    summary: "Manage Clan Academy cohorts, admissions, and certificate issuance.",
  },
  IT_ADMIN: {
    id: "IT_ADMIN",
    label: "IT Administrator",
    department: "IT",
    positionTier: "MANAGER",
    primaryWorkspace: "systems",
    homeRoute: "/access-keys",
    dashboardTitle: "IT Access & Systems Command",
    dashboardSubtitle: "Team account provisioning, access keys, password-change approvals, and security governance.",
    assignedModules: ["systems", "users", "forms", "storage", "certificates"],
    permissions: [
      "it.provision_users", "it.approve_password_resets", "it.security_policies",
    ],
    summary: "Full IT provisioning, access key issuance, and security monitoring.",
  },
  IT_SUPPORT: {
    id: "IT_SUPPORT",
    label: "IT Support Officer",
    department: "IT",
    positionTier: "ASSISTANT",
    primaryWorkspace: "systems",
    homeRoute: "/it",
    dashboardTitle: "IT Helpdesk & Monitor",
    dashboardSubtitle: "Password change triage, active session monitoring, and staff support.",
    assignedModules: ["systems"],
    permissions: [
      "it.approve_password_resets",
    ],
    summary: "Password reset triage and session support without policy override powers.",
  },
};

export interface RbacUserInput {
  role?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  seniorityLevel?: string | null;
  primaryWorkspace?: string | null;
  assignedModules?: string | null;
}

export interface UserCapabilities {
  blueprint: RoleBlueprint;
  department: string;
  positionTier: PositionTier;
  isManagerOrAbove: boolean;
  isAssistantOrOfficer: boolean;
  permissions: Set<GranularPermission>;
  homeRoute: string;
  dashboardTitle: string;
  dashboardSubtitle: string;
  has: (perm: GranularPermission) => boolean;
}

export function inferRoleBlueprint(user: RbacUserInput): RoleBlueprint {
  const role = (user.role || "").toUpperCase();
  const dept = (user.department || "").toUpperCase();
  const title = (user.jobTitle || "").toUpperCase();
  const seniority = (user.seniorityLevel || "").toUpperCase();
  const ws = (user.primaryWorkspace || "").toLowerCase().trim();

  // Direct blueprint ID match if stored in jobTitle/workspace
  if (title in ROLE_BLUEPRINTS) {
    return ROLE_BLUEPRINTS[title as RoleBlueprintId];
  }

  const isAssistantLike =
    seniority === "JUNIOR" ||
    seniority === "MID" ||
    title.includes("ASSISTANT") ||
    title.includes("OFFICER") ||
    title.includes("COORDINATOR") ||
    title.includes("ASSOCIATE") ||
    title.includes("REPRESENTATIVE") ||
    title.includes("RECEPTION") ||
    title.includes("EXECUTIVE") && title.includes("SALES");

  if (role === "SUPER_ADMIN" || dept === "EXECUTIVE" || title.includes("CEO") || title.includes("MANAGING DIRECTOR")) {
    return title.includes("GENERAL MANAGER") || title === "GM"
      ? ROLE_BLUEPRINTS.EXECUTIVE_GM
      : ROLE_BLUEPRINTS.EXECUTIVE_MD;
  }
  if (title.includes("GENERAL MANAGER") || title === "GM") {
    return ROLE_BLUEPRINTS.EXECUTIVE_GM;
  }

  if (dept === "HR" || dept === "HUMAN RESOURCES" || ws === "hr" || title.includes("HR") || title.includes("HUMAN RESOURCES")) {
    return isAssistantLike && !title.includes("MANAGER") && !title.includes("HEAD") && !title.includes("LEAD")
      ? ROLE_BLUEPRINTS.HR_ASSISTANT
      : ROLE_BLUEPRINTS.HR_MANAGER;
  }

  if (dept === "RECEPTION" || ws === "reception" || title.includes("INFORMATION DESK") || title.includes("FRONT DESK") || title.includes("RECEPTION")) {
    return ROLE_BLUEPRINTS.INFO_DESK;
  }

  if (dept === "SUPPORT" || ws === "support" || title.includes("CUSTOMER SUPPORT") || title.includes("CUSTOMER SERVICE") || title.includes("CLIENT EXPERIENCE")) {
    return isAssistantLike && !title.includes("LEAD") && !title.includes("MANAGER")
      ? ROLE_BLUEPRINTS.CUSTOMER_SERVICE
      : ROLE_BLUEPRINTS.SUPPORT_LEAD;
  }

  if (dept === "COMMERCIAL" || ws === "crm" || title.includes("SALES") || title.includes("COMMERCIAL") || title.includes("BUSINESS DEVELOPMENT")) {
    return title.includes("MANAGER") || title.includes("HEAD") || title.includes("DIRECTOR")
      ? ROLE_BLUEPRINTS.SALES_MANAGER
      : ROLE_BLUEPRINTS.SALES_EXECUTIVE;
  }

  if (dept === "FINANCE" || dept === "ACCOUNTS" || ws === "finance" || title.includes("FINANCE") || title.includes("TREASURY") || title.includes("ACCOUNT")) {
    return isAssistantLike && !title.includes("CONTROLLER") && !title.includes("MANAGER")
      ? ROLE_BLUEPRINTS.FINANCE_OFFICER
      : ROLE_BLUEPRINTS.FINANCE_MANAGER;
  }

  if (dept === "MARKETING" || ws === "marketing" || title.includes("MARKETING")) {
    return ROLE_BLUEPRINTS.MARKETING_LEAD;
  }

  if (dept === "CLAN" || ws === "clan" || title.includes("CLAN") || title.includes("ACADEMY")) {
    return ROLE_BLUEPRINTS.ACADEMY_COORDINATOR;
  }

  if (dept === "IT" || ws === "systems" || title.includes("IT ") || title.includes("SYSTEMS")) {
    return isAssistantLike && !title.includes("ADMIN") && !title.includes("ARCHITECT") && !title.includes("MANAGER")
      ? ROLE_BLUEPRINTS.IT_SUPPORT
      : ROLE_BLUEPRINTS.IT_ADMIN;
  }

  return isAssistantLike && !title.includes("MANAGER") && !title.includes("DIRECTOR")
    ? ROLE_BLUEPRINTS.OPS_ASSISTANT
    : ROLE_BLUEPRINTS.OPS_MANAGER;
}

export function resolveUserCapabilities(user: RbacUserInput): UserCapabilities {
  const blueprint = inferRoleBlueprint(user);
  const perms = new Set<GranularPermission>(blueprint.permissions);

  // Merge any explicit custom permissions stored in assignedModules if prefixed with "perm:"
  if (user.assignedModules) {
    try {
      const parsed = JSON.parse(user.assignedModules);
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (typeof entry === "string" && entry.startsWith("perm:")) {
            perms.add(entry.slice(5) as GranularPermission);
          }
        }
      }
    } catch {
      // ignore malformed JSON
    }
  }

  const isManagerOrAbove =
    blueprint.positionTier === "EXECUTIVE" || blueprint.positionTier === "MANAGER";

  return {
    blueprint,
    department: blueprint.department,
    positionTier: blueprint.positionTier,
    isManagerOrAbove,
    isAssistantOrOfficer: !isManagerOrAbove,
    permissions: perms,
    homeRoute: blueprint.homeRoute,
    dashboardTitle: blueprint.dashboardTitle,
    dashboardSubtitle: blueprint.dashboardSubtitle,
    has: (perm: GranularPermission) => perms.has(perm),
  };
}
