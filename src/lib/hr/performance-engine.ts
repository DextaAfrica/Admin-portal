import { prisma } from "@/lib/prisma";

export interface KpiTemplateItem {
  title: string;
  target: string;
  weight: number;
}

export const ROLE_KPI_TEMPLATES: Record<string, KpiTemplateItem[]> = {
  HR: [
    {
      title: "Onboarding Vault & NDPA Compliance Rate",
      target: ">= 95% of staff complete vault within 5 days",
      weight: 25,
    },
    {
      title: "Monthly Payroll Accuracy & Schedule Timeliness",
      target: "100% payroll runs prepared & verified on time",
      weight: 25,
    },
    {
      title: "Leave & Attendance SLA Turnaround",
      target: "<= 48 hours review turnaround on leave requests",
      weight: 25,
    },
    {
      title: "Talent Pipeline & Staff Milestone Engagement",
      target: ">= 90% hiring SLA & 100% milestone dispatches",
      weight: 25,
    },
  ],
  FINANCE: [
    {
      title: "Payroll Disbursement & Remittance Timeliness",
      target: "100% salary & PAYE/PenCom remittance before deadline",
      weight: 35,
    },
    {
      title: "Monthly Financial Close & Audit Readiness",
      target: "Close monthly books by 5th business day",
      weight: 35,
    },
    {
      title: "Budget Variance & Cost Control",
      target: "<= 3% variance across approved cost centers",
      weight: 30,
    },
  ],
  IT: [
    {
      title: "Portal Uptime, Security & Vault Encryption",
      target: "99.9% uptime & zero unencrypted file exposures",
      weight: 35,
    },
    {
      title: "Access Provisioning & MFA Compliance",
      target: "100% staff MFA & biometric sync availability",
      weight: 35,
    },
    {
      title: "Support Ticket Resolution SLA",
      target: "<= 4 hours median response time",
      weight: 30,
    },
  ],
  SALES: [
    {
      title: "Monthly Revenue & Sales Target Attainment",
      target: ">= 100% of assigned quarterly sales quota",
      weight: 40,
    },
    {
      title: "Qualified Lead Follow-Up & CRM Hygiene",
      target: "<= 24h lead response & 100% pipeline updates",
      weight: 30,
    },
    {
      title: "Client Conversion & Retention Rate",
      target: ">= 85% client satisfaction & repeat referrals",
      weight: 30,
    },
  ],
  OPERATIONS: [
    {
      title: "Project Delivery & Milestone Adherence",
      target: ">= 95% on-schedule project milestones",
      weight: 40,
    },
    {
      title: "Quality Assurance & Safety Compliance",
      target: "Zero critical defects or safety incidents",
      weight: 30,
    },
    {
      title: "Vendor & Resource Utilization Efficiency",
      target: "Deliver within approved project budget",
      weight: 30,
    },
  ],
  GENERAL: [
    {
      title: "Core Role Deliverables & Output Quality",
      target: "Meet 100% of assigned sprint/monthly deliverables",
      weight: 40,
    },
    {
      title: "Attendance, Punctuality & Team Reliability",
      target: ">= 95% on-time attendance & relief handover",
      weight: 30,
    },
    {
      title: "Continuous Learning & Process Improvement",
      target: "Complete assigned training & documentation updates",
      weight: 30,
    },
  ],
};

export function resolveTemplateKeyForDepartment(department: string): string {
  const d = (department || "").toUpperCase();
  if (d.includes("HR") || d.includes("HUMAN") || d.includes("PEOPLE")) return "HR";
  if (d.includes("FINANCE") || d.includes("ACCOUNT")) return "FINANCE";
  if (d.includes("IT") || d.includes("SYSTEM") || d.includes("TECH")) return "IT";
  if (d.includes("SALE") || d.includes("MARKET") || d.includes("CLIENT")) return "SALES";
  if (d.includes("OP") || d.includes("ARCH") || d.includes("ENG") || d.includes("PROJECT")) return "OPERATIONS";
  return "GENERAL";
}

export function getPerformanceTier(score: number): {
  label: string;
  rating: number;
  tone: "emerald" | "sky" | "amber" | "rose";
} {
  if (score >= 90) return { label: "Exceptional", rating: 5, tone: "emerald" };
  if (score >= 75) return { label: "Exceeds Expectations", rating: 4, tone: "sky" };
  if (score >= 60) return { label: "Meets Expectations", rating: 3, tone: "amber" };
  if (score >= 45) return { label: "Needs Improvement", rating: 2, tone: "rose" };
  return { label: "Action / PIP Required", rating: 1, tone: "rose" };
}

