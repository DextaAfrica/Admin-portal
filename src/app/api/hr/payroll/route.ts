import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { ensureHrSchema } from "@/lib/hr/schema";
import { calculateStatutoryPayroll, resolveHrScope } from "@/lib/hr/access";
import { dispatchHrNotification, dispatchHrDepartmentNotifications } from "@/lib/hr/notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureHrSchema();
    const scope = resolveHrScope(user);

    // Strict separation of duties: only HR Manager, Management, and Finance see full payroll runs
    if (scope.canRunPayroll || scope.isManagement || scope.isFinance) {
      const runs = await prisma.payrollRun.findMany({
        orderBy: { period: "desc" },
        include: {
          items: { orderBy: { employeeName: "asc" } },
        },
      });
      return NextResponse.json({ runs, restricted: false });
    }

    // Regular employees only see their own approved/paid payslips
    const myProfile = await prisma.employeeProfile.findFirst({
      where: { OR: [{ userId: user.id }, { workEmail: user.email.toLowerCase() }] },
    });

    if (!myProfile) {
      return NextResponse.json({ runs: [], myPayslips: [], restricted: true });
    }

    const myPayslips = await prisma.payrollItem.findMany({
      where: {
        employeeId: myProfile.id,
        payrollRun: { status: { in: ["APPROVED_FOR_PAYMENT", "PAID"] } },
      },
      include: {
        payrollRun: { select: { period: true, title: true, status: true, paidAt: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ runs: [], myPayslips, restricted: true });
  } catch (err: unknown) {
    console.error("Payroll GET error:", err);
    return NextResponse.json({ error: "Failed to load payroll records" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor || !scope.isHr) {
      return NextResponse.json(
        { error: "Only HR Personnel can prepare monthly payroll schedules." },
        { status: 403 }
      );
    }

    await ensureHrSchema();
    const body = await req.json();
    const period = String(body.period || new Date().toISOString().slice(0, 7)).trim();
    const title = String(body.title || `Payroll Schedule ${period}`).trim();

    const existing = await prisma.payrollRun.findUnique({ where: { period } });
    if (existing) {
      return NextResponse.json(
        { error: `A payroll run for period ${period} already exists.` },
        { status: 409 }
      );
    }

    const employees = await prisma.employeeProfile.findMany({
      where: { status: { in: ["ACTIVE", "PROBATION", "ON_LEAVE", "ONBOARDING"] } },
      orderBy: { fullName: "asc" },
    });

    if (employees.length === 0) {
      return NextResponse.json({ error: "No active employees found to generate payroll." }, { status: 400 });
    }

    const overrides: Record<string, { bonuses?: number; otherDeductions?: number; prorationFactor?: number }> =
      body.overrides || {};

    let totalGross = 0;
    let totalDeductions = 0;
    let totalNet = 0;
    let totalPension = 0;
    let totalPaye = 0;
    let totalNsitf = 0;

    const computedItems = employees.map((emp) => {
      const ov = overrides[emp.id] || {};
      const calc = calculateStatutoryPayroll({
        baseSalary: emp.baseSalary || 0,
        allowances: emp.allowances || 0,
        bonuses: Number(ov.bonuses) || 0,
        prorationFactor: ov.prorationFactor !== undefined ? Number(ov.prorationFactor) : 1,
        otherDeductions: Number(ov.otherDeductions) || 0,
      });

      totalGross += calc.grossPay;
      totalDeductions += calc.totalDeductions;
      totalNet += calc.netPay;
      totalPension += calc.employeePension + calc.employerPension;
      totalPaye += calc.payeTax;
      totalNsitf += calc.nsitf;

      return {
        employeeId: emp.id,
        employeeName: emp.fullName,
        department: emp.department,
        baseSalary: emp.baseSalary || 0,
        allowances: calc.proratedAllowances,
        bonuses: Number(ov.bonuses) || 0,
        prorationFactor: ov.prorationFactor !== undefined ? Number(ov.prorationFactor) : 1,
        grossPay: calc.grossPay,
        employeePension: calc.employeePension,
        employerPension: calc.employerPension,
        payeTax: calc.payeTax,
        nsitf: calc.nsitf,
        otherDeductions: calc.otherDeductions,
        totalDeductions: calc.totalDeductions,
        netPay: calc.netPay,
      };
    });

    const run = await prisma.payrollRun.create({
      data: {
        period,
        title,
        status: "DRAFT",
        totalGross: Math.round(totalGross * 100) / 100,
        totalDeductions: Math.round(totalDeductions * 100) / 100,
        totalNet: Math.round(totalNet * 100) / 100,
        totalPension: Math.round(totalPension * 100) / 100,
        totalPaye: Math.round(totalPaye * 100) / 100,
        totalNsitf: Math.round(totalNsitf * 100) / 100,
        preparedBy: user.email,
        notes: body.notes || "",
        items: { create: computedItems },
      },
      include: { items: true },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_PAYROLL_PREPARED",
      entity: "PayrollRun",
      entityId: run.id,
      metadata: { period, totalNet: run.totalNet, employeeCount: computedItems.length },
    });

    return NextResponse.json({ run }, { status: 201 });
  } catch (err: unknown) {
    console.error("Payroll POST error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to prepare payroll" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor) {
      return NextResponse.json({ error: "Read-only role cannot approve or pay payroll." }, { status: 403 });
    }

    await ensureHrSchema();
    const { id, action, notes } = await req.json();
    if (!id || !action) return NextResponse.json({ error: "Payroll id and action required." }, { status: 400 });

    const run = await prisma.payrollRun.findUnique({ where: { id } });
    if (!run) return NextResponse.json({ error: "Payroll run not found." }, { status: 404 });

    let data: any = {};
    if (action === "submit_for_approval") {
      if (!scope.isHr) return NextResponse.json({ error: "Only HR can submit payroll." }, { status: 403 });
      data = { status: "PENDING_MANAGEMENT_APPROVAL", notes: notes || run.notes };
    } else if (action === "management_approve") {
      if (!scope.isManagement) {
        return NextResponse.json({ error: "Only Management (GM/MD) can approve payroll." }, { status: 403 });
      }
      data = { status: "APPROVED_FOR_PAYMENT", approvedBy: user.email, approvedAt: new Date(), notes: notes || run.notes };
    } else if (action === "finance_mark_paid") {
      if (!scope.isFinance) {
        return NextResponse.json({ error: "Only Finance/Accounts can mark payroll paid." }, { status: 403 });
      }
      if (run.status !== "APPROVED_FOR_PAYMENT") {
        return NextResponse.json({ error: "Payroll must be approved by Management before payment." }, { status: 400 });
      }
      data = { status: "PAID", paidBy: user.email, paidAt: new Date() };
    } else if (action === "reject") {
      if (!scope.isManagement) return NextResponse.json({ error: "Only Management can reject payroll." }, { status: 403 });
      data = { status: "REJECTED", notes: notes || run.notes };
    } else {
      return NextResponse.json({ error: "Invalid payroll action." }, { status: 400 });
    }

    const updated = await prisma.payrollRun.update({
      where: { id },
      data,
      include: { items: true },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: `HR_PAYROLL_${action.toUpperCase()}`,
      entity: "PayrollRun",
      entityId: id,
      metadata: { period: updated.period, status: updated.status },
    });

    // Workflow Steps 48-50: Route notifications across HR -> Management -> Finance
    if (action === "submit_for_approval") {
      await dispatchHrNotification({
        department: "EXECUTIVE",
        title: `Payroll Awaiting Approval (${updated.period})`,
        message: `${updated.title} (Net: ₦${Number(updated.totalNet).toLocaleString()}) has been submitted by HR for Management approval.`,
        type: "APPROVAL_REQUEST",
        link: "/hr?tab=payroll",
      });
    } else if (action === "management_approve") {
      await dispatchHrDepartmentNotifications(["FINANCE", "HR"], {
        title: `Payroll Approved for Payment (${updated.period})`,
        message: `${updated.title} (Net: ₦${Number(updated.totalNet).toLocaleString()}) was approved by Management and is ready for Finance disbursement.`,
        type: "APPROVAL_GRANTED",
        link: "/hr?tab=payroll",
      });
    } else if (action === "finance_mark_paid") {
      await dispatchHrNotification({
        department: "HR",
        title: `Payroll Paid (${updated.period})`,
        message: `${updated.title} has been marked Paid by Finance. Employee payslips are now available.`,
        type: "TRANSACTION",
        link: "/hr?tab=payroll",
      });
    }

    return NextResponse.json({ run: updated });
  } catch (err: unknown) {
    console.error("Payroll PATCH error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Payroll update failed" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor || (!scope.canRunPayroll && !scope.isManagement)) {
      return NextResponse.json({ error: "Only HR Manager or Management can delete draft payroll runs." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Payroll run ID is required" }, { status: 400 });

    const existing = await prisma.payrollRun.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Payroll run not found" }, { status: 404 });

    if (existing.status === "PAID" || existing.status === "APPROVED_FOR_PAYMENT") {
      return NextResponse.json(
        { error: "Approved or Paid payroll runs cannot be deleted for financial audit integrity." },
        { status: 400 }
      );
    }

    await prisma.payrollRun.delete({ where: { id } });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_PAYROLL_DELETED",
      entity: "PayrollRun",
      entityId: id,
      metadata: { period: existing.period, title: existing.title },
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete payroll run" },
      { status: 500 }
    );
  }
}
