import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { prisma } from "@/lib/prisma";
import { decryptVaultText, encryptVaultText } from "@/lib/hr/vault-crypto";

export const CRM_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

export function isHeadOfSales(user: {
  role?: string | null;
  roleBlueprint?: string | null;
  department?: string | null;
  seniorityLevel?: string | null;
  jobTitle?: string | null;
}): boolean {
  const role = String(user.role || "").toUpperCase();
  const blueprint = String(user.roleBlueprint || "").toUpperCase();
  const dept = String(user.department || "").toUpperCase();
  const seniority = String(user.seniorityLevel || "").toUpperCase();
  const title = String(user.jobTitle || "").toUpperCase();

  if (blueprint === "SALES_EXECUTIVE") return false;

  return (
    role === "SUPER_ADMIN" ||
    role === "ADMIN" ||
    blueprint === "SALES_MANAGER" ||
    dept === "EXECUTIVE" ||
    seniority === "EXECUTIVE" ||
    title.includes("HEAD OF SALES") ||
    title.includes("SALES MANAGER") ||
    title.includes("VP SALES") ||
    title.includes("COMMERCIAL DIRECTOR")
  );
}

export function encryptClientNotes(plain: string | null | undefined): string | null {
  if (!plain || !plain.trim()) return null;
  return encryptVaultText(plain.trim());
}

export function decryptClientNotes(
  encryptedNotes: string | null | undefined,
  legacyPlain?: string | null
): string {
  if (encryptedNotes) {
    return decryptVaultText(encryptedNotes, legacyPlain || "");
  }
  return legacyPlain || "";
}

export type ExecutiveStatus = "UNDERPERFORMING" | "AT_RISK" | "ON_TRACK" | "TOP_PERFORMER";

export interface ExecutiveScorecardRow {
  executiveId: string;
  executiveName: string;
  executiveEmail: string;
  prospectsOnboarded: number;
  activeLeads: number;
  potentialPipelineValue: number;
  completedDealsCount: number;
  completedRevenue: number;
  investorConversions: number;
  activeRetainersCount: number;
  retainerMrr: number;
  followUpsCompleted: number;
  overdueFollowUps: number;
  revenueTarget: number;
  leadsTarget: number;
  attainmentPct: number;
  conversionRatePct: number;
  performanceStatus: ExecutiveStatus;
}