export async function computePerformanceMonitor(params: {
  cycle: string;
  onlyEmployeeId?: string;
}) {
  const employees = await prisma.employeeProfile.findMany({
    where: {
      status: { in: ["ACTIVE", "PROBATION", "ON_LEAVE", "ONBOARDING"] },
      ...(params.onlyEmployeeId ? { id: params.onlyEmployeeId } : {}),
    },
    include: {
      documents: { select: { id: true, verificationStatus: true } },
    },
    orderBy: { fullName: "asc" },
  });

  const empIds = employees.map((e) => e.id);

  const [kpis, appraisals, attendance, leaveStats] = await Promise.all([
    prisma.performanceKPI.findMany({
      where: { employeeId: { in: empIds }, cycle: params.cycle },
    }),
    prisma.performanceAppraisal.findMany({
      where: { employeeId: { in: empIds }, cycle: params.cycle },
    }),
    prisma.attendanceRecord.findMany({
      where: { employeeId: { in: empIds } },
      orderBy: { date: "desc" },
      take: 1000,
    }),
    prisma.leaveRequest.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
  ]);

  // Live HR department operational metrics
  const allDocs = employees.flatMap((e) => e.documents || []);
  const verifiedDocs = allDocs.filter((d) => d.verificationStatus === "VERIFIED").length;
  const onboardedStaff = employees.filter(
    (e) => e.privacyPolicyAcceptedAt && e.bankName && e.bankAccountNumber
  ).length;
  const totalLeaves = leaveStats.reduce((s, r) => s + r._count._all, 0);
  const pendingLeaves =
    leaveStats.find((r) => r.status === "PENDING")?._count._all || 0;

  const hrOpsTelemetry = {
    onboardingCompletionPct:
      employees.length > 0 ? Math.round((onboardedStaff / employees.length) * 100) : 0,
    vaultVerificationPct:
      allDocs.length > 0 ? Math.round((verifiedDocs / allDocs.length) * 100) : 100,
    leaveSlaProcessedPct:
      totalLeaves > 0 ? Math.round(((totalLeaves - pendingLeaves) / totalLeaves) * 100) : 100,
    totalActiveStaff: employees.length,
    totalVaultDocs: allDocs.length,
  };

  const scorecards = employees.map((emp) => {
    const empKpis = kpis.filter((k) => k.employeeId === emp.id);
    const totalWeight = empKpis.reduce((s, k) => s + (k.weight || 0), 0);
    const weightedKpiScore =
      empKpis.length > 0 && totalWeight > 0
        ? Math.round(
            empKpis.reduce((s, k) => s + (k.progress || 0) * (k.weight || 0), 0) /
              totalWeight
          )
        : 0;

    const empAtt = attendance.filter((a) => a.employeeId === emp.id);
    const onTimeCount = empAtt.filter((a) => a.status === "PRESENT").length;
    const attendanceScore =
      empAtt.length > 0 ? Math.round((onTimeCount / empAtt.length) * 100) : 100;

    const appraisal = appraisals.find((a) => a.employeeId === emp.id) || null;
    const appraisalPct = appraisal?.managerRating ? appraisal.managerRating * 20 : null;

    // Composite score: 65% KPIs + 20% Attendance + 15% Appraisal (or 75% KPIs + 25% Attendance if no appraisal yet)
    const compositeScore =
      empKpis.length === 0
        ? attendanceScore
        : appraisalPct !== null
          ? Math.round(weightedKpiScore * 0.65 + attendanceScore * 0.2 + appraisalPct * 0.15)
          : Math.round(weightedKpiScore * 0.75 + attendanceScore * 0.25);

    const tier = getPerformanceTier(compositeScore);
    const achievedKpis = empKpis.filter((k) => k.status === "ACHIEVED" || k.progress >= 100).length;
    const atRiskKpis = empKpis.filter((k) => k.status === "AT_RISK").length;

    return {
      employeeId: emp.id,
      employeeNumber: emp.employeeNumber,
      fullName: emp.fullName,
      department: emp.department,
      jobTitle: emp.jobTitle,
      kpiCount: empKpis.length,
      totalWeight,
      weightedKpiScore,
      achievedKpis,
      atRiskKpis,
      attendanceCount: empAtt.length,
      attendanceScore,
      compositeScore,
      tier,
      appraisalStatus: appraisal?.status || "NOT_STARTED",
      managerRating: appraisal?.managerRating || null,
      mgmtDecision: appraisal?.mgmtDecision || null,
    };
  });

  // Department rollup
  const deptMap = new Map<
    string,
    { department: string; headcount: number; totalScore: number; totalKpi: number; totalAtt: number }
  >();
  for (const sc of scorecards) {
    const dept = sc.department || "General";
    const cur = deptMap.get(dept) || {
      department: dept,
      headcount: 0,
      totalScore: 0,
      totalKpi: 0,
      totalAtt: 0,
    };
    cur.headcount += 1;
    cur.totalScore += sc.compositeScore;
    cur.totalKpi += sc.weightedKpiScore;
    cur.totalAtt += sc.attendanceScore;
    deptMap.set(dept, cur);
  }

  const departmentSummary = Array.from(deptMap.values())
    .map((d) => ({
      department: d.department,
      headcount: d.headcount,
      avgScore: Math.round(d.totalScore / d.headcount),
      avgKpiScore: Math.round(d.totalKpi / d.headcount),
      avgAttendanceScore: Math.round(d.totalAtt / d.headcount),
    }))
    .sort((a, b) => b.avgScore - a.avgScore);

  return {
    cycle: params.cycle,
    scorecards,
    departmentSummary,
    hrOpsTelemetry,
  };
}
