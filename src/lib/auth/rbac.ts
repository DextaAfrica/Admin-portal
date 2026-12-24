export type PositionTier = "EXECUTIVE" | "MANAGER" | "OFFICER" | "ASSISTANT" | "CLIENT";

export type OrganogramDivision =
  | "TOP_LEADERSHIP"
  | "OPERATIONS"
  | "PROJECTS_DEVELOPMENTS"
  | "CLIENT_RELATIONS"
  | "CLIENT_PORTAL"
  | "FINANCE"
  | "HUMAN_RESOURCES"
  | "SALES_MARKETING"
  | "LEGAL_COMPLIANCE"
  | "IT_GOVERNANCE";

export type RoleBlueprintId =
  // Top Leadership & C-Suite
  | "EXECUTIVE_MD"
  | "EXECUTIVE_GM"
  | "CSO_COO"
  | "CSO_CFO"
  | "CSO_CHRO"
  | "CSO_CMO"
  | "CSO_CLO"
  // Human Resources
  | "HR_MANAGER"
  | "HR_ASSISTANT"
  | "HR_RECRUITMENT_UNIT"
  | "HR_TRAINING_UNIT"
  | "HR_PERFORMANCE_UNIT"
  | "HR_COMPENSATION_UNIT"
  // Operations
  | "OPS_MANAGER"
  | "OPS_ASSISTANT"
  | "ADMIN_OFFICER"
  | "PROCUREMENT_OFFICER"
  | "INFO_DESK"
  | "FIELD_SUPPORT_STAFF"
  // Projects & Developments
  | "HEAD_OF_PROJECTS"
  | "PROJECT_TECHNICAL_STAFF"
  // Client Relations
  | "SUPPORT_LEAD"
  | "CUSTOMER_SERVICE"
  | "RECOVERY_SUPPORT_OFFICER"
  // Finance
  | "FINANCE_MANAGER"
  | "FINANCE_OFFICER"
  | "PAYROLL_OFFICER"
  | "TAX_COMPLIANCE_OFFICER"
  // Sales & Marketing
  | "SALES_MANAGER"
  | "SALES_EXECUTIVE"
  | "MARKETING_LEAD"
  | "CONTENT_CREATOR"
  | "ACADEMY_COORDINATOR"
  // Legal & Compliance
  | "HEAD_OF_LEGAL"
  | "LEGAL_COMPLIANCE_OFFICER"
  // IT & Governance
  | "IT_ADMIN"
  | "IT_SUPPORT"
  // External Client & Investor Portal
  | "CLIENT_PORTAL"
  | "INVESTOR_PORTAL";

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
  | "ops.procurement"
  | "crm.view_all_deals"
  | "crm.manage_own_deals"
  | "crm.approve_contracts"
  | "support.view_enquiries"
  | "support.resolve_tickets"
  | "support.manage_sla"
  | "support.recovery"
  | "visitors.checkin_checkout"
  | "visitors.export_reports"
  | "finance.view_treasury"
  | "finance.approve_disbursements"
  | "finance.enter_records"
  | "finance.tax_compliance"
  | "marketing.send_campaigns"
  | "marketing.draft_campaigns"
  | "marketing.editorial"
  | "certificates.issue_batches"
  | "academy.manage_cohorts"
  | "legal.manage_contracts"
  | "legal.compliance_audit"
  | "legal.approve_docs"
  | "it.provision_users"
  | "it.approve_password_resets"
  | "it.security_policies"
  | "client.view_projects"
  | "client.view_documents"
  | "client.submit_enquiries";

