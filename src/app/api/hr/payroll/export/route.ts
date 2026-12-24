import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.canRunPayroll && !scope.isManagement && !scope.isFinance) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await ensureHrSchema();
    const { searchParams } = new URL(req.url);
    const runId = searchParams.get("runId");
    if (!runId) return NextResponse.json({ error: "runId is required" }, { status: 400 });

    const run = await prisma.payrollRun.findUnique({
      where: { id: runId },
      include: { items: { orderBy: { employeeName: "asc" } } },
    });
    if (!run) return NextResponse.json({ error: "Payroll run not found" }, { status: 404 });

    const wb = XLSX.utils.book_new();

    const staffItems = run.items.filter((i) => i.employmentCategory !== "CONTRACT");
    const contractItems = run.items.filter((i) => i.employmentCategory === "CONTRACT");

    // Neutralizes Excel/CSV formula injection (=, +, -, @, tab, CR) on exported strings
    const safeCell = (val: string | null | undefined, fallback = ""): string => {
      const s = String(val ?? fallback).trim();
      if (/^[=+\-@\t\r]/.test(s)) {
        return `'${s}`;
      }
      return s;
    };

    const mapItemRow = (i: (typeof run.items)[number], idx: number) => ({
      "S/N": idx + 1,
      "Employee Name": safeCell(i.employeeName),
      Department: safeCell(i.department),
      Category: safeCell(i.employmentCategory),
      "Basic (₦)": i.basicSalary,
      "Housing (₦)": i.housingAllowance,
      "Transport (₦)": i.transportAllowance,
      "Feeding (₦)": i.feedingAllowance,
      "Clothing (₦)": i.clothingAllowance,
      "Other Allowance (₦)": i.otherAllowance,
      "Bonuses (₦)": i.bonuses,
      "Adjustment (₦)": i.salaryAdjustment,
      "Gross Pay (₦)": i.grossPay,
      "Employee Pension 8% (₦)": i.employeePension,
      "Employer Pension 10% (₦)": i.employerPension,
      "PAYE Tax (₦)": i.payeTax,
      "NHF 2.5% (₦)": i.nhfDeduction,
      "WHT 5% (₦)": i.whtDeduction,
      "Unpaid Days": i.unpaidDays,
      "Leave Deduction (₦)": i.leaveDeduction,
      "Loan Deduction (₦)": i.loanDeduction,
      "Other Deductions (₦)": i.otherDeductions,
      "Total Deductions (₦)": i.totalDeductions,
      "Net Pay (₦)": i.netPay,
      "NSITF 1% Employer (₦)": i.nsitf,
      "Bank Name": safeCell(i.bankName),
      "Account Number": safeCell(i.bankAccountNumber),
      PFA: safeCell(i.pfaName),
      "RSA PIN": safeCell(i.pensionPin),
      TIN: safeCell(i.taxId),
    });

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(staffItems.map(mapItemRow)),
      "Staff Payroll"
    );

    if (contractItems.length > 0) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(contractItems.map(mapItemRow)),
        "Contract Staff"
      );
    }

    const bankSheetRows = run.items.map((i, idx) => ({
      "S/N": idx + 1,
      Beneficiary: safeCell(i.employeeName),
      "Bank Name": safeCell(i.bankName, "Not Set"),
      "Account Number": safeCell(i.bankAccountNumber, "Not Set"),
      "Net Pay (₦)": i.netPay,
      Narration: safeCell(`Dexta Africa ${run.period} Salary`),
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(bankSheetRows),
      "Bank Transfer Schedule"
    );

    const remittanceRows = [
      {
        "Statutory Item": "PAYE Income Tax (LIRS / State IRS)",
        "Employee Contribution (₦)": run.totalPaye,
        "Employer Contribution (₦)": 0,
        "Total Remittance (₦)": run.totalPaye,
      },
      {
        "Statutory Item": "Contributory Pension (PRA 8% + 10%)",
        "Employee Contribution (₦)": Math.max(0, run.totalPension - run.totalEmployerPension),
        "Employer Contribution (₦)": run.totalEmployerPension,
        "Total Remittance (₦)": run.totalPension,
      },
      {
        "Statutory Item": "NSITF (1% Employer)",
        "Employee Contribution (₦)": 0,
        "Employer Contribution (₦)": run.totalNsitf,
        "Total Remittance (₦)": run.totalNsitf,
      },
      {
        "Statutory Item": "NHF (2.5% of Basic)",
        "Employee Contribution (₦)": run.totalNhf,
        "Employer Contribution (₦)": 0,
        "Total Remittance (₦)": run.totalNhf,
      },
      {
        "Statutory Item": "Contract Staff WHT (5%)",
        "Employee Contribution (₦)": run.totalWht,
        "Employer Contribution (₦)": 0,
        "Total Remittance (₦)": run.totalWht,
      },
    ];
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(remittanceRows),
      "Remittance Schedule"
    );

    const deptMap = new Map<
      string,
      { headcount: number; gross: number; paye: number; pension: number; nsitf: number; net: number }
    >();
    for (const item of run.items) {
      const cur = deptMap.get(item.department) || {
        headcount: 0,
        gross: 0,
        paye: 0,
        pension: 0,
        nsitf: 0,
        net: 0,
      };
      cur.headcount += 1;
      cur.gross += item.grossPay;
      cur.paye += item.payeTax;
      cur.pension += item.employeePension + item.employerPension;
      cur.nsitf += item.nsitf;
      cur.net += item.netPay;
      deptMap.set(item.department, cur);
    }
    const deptRows = Array.from(deptMap.entries()).map(([department, d]) => ({
      Department: department,
      Headcount: d.headcount,
      "Total Gross (₦)": Math.round(d.gross * 100) / 100,
      "Total PAYE (₦)": Math.round(d.paye * 100) / 100,
      "Total Pension (₦)": Math.round(d.pension * 100) / 100,
      "Total NSITF (₦)": Math.round(d.nsitf * 100) / 100,
      "Total Net Pay (₦)": Math.round(d.net * 100) / 100,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(deptRows), "Department Summary");

    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Dexta_Africa_Payroll_${run.period}.xlsx"`,
      },
    });
  } catch (err: unknown) {
    console.error("Payroll export error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to export payroll workbook" },
      { status: 500 }
    );
  }
}
