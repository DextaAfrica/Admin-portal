import { SessionUser } from "@/lib/auth/session";
import { resolveUserCapabilities } from "@/lib/auth/rbac";

export type HrRoleScope =
  | "SUPER_ADMIN"
  | "HR"
  | "HR_ASSISTANT"
  | "MANAGEMENT"
  | "FINANCE"
  | "IT"
  | "MANAGER"
  | "EMPLOYEE"
  | "AUDITOR";

export function resolveHrScope(user: SessionUser): {
  isSuperAdmin: boolean;
  isHr: boolean;
  isHrManager: boolean;
  isHrAssistant: boolean;
  isManagement: boolean;
  isFinance: boolean;
  isIt: boolean;
  isManager: boolean;
  isAuditor: boolean;
  canRunPayroll: boolean;
  canViewSalaries: boolean;
  canApproveLeaves: boolean;
  canDisciplinary: boolean;
  canApproveRecruitment: boolean;
  positionTier: string;
  dashboardTitle: string;
  dashboardSubtitle: string;
  primaryScope: HrRoleScope;
} {
  const caps = resolveUserCapabilities(user);
  const role = (user.role || "").toUpperCase();
  const dept = (user.department || "").toUpperCase();
  const seniority = (user.seniorityLevel || "").toUpperCase();
  const title = (user.jobTitle || "").toUpperCase();

  const isAuditor = role === "AUDITOR";
  const isExecutiveAuthority =
    dept === "EXECUTIVE" &&
    (role === "SUPER_ADMIN" || title.includes("CHAIRMAN") || title.includes("CHIEF EXECUTIVE") || title.includes("MANAGING DIRECTOR"));
  const isSuperAdmin = role === "SUPER_ADMIN" && dept === "EXECUTIVE";
  const isManagement =
    isExecutiveAuthority ||
    (dept === "EXECUTIVE" && (title.includes("GENERAL MANAGER") || title === "GM"));
  const isHr =
    dept === "HR" ||
    dept === "HUMAN RESOURCES" ||
    caps.blueprint.division === "HUMAN_RESOURCES";
  const isHrAssistant = caps.blueprint.id === "HR_ASSISTANT";
  const isHrManager = isHr && !isHrAssistant;
  const isFinance = dept === "FINANCE" || dept === "ACCOUNTS" || dept === "ACCOUNTING" || caps.blueprint.division === "FINANCE";
  const isIt = dept === "IT" || caps.blueprint.division === "IT_GOVERNANCE";
  const isManager =
    isManagement ||
    isHrManager ||
    (isHr && (seniority === "LEAD" || seniority === "MANAGER" || title.includes("MANAGER") || title.includes("HEAD") || title.includes("LEAD")));

  let primaryScope: HrRoleScope = "EMPLOYEE";
  if (isAuditor) primaryScope = "AUDITOR";
  else if (isSuperAdmin) primaryScope = "SUPER_ADMIN";
  else if (isHrAssistant) primaryScope = "HR_ASSISTANT";
  else if (isHr) primaryScope = "HR";
  else if (isManagement) primaryScope = "MANAGEMENT";
  else if (isFinance) primaryScope = "FINANCE";
  else if (isIt) primaryScope = "IT";
  else if (isManager) primaryScope = "MANAGER";

  return {
    isSuperAdmin,
    isHr,
    isHrManager,
    isHrAssistant,
    isManagement,
    isFinance,
    isIt,
    isManager,
    isAuditor,
    canRunPayroll: isFinance || caps.has("hr.run_payroll"),
    canViewSalaries: isFinance || caps.has("hr.view_salaries"),
    canApproveLeaves: isManagement || caps.has("hr.approve_leaves"),
    canDisciplinary: isManagement || caps.has("hr.disciplinary"),
    canApproveRecruitment: isManagement || caps.has("hr.recruitment_approve"),
    positionTier: caps.positionTier,
    dashboardTitle: caps.dashboardTitle,
    dashboardSubtitle: caps.dashboardSubtitle,
    primaryScope,
  };
}

/**
 * Nigerian statutory payroll deduction calculator (with configurable overrides).
 * - Employee Pension: 8% of (Basic + Housing/Allowances)
 * - Employer Pension: 10%
 * - NSITF: 1% Employer contribution
 * - PAYE: Progressive simplified effective rate or explicit override
 */
export function calculateStatutoryPayroll({
  baseSalary,
  allowances = 0,
  bonuses = 0,
  prorationFactor = 1,
  otherDeductions = 0,
  payeOverride,
  pensionRate = 0.08,
  employerPensionRate = 0.1,
  nsitfRate = 0.01,
}: {
  baseSalary: number;
  allowances?: number;
  bonuses?: number;
  prorationFactor?: number;
  otherDeductions?: number;
  payeOverride?: number;
  pensionRate?: number;
  employerPensionRate?: number;
  nsitfRate?: number;
}) {
  const proratedBase = Math.round(baseSalary * prorationFactor * 100) / 100;
  const proratedAllowances = Math.round(allowances * prorationFactor * 100) / 100;
  const grossPay = Math.round((proratedBase + proratedAllowances + bonuses) * 100) / 100;

  const employeePension = Math.round((proratedBase + proratedAllowances) * pensionRate * 100) / 100;
  const employerPension = Math.round((proratedBase + proratedAllowances) * employerPensionRate * 100) / 100;
  const nsitf = Math.round(grossPay * nsitfRate * 100) / 100;

  // Simplified Nigerian Finance Act PAYE estimate after CRA + Pension relief
  let payeTax = 0;
  if (typeof payeOverride === "number" && !Number.isNaN(payeOverride)) {
    payeTax = Math.max(0, Math.round(payeOverride * 100) / 100);
  } else {
    const annualGross = grossPay * 12;
    const annualPension = employeePension * 12;
    const cra = Math.max(200000, annualGross * 0.01) + annualGross * 0.2;
    const taxable = Math.max(0, annualGross - cra - annualPension);
    let annualTax = 0;
    const bands: Array<[number, number]> = [
      [300000, 0.07],
      [300000, 0.11],
      [500000, 0.15],
      [500000, 0.19],
      [1600000, 0.21],
      [Infinity, 0.24],
    ];
    let rem = taxable;
    for (const [limit, rate] of bands) {
      if (rem <= 0) break;
      const slice = Math.min(rem, limit);
      annualTax += slice * rate;
      rem -= slice;
    }
    payeTax = Math.round((annualTax / 12) * 100) / 100;
  }

  const totalDeductions =
    Math.round((employeePension + payeTax + otherDeductions) * 100) / 100;
  const netPay = Math.max(0, Math.round((grossPay - totalDeductions) * 100) / 100);

  return {
    proratedBase,
    proratedAllowances,
    grossPay,
    employeePension,
    employerPension,
    nsitf,
    payeTax,
    otherDeductions,
    totalDeductions,
    netPay,
  };
}