export interface RoleBlueprint {
  id: RoleBlueprintId;
  label: string;
  division: OrganogramDivision;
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
  // ─── 1. TOP LEADERSHIP & C-SUITE ──────────────────────────────────────────
  EXECUTIVE_MD: {
    id: "EXECUTIVE_MD",
    label: "Chairman / MD / CEO",
    division: "TOP_LEADERSHIP",
    department: "EXECUTIVE",
    positionTier: "EXECUTIVE",
    primaryWorkspace: "executive",
    homeRoute: "/dashboard/executive",
    dashboardTitle: "Executive MD / CEO Suite",
    dashboardSubtitle: "Organization-wide strategic oversight, final approvals, and board intelligence.",
    assignedModules: ["dashboard", "hr", "crm", "finance", "projects", "reports", "visitors", "certificates", "legal", "users", "storage"],
    permissions: [
      "hr.view_directory", "hr.onboard_staff", "hr.approve_leaves", "hr.run_payroll", "hr.view_salaries", "hr.disciplinary", "hr.recruitment_approve",
      "ops.create_projects", "ops.approve_clearances", "ops.approve_budgets", "ops.field_logs", "ops.draft_reports", "ops.procurement",
      "crm.view_all_deals", "crm.approve_contracts", "support.view_enquiries", "support.resolve_tickets", "support.manage_sla",
      "visitors.checkin_checkout", "visitors.export_reports", "finance.view_treasury", "finance.approve_disbursements", "finance.tax_compliance",
      "marketing.send_campaigns", "marketing.editorial", "certificates.issue_batches", "academy.manage_cohorts",
      "legal.manage_contracts", "legal.compliance_audit", "legal.approve_docs",
      "it.provision_users", "it.approve_password_resets", "it.security_policies",
    ],
    summary: "Full organization-wide executive visibility and final sign-off authority.",
  },
  EXECUTIVE_GM: {
    id: "EXECUTIVE_GM",
    label: "General Manager",
    division: "TOP_LEADERSHIP",
    department: "EXECUTIVE",
    positionTier: "EXECUTIVE",
    primaryWorkspace: "executive",
    homeRoute: "/dashboard/gm",
    dashboardTitle: "General Manager Operational Command",
    dashboardSubtitle: "Cross-departmental operational oversight, client relations, and project clearances.",
    assignedModules: ["dashboard", "hr", "crm", "projects", "reports", "visitors", "legal", "storage"],
    permissions: [
      "hr.view_directory", "hr.approve_leaves", "hr.recruitment_approve",
      "ops.create_projects", "ops.approve_clearances", "ops.approve_budgets", "ops.field_logs", "ops.draft_reports", "ops.procurement",
      "crm.view_all_deals", "support.view_enquiries", "support.manage_sla", "visitors.checkin_checkout", "visitors.export_reports",
    ],
    summary: "Oversees Operations, HR, Finance, Projects, Business Development, Marketing, and Legal.",
  },
  CSO_COO: {
    id: "CSO_COO",
    label: "Chief Operating Officer (COO)",
    division: "TOP_LEADERSHIP",
    department: "OPERATIONS",
    positionTier: "EXECUTIVE",
    primaryWorkspace: "operations",
    homeRoute: "/dashboard?tab=operations",
    dashboardTitle: "COO Operations & Projects Command",
    dashboardSubtitle: "Executive command over Operations, Procurement, Front Office, and Projects/Developments.",
    assignedModules: ["operations", "projects", "reports", "visitors", "storage"],
    permissions: [
      "ops.create_projects", "ops.approve_clearances", "ops.approve_budgets", "ops.field_logs", "ops.draft_reports", "ops.procurement",
      "visitors.checkin_checkout", "visitors.export_reports",
    ],
    summary: "C-Suite oversight of Operations and Projects/Developments.",
  },
  CSO_CFO: {
    id: "CSO_CFO",
    label: "Chief Financial Officer (CFO)",
    division: "TOP_LEADERSHIP",
    department: "FINANCE",
    positionTier: "EXECUTIVE",
    primaryWorkspace: "finance",
    homeRoute: "/reports",
    dashboardTitle: "CFO Treasury & Financial Command",
    dashboardSubtitle: "Executive oversight of Accounts, Payroll, Cashiers, and Tax Compliance.",
    assignedModules: ["finance", "reports", "hr", "storage"],
    permissions: ["finance.view_treasury", "finance.approve_disbursements", "finance.enter_records", "finance.tax_compliance", "hr.run_payroll", "hr.view_salaries"],
    summary: "C-Suite oversight of Finance, Payroll, and Statutory Tax Compliance.",
  },
  CSO_CHRO: {
    id: "CSO_CHRO",
    label: "Chief HR Officer (CHRO)",
    division: "TOP_LEADERSHIP",
    department: "HR",
    positionTier: "EXECUTIVE",
    primaryWorkspace: "hr",
    homeRoute: "/hr",
    dashboardTitle: "CHRO People & Culture Command",
    dashboardSubtitle: "Executive oversight of Recruitment, Training, Performance, Compensation, and HR Compliance.",
    assignedModules: ["hr", "visitors", "forms", "storage"],
    permissions: ["hr.view_directory", "hr.onboard_staff", "hr.approve_leaves", "hr.run_payroll", "hr.view_salaries", "hr.disciplinary", "hr.recruitment_approve"],
    summary: "C-Suite oversight of all Human Resources units.",
  },
  CSO_CMO: {
    id: "CSO_CMO",
    label: "Chief Marketing Officer (CMO)",
    division: "TOP_LEADERSHIP",
    department: "MARKETING",
    positionTier: "EXECUTIVE",
    primaryWorkspace: "marketing",
    homeRoute: "/marketing/campaigns",
    dashboardTitle: "CMO Sales, Brand & Growth Command",
    dashboardSubtitle: "Executive oversight of Sales Executives, Digital Marketing, Content, Brand & Design.",
    assignedModules: ["campaigns", "crm", "forms", "certificates", "storage"],
    permissions: ["crm.view_all_deals", "crm.approve_contracts", "marketing.send_campaigns", "marketing.draft_campaigns", "marketing.editorial", "certificates.issue_batches"],
    summary: "C-Suite oversight of Sales, Marketing, Brand, and Editorial.",
  },
  CSO_CLO: {
    id: "CSO_CLO",
    label: "Chief Legal Officer (CLO)",
    division: "TOP_LEADERSHIP",
    department: "LEGAL",
    positionTier: "EXECUTIVE",
    primaryWorkspace: "legal",
    homeRoute: "/legal",
    dashboardTitle: "CLO Legal & Compliance Command",
    dashboardSubtitle: "Executive oversight of Legal Officers, Regulatory Compliance, and Contract Documentation.",
    assignedModules: ["legal", "reports", "storage"],
    permissions: ["legal.manage_contracts", "legal.compliance_audit", "legal.approve_docs", "crm.approve_contracts"],
    summary: "C-Suite oversight of Legal, Statutory Compliance, and Contracts.",
  },

