import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";
import { dispatchHrNotification } from "@/lib/hr/notifications";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureHrSchema();
    const scope = resolveHrScope(user);
    const { searchParams } = new URL(req.url);
    const formType = searchParams.get("formType");

    const where: any = {};
    if (formType) where.formType = formType;
    if (!scope.isHr && !scope.isManagement && !scope.isAuditor) {
      where.employeeEmail = user.email;
    }

    const submissions = await prisma.hrFormSubmission.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ submissions });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load HR forms" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureHrSchema();
    const body = await req.json();
    const formType = String(body.formType || "").toUpperCase();
    if (!["LEAVE_FORM", "GUARANTOR_FORM", "POST_TRAINING_FORM"].includes(formType)) {
      return NextResponse.json({ error: "Invalid formType" }, { status: 400 });
    }

    const token = `HRF-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    const submission = await prisma.hrFormSubmission.create({
      data: {
        formType,
        token,
        employeeId: body.employeeId || null,
        employeeName: String(body.employeeName || user.fullName || "").trim(),
        employeeEmail: String(body.employeeEmail || user.email || "").trim().toLowerCase(),
        status: body.status === "SUBMITTED" ? "SUBMITTED" : "DRAFT",
        payloadJson: JSON.stringify(body.payload || {}),
        attachmentsJson: JSON.stringify(body.attachments || []),
      },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_FORM_CREATED",
      entity: "HrFormSubmission",
      entityId: submission.id,
      metadata: { formType, token },
    });

    return NextResponse.json({ submission }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create HR form" },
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
    if (!scope.isHr && !scope.isManagement) {
      return NextResponse.json({ error: "Only HR or Management can review form submissions." }, { status: 403 });
    }

    const { id, status, notes } = await req.json();
    if (!id || !status) {
      return NextResponse.json({ error: "Submission id and status are required" }, { status: 400 });
    }

    const existing = await prisma.hrFormSubmission.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Submission not found" }, { status: 404 });

    if (scope.isHrAssistant) {
      const approvalRequest = await prisma.hrApprovalRequest.create({
        data: {
          requestType: "FORM_REVIEW",
          entityId: id,
          entityTable: "HrFormSubmission",
          title: `Form Review: ${existing.formType} (${existing.employeeName || existing.token})`,
          summary: `${user.fullName} (HR Assistant) recommends marking ${existing.token} as ${status}.`,
          payloadJson: JSON.stringify({ status, notes: notes ?? existing.notes }),
          requestedById: user.id,
          requestedByName: user.fullName,
          requestedByEmail: user.email,
        },
      });
      await dispatchHrNotification({
        department: "HR",
        title: `HR Manager Approval Needed: ${existing.formType}`,
        message: `${user.fullName} queued form ${existing.token} (${status}) for your final approval.`,
        type: "APPROVAL_REQUEST",
        link: "/hr?tab=approvals",
      });
      return NextResponse.json({ queuedForHrApproval: true, approvalRequest, submission: existing });
    }

    const updated = await prisma.hrFormSubmission.update({
      where: { id },
      data: {
        status,
        notes: notes ?? existing.notes,
        reviewedBy: user.email,
        reviewedAt: new Date(),
      },
    });

    // If a Guarantor form is approved and linked to an employee, sync guarantor info onto EmployeeProfile
    if (existing.formType === "GUARANTOR_FORM" && status === "APPROVED" && existing.employeeId) {
      try {
        const payload = JSON.parse(existing.payloadJson || "{}");
        if (payload.guarantorName || payload.guarantorPhone) {
          await prisma.employeeProfile.update({
            where: { id: existing.employeeId },
            data: {
              ...(payload.guarantorName ? { guarantorName: String(payload.guarantorName) } : {}),
              ...(payload.guarantorPhone ? { guarantorPhone: String(payload.guarantorPhone) } : {}),
            },
          });
        }
      } catch {
        // non-fatal JSON parse guard
      }
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: `HR_FORM_${String(status).toUpperCase()}`,
      entity: "HrFormSubmission",
      entityId: id,
      metadata: { formType: existing.formType, status },
    });

    return NextResponse.json({ submission: updated });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update form submission" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureHrSchema();
    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isManagement) {
      return NextResponse.json({ error: "Only HR or Management can delete form submissions." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Submission ID required" }, { status: 400 });

    await prisma.hrFormSubmission.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete form submission" },
      { status: 500 }
    );
  }
}
