import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import { ensureCareersSchema } from "@/lib/careers/schema";
import { resolveHrScope } from "@/lib/hr/access";
import { isReportUnlocked } from "@/lib/hr/report-auth";
import { generateExecutiveHrReportPdf, type ExecutiveReportKpi } from "@/lib/hr/report-pdf";
import { logAuditEvent } from "@/lib/auth/audit";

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

function fmtNgn(n: number): string {
  return `NGN ${Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
}

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureHrSchema();
    await ensureCareersSchema();
    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isManagement && !scope.isFinance && !scope.isAuditor) {
      return NextResponse.json({ error: "Insufficient permissions for HR Reports." }, { status: 403 });
    }

    if (!isReportUnlocked(req, user.id)) {
      return NextResponse.json(
        {
          error: "HR Report Vault is locked. Enter your secret passphrase to generate or export reports.",
          requiresUnlock: true,
        },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const type = (searchParams.get("type") || "headcount").toLowerCase();
    const format = (searchParams.get("format") || "json").toLowerCase();

    let title = "HR Executive Report";
    let subtitle = "Live production snapshot generated from Dexta Africa HR & Operations Database.";
    let kpis: ExecutiveReportKpi[] = [];
    let headers: string[] = [];
    let rows: unknown[][] = [];

    if (type === "headcount") {
      title = "Employee Headcount & Workforce Report";
      subtitle = "Active, probation, and contract staff roster with compensation and leave posture.";
      const employees = await prisma.employeeProfile.findMany({
        orderBy: [{ department: "asc" }, { fullName: "asc" }],
      });
      const activeCount = employees.filter((e) => e.status === "ACTIVE").length;
      const contractCount = employees.filter((e) => e.employmentCategory === "CONTRACT").length;
      const totalMonthlyGross = employees.reduce(
        (s, e) => s + (e.monthlyGross > 0 ? e.monthlyGross : (e.baseSalary || 0) + (e.allowances || 0)),
        0
      );
      kpis = [
        { label: "Total Workforce", value: String(employees.length) },
        { label: "Active Staff", value: String(activeCount) },
        { label: "Contract Staff", value: String(contractCount) },
        { label: "Monthly Payroll Base", value: fmtNgn(totalMonthlyGross) },
      ];
      headers = [
        "Employee ID",
        "Full Name",
        "Work Email",
        "Department",
        "Job Title",
        "Category",
        "Status",
        "Start Date",
        "Leave Bal",
      ];
      rows = employees.map((e) => [
        e.employeeNumber,
        e.fullName,
        e.workEmail,
        e.department,
        e.jobTitle,
        e.employmentCategory || "STAFF",
        e.status,
        e.startDate.toISOString().slice(0, 10),
        `${Math.max(0, e.annualLeaveBalance - e.usedLeaveDays)}d`,
      ]);
    } else if (type === "recruitment") {
      title = "Recruitment & Applicant Pipeline Report";
      subtitle = "Live ATS job openings, applicant match scores, and interview progression.";
      const [candidates, inquiries] = await Promise.all([
        prisma.jobCandidate.findMany({
          include: { requisition: { select: { reference: true, jobTitle: true, department: true } } },
          orderBy: { createdAt: "desc" },
        }),
        prisma.careerInquiry.findMany({
          include: { careerOpening: { select: { title: true, department: true, slug: true } } },
          orderBy: [{ matchScore: "desc" }, { createdAt: "desc" }],
        }),
      ]);

      const totalApplicants = candidates.length + inquiries.length;
      const shortlisted = inquiries.filter((i) => i.stage === "SHORTLISTED").length;
      const invited = inquiries.filter((i) => i.stage === "INTERVIEW_INVITED").length;
      kpis = [
        { label: "Total Applicants", value: String(totalApplicants) },
        { label: "ATS Portal Submissions", value: String(inquiries.length) },
        { label: "Shortlisted", value: String(shortlisted) },
        { label: "Interview Invited", value: String(invited) },
      ];
      headers = [
        "Role Applied",
        "Department",
        "Candidate Name",
        "Email",
        "Stage",
        "Match / Score",
        "Source",
        "Applied Date",
      ];
      rows = [
        ...inquiries.map((i) => [
          i.careerOpening?.title || "Open Role",
          i.careerOpening?.department || "-",
          i.applicantName,
          i.applicantEmail,
          i.stage,
          `${i.matchScore}%`,
          i.source,
          i.createdAt.toISOString().slice(0, 10),
        ]),
        ...candidates.map((c) => [
          c.requisition?.jobTitle || c.roleApplied,
          c.requisition?.department || c.department || "-",
          c.fullName,
          c.email,
          c.stage,
          c.interviewScore !== null && c.interviewScore !== undefined ? `${c.interviewScore}/10` : "-",
          c.requisition?.reference || "Direct",
          c.createdAt.toISOString().slice(0, 10),
        ]),
      ];
    } else if (type === "attendance") {
      title = "Attendance & Daily Punctuality Report";
      subtitle = "Live staff clock-ins, absences, and Line Manager confirmations.";
      const records = await prisma.attendanceRecord.findMany({
        include: { employee: { select: { employeeNumber: true, fullName: true, department: true } } },
        orderBy: { date: "desc" },
        take: 1000,
      });
      kpis = [
        { label: "Records Logged", value: String(records.length) },
        { label: "Present", value: String(records.filter((r) => r.status === "PRESENT").length) },
        { label: "Late / Absent", value: String(records.filter((r) => r.status !== "PRESENT").length) },
        { label: "Manager Confirmed", value: String(records.filter((r) => r.managerConfirmed).length) },
      ];
      headers = ["Date", "Employee ID", "Staff Name", "Department", "Status", "Clock In", "Clock Out", "Notes"];
      rows = records.map((r) => [
        r.date,
        r.employee?.employeeNumber || "-",
        r.employee?.fullName || "-",
        r.employee?.department || "-",
        r.status,
        r.clockInAt ? r.clockInAt.toISOString().slice(11, 16) : "-",
        r.clockOutAt ? r.clockOutAt.toISOString().slice(11, 16) : "-",
        r.explanation || r.hrActionNotes || "",
      ]);
    } else if (type === "payroll") {
      if (!scope.canRunPayroll && !scope.isHr && !scope.isManagement && !scope.isFinance && !scope.isAuditor) {
        return NextResponse.json({ error: "Restricted payroll report access." }, { status: 403 });
      }
      title = "Payroll & Statutory Remittance Report (NTA 2025)";
      subtitle = "Live gross, PAYE, PRA Pension, NSITF, NHF, WHT, and net disbursement schedule.";
      const runs = await prisma.payrollRun.findMany({
        orderBy: { createdAt: "desc" },
      });
      const sumGross = runs.reduce((s, r) => s + r.totalGross, 0);
      const sumNet = runs.reduce((s, r) => s + r.totalNet, 0);
      const sumTax = runs.reduce((s, r) => s + r.totalPaye + (r.totalWht || 0), 0);
      kpis = [
        { label: "Payroll Runs", value: String(runs.length) },
        { label: "Cumulative Gross", value: fmtNgn(sumGross) },
        { label: "Cumulative PAYE/WHT", value: fmtNgn(sumTax) },
        { label: "Cumulative Net Paid", value: fmtNgn(sumNet) },
      ];
      headers = [
        "Period",
        "Title",
        "Status",
        "Gross (NGN)",
        "PAYE (NGN)",
        "Pension (NGN)",
        "NSITF (NGN)",
        "Net Pay (NGN)",
        "Prepared By",
        "Paid By",
      ];
      rows = runs.map((r) => [
        r.period,
        r.title,
        r.status,
        r.totalGross.toLocaleString("en-NG"),
        r.totalPaye.toLocaleString("en-NG"),
        r.totalPension.toLocaleString("en-NG"),
        r.totalNsitf.toLocaleString("en-NG"),
        r.totalNet.toLocaleString("en-NG"),
        r.preparedBy || "",
        r.paidBy || "",
      ]);
    } else if (type === "leave") {
      title = "Leave Utilization & Payroll Deduction Report";
      subtitle = "Staff leave applications, working days, unpaid/overstay days, and payroll deductions.";
      const leaves = await prisma.leaveRequest.findMany({
        orderBy: { createdAt: "desc" },
      });
      const totalDed = leaves.reduce((s, l) => s + (l.payrollDeductionAmount || 0), 0);
      kpis = [
        { label: "Total Requests", value: String(leaves.length) },
        { label: "Approved", value: String(leaves.filter((l) => l.status === "APPROVED").length) },
        { label: "Pending Action", value: String(leaves.filter((l) => l.status !== "APPROVED" && l.status !== "REJECTED").length) },
        { label: "Synced Leave Deductions", value: fmtNgn(totalDed) },
      ];
      headers = [
        "Employee Name",
        "Department",
        "Leave Type",
        "Start Date",
        "End Date",
        "Days",
        "Unpaid Days",
        "Deduction (NGN)",
        "Final Status",
      ];
      rows = leaves.map((l) => [
        l.employeeName,
        l.department,
        l.leaveType,
        l.startDate.toISOString().slice(0, 10),
        l.endDate.toISOString().slice(0, 10),
        l.daysCount,
        l.unpaidDays || 0,
        (l.payrollDeductionAmount || 0).toLocaleString("en-NG"),
        l.status,
      ]);
    } else if (type === "training") {
      title = "Training & Development Report";
      subtitle = "Staff training programs, budgets, enrollments, and HR/TRN/002 assessments.";
      const programs = await prisma.trainingProgram.findMany({
        include: { enrollments: true },
        orderBy: { createdAt: "desc" },
      });
      const totalBudget = programs.reduce((s, p) => s + (p.budget || 0), 0);
      kpis = [
        { label: "Training Programs", value: String(programs.length) },
        { label: "Total Enrolled", value: String(programs.reduce((s, p) => s + p.enrollments.length, 0)) },
        { label: "Total Budget", value: fmtNgn(totalBudget) },
      ];
      headers = ["Program Title", "Department", "Facilitator", "Status", "Budget (NGN)", "Enrolled", "Scheduled Date"];
      rows = programs.map((p) => [
        p.title,
        p.department,
        p.facilitator || "Internal",
        p.status,
        p.budget.toLocaleString("en-NG"),
        p.enrollments.length,
        p.scheduledDate ? p.scheduledDate.toISOString().slice(0, 10) : "-",
      ]);
    } else if (type === "turnover") {
      title = "Exit, Clearance & Turnover Report";
      subtitle = "Resignations, notice periods, departmental clearances, and final entitlements.";
      const offboardings = await prisma.offboardingRecord.findMany({
        include: { employee: { select: { employeeNumber: true, fullName: true, department: true, jobTitle: true } } },
        orderBy: { createdAt: "desc" },
      });
      kpis = [
        { label: "Total Exits", value: String(offboardings.length) },
        { label: "Completed", value: String(offboardings.filter((o) => o.status === "COMPLETED").length) },
        { label: "Finance Cleared", value: String(offboardings.filter((o) => o.financeCleared).length) },
      ];
      headers = [
        "Employee ID",
        "Staff Name",
        "Department",
        "Exit Type",
        "Last Day",
        "IT Cleared",
        "Finance Cleared",
        "Entitlement (NGN)",
        "Status",
      ];
      rows = offboardings.map((o) => [
        o.employee?.employeeNumber || "-",
        o.employee?.fullName || "-",
        o.employee?.department || "-",
        o.exitType,
        o.lastWorkingDay.toISOString().slice(0, 10),
        o.itCleared ? "Yes" : "No",
        o.financeCleared ? "Yes" : "No",
        o.finalEntitlement.toLocaleString("en-NG"),
        o.status,
      ]);
    } else {
      return NextResponse.json({ error: "Unsupported report type." }, { status: 400 });
    }

    const dateStamp = new Date().toISOString().slice(0, 10);

    if (format === "pdf") {
      const refCode = `DXT-RPT-${type.slice(0, 3).toUpperCase()}-${dateStamp.replace(/-/g, "")}`;
      const pdfBuf = await generateExecutiveHrReportPdf({
        reportType: type,
        title,
        subtitle,
        preparedBy: user.fullName,
        preparedByRole: user.jobTitle || user.role,
        referenceCode: refCode,
        kpis,
        headers,
        rows,
      });

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "HR_REPORT_PDF_GENERATED",
        entity: "HrReport",
        metadata: { type, count: rows.length, refCode },
      }).catch(() => {});

      return new NextResponse(new Uint8Array(pdfBuf), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="Dexta_Africa_${type}_Report_${dateStamp}.pdf"`,
        },
      });
    }

    if (format === "xlsx") {
      const wb = XLSX.utils.book_new();
      const sheetRows = rows.map((r) => {
        const obj: Record<string, unknown> = {};
        headers.forEach((h, i) => {
          obj[h] = r[i] ?? "";
        });
        return obj;
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetRows), type.slice(0, 28));
      const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
      return new NextResponse(buf, {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="Dexta_Africa_${type}_Report_${dateStamp}.xlsx"`,
        },
      });
    }

    if (format === "csv") {
      const csv = toCsv(headers, rows);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="dexta-hr-${type}-${dateStamp}.csv"`,
        },
      });
    }

    return NextResponse.json({ type, title, subtitle, kpis, headers, rows, count: rows.length });
  } catch (err: unknown) {
    console.error("HR Reports GET error:", err);
    return NextResponse.json({ error: "Failed to generate HR report" }, { status: 500 });
  }
}