  // ─── 2. HUMAN RESOURCES ───────────────────────────────────────────────────
  HR_MANAGER: {
    id: "HR_MANAGER",
    label: "HR Manager",
    division: "HUMAN_RESOURCES",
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
    label: "HR Assistant / Operations Unit",
    division: "HUMAN_RESOURCES",
    department: "HR",
    positionTier: "ASSISTANT",
    primaryWorkspace: "hr",
    homeRoute: "/hr",
    dashboardTitle: "HR Operations & Onboarding Desk",
    dashboardSubtitle: "Staff onboarding checklists, attendance tracking, candidate screening, and leave intake.",
    assignedModules: ["hr", "storage"],
    permissions: ["hr.view_directory", "hr.onboard_staff", "hr.recommend_leaves", "hr.recruitment_screen"],
    summary: "Operational HR execution only — salaries, payroll runs, and final approvals are restricted.",
  },
  HR_RECRUITMENT_UNIT: {
    id: "HR_RECRUITMENT_UNIT",
    label: "Recruitment & Talent Acquisition Officer",
    division: "HUMAN_RESOURCES",
    department: "HR",
    positionTier: "OFFICER",
    primaryWorkspace: "hr",
    homeRoute: "/hr",
    dashboardTitle: "Talent Acquisition & Hiring Desk",
    dashboardSubtitle: "Manage job requisitions, candidate pipelines, interviews, and onboarding handoffs.",
    assignedModules: ["hr", "forms", "storage"],
    permissions: ["hr.view_directory", "hr.recruitment_screen", "hr.onboard_staff"],
    summary: "Focused on recruitment pipelines and onboarding without payroll access.",
  },
  HR_TRAINING_UNIT: {
    id: "HR_TRAINING_UNIT",
    label: "Training & Development Officer",
    division: "HUMAN_RESOURCES",
    department: "HR",
    positionTier: "OFFICER",
    primaryWorkspace: "hr",
    homeRoute: "/hr",
    dashboardTitle: "Learning, Training & Certificates Desk",
    dashboardSubtitle: "Coordinate staff training programs, skill development, and completion certificates.",
    assignedModules: ["hr", "certificates", "storage"],
    permissions: ["hr.view_directory", "certificates.issue_batches"],
    summary: "Training programs and certificate issuance without payroll/disciplinary access.",
  },
  HR_PERFORMANCE_UNIT: {
    id: "HR_PERFORMANCE_UNIT",
    label: "Performance Management Officer",
    division: "HUMAN_RESOURCES",
    department: "HR",
    positionTier: "OFFICER",
    primaryWorkspace: "hr",
    homeRoute: "/hr",
    dashboardTitle: "Performance & KPI Review Desk",
    dashboardSubtitle: "Track staff KPIs, appraisal cycles, and probation confirmation reviews.",
    assignedModules: ["hr", "storage"],
    permissions: ["hr.view_directory", "hr.recommend_leaves"],
    summary: "KPI tracking and appraisal reviews without payroll access.",
  },
  HR_COMPENSATION_UNIT: {
    id: "HR_COMPENSATION_UNIT",
    label: "Compensation & Benefits Officer",
    division: "HUMAN_RESOURCES",
    department: "HR",
    positionTier: "OFFICER",
    primaryWorkspace: "hr",
    homeRoute: "/hr",
    dashboardTitle: "Compensation, Payroll & Benefits Desk",
    dashboardSubtitle: "Prepare payroll runs, statutory deductions (PAYE/Pension/NSITF), and staff benefits.",
    assignedModules: ["hr", "reports", "storage"],
    permissions: ["hr.view_directory", "hr.run_payroll", "hr.view_salaries"],
    summary: "Authorized for compensation, benefits, and statutory payroll preparation.",
  },