export async function computeMonthlySalesReport(params: {
  year: number;
  month: number;
  scopeUserId?: string;
}) {
  const { year, month, scopeUserId } = params;
  const startDate = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const endDate = new Date(year, month, 0, 23, 59, 59, 999);
  const now = new Date();

  const [salesUsers, clients, deals, retainers, followUps, targets] = await Promise.all([
    prisma.user.findMany({
      where: {
        status: "ACTIVE",
        ...(scopeUserId
          ? { id: scopeUserId }
          : {
              OR: [
                { department: { in: ["COMMERCIAL", "SALES", "MARKETING", "CRM"] } },
                { roleBlueprint: { in: ["SALES_EXECUTIVE", "SALES_MANAGER"] } },
              ],
            }),
      },
      select: { id: true, fullName: true, email: true, roleBlueprint: true },
      orderBy: { fullName: "asc" },
    }),
    prisma.crmClient.findMany({
      where: scopeUserId ? { assignedToUserId: scopeUserId } : undefined,
      select: {
        id: true,
        assignedToUserId: true,
        assignedTo: true,
        lifecycleStage: true,
        category: true,
        estimatedValue: true,
        createdAt: true,
        convertedToInvestorAt: true,
      },
    }),
    prisma.crmDeal.findMany({
      where: scopeUserId ? { ownerUserId: scopeUserId } : undefined,
      select: {
        id: true,
        ownerUserId: true,
        value: true,
        stage: true,
        updatedAt: true,
        createdAt: true,
      },
    }),
    prisma.salesRetainer.findMany({
      where: {
        status: "ACTIVE",
        ...(scopeUserId ? { ownerUserId: scopeUserId } : {}),
      },
      select: { id: true, ownerUserId: true, feeAmount: true, billingCycle: true },
    }),
    prisma.salesFollowUp.findMany({
      where: scopeUserId ? { assignedToUserId: scopeUserId } : undefined,
      select: { id: true, assignedToUserId: true, status: true, dueDate: true, completedAt: true },
    }),
    prisma.salesTarget.findMany({
      where: {
        year,
        month,
        ...(scopeUserId ? { executiveUserId: scopeUserId } : {}),
      },
    }),
  ]);

  const targetByExec = new Map(targets.map((t) => [t.executiveUserId, t]));

  const scorecards: ExecutiveScorecardRow[] = salesUsers.map((exec) => {
    const execClients = clients.filter(
      (c) => c.assignedToUserId === exec.id || c.assignedTo === exec.fullName
    );
    const monthClients = execClients.filter(
      (c) => c.createdAt >= startDate && c.createdAt <= endDate
    );
    const prospectsOnboarded = monthClients.length;
    const activeLeads = execClients.filter((c) =>
      ["PROSPECT", "LEAD"].includes(c.lifecycleStage)
    ).length;

    const execDeals = deals.filter((d) => d.ownerUserId === exec.id);
    const openDeals = execDeals.filter((d) => !["WON", "LOST"].includes(d.stage));
    const potentialPipelineValue =
      Math.round(
        (openDeals.reduce((s, d) => s + d.value, 0) +
          execClients
            .filter((c) => ["PROSPECT", "LEAD"].includes(c.lifecycleStage))
            .reduce((s, c) => s + c.estimatedValue, 0)) *
          100
      ) / 100;

    const wonMonthDeals = execDeals.filter(
      (d) => d.stage === "WON" && d.updatedAt >= startDate && d.updatedAt <= endDate
    );
    const completedDealsCount = wonMonthDeals.length;
    const completedRevenue =
      Math.round(wonMonthDeals.reduce((s, d) => s + d.value, 0) * 100) / 100;

    const investorConversions = execClients.filter(
      (c) =>
        (c.category === "INVESTOR" || c.lifecycleStage === "INVESTOR") &&
        c.convertedToInvestorAt &&
        c.convertedToInvestorAt >= startDate &&
        c.convertedToInvestorAt <= endDate
    ).length;

    const execRetainers = retainers.filter((r) => r.ownerUserId === exec.id);
    const retainerMrr =
      Math.round(
        execRetainers.reduce((s, r) => {
          const factor =
            r.billingCycle === "ANNUAL" ? 1 / 12 : r.billingCycle === "QUARTERLY" ? 1 / 3 : 1;
          return s + r.feeAmount * factor;
        }, 0) * 100
      ) / 100;

    const execFollowUps = followUps.filter((f) => f.assignedToUserId === exec.id);
    const followUpsCompleted = execFollowUps.filter(
      (f) =>
        f.status === "COMPLETED" &&
        f.completedAt &&
        f.completedAt >= startDate &&
        f.completedAt <= endDate
    ).length;
    const overdueFollowUps = execFollowUps.filter(
      (f) => f.status === "PENDING" && new Date(f.dueDate) < now
    ).length;

    const target = targetByExec.get(exec.id);
    const revenueTarget = target?.revenueTarget || 0;
    const leadsTarget = target?.leadsTarget || 10;
    const attainmentPct =
      revenueTarget > 0
        ? Math.round((completedRevenue / revenueTarget) * 1000) / 10
        : leadsTarget > 0
        ? Math.round((prospectsOnboarded / leadsTarget) * 1000) / 10
        : 100;

    const conversionRatePct =
      execClients.length > 0
        ? Math.round(
            ((completedDealsCount + investorConversions) / execClients.length) * 1000
          ) / 10
        : 0;

    let performanceStatus: ExecutiveStatus = "ON_TRACK";
    if (attainmentPct < 60 || overdueFollowUps > 3) {
      performanceStatus = "UNDERPERFORMING";
    } else if (attainmentPct < 85) {
      performanceStatus = "AT_RISK";
    } else if (attainmentPct >= 110) {
      performanceStatus = "TOP_PERFORMER";
    }

    return {
      executiveId: exec.id,
      executiveName: exec.fullName,
      executiveEmail: exec.email,
      prospectsOnboarded,
      activeLeads,
      potentialPipelineValue,
      completedDealsCount,
      completedRevenue,
      investorConversions,
      activeRetainersCount: execRetainers.length,
      retainerMrr,
      followUpsCompleted,
      overdueFollowUps,
      revenueTarget,
      leadsTarget,
      attainmentPct,
      conversionRatePct,
      performanceStatus,
    };
  });

  const periodLabel = `${startDate.toLocaleDateString("en-US", { month: "long" })} ${year}`;
  const underperformingCount = scorecards.filter(
    (s) => s.performanceStatus === "UNDERPERFORMING"
  ).length;
  const totalRevenue = Math.round(scorecards.reduce((s, r) => s + r.completedRevenue, 0) * 100) / 100;
  const totalPipeline = Math.round(scorecards.reduce((s, r) => s + r.potentialPipelineValue, 0) * 100) / 100;
  const totalRetainerMrr = Math.round(scorecards.reduce((s, r) => s + r.retainerMrr, 0) * 100) / 100;

  return {
    periodLabel,
    year,
    month,
    summary: {
      totalExecutives: scorecards.length,
      underperformingCount,
      totalRevenue,
      totalPipeline,
      totalRetainerMrr,
      totalInvestorConversions: scorecards.reduce((s, r) => s + r.investorConversions, 0),
    },
    scorecards,
  };
}

