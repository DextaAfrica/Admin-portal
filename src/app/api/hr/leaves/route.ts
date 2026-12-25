import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/auth/audit";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";
import { dispatchHrNotification } from "@/lib/hr/notifications";
import { calculateWorkingDays, calculateLeaveDeductionBreakdown } from "@/lib/hr/leave-engine";
import {
  CreateHrLeaveRequestSchema,
  formatZodError,
} from "@/lib/validation/schemas";

export const dynamic = "force-dynamic";

const db = prisma as any;

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureHrSchema();
    const scope = resolveHrScope(user);
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");

    const where: any = {};
    if (status && status !== "ALL") {
      where.status = status;
    }

    if (!scope.isHr && !scope.isManagement) {
      if (scope.isManager && user.department) {
        where.OR = [{ userId: user.id }, { department: user.department }];
      } else {
        where.userId = user.id;
      }
    }

    const [leaves, pendingCount, approvedCount, rejectedCount] = await Promise.all([
      db.leaveRequest.findMany({
        where,
        include: {
          user: {
            select: {
              fullName: true,
              email: true,
              department: true,
              jobTitle: true,
            },
          },
          reviewedBy: {
            select: {
              fullName: true,
              email: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.leaveRequest.count({
        where: { status: { in: ["PENDING_MANAGER", "MANAGER_RECOMMENDED", "PENDING"] } },
      }),
      db.leaveRequest.count({ where: { status: "APPROVED" } }),
      db.leaveRequest.count({ where: { status: "REJECTED" } }),
    ]);

    return NextResponse.json({
      leaves,
      stats: {
        pendingCount,
        approvedCount,
        rejectedCount,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load leaves" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = CreateHrLeaveRequestSchema.safeParse(body);
    if (!parsed.success) {
      const err = formatZodError(parsed.error);
      return NextResponse.json(err, { status: 400 });
    }

    const { leaveType, startDate, endDate, daysCount: rawDays, reason, handoverNotes } = parsed.data;
    const computedDays = calculateWorkingDays(startDate, endDate) || rawDays;

    const profile = await db.employeeProfile.findFirst({
      where: { userId: user.id },
      select: {
        employeeNumber: true,
        jobTitle: true,
        startDate: true,
        annualLeaveBalance: true,
        usedLeaveDays: true,
        monthlyGross: true,
        baseSalary: true,
        allowances: true,
      },
    });

    const availableBalance = Math.max(
      0,
      (profile?.annualLeaveBalance ?? 20) - (profile?.usedLeaveDays ?? 0)
    );
    const monthlyGross =
      (profile?.monthlyGross ?? 0) > 0
        ? profile!.monthlyGross
        : (profile?.baseSalary ?? 0) + (profile?.allowances ?? 0);
    const deductionPreview = calculateLeaveDeductionBreakdown({
      leaveType,
      daysCount: computedDays,
      availableBalance,
      monthlyGross,
    });

    const leave = await db.leaveRequest.create({
      data: {
        userId: user.id,
        employeeName: user.fullName,
        employeeNumber: profile?.employeeNumber || body.employeeNumber || null,
        department: user.department || body.department || "Operations",
        jobTitle: profile?.jobTitle || body.jobTitle || null,
        employmentDate: profile?.startDate || null,
        leaveType,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        daysCount: computedDays,
        availableBalanceAtRequest: availableBalance,
        reason,
        contactWhileAway: typeof body.contactWhileAway === "string" ? body.contactWhileAway : null,
        handoverNotes,
        reliefOfficerName: typeof body.reliefOfficerName === "string" ? body.reliefOfficerName : null,
        reliefOfficerEmail: typeof body.reliefOfficerEmail === "string" ? body.reliefOfficerEmail : null,
        unpaidDays: deductionPreview.unpaidDays,
        payrollDeductionAmount: deductionPreview.payrollDeductionAmount,
        executiveStatus:
          deductionPreview.unpaidDays > 0 || leaveType === "UNPAID" ? "PENDING" : "NOT_REQUIRED",
        status: "PENDING_MANAGER",
      },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_LEAVE_REQUESTED",
      entity: "LeaveRequest",
      entityId: leave.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { leaveType, daysCount: computedDays, startDate, endDate },
    });

    return NextResponse.json({ leave }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit leave request" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const scope = resolveHrScope(user);
    if (scope.isAuditor) {
      return NextResponse.json({ error: "Read-only role cannot review leave requests." }, { status: 403 });
    }

    const body = await req.json();
    const {
      id,
      action,
      status: rawStatus,
      reviewerNotes,
      managerNotes,
      executiveNotes,
      actualResumptionDate,
      additionalDaysTaken,
      payrollPeriodSynced,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "Leave request ID is required." }, { status: 400 });
    }

    const leave = await db.leaveRequest.findUnique({
      where: { id },
      include: { user: true },
    });

    if (!leave) {
      return NextResponse.json({ error: "Leave request not found" }, { status: 404 });
    }

    let updateData: any = {};
    let auditStatus = rawStatus || action;

    if (action === "relief_accept") {
      updateData = {
        reliefAccepted: true,
        reliefAcceptedAt: new Date(),
      };
      auditStatus = "RELIEF_ACCEPTED";
    } else if (action === "manager_recommend" || action === "manager_reject") {
      if (!scope.isManager && !scope.isHr) {
        return NextResponse.json({ error: "Only Line Managers or HR can review at Stage 1." }, { status: 403 });
      }
      const isRec = action === "manager_recommend";
      updateData = {
        managerStatus: isRec ? "RECOMMENDED" : "REJECTED",
        managerReviewedById: user.id,
        managerNotes: managerNotes || reviewerNotes || "",
        managerReviewedAt: new Date(),
        status: isRec ? "MANAGER_RECOMMENDED" : "REJECTED",
      };
      auditStatus = updateData.status;
    } else if (action === "executive_approve" || action === "executive_reject") {
      if (!scope.isManagement && !scope.isHr) {
        return NextResponse.json({ error: "Only Executive / MD can grant Section G sign-off." }, { status: 403 });
      }
      const isOk = action === "executive_approve";
      updateData = {
        executiveStatus: isOk ? "APPROVED" : "REJECTED",
        executiveReviewedById: user.id,
        executiveNotes: executiveNotes || reviewerNotes || "",
        executiveReviewedAt: new Date(),
        status: isOk ? leave.status : "REJECTED",
      };
      auditStatus = `EXECUTIVE_${isOk ? "APPROVED" : "REJECTED"}`;
    } else if (action === "confirm_resumption") {
      if (!scope.isHr && !scope.isManager && !scope.isManagement) {
        return NextResponse.json({ error: "Only HR, Manager, or Executive can confirm Section H resumption." }, { status: 403 });
      }
      const profile = await db.employeeProfile.findFirst({
        where: { userId: leave.userId },
        select: {
          id: true,
          annualLeaveBalance: true,
          usedLeaveDays: true,
          monthlyGross: true,
          baseSalary: true,
          allowances: true,
        },
      });
      const availableBalance = Math.max(
        0,
        leave.availableBalanceAtRequest || (profile?.annualLeaveBalance ?? 20) - (profile?.usedLeaveDays ?? 0)
      );
      const monthlyGross =
        (profile?.monthlyGross ?? 0) > 0
          ? profile!.monthlyGross
          : (profile?.baseSalary ?? 0) + (profile?.allowances ?? 0);
      const extraDays = Math.max(0, Math.round(Number(additionalDaysTaken) || 0));
      const calc = calculateLeaveDeductionBreakdown({
        leaveType: leave.leaveType,
        daysCount: leave.daysCount,
        availableBalance,
        additionalDaysTaken: extraDays,
        monthlyGross,
      });

      const resumptionDt = actualResumptionDate ? new Date(actualResumptionDate) : new Date();
      const autoPeriod =
        typeof payrollPeriodSynced === "string" && /^\d{4}-\d{2}$/.test(payrollPeriodSynced)
          ? payrollPeriodSynced
          : `${resumptionDt.getUTCFullYear()}-${String(resumptionDt.getUTCMonth() + 1).padStart(2, "0")}`;

      const resumptionPayload = {
        actualResumptionDate: resumptionDt.toISOString(),
        additionalDaysTaken: extraDays,
        unpaidDays: calc.unpaidDays,
        payrollDeductionAmount: calc.payrollDeductionAmount,
        payrollPeriodSynced: autoPeriod,
      };

      if (scope.isHrAssistant) {
        const approvalRequest = await db.hrApprovalRequest.create({
          data: {
            requestType: "LEAVE_RESUMPTION",
            entityId: id,
            entityTable: "LeaveRequest",
            title: `Confirm Resumption: ${leave.employeeName}`,
            summary: `${user.fullName} (HR Assistant) logged Section H resumption (${extraDays} extra days → ₦${calc.payrollDeductionAmount.toLocaleString()} payroll deduction) for HR Manager approval.`,
            payloadJson: JSON.stringify({ updateData: resumptionPayload, profileId: profile?.id || null }),
            requestedById: user.id,
            requestedByName: user.fullName,
            requestedByEmail: user.email,
          },
        });
        return NextResponse.json({ queuedForHrApproval: true, approvalRequest, leave });
      }

      updateData = {
        actualResumptionDate: resumptionDt,
        additionalDaysTaken: extraDays,
        unpaidDays: calc.unpaidDays,
        payrollDeductionAmount: calc.payrollDeductionAmount,
        payrollPeriodSynced: autoPeriod,
        resumptionConfirmedById: user.id,
        resumptionConfirmedAt: new Date(),
      };
      if (profile?.id) {
        await db.employeeProfile.update({
          where: { id: profile.id },
          data: { status: "ACTIVE" },
        });
      }
      auditStatus = "RESUMPTION_CONFIRMED";
    } else {
      if (!scope.isHr && !scope.isManagement) {
        return NextResponse.json({ error: "Only HR or Management can grant final leave approval." }, { status: 403 });
      }
      const finalStatus = rawStatus || (action === "hr_reject" ? "REJECTED" : "APPROVED");
      if (scope.isHrAssistant) {
        const approvalRequest = await db.hrApprovalRequest.create({
          data: {
            requestType: "LEAVE_FINAL_APPROVAL",
            entityId: id,
            entityTable: "LeaveRequest",
            title: `${finalStatus === "APPROVED" ? "Approve" : "Decline"} Leave: ${leave.employeeName}`,
            summary: `${user.fullName} (HR Assistant) recommends ${finalStatus} for ${leave.employeeName}'s ${leave.leaveType} leave (${leave.daysCount} days).`,
            payloadJson: JSON.stringify({ finalStatus, reviewerNotes: reviewerNotes || "" }),
            requestedById: user.id,
            requestedByName: user.fullName,
            requestedByEmail: user.email,
          },
        });
        await dispatchHrNotification({
          department: "HR",
          title: `HR Manager Approval Needed: ${leave.employeeName} Leave`,
          message: `${user.fullName} queued ${leave.employeeName}'s leave (${finalStatus}) for your final sign-off.`,
          type: "APPROVAL_REQUEST",
          link: "/hr?tab=approvals",
        });
        return NextResponse.json({ queuedForHrApproval: true, approvalRequest, leave });
      }
      updateData = {
        status: finalStatus,
        reviewerNotes: reviewerNotes || "",
        reviewedById: user.id,
        reviewedAt: new Date(),
      };
      auditStatus = finalStatus;
    }

    const updated = await db.leaveRequest.update({
      where: { id },
      data: updateData,
    });

    // If approved by HR, deduct from employee leave balance
    if (auditStatus === "APPROVED" && leave.status !== "APPROVED") {
      await db.employeeProfile.updateMany({
        where: { userId: leave.userId },
        data: {
          usedLeaveDays: { increment: leave.daysCount },
          status: "ON_LEAVE",
        },
      });
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: `HR_LEAVE_${auditStatus}`,
      entity: "LeaveRequest",
      entityId: id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { status: auditStatus, reviewerNotes, employeeName: leave.employeeName },
    });

    // Workflow Steps 37-40: Notify HR when manager recommends, or notify employee on final decision
    if (auditStatus === "MANAGER_RECOMMENDED") {
      await dispatchHrNotification({
        department: "HR",
        title: `Leave Recommended: ${leave.employeeName}`,
        message: `${leave.employeeName}'s ${leave.leaveType} leave (${leave.daysCount} days) has been recommended by Line Manager and awaits HR review.`,
        type: "APPROVAL_REQUEST",
        link: "/hr?tab=attendance",
      });
    } else if (auditStatus === "APPROVED" || auditStatus === "REJECTED") {
      await dispatchHrNotification({
        userId: leave.userId,
        department: "ALL",
        title: `Leave Request ${auditStatus === "APPROVED" ? "Approved" : "Declined"}`,
        message: `Your ${leave.leaveType} leave request (${leave.daysCount} days) was ${auditStatus.toLowerCase()}${reviewerNotes ? `: ${reviewerNotes}` : "."}`,
        type: auditStatus === "APPROVED" ? "APPROVAL_GRANTED" : "APPROVAL_REJECTED",
        link: "/hr?tab=self_service",
      });
    }

    return NextResponse.json({ leave: updated });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update leave request" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const scope = resolveHrScope(user);
    if (scope.isAuditor) {
      return NextResponse.json({ error: "Read-only role cannot delete leave records." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Leave ID is required" }, { status: 400 });
    }

    const leave = await db.leaveRequest.findUnique({ where: { id } });
    if (!leave) {
      return NextResponse.json({ error: "Leave request not found" }, { status: 404 });
    }

    const isOwnerPending =
      leave.userId === user.id &&
      (leave.status === "PENDING_MANAGER" || leave.status === "PENDING");
    if (!isOwnerPending && !scope.isHr && !scope.isManagement) {
      return NextResponse.json(
        { error: "Only HR, Management, or the requester (while pending) may delete this leave request." },
        { status: 403 }
      );
    }

    await db.leaveRequest.delete({ where: { id } });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_LEAVE_DELETED",
      entity: "LeaveRequest",
      entityId: id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { employeeName: leave.employeeName, leaveType: leave.leaveType },
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete leave request" },
      { status: 500 }
    );
  }
}