  // ─── 3. OPERATIONS ────────────────────────────────────────────────────────
  OPS_MANAGER: {
    id: "OPS_MANAGER",
    label: "Head of Operations / Operations Manager",
    division: "OPERATIONS",
    department: "OPERATIONS",
    positionTier: "MANAGER",
    primaryWorkspace: "operations",
    homeRoute: "/dashboard?tab=operations",
    dashboardTitle: "Operations Command Center",
    dashboardSubtitle: "Manage infrastructure projects, procurement, clearances, and site execution.",
    assignedModules: ["operations", "projects", "reports", "visitors", "storage"],
    permissions: ["ops.create_projects", "ops.approve_clearances", "ops.approve_budgets", "ops.field_logs", "ops.draft_reports", "ops.procurement", "visitors.checkin_checkout"],
    summary: "Full project, procurement, budget approval, and site clearance authority.",
  },
  OPS_ASSISTANT: {
    id: "OPS_ASSISTANT",
    label: "Office Assistant / Operations Assistant",
    division: "OPERATIONS",
    department: "OPERATIONS",
    positionTier: "ASSISTANT",
    primaryWorkspace: "operations",
    homeRoute: "/dashboard?tab=operations",
    dashboardTitle: "Operations Support & Task Desk",
    dashboardSubtitle: "Daily operations logs, task execution, draft reports, and clearance submissions.",
    assignedModules: ["operations", "storage"],
    permissions: ["ops.field_logs", "ops.draft_reports"],
    summary: "Execution & reporting only — budget approvals and project deletion restricted.",
  },
  ADMIN_OFFICER: {
    id: "ADMIN_OFFICER",
    label: "Admin Officer",
    division: "OPERATIONS",
    department: "OPERATIONS",
    positionTier: "OFFICER",
    primaryWorkspace: "operations",
    homeRoute: "/dashboard?tab=operations",
    dashboardTitle: "Administration & Facilities Desk",
    dashboardSubtitle: "Office administration, vendor coordination, document vault, and internal requests.",
    assignedModules: ["operations", "visitors", "forms", "storage"],
    permissions: ["ops.field_logs", "ops.draft_reports", "visitors.checkin_checkout"],
    summary: "Administrative coordination and office logistics without executive budget sign-off.",
  },
  PROCUREMENT_OFFICER: {
    id: "PROCUREMENT_OFFICER",
    label: "Procurement Officer",
    division: "OPERATIONS",
    department: "OPERATIONS",
    positionTier: "OFFICER",
    primaryWorkspace: "operations",
    homeRoute: "/dashboard?tab=operations",
    dashboardTitle: "Procurement & Vendor Desk",
    dashboardSubtitle: "Manage vendor requisitions, material quotes, purchase orders, and delivery logs.",
    assignedModules: ["operations", "projects", "storage"],
    permissions: ["ops.procurement", "ops.draft_reports"],
    summary: "Vendor & material procurement without executive disbursement approval.",
  },
  INFO_DESK: {
    id: "INFO_DESK",
    label: "Front Desk / Information Desk Officer",
    division: "OPERATIONS",
    department: "RECEPTION",
    positionTier: "OFFICER",
    primaryWorkspace: "reception",
    homeRoute: "/visitors",
    dashboardTitle: "Front Desk & Visitor Management",
    dashboardSubtitle: "Visitor check-in/check-out, digital pass validation, and front-desk enquiry routing.",
    assignedModules: ["visitors", "enquiries"],
    permissions: ["visitors.checkin_checkout", "support.view_enquiries"],
    summary: "Dedicated front-office desk for visitor management and general enquiry intake.",
  },
  FIELD_SUPPORT_STAFF: {
    id: "FIELD_SUPPORT_STAFF",
    label: "Driver / Security / Cleaner (Field Support)",
    division: "OPERATIONS",
    department: "OPERATIONS",
    positionTier: "ASSISTANT",
    primaryWorkspace: "hr",
    homeRoute: "/hr",
    dashboardTitle: "Staff Self-Service & Attendance",
    dashboardSubtitle: "Clock in/out, submit leave requests, view payslips, and check daily assignments.",
    assignedModules: ["hr"],
    permissions: ["ops.field_logs"],
    summary: "Personal self-service portal for attendance, leave requests, and payslips.",
  },

  // ─── 4. PROJECTS / DEVELOPMENTS ───────────────────────────────────────────
  HEAD_OF_PROJECTS: {
    id: "HEAD_OF_PROJECTS",
    label: "Head of Projects / Project Manager",
    division: "PROJECTS_DEVELOPMENTS",
    department: "PROJECTS",
    positionTier: "MANAGER",
    primaryWorkspace: "projects",
    homeRoute: "/projects",
    dashboardTitle: "Projects & Developments Command",
    dashboardSubtitle: "Lead developments, supervise engineers/architects/surveyors, and approve site milestones.",
    assignedModules: ["projects", "operations", "reports", "storage"],
    permissions: ["ops.create_projects", "ops.approve_clearances", "ops.field_logs", "ops.draft_reports"],
    summary: "Full project lifecycle management and milestone sign-off.",
  },
  PROJECT_TECHNICAL_STAFF: {
    id: "PROJECT_TECHNICAL_STAFF",
    label: "Engineer / Architect / Surveyor / Site Supervisor",
    division: "PROJECTS_DEVELOPMENTS",
    department: "PROJECTS",
    positionTier: "OFFICER",
    primaryWorkspace: "projects",
    homeRoute: "/projects",
    dashboardTitle: "Site Engineering & Technical Desk",
    dashboardSubtitle: "Update site milestones, upload drawings/surveys, and submit technical field reports.",
    assignedModules: ["projects", "storage"],
    permissions: ["ops.field_logs", "ops.draft_reports"],
    summary: "Technical site execution and milestone updates without budget/deletion authority.",
  },

  // ─── 5. CLIENT RELATIONS ──────────────────────────────────────────────────
  SUPPORT_LEAD: {
    id: "SUPPORT_LEAD",
    label: "Head of Client Relations / Support Lead",
    division: "CLIENT_RELATIONS",
    department: "SUPPORT",
    positionTier: "MANAGER",
    primaryWorkspace: "support",
    homeRoute: "/enquiries",
    dashboardTitle: "Client Relations Command",
    dashboardSubtitle: "Oversee Customer Service & Recovery Support officers, SLA targets, and escalations.",
    assignedModules: ["enquiries", "messages", "visitors", "storage"],
    permissions: ["support.view_enquiries", "support.resolve_tickets", "support.manage_sla", "support.recovery", "visitors.checkin_checkout"],
    summary: "Full client relations oversight, escalations, and SLA governance.",
  },
  CUSTOMER_SERVICE: {
    id: "CUSTOMER_SERVICE",
    label: "Customer Service Officer",
    division: "CLIENT_RELATIONS",
    department: "SUPPORT",
    positionTier: "OFFICER",
    primaryWorkspace: "support",
    homeRoute: "/enquiries",
    dashboardTitle: "Customer Service Desk",
    dashboardSubtitle: "Respond to client enquiries, log service tickets, and coordinate resolutions.",
    assignedModules: ["enquiries", "messages", "storage"],
    permissions: ["support.view_enquiries", "support.resolve_tickets"],
    summary: "Client support queue & enquiry handling without administrative overrides.",
  },
  RECOVERY_SUPPORT_OFFICER: {
    id: "RECOVERY_SUPPORT_OFFICER",
    label: "Recovery Support Officer",
    division: "CLIENT_RELATIONS",
    department: "SUPPORT",
    positionTier: "OFFICER",
    primaryWorkspace: "support",
    homeRoute: "/enquiries",
    dashboardTitle: "Client Recovery & Follow-Up Desk",
    dashboardSubtitle: "Manage client recovery cases, payment/account follow-ups, and resolution logs.",
    assignedModules: ["enquiries", "crm", "messages", "storage"],
    permissions: ["support.view_enquiries", "support.resolve_tickets", "support.recovery"],
    summary: "Dedicated client recovery and account resolution workflow.",
  },