export async function generateSalesReportPdfBuffer(params: {
  periodLabel: string;
  exportedBy: string;
  summary: {
    totalExecutives: number;
    underperformingCount: number;
    totalRevenue: number;
    totalPipeline: number;
    totalRetainerMrr: number;
    totalInvestorConversions: number;
  };
  scorecards: ExecutiveScorecardRow[];
}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([842, 595]);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  const dark = rgb(0.09, 0.09, 0.11);
  const crimson = rgb(0.93, 0.15, 0.09);
  const muted = rgb(0.45, 0.46, 0.5);

  page.drawRectangle({ x: 0, y: 530, width: 842, height: 65, color: dark });
  page.drawText(`DEXTA AFRICA LIMITED — MONTHLY SALES REPORT (${params.periodLabel.toUpperCase()})`, {
    x: 32,
    y: 565,
    size: 13,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText(
    `Prepared for Commercial Leadership • Exported by ${params.exportedBy} on ${new Date().toLocaleString()} • CONFIDENTIAL`,
    { x: 32, y: 547, size: 8, font: fontReg, color: rgb(0.82, 0.82, 0.86) }
  );

  let y = 505;
  page.drawText(
    `Total Revenue: NGN ${params.summary.totalRevenue.toLocaleString()}   |   Potential Pipeline: NGN ${params.summary.totalPipeline.toLocaleString()}   |   Retainer MRR: NGN ${params.summary.totalRetainerMrr.toLocaleString()}   |   Underperforming Executives: ${params.summary.underperformingCount}`,
    { x: 32, y, size: 9.5, font: fontBold, color: crimson }
  );

  y -= 28;
  page.drawRectangle({ x: 32, y: y - 5, width: 778, height: 18, color: rgb(0.95, 0.95, 0.97) });
  page.drawText("Sales Executive", { x: 38, y, size: 8.5, font: fontBold, color: dark });
  page.drawText("Prospects", { x: 210, y, size: 8.5, font: fontBold, color: dark });
  page.drawText("Pipeline (NGN)", { x: 280, y, size: 8.5, font: fontBold, color: dark });
  page.drawText("Revenue (NGN)", { x: 390, y, size: 8.5, font: fontBold, color: dark });
  page.drawText("Investors", { x: 500, y, size: 8.5, font: fontBold, color: dark });
  page.drawText("Overdue FU", { x: 565, y, size: 8.5, font: fontBold, color: dark });
  page.drawText("Attainment", { x: 640, y, size: 8.5, font: fontBold, color: dark });
  page.drawText("Status", { x: 720, y, size: 8.5, font: fontBold, color: dark });

  y -= 20;
  for (const row of params.scorecards) {
    if (y < 45) break;
    page.drawText(row.executiveName.slice(0, 26), { x: 38, y, size: 8.5, font: fontBold, color: dark });
    page.drawText(String(row.prospectsOnboarded), { x: 210, y, size: 8.5, font: fontReg, color: dark });
    page.drawText(row.potentialPipelineValue.toLocaleString(), { x: 280, y, size: 8.5, font: fontReg, color: dark });
    page.drawText(row.completedRevenue.toLocaleString(), { x: 390, y, size: 8.5, font: fontBold, color: dark });
    page.drawText(String(row.investorConversions), { x: 500, y, size: 8.5, font: fontReg, color: dark });
    page.drawText(String(row.overdueFollowUps), { x: 565, y, size: 8.5, font: fontReg, color: row.overdueFollowUps > 3 ? crimson : dark });
    page.drawText(`${row.attainmentPct}%`, { x: 640, y, size: 8.5, font: fontBold, color: dark });
    page.drawText(row.performanceStatus, {
      x: 720,
      y,
      size: 8,
      font: fontBold,
      color: row.performanceStatus === "UNDERPERFORMING" ? crimson : dark,
    });
    y -= 17;
  }

  page.drawText("CONFIDENTIAL — DEXTA AFRICA COMMERCIAL COMMAND • INTERNAL USE ONLY", {
    x: 32,
    y: 22,
    size: 7.5,
    font: fontBold,
    color: muted,
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}
