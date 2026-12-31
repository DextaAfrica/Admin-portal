import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import {
  computeMonthlySalesReport,
  CRM_NO_STORE_HEADERS,
  generateSalesReportPdfBuffer,
  isHeadOfSales,
} from "@/lib/crm/sales-engine";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: CRM_NO_STORE_HEADERS });
    }

    const head = isHeadOfSales(user);
    const { searchParams } = new URL(req.url);
    const now = new Date();
    const year = Number(searchParams.get("year") || now.getFullYear());
    const month = Number(searchParams.get("month") || now.getMonth() + 1);
    const format = searchParams.get("format") || "json";

    const report = await computeMonthlySalesReport({
      year,
      month,
      scopeUserId: head ? undefined : user.id,
    });

    if (format === "pdf") {
      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "SALES_REPORT_EXPORT_PDF",
        entity: "SalesReport",
        entityId: `${year}-${month}`,
        metadata: { periodLabel: report.periodLabel },
      });
      const pdf = await generateSalesReportPdfBuffer({
        periodLabel: report.periodLabel,
        exportedBy: user.fullName,
        summary: report.summary,
        scorecards: report.scorecards,
      });
      return new NextResponse(new Uint8Array(pdf), {
        headers: {
          ...CRM_NO_STORE_HEADERS,
          "X-Content-Type-Options": "nosniff",
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="Dexta_Sales_Report_${year}_${String(month).padStart(2, "0")}.pdf"`,
        },
      });
    }

    if (format === "xlsx") {
      const safeCell = (val: unknown): string => {
        const s = String(val ?? "").trim();
        return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      };
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(
        report.scorecards.map((r) => ({
          Executive: safeCell(r.executiveName),
          Email: safeCell(r.executiveEmail),
          Prospects_Onboarded: r.prospectsOnboarded,
          Active_Leads: r.activeLeads,
          Potential_Pipeline: r.potentialPipelineValue,
          Completed_Deals: r.completedDealsCount,
          Completed_Revenue: r.completedRevenue,
          Investor_Conversions: r.investorConversions,
          Retainer_MRR: r.retainerMrr,
          FollowUps_Completed: r.followUpsCompleted,
          Overdue_FollowUps: r.overdueFollowUps,
          Revenue_Target: r.revenueTarget,
          Attainment_Pct: r.attainmentPct,
          Performance_Status: safeCell(r.performanceStatus),
        }))
      );
      XLSX.utils.book_append_sheet(wb, ws, "Executive Scorecard");
      const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          ...CRM_NO_STORE_HEADERS,
          "X-Content-Type-Options": "nosniff",
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="Dexta_Sales_Report_${year}_${String(month).padStart(2, "0")}.xlsx"`,
        },
      });
    }

    return NextResponse.json({ isHeadOfSales: head, report }, { headers: CRM_NO_STORE_HEADERS });
  } catch (err: unknown) {
    console.error("GET /api/crm/reports error:", err);
    return NextResponse.json(
      { error: "Failed to generate monthly sales report" },
      { status: 500, headers: CRM_NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: CRM_NO_STORE_HEADERS });
    }
    if (!isHeadOfSales(user)) {
      return NextResponse.json(
        { error: "Forbidden: Only the Head of Sales can set monthly targets." },
        { status: 403, headers: CRM_NO_STORE_HEADERS }
      );
    }

    const body = await req.json();
    const executiveUserId = String(body.executiveUserId || "");
    const year = Number(body.year || new Date().getFullYear());
    const month = Number(body.month || new Date().getMonth() + 1);
    const revenueTarget = Math.max(0, Number(body.revenueTarget || 0));
    const leadsTarget = Math.max(1, Number(body.leadsTarget || 10));
    const dealsTarget = Math.max(1, Number(body.dealsTarget || 3));
    const retainerTarget = Math.max(0, Number(body.retainerTarget || 1));

    const exec = await prisma.user.findUnique({
      where: { id: executiveUserId },
      select: { id: true, fullName: true },
    });
    if (!exec) {
      return NextResponse.json({ error: "Sales Executive not found." }, { status: 404, headers: CRM_NO_STORE_HEADERS });
    }

    const target = await prisma.salesTarget.upsert({
      where: { executiveUserId_year_month: { executiveUserId, year, month } },
      create: {
        executiveUserId,
        executiveName: exec.fullName,
        year,
        month,
        revenueTarget,
        leadsTarget,
        dealsTarget,
        retainerTarget,
        setBy: user.fullName,
      },
      update: {
        revenueTarget,
        leadsTarget,
        dealsTarget,
        retainerTarget,
        setBy: user.fullName,
      },
    });

    return NextResponse.json({ target }, { headers: CRM_NO_STORE_HEADERS });
  } catch (err: unknown) {
    console.error("POST /api/crm/reports error:", err);
    return NextResponse.json(
      { error: "Failed to save monthly target" },
      { status: 500, headers: CRM_NO_STORE_HEADERS }
    );
  }
}