  // ─── 6. FINANCE ───────────────────────────────────────────────────────────
  FINANCE_MANAGER: {
    id: "FINANCE_MANAGER",
    label: "Head of Finance / Finance Controller",
    division: "FINANCE",
    department: "FINANCE",
    positionTier: "MANAGER",
    primaryWorkspace: "finance",
    homeRoute: "/reports",
    dashboardTitle: "Finance & Treasury Command",
    dashboardSubtitle: "Treasury oversight, payroll disbursements, and executive financial reporting.",
    assignedModules: ["finance", "reports", "hr", "storage"],
    permissions: ["finance.view_treasury", "finance.approve_disbursements", "finance.enter_records", "finance.tax_compliance", "hr.run_payroll"],
    summary: "Full financial reporting, disbursement approvals, and payroll settlement.",
  },
  FINANCE_OFFICER: {
    id: "FINANCE_OFFICER",
    label: "Accountant / Cashier",
    division: "FINANCE",
    department: "FINANCE",
    positionTier: "ASSISTANT",
    primaryWorkspace: "finance",
    homeRoute: "/reports",
    dashboardTitle: "Accounts & Cashier Desk",
    dashboardSubtitle: "Expense intake, invoice logging, cashbook entries, and draft reconciliations.",
    assignedModules: ["finance", "reports", "storage"],
    permissions: ["finance.enter_records"],
    summary: "Accounting entry and cashbook reconciliations without treasury approval powers.",
  },
  PAYROLL_OFFICER: {
    id: "PAYROLL_OFFICER",
    label: "Payroll Officer",
    division: "FINANCE",
    department: "FINANCE",
    positionTier: "OFFICER",
    primaryWorkspace: "hr",
    homeRoute: "/hr",
    dashboardTitle: "Payroll & Statutory Disbursement Desk",
    dashboardSubtitle: "Process monthly salary runs, PAYE/Pension schedules, and payslip releases.",
    assignedModules: ["hr", "reports", "storage"],
    permissions: ["hr.run_payroll", "hr.view_salaries", "finance.enter_records"],
    summary: "Dedicated payroll computation and statutory remittance workflow.",
  },
  TAX_COMPLIANCE_OFFICER: {
    id: "TAX_COMPLIANCE_OFFICER",
    label: "Tax & Compliance Officer",
    division: "FINANCE",
    department: "FINANCE",
    positionTier: "OFFICER",
    primaryWorkspace: "finance",
    homeRoute: "/reports",
    dashboardTitle: "Tax & Statutory Compliance Desk",
    dashboardSubtitle: "Manage FIRS/PAYE, Pension, NSITF filings, tax audits, and compliance reports.",
    assignedModules: ["finance", "reports", "legal", "storage"],
    permissions: ["finance.tax_compliance", "finance.enter_records", "legal.compliance_audit"],
    summary: "Tax filings and regulatory compliance reporting.",
  },

