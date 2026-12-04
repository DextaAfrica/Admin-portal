import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";

export const dynamic = "force-dynamic";

function escapeCsvCell(val: unknown): string {
  const str = val === null || val === undefined ? "" : String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const bodyLines = rows.map((r) => r.map(escapeCsvCell).join(","));
  return [headerLine, ...bodyLines].join("\n");
}

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureHrSchema();
    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isManagement && !scope.isFinance && !scope.isAuditor) {
      return NextResponse.json({ error: "Insufficient permissions for HR Reports." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const type = (searchParams.get("type") || "headcount").toLowerCase();
    const format = (searchParams.get("format") || "json").toLowerCase();

    let headers: string[] = [];
    let rows: unknown[][] = [];

    if (type === "headcount") {
      const employees = await prisma.employeeProfile.findMany({
        orderBy: [{ department: "asc" }, { fullName: "asc" }],
      });
      headers = [
        "Employee ID",
        "Full Name",
        "Work Email",
        "Department",
        "Job Title",
        "Employment Type",
        "Status",
        "Confirmation",
        "Start Date",
        "Location",
      ];
      rows = employees.map((e) => [
        e.employeeNumber,
        e.fullName,
        e.workEmail,
        e.department,
        e.jobTitle,
        e.employmentType,
        e.status,
        e.confirmationStatus,
        e.startDate.toISOString().slice(0, 10),
        e.location,
      ]);
    } else if (type === "recruitment") {
      const candidates = await prisma.jobCandidate.findMany({
        include: { requisition: { select: { reference: true, jobTitle: true, department: true } } },
        orderBy: { createdAt: "desc" },
      });
      headers = [
        "Requisition Ref",
        "Role Title",
        "Department",
        "Candidate Name",
        "Email",
        "Stage",
        "Interview Score",
        "Offered Salary (NGN)",
        "Created Date",
      ];
      rows = candidates.map((c) => [
        c.requisition?.reference || "Direct",
        c.requisition?.jobTitle || c.roleApplied,
        c.requisition?.department || c.department || "-",
        c.fullName,
        c.email,
        c.stage,
        c.interviewScore ?? "",
        c.offerSalary ?? "",
        c.createdAt.toISOString().slice(0, 10),
      ]);
    } else if (type === "attendance") {
      const records = await prisma.attendanceRecord.findMany({
        include: { employee: { select: { employeeNumber: true, fullName: true, department: true } } },
        orderBy: { date: "desc" },
        take: 1000,
      });
      headers = [
        "Date",
        "Employee ID",
        "Staff Name",
        "Department",
        "Status",
        "Clock In",
        "Clock Out",
        "Exception Note",
      ];
      rows = records.map((r) => [
        r.date,
        r.employee?.employeeNumber || "-",
        r.employee?.fullName || "-",
        r.employee?.department || "-",
        r.status,
        r.clockInAt ? r.clockInAt.toISOString() : "",
        r.clockOutAt ? r.clockOutAt.toISOString() : "",
        r.explanation || r.hrActionNotes || "",
      ]);
    } else if (type === "payroll") {
      if (!scope.canRunPayroll && !scope.isManagement && !scope.isFinance && !scope.isAuditor) {
        return NextResponse.json({ error: "Restricted payroll report access." }, { status: 403 });
      }
      const runs = await prisma.payrollRun.findMany({
        orderBy: { createdAt: "desc" },
      });
      headers = [
        "Period",
        "Title",
        "Status",
        "Total Gross (NGN)",
        "Total PAYE (NGN)",
        "Total Pension (NGN)",
        "Total NSITF (NGN)",
        "Total Net (NGN)",
        "Prepared By",
        "Approved By",
        "Paid By",
      ];
      rows = runs.map((r) => [
        r.period,
        r.title,
        r.status,
        r.totalGross,
        r.totalPaye,
        r.totalPension,
        r.totalNsitf,
        r.totalNet,
        r.preparedBy || "",
        r.approvedBy || "",
        r.paidBy || "",
      ]);
    } else if (type === "leave") {
      const leaves = await prisma.leaveRequest.findMany({
        orderBy: { createdAt: "desc" },
      });
      headers = [
        "Employee Name",
        "Department",
        "Leave Type",
        "Start Date",
        "End Date",
        "Days",
        "Manager Status",
        "Final Status",
        "Reason",
      ];
      rows = leaves.map((l) => [
        l.employeeName,
        l.department,
        l.leaveType,
        l.startDate.toISOString().slice(0, 10),
        l.endDate.toISOString().slice(0, 10),
        l.daysCount,
        l.managerStatus,
        l.status,
        l.reason,
      ]);
    } else if (type === "training") {
      const programs = await prisma.trainingProgram.findMany({
        include: { enrollments: true },
        orderBy: { createdAt: "desc" },
      });
      headers = [
        "Program Title",
        "Department",
        "Facilitator",
        "Status",
        "Budget (NGN)",
        "Enrolled Count",
        "Start Date",
      ];
      rows = programs.map((p) => [
        p.title,
        p.department,
        p.facilitator || "Internal",
        p.status,
        p.budget,
        p.enrollments.length,
        p.scheduledDate ? p.scheduledDate.toISOString().slice(0, 10) : "",
      ]);
    } else if (type === "turnover") {
      const offboardings = await prisma.offboardingRecord.findMany({
        include: { employee: { select: { employeeNumber: true, fullName: true, department: true, jobTitle: true } } },
        orderBy: { createdAt: "desc" },
      });
      headers = [
        "Employee ID",
        "Staff Name",
        "Department",
        "Job Title",
        "Exit Type",
        "Notice Days",
        "Last Working Day",
        "Handover",
        "IT Cleared",
        "Admin Cleared",
        "Finance Cleared",
        "Final Entitlement (NGN)",
        "Status",
      ];
      rows = offboardings.map((o) => [
        o.employee?.employeeNumber || "-",
        o.employee?.fullName || "-",
        o.employee?.department || "-",
        o.employee?.jobTitle || "-",
        o.exitType,
        o.noticePeriodDays,
        o.lastWorkingDay.toISOString().slice(0, 10),
        o.handoverDone ? "Yes" : "No",
        o.itCleared ? "Yes" : "No",
        o.adminCleared ? "Yes" : "No",
        o.financeCleared ? "Yes" : "No",
        o.finalEntitlement,
        o.status,
      ]);
    } else {
      return NextResponse.json({ error: "Unsupported report type." }, { status: 400 });
    }

    if (format === "csv") {
      const csv = toCsv(headers, rows);
      const dateStamp = new Date().toISOString().slice(0, 10);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="dexta-hr-${type}-${dateStamp}.csv"`,
        },
      });
    }

    return NextResponse.json({ type, headers, rows, count: rows.length });
  } catch (err: unknown) {
    console.error("HR Reports GET error:", err);
    return NextResponse.json({ error: "Failed to generate HR report" }, { status: 500 });
  }
}
