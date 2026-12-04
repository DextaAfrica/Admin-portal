import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/auth/audit";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";
import { dispatchHrNotification } from "@/lib/hr/notifications";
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

    const { leaveType, startDate, endDate, daysCount, reason, handoverNotes } = parsed.data;

    const leave = await db.leaveRequest.create({
      data: {
        userId: user.id,
        employeeName: user.fullName,
        department: user.department || "Operations",
        leaveType,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        daysCount,
        reason,
        handoverNotes,
        status: "PENDING",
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
      metadata: { leaveType, daysCount, startDate, endDate },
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
    const { id, action, status: rawStatus, reviewerNotes, managerNotes } = body;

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

    if (action === "manager_recommend" || action === "manager_reject") {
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
    } else {
      if (!scope.isHr && !scope.isManagement) {
        return NextResponse.json({ error: "Only HR or Management can grant final leave approval." }, { status: 403 });
      }
      const finalStatus = rawStatus || (action === "hr_reject" ? "REJECTED" : "APPROVED");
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