  // ─── 7. SALES & MARKETING ─────────────────────────────────────────────────
  SALES_MANAGER: {
    id: "SALES_MANAGER",
    label: "Head of Sales & Marketing / Sales Manager",
    division: "SALES_MARKETING",
    department: "COMMERCIAL",
    positionTier: "MANAGER",
    primaryWorkspace: "crm",
    homeRoute: "/crm-portal",
    dashboardTitle: "Sales & Marketing Command",
    dashboardSubtitle: "Team-wide deal pipeline, revenue forecasts, contract approvals, and campaigns.",
    assignedModules: ["crm", "campaigns", "forms", "enquiries", "storage"],
    permissions: ["crm.view_all_deals", "crm.manage_own_deals", "crm.approve_contracts", "marketing.send_campaigns", "support.view_enquiries"],
    summary: "Full commercial pipeline visibility, team targets, and contract sign-off.",
  },
  SALES_EXECUTIVE: {
    id: "SALES_EXECUTIVE",
    label: "Sales Executive / Business Development",
    division: "SALES_MARKETING",
    department: "COMMERCIAL",
    positionTier: "OFFICER",
    primaryWorkspace: "crm",
    homeRoute: "/crm-portal",
    dashboardTitle: "Sales Executive Pipeline Desk",
    dashboardSubtitle: "Manage your assigned client leads, follow-ups, proposals, and deal stages.",
    assignedModules: ["crm", "forms", "storage"],
    permissions: ["crm.manage_own_deals", "support.view_enquiries"],
    summary: "Scoped to personal leads, client follow-ups, and proposal drafts.",
  },
  MARKETING_LEAD: {
    id: "MARKETING_LEAD",
    label: "Marketing Team / Digital Marketer / Brand Officer",
    division: "SALES_MARKETING",
    department: "MARKETING",
    positionTier: "OFFICER",
    primaryWorkspace: "marketing",
    homeRoute: "/marketing/campaigns",
    dashboardTitle: "Marketing & Brand Studio",
    dashboardSubtitle: "Email campaigns, audience lists, registration forms, and brand broadcasts.",
    assignedModules: ["campaigns", "forms", "certificates", "storage"],
    permissions: ["marketing.send_campaigns", "marketing.draft_campaigns", "certificates.issue_batches"],
    summary: "Campaign dispatch, audience segmentation, and certificate issuance.",
  },
  CONTENT_CREATOR: {
    id: "CONTENT_CREATOR",
    label: "Writer / Content Creator / Graphics Designer",
    division: "SALES_MARKETING",
    department: "MARKETING",
    positionTier: "OFFICER",
    primaryWorkspace: "content",
    homeRoute: "/journal",
    dashboardTitle: "Editorial & Creative Studio",
    dashboardSubtitle: "Publish news articles, website content, brand visuals, and campaign drafts.",
    assignedModules: ["content", "campaigns", "storage"],
    permissions: ["marketing.editorial", "marketing.draft_campaigns"],
    summary: "Editorial publishing and creative asset management.",
  },
  ACADEMY_COORDINATOR: {
    id: "ACADEMY_COORDINATOR",
    label: "Clan Academy & Certificate Coordinator",
    division: "SALES_MARKETING",
    department: "CLAN",
    positionTier: "OFFICER",
    primaryWorkspace: "clan",
    homeRoute: "/clan",
    dashboardTitle: "Dexta Clan Academy Desk",
    dashboardSubtitle: "Cohort admissions, participant rosters, and automated certificate dispatch.",
    assignedModules: ["clan", "certificates", "forms", "storage"],
    permissions: ["academy.manage_cohorts", "certificates.issue_batches", "marketing.draft_campaigns"],
    summary: "Manage Clan Academy cohorts, admissions, and certificate issuance.",
  },

  // ─── 8. LEGAL & COMPLIANCE ────────────────────────────────────────────────
  HEAD_OF_LEGAL: {
    id: "HEAD_OF_LEGAL",
    label: "Head of Legal",
    division: "LEGAL_COMPLIANCE",
    department: "LEGAL",
    positionTier: "MANAGER",
    primaryWorkspace: "legal",
    homeRoute: "/legal",
    dashboardTitle: "Legal & Compliance Command",
    dashboardSubtitle: "Approve contracts, oversee regulatory compliance, and govern corporate documentation.",
    assignedModules: ["legal", "reports", "storage"],
    permissions: ["legal.manage_contracts", "legal.compliance_audit", "legal.approve_docs", "crm.approve_contracts"],
    summary: "Full legal review, contract approval, and compliance governance authority.",
  },
  LEGAL_COMPLIANCE_OFFICER: {
    id: "LEGAL_COMPLIANCE_OFFICER",
    label: "Legal / Compliance / Contract Officer",
    division: "LEGAL_COMPLIANCE",
    department: "LEGAL",
    positionTier: "OFFICER",
    primaryWorkspace: "legal",
    homeRoute: "/legal",
    dashboardTitle: "Legal, Compliance & Contracts Desk",
    dashboardSubtitle: "Draft contracts, track statutory compliance deadlines, and maintain legal archives.",
    assignedModules: ["legal", "storage"],
    permissions: ["legal.manage_contracts", "legal.compliance_audit"],
    summary: "Contract drafting and compliance tracking without final executive sign-off.",
  },

  // ─── 9. IT & GOVERNANCE ───────────────────────────────────────────────────
  IT_ADMIN: {
    id: "IT_ADMIN",
    label: "IT Administrator",
    division: "IT_GOVERNANCE",
    department: "IT",
    positionTier: "MANAGER",
    primaryWorkspace: "systems",
    homeRoute: "/dashboard?tab=systems",
    dashboardTitle: "IT Access & Systems Command",
    dashboardSubtitle: "Team account provisioning, access keys, password-change approvals, and security governance.",
    assignedModules: ["systems", "users", "forms", "storage", "certificates"],
    permissions: ["it.provision_users", "it.approve_password_resets", "it.security_policies"],
    summary: "Full IT provisioning, access key issuance, and security monitoring.",
  },
  IT_SUPPORT: {
    id: "IT_SUPPORT",
    label: "IT Support Officer",
    division: "IT_GOVERNANCE",
    department: "IT",
    positionTier: "ASSISTANT",
    primaryWorkspace: "systems",
    homeRoute: "/it",
    dashboardTitle: "IT Helpdesk & Monitor",
    dashboardSubtitle: "Password change triage, active session monitoring, and staff support.",
    assignedModules: ["systems"],
    permissions: ["it.approve_password_resets"],
    summary: "Password reset triage and session support without policy override powers.",
  },

