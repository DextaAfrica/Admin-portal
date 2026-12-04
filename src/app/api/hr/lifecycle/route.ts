import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";
import { dispatchHrDepartmentNotifications } from "@/lib/hr/notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isManagement && !scope.isFinance && !scope.isAuditor) {
      return NextResponse.json(
        { error: "Forbidden: Lifecycle, offboarding, and compliance records are restricted to HR and Management." },
        { status: 403 }
      );
    }

    await ensureHrSchema();
    const [changes, offboardings, compliance] = await Promise.all([
      prisma.employeeLifecycleChange.findMany({
        include: { employee: { select: { fullName: true, employeeNumber: true, department: true, jobTitle: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.offboardingRecord.findMany({
        include: { employee: { select: { fullName: true, employeeNumber: true, department: true, jobTitle: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.hRComplianceRecord.findMany({
        orderBy: { dueDate: "asc" },
      }),
    ]);

    return NextResponse.json({ changes, offboardings, compliance });
  } catch (err: unknown) {
    console.error("Lifecycle GET error:", err);
    return NextResponse.json({ error: "Failed to load lifecycle & compliance data" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor) return NextResponse.json({ error: "Read-only role." }, { status: 403 });

    await ensureHrSchema();
    const body = await req.json();
    const kind = String(body.kind || "change");

    if (kind === "change") {
      if (!scope.isHr && !scope.isManagement && !scope.isManager) {
        return NextResponse.json({ error: "Only Managers, HR, or Management can submit lifecycle changes." }, { status: 403 });
      }
      if (!body.employeeId || !body.changeType || !body.proposedDetail) {
        return NextResponse.json({ error: "Employee, change type, and detail are required." }, { status: 400 });
      }
      const change = await prisma.employeeLifecycleChange.create({
        data: {
          employeeId: body.employeeId,
          changeType: String(body.changeType),
          proposedDetail: String(body.proposedDetail).trim(),
          managerNotes: body.managerNotes || "",
          status: scope.isHr ? "PENDING_MANAGEMENT" : "PENDING_HR",
        },
      });
      return NextResponse.json({ change }, { status: 201 });
    }

    if (kind === "offboarding") {
      if (!scope.isHr && !scope.isManagement) {
        return NextResponse.json({ error: "Only HR or Management can initiate offboarding." }, { status: 403 });
      }
      if (!body.employeeId || !body.exitType || !body.lastWorkingDay) {
        return NextResponse.json({ error: "Employee, exit type, and last working day are required." }, { status: 400 });
      }
      const offboarding = await prisma.offboardingRecord.create({
        data: {
          employeeId: body.employeeId,
          exitType: String(body.exitType),
          noticePeriodDays: Number(body.noticePeriodDays) || 30,
          lastWorkingDay: new Date(body.lastWorkingDay),
          status: "CLEARANCE_IN_PROGRESS",
        },
      });
      await prisma.employeeProfile.update({
        where: { id: body.employeeId },
        data: { status: "OFFBOARDING" },
      });
      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "HR_OFFBOARDING_INITIATED",
        entity: "OffboardingRecord",
        entityId: offboarding.id,
      });

      const emp = await prisma.employeeProfile.findUnique({
        where: { id: body.employeeId },
        select: { fullName: true, department: true, employeeNumber: true },
      });
      // Workflow Step 94 & 96: Notify IT, Admin/Operations, and Finance for clearance & final settlement
      await dispatchHrDepartmentNotifications(["IT", "OPERATIONS", "FINANCE"], {
        title: `Exit Clearance Required: ${emp?.fullName || "Staff Member"}`,
        message: `${body.exitType} offboarding initiated (${emp?.department || "Staff"}, last working day ${new Date(body.lastWorkingDay).toLocaleDateString()}). Please complete asset retrieval, access deactivation, and final settlement.`,
        type: "APPROVAL_REQUEST",
        link: "/hr?tab=performance",
      });

      return NextResponse.json({ offboarding }, { status: 201 });
    }

    if (kind === "compliance") {
      if (!scope.isHr && !scope.isFinance && !scope.isManagement) {
        return NextResponse.json({ error: "Unauthorized to add compliance records." }, { status: 403 });
      }
      const rec = await prisma.hRComplianceRecord.create({
        data: {
          title: String(body.title).trim(),
          category: String(body.category || "PENSION"),
          dueDate: new Date(body.dueDate),
          amount: Number(body.amount) || 0,
          reference: body.reference || "",
          status: body.status || "UPCOMING",
        },
      });
      return NextResponse.json({ compliance: rec }, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported kind." }, { status: 400 });
  } catch (err: unknown) {
    console.error("Lifecycle POST error:", err);
    return NextResponse.json({ error: "Failed to create record" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor) return NextResponse.json({ error: "Read-only role." }, { status: 403 });

    await ensureHrSchema();
    const body = await req.json();

    if (body.kind === "change") {
      if (!scope.isHr && !scope.isManagement) {
        return NextResponse.json({ error: "Only HR or Management can update lifecycle changes." }, { status: 403 });
      }
      const existing = await prisma.employeeLifecycleChange.findUnique({ where: { id: body.id } });
      if (!existing) return NextResponse.json({ error: "Change request not found." }, { status: 404 });

      const updated = await prisma.employeeLifecycleChange.update({
        where: { id: body.id },
        data: {
          hrNotes: body.hrNotes !== undefined ? body.hrNotes : existing.hrNotes,
          status: body.status || existing.status,
          approvedBy: body.status === "APPROVED" ? user.email : existing.approvedBy,
          approvedAt: body.status === "APPROVED" ? new Date() : existing.approvedAt,
        },
      });

      if (body.status === "APPROVED") {
        if (existing.changeType === "CONFIRMATION") {
          await prisma.employeeProfile.update({
            where: { id: existing.employeeId },
            data: { status: "ACTIVE", confirmationStatus: "CONFIRMED" },
          });
        }
        await prisma.employmentHistory.create({
          data: {
            employeeId: existing.employeeId,
            changeType: existing.changeType,
            newValue: existing.proposedDetail,
            approvedBy: user.email,
            notes: body.hrNotes || "Approved via HR Lifecycle workflow",
          },
        });
      }
      return NextResponse.json({ change: updated });
    }

    if (body.kind === "offboarding") {
      if (!scope.isHr && !scope.isManagement && !scope.isFinance && !scope.isIt) {
        return NextResponse.json({ error: "Unauthorized to update offboarding clearances." }, { status: 403 });
      }
      if (body.status === "ARCHIVED" && !scope.isHr && !scope.isManagement) {
        return NextResponse.json({ error: "Only HR or Management can archive personnel files." }, { status: 403 });
      }
      const updated = await prisma.offboardingRecord.update({
        where: { id: body.id },
        data: {
          handoverDone: body.handoverDone !== undefined ? Boolean(body.handoverDone) : undefined,
          itCleared: body.itCleared !== undefined ? Boolean(body.itCleared) : undefined,
          adminCleared: body.adminCleared !== undefined ? Boolean(body.adminCleared) : undefined,
          financeCleared: body.financeCleared !== undefined ? Boolean(body.financeCleared) : undefined,
          exitInterviewNotes: body.exitInterviewNotes !== undefined ? body.exitInterviewNotes : undefined,
          finalEntitlement: body.finalEntitlement !== undefined ? Number(body.finalEntitlement) : undefined,
          status: body.status || undefined,
        },
      });
      if (body.status === "ARCHIVED") {
        await prisma.employeeProfile.update({
          where: { id: updated.employeeId },
          data: { status: "EXITED", endDate: updated.lastWorkingDay },
        });
      }
      return NextResponse.json({ offboarding: updated });
    }

    if (body.kind === "compliance") {
      if (!scope.isHr && !scope.isFinance && !scope.isManagement) {
        return NextResponse.json({ error: "Unauthorized to update compliance records." }, { status: 403 });
      }
      const updated = await prisma.hRComplianceRecord.update({
        where: { id: body.id },
        data: {
          status: body.status,
          reference: body.reference !== undefined ? body.reference : undefined,
          completedAt: body.status === "PAID" || body.status === "SUBMITTED" ? new Date() : undefined,
        },
      });
      return NextResponse.json({ compliance: updated });
    }

    return NextResponse.json({ error: "Unsupported kind." }, { status: 400 });
  } catch (err: unknown) {
    console.error("Lifecycle PATCH error:", err);
    return NextResponse.json({ error: "Failed to update record" }, { status: 500 });
  }
}
