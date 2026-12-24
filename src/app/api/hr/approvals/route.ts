import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";
import { dispatchHrNotification } from "@/lib/hr/notifications";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureHrSchema();
    const scope = resolveHrScope(user);

    if (!scope.isHr && !scope.isManagement && !scope.isSuperAdmin && !scope.isAuditor) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const where: any = {};
    if (scope.isHrAssistant && !scope.isHrManager && !scope.isManagement && !scope.isSuperAdmin) {
      where.requestedById = user.id;
    }

    const requests = await prisma.hrApprovalRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ requests });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load HR approval requests" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureHrSchema();
    const scope = resolveHrScope(user);

    if (!scope.isHrManager && !scope.isManagement && !scope.isSuperAdmin) {
      return NextResponse.json(
        { error: "Only the HR Manager or Executive Management can conclude HR Assistant requests." },
        { status: 403 }
      );
    }

    const { id, decision, reviewNotes } = await req.json();
    if (!id || !["APPROVED", "REJECTED"].includes(decision)) {
      return NextResponse.json({ error: "Valid approval id and decision (APPROVED/REJECTED) required." }, { status: 400 });
    }

    const request = await prisma.hrApprovalRequest.findUnique({ where: { id } });
    if (!request) return NextResponse.json({ error: "Approval request not found." }, { status: 404 });
    if (request.status !== "PENDING_HR_MANAGER") {
      return NextResponse.json({ error: "This request has already been concluded." }, { status: 400 });
    }

    // Strict Maker-Checker (Segregation of Duties): requester cannot self-approve
    if (decision === "APPROVED" && request.requestedById === user.id && !scope.isSuperAdmin) {
      return NextResponse.json(
        { error: "Segregation of duties violation: you cannot approve your own request." },
        { status: 403 }
      );
    }

    const payload = JSON.parse(request.payloadJson || "{}");

    if (decision === "APPROVED") {
      if (request.requestType === "EMPLOYEE_ONBOARD" && payload.employeeData) {
        await prisma.employeeProfile.create({ data: payload.employeeData });
      } else if (request.requestType === "EMPLOYEE_UPDATE" && request.entityId && payload.updateData) {
        await prisma.employeeProfile.update({
          where: { id: request.entityId },
          data: payload.updateData,
        });
      } else if (request.requestType === "LEAVE_FINAL_APPROVAL" && request.entityId) {
        const leaveStatus = payload.finalStatus || "APPROVED";
        const lv = await prisma.leaveRequest.update({
          where: { id: request.entityId },
          data: {
            status: leaveStatus,
            reviewerNotes: payload.reviewerNotes || reviewNotes || "",
            reviewedById: user.id,
            reviewedAt: new Date(),
          },
        });
        if (leaveStatus === "APPROVED") {
          await prisma.employeeProfile.updateMany({
            where: { userId: lv.userId },
            data: { usedLeaveDays: { increment: lv.daysCount }, status: "ON_LEAVE" },
          });
        }
      } else if (request.requestType === "LEAVE_RESUMPTION" && request.entityId && payload.updateData) {
        await prisma.leaveRequest.update({
          where: { id: request.entityId },
          data: {
            ...payload.updateData,
            actualResumptionDate: payload.updateData.actualResumptionDate
              ? new Date(payload.updateData.actualResumptionDate)
              : new Date(),
            resumptionConfirmedById: user.id,
            resumptionConfirmedAt: new Date(),
          },
        });
        if (payload.profileId) {
          await prisma.employeeProfile.update({
            where: { id: payload.profileId },
            data: { status: "ACTIVE" },
          });
        }
      } else if (request.requestType === "PAYROLL_SUBMIT" && request.entityId) {
        await prisma.payrollRun.update({
          where: { id: request.entityId },
          data: { status: "PENDING_FINANCE_REVIEW", notes: payload.notes || undefined },
        });
      } else if (request.requestType === "FORM_REVIEW" && request.entityId) {
        await prisma.hrFormSubmission.update({
          where: { id: request.entityId },
          data: {
            status: payload.status || "APPROVED",
            notes: payload.notes || reviewNotes || "",
            reviewedBy: user.email,
            reviewedAt: new Date(),
          },
        });
      }
    }

    const updated = await prisma.hrApprovalRequest.update({
      where: { id },
      data: {
        status: decision,
        reviewedById: user.id,
        reviewedByName: user.fullName,
        reviewNotes: reviewNotes || "",
        reviewedAt: new Date(),
      },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: `HR_ASSISTANT_REQUEST_${decision}`,
      entity: "HrApprovalRequest",
      entityId: id,
      metadata: { requestType: request.requestType, requestedBy: request.requestedByEmail },
    });

    await dispatchHrNotification({
      userId: request.requestedById,
      department: "HR",
      title: `HR Manager ${decision === "APPROVED" ? "Approved" : "Declined"}: ${request.title}`,
      message: `${user.fullName} ${decision.toLowerCase()} your queued request${reviewNotes ? `: ${reviewNotes}` : "."}`,
      type: decision === "APPROVED" ? "APPROVAL_GRANTED" : "APPROVAL_REJECTED",
      link: "/hr?tab=approvals",
    });

    return NextResponse.json({ request: updated });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to conclude HR approval request" },
      { status: 500 }
    );
  }
}