  // ─── 10. CLIENT & INVESTOR PORTAL ─────────────────────────────────────────
  CLIENT_PORTAL: {
    id: "CLIENT_PORTAL",
    label: "Client / Property Buyer",
    division: "CLIENT_PORTAL",
    department: "CLIENT",
    positionTier: "CLIENT",
    primaryWorkspace: "client_portal",
    homeRoute: "/client-portal",
    dashboardTitle: "Client Property & Project Portal",
    dashboardSubtitle: "Track your property milestones, allocation documents, and support requests.",
    assignedModules: ["client_portal"],
    permissions: ["client.view_projects", "client.view_documents", "client.submit_enquiries"],
    summary: "Strictly isolated external client portal with zero access to internal company modules.",
  },
  INVESTOR_PORTAL: {
    id: "INVESTOR_PORTAL",
    label: "Investor / Capital Partner",
    division: "CLIENT_PORTAL",
    department: "INVESTOR",
    positionTier: "CLIENT",
    primaryWorkspace: "client_portal",
    homeRoute: "/client-portal",
    dashboardTitle: "Investor & Capital Partner Portal",
    dashboardSubtitle: "View project delivery updates, investment briefs, and partner documents.",
    assignedModules: ["client_portal"],
    permissions: ["client.view_projects", "client.view_documents", "client.submit_enquiries"],
    summary: "Strictly isolated external investor portal with zero access to internal company modules.",
  },
};

export const DIVISION_LABELS: Record<OrganogramDivision, string> = {
  TOP_LEADERSHIP: "Top Leadership & C-Suite",
  OPERATIONS: "Operations Division",
  PROJECTS_DEVELOPMENTS: "Projects & Developments",
  CLIENT_RELATIONS: "Client Relations",
  CLIENT_PORTAL: "Client & Investor Portal",
  FINANCE: "Finance Division",
  HUMAN_RESOURCES: "Human Resources",
  SALES_MARKETING: "Sales & Marketing",
  LEGAL_COMPLIANCE: "Legal & Compliance",
  IT_GOVERNANCE: "IT & Security Governance",
};

export interface RbacUserInput {
  role?: string | null;
  roleBlueprint?: string | null;
  permissionsJSON?: string | null;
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
  const dept = (user.department || "").toUpperCase().replace(/[ _-]+/g, " ").trim();
  const title = (user.jobTitle || "").toUpperCase();
  const seniority = (user.seniorityLevel || "").toUpperCase();
  const ws = (user.primaryWorkspace || "").toLowerCase().trim();
  const isAssistantLike =
    seniority === "JUNIOR" ||
    seniority === "MID" ||
    title.includes("ASSISTANT") ||
    title.includes("OFFICER") ||
    title.includes("COORDINATOR") ||
    title.includes("ASSOCIATE") ||
    title.includes("REPRESENTATIVE");

  const departmentDomain: Record<string, string> = {
    EXECUTIVE: "executive", OPERATIONS: "operations", ENGINEERING: "projects",
    ARCHITECTURE: "projects", PROJECTS: "projects", HR: "hr",
    "HUMAN RESOURCES": "hr", PEOPLE: "hr", FINANCE: "finance",
    ACCOUNTS: "finance", ACCOUNTING: "finance", COMMERCIAL: "crm",
    SALES: "crm", MARKETING: "marketing", CLAN: "clan", LEGAL: "legal",
    "IT": "systems", "IT GOVERNANCE": "systems", TECHNOLOGY: "systems",
    SUPPORT: "support", RECEPTION: "reception",
    CLIENT: "client_portal", INVESTOR: "client_portal",
  };
  const workspaceDomain: Record<string, string> = {
    operations: "operations", projects: "projects", hr: "hr", finance: "finance",
    crm: "crm", marketing: "marketing", content: "content", clan: "clan",
    legal: "legal", systems: "systems", support: "support", reception: "reception",
    executive: "executive", client_portal: "client_portal",
  };
  // Department is the security boundary. Workspace is a fallback for older
  // records that predate department normalization; titles never grant a domain.
  const domain = departmentDomain[dept] || workspaceDomain[ws] || "operations";
  const explicitId = user.roleBlueprint?.toUpperCase() as RoleBlueprintId | undefined;
  if (explicitId && ROLE_BLUEPRINTS[explicitId]) {
    const explicitBlueprint = ROLE_BLUEPRINTS[explicitId];
    const blueprintDomain = departmentDomain[explicitBlueprint.department.toUpperCase()] || "operations";
    if (blueprintDomain === domain) return explicitBlueprint;
  }

  if (domain === "client_portal") {
    if (dept === "INVESTOR" || title.includes("INVESTOR") || title.includes("PARTNER")) {
      return ROLE_BLUEPRINTS.INVESTOR_PORTAL;
    }
    return ROLE_BLUEPRINTS.CLIENT_PORTAL;
  }

  if (domain === "executive") {
    if (title.includes("COO") || title.includes("CHIEF OPERATING")) return ROLE_BLUEPRINTS.CSO_COO;
    if (title.includes("CFO") || title.includes("CHIEF FINANCIAL")) return ROLE_BLUEPRINTS.CSO_CFO;
    if (title.includes("CHRO") || title.includes("CHIEF HR")) return ROLE_BLUEPRINTS.CSO_CHRO;
    if (title.includes("CMO") || title.includes("CHIEF MARKETING")) return ROLE_BLUEPRINTS.CSO_CMO;
    if (title.includes("CLO") || title.includes("CHIEF LEGAL")) return ROLE_BLUEPRINTS.CSO_CLO;
    if (title.includes("GENERAL MANAGER") || title === "GM") return ROLE_BLUEPRINTS.EXECUTIVE_GM;
    return ROLE_BLUEPRINTS.EXECUTIVE_MD;
  }

