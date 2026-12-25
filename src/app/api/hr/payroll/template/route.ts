import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.canRunPayroll && !scope.isManagement && !scope.isFinance) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await ensureHrSchema();
    const employees = await prisma.employeeProfile.findMany({
      where: { status: { in: ["ACTIVE", "PROBATION", "ON_LEAVE", "ONBOARDING"] } },
      orderBy: { fullName: "asc" },
    });

    const rows =
      employees.length > 0
        ? employees.map((e) => ({
            "Staff ID": e.employeeNumber,
            "Full Name": e.fullName,
            "Work Email": e.workEmail,
            Department: e.department,
            "Job Title": e.jobTitle,
            "Date of Birth (YYYY-MM-DD)": e.dateOfBirth ? new Date(e.dateOfBirth).toISOString().slice(0, 10) : "",
            "Start Date (YYYY-MM-DD)": e.startDate ? new Date(e.startDate).toISOString().slice(0, 10) : "",
            Category: e.employmentCategory || "STAFF",
            "Monthly Gross (NGN)":
              e.monthlyGross > 0 ? e.monthlyGross : (e.baseSalary || 0) + (e.allowances || 0),
            "Bank Name": e.bankName || "",
            "Account Number": e.bankAccountNumber || "",
            PFA: e.pfaName || "",
            "RSA PIN": e.pensionPin || "",
            TIN: e.taxId || "",
            "Annual Rent Paid (NGN)": e.annualRentPaid || 0,
            "NHF Enabled": e.nhfEnabled ? "YES" : "NO",
            "WHT Enabled": e.whtEnabled ? "YES" : "NO",
          }))
        : [
            {
              "Staff ID": "DXT-001",
              "Full Name": "Staff Full Name",
              "Work Email": "staff@dextaafrica.com",
              Department: "Operations",
              "Job Title": "Operations Officer",
              "Date of Birth (YYYY-MM-DD)": "1995-05-14",
              "Start Date (YYYY-MM-DD)": "2024-01-15",
              Category: "STAFF",
              "Monthly Gross (NGN)": 350000,
              "Bank Name": "Zenith Bank",
              "Account Number": "1012345678",
              PFA: "Stanbic IBTC Pension",
              "RSA PIN": "PEN100000000000",
              TIN: "12345678-0001",
              "Annual Rent Paid (NGN)": 1000000,
              "NHF Enabled": "NO",
              "WHT Enabled": "NO",
            },
          ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Staff Payroll Roster");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Dexta_Africa_Payroll_Template.xlsx"`,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate template" },
      { status: 500 }
    );
  }
}
