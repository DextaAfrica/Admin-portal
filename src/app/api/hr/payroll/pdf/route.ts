import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";
import { generateExecutiveHrReportPdf } from "@/lib/hr/report-pdf";

export const dynamic = "force-dynamic";

function fmtNgn(v: number | null | undefined): string {
  return `NGN ${Number(v || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.canRunPayroll && !scope.isHr && !scope.isManagement && !scope.isFinance && !scope.isAuditor) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await ensureHrSchema();
    const runId = req.nextUrl.searchParams.get("runId");
    if (!runId) {
      return NextResponse.json({ error: "runId is required" }, { status: 400 });
    }

    const run = await prisma.payrollRun.findUnique({
      where: { id: runId },
      include: { items: { orderBy: { employeeName: "asc" } } },
    });
    if (!run) {
      return NextResponse.json({ error: "Payroll run not found" }, { status: 404 });
    }

    const rows = run.items.map((item) => [
      item.employeeName,
      item.department,
      item.employmentCategory || "STAFF",
      item.bankName ? `${item.bankName} (${item.bankAccountNumber || "-"})` : "Not Set",
      fmtNgn(item.grossPay),
      fmtNgn(item.bonuses),
      fmtNgn(item.employeePension),
      fmtNgn((item.payeTax || 0) + (item.whtDeduction || 0)),
      fmtNgn((item.leaveDeduction || 0) + (item.loanDeduction || 0) + (item.otherDeductions || 0)),
      fmtNgn(item.netPay),
    ]);

    const pdfBuffer = await generateExecutiveHrReportPdf({
      reportType: "MONTHLY PAYROLL SCHEDULE (NTA 2025)",
      title: run.title || `Dexta Africa Payroll Schedule — ${run.period}`,
      subtitle: `Period: ${run.period} | Status: ${run.status.replace(/_/g, " ")} | Staff Count: ${run.items.length}`,
      preparedBy: run.preparedBy || user.fullName || user.email,
      preparedByRole: "Human Resources / Payroll",
      referenceCode: `PAY-${run.period}-${run.id.slice(0, 6).toUpperCase()}`,
      kpis: [
        { label: "Total Gross Pay", value: fmtNgn(run.totalGross) },
        { label: "Total Net Pay", value: fmtNgn(run.totalNet) },
        { label: "PAYE + WHT", value: fmtNgn((run.totalPaye || 0) + (run.totalWht || 0)) },
        { label: "PRA Pension (18%)", value: fmtNgn(run.totalPension) },
        { label: "NSITF (1%)", value: fmtNgn(run.totalNsitf) },
      ],
      headers: [
        "Staff Name",
        "Department",
        "Category",
        "Bank & NUBAN",
        "Gross",
        "Bonuses",
        "Pension (8%)",
        "PAYE / WHT",
        "Leave & Ded.",
        "Net Pay",
      ],
      rows,
    });

    const safePeriod = run.period.replace(/[^a-zA-Z0-9_-]/g, "_");
    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="Dexta_Payroll_Schedule_${safePeriod}.pdf"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "Pragma": "no-cache",
      },
    });
  } catch (err: unknown) {
    console.error("GET /api/hr/payroll/pdf error:", err);
    return NextResponse.json(
      { error: "Failed to generate payroll PDF" },
      { status: 500 }
    );
  }
}