  if (domain === "hr") {
    if (title.includes("RECRUIT") || title.includes("TALENT")) return ROLE_BLUEPRINTS.HR_RECRUITMENT_UNIT;
    if (title.includes("TRAIN")) return ROLE_BLUEPRINTS.HR_TRAINING_UNIT;
    if (title.includes("PERFORMANCE")) return ROLE_BLUEPRINTS.HR_PERFORMANCE_UNIT;
    if (title.includes("COMPENSATION") || title.includes("BENEFITS")) return ROLE_BLUEPRINTS.HR_COMPENSATION_UNIT;
    return isAssistantLike && !title.includes("MANAGER") && !title.includes("HEAD") ? ROLE_BLUEPRINTS.HR_ASSISTANT : ROLE_BLUEPRINTS.HR_MANAGER;
  }

  if (domain === "reception") {
    return ROLE_BLUEPRINTS.INFO_DESK;
  }

  if (domain === "support") {
    if (title.includes("RECOVERY")) return ROLE_BLUEPRINTS.RECOVERY_SUPPORT_OFFICER;
    return title.includes("HEAD") || title.includes("LEAD") || title.includes("MANAGER") ? ROLE_BLUEPRINTS.SUPPORT_LEAD : ROLE_BLUEPRINTS.CUSTOMER_SERVICE;
  }

  if (domain === "finance") {
    if (title.includes("PAYROLL")) return ROLE_BLUEPRINTS.PAYROLL_OFFICER;
    if (title.includes("TAX")) return ROLE_BLUEPRINTS.TAX_COMPLIANCE_OFFICER;
    return isAssistantLike && !title.includes("HEAD") && !title.includes("MANAGER") && !title.includes("CONTROLLER")
      ? ROLE_BLUEPRINTS.FINANCE_OFFICER
      : ROLE_BLUEPRINTS.FINANCE_MANAGER;
  }

  if (domain === "crm") {
    return title.includes("HEAD") || title.includes("MANAGER") ? ROLE_BLUEPRINTS.SALES_MANAGER : ROLE_BLUEPRINTS.SALES_EXECUTIVE;
  }
  if (domain === "content") {
    return ROLE_BLUEPRINTS.CONTENT_CREATOR;
  }
  if (domain === "marketing") {
    return ROLE_BLUEPRINTS.MARKETING_LEAD;
  }
  if (domain === "clan") {
    return ROLE_BLUEPRINTS.ACADEMY_COORDINATOR;
  }

  if (domain === "systems") {
    return isAssistantLike && !title.includes("ADMIN") && !title.includes("MANAGER") ? ROLE_BLUEPRINTS.IT_SUPPORT : ROLE_BLUEPRINTS.IT_ADMIN;
  }

  if (domain === "legal") {
    return title.includes("HEAD") || title.includes("MANAGER") ? ROLE_BLUEPRINTS.HEAD_OF_LEGAL : ROLE_BLUEPRINTS.LEGAL_COMPLIANCE_OFFICER;
  }
  if (domain === "projects") {
    return title.includes("HEAD") || title.includes("PROJECT MANAGER") ? ROLE_BLUEPRINTS.HEAD_OF_PROJECTS : ROLE_BLUEPRINTS.PROJECT_TECHNICAL_STAFF;
  }
  if (title.includes("PROCUREMENT")) return ROLE_BLUEPRINTS.PROCUREMENT_OFFICER;
  if (title.includes("ADMIN OFFICER")) return ROLE_BLUEPRINTS.ADMIN_OFFICER;
  if (title.includes("DRIVER") || title.includes("SECURITY") || title.includes("CLEANER")) return ROLE_BLUEPRINTS.FIELD_SUPPORT_STAFF;

  return isAssistantLike && !title.includes("MANAGER") && !title.includes("HEAD")
    ? ROLE_BLUEPRINTS.OPS_ASSISTANT
    : ROLE_BLUEPRINTS.OPS_MANAGER;
}

export function resolveUserCapabilities(user: RbacUserInput): UserCapabilities {
  const blueprint = inferRoleBlueprint(user);
  const perms = new Set<GranularPermission>(blueprint.permissions);

  if (user.assignedModules) {
    try {
      const parsed = JSON.parse(user.assignedModules);
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (typeof entry === "string" && entry.startsWith("perm:")) {
            const candidate = entry.slice(5);
            if (Object.values(ROLE_BLUEPRINTS).some((bp) => bp.permissions.includes(candidate as GranularPermission))) {
              perms.add(candidate as GranularPermission);
            }
          }
        }
      }
    } catch {
      // ignore malformed JSON
    }
  }
  if (user.permissionsJSON) {
    try {
      const parsed = JSON.parse(user.permissionsJSON);
      if (Array.isArray(parsed)) {
        for (const permission of parsed) {
          if (typeof permission === "string" && Object.values(ROLE_BLUEPRINTS).some((bp) => bp.permissions.includes(permission as GranularPermission))) {
            perms.add(permission as GranularPermission);
          }
        }
      }
    } catch {
      // Invalid persisted permission data grants nothing.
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
