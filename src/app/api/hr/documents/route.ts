import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/auth/audit";
import { resolveHrScope } from "@/lib/hr/access";
import { ensureHrSchema } from "@/lib/hr/schema";
import { sendEmail } from "@/lib/email/dispatcher";
import {
  renderDextaEmailFooter,
  renderDextaEmailHeader,
  resolveEmailAssetOrigin,
} from "@/lib/hr/email-brand";

export const dynamic = "force-dynamic";

const db = prisma as any;

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const scope = resolveHrScope(user);
    if (scope.isAuditor) {
      return NextResponse.json({ error: "Read-only role cannot attach documents." }, { status: 403 });
    }

    const { employeeId, title, category, fileUrl, fileSize = 0, mimeType = "application/pdf" } =
      await req.json();

    if (!employeeId || !title || !category || !fileUrl) {
      return NextResponse.json(
        { error: "Employee ID, Title, Category, and File URL are required" },
        { status: 400 }
      );
    }

    if (!scope.isHr && !scope.isManagement) {
      const ownProfile = await db.employeeProfile.findFirst({
        where: { id: employeeId, userId: user.id },
        select: { id: true },
      });
      if (!ownProfile) {
        return NextResponse.json(
          { error: "Forbidden: Only HR or Management can attach documents to other staff records." },
          { status: 403 }
        );
      }
    }

    const doc = await db.employeeDocument.create({
      data: {
        employeeId,
        title,
        category,
        fileUrl,
        fileSize: Number(fileSize),
        mimeType,
        verified: true,
      },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_DOCUMENT_ATTACHED",
      entity: "EmployeeDocument",
      entityId: doc.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { employeeId, title, category },
    });

    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record employee document" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isManagement && !scope.isSuperAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await ensureHrSchema();
    const { id, verificationStatus, scanNotes } = await req.json();
    if (!id || !["VERIFIED", "REJECTED_REUPLOAD"].includes(verificationStatus)) {
      return NextResponse.json(
        { error: "Document id and valid verificationStatus (VERIFIED | REJECTED_REUPLOAD) required." },
        { status: 400 }
      );
    }

    const existing = await db.employeeDocument.findUnique({
      where: { id },
      include: { employee: true },
    });
    if (!existing) return NextResponse.json({ error: "Document not found" }, { status: 404 });

    const updated = await db.employeeDocument.update({
      where: { id },
      data: {
        verified: verificationStatus === "VERIFIED",
        verificationStatus,
        scanNotes: scanNotes || null,
        reviewedBy: user.email,
        reviewedAt: new Date(),
      },
    });

    if (verificationStatus === "REJECTED_REUPLOAD" && existing.employee?.workEmail) {
      const origin = req.headers.get("origin") || process.env.NEXT_PUBLIC_APP_URL || "http://ops.localhost:3000";
      const emailOrigin = resolveEmailAssetOrigin(origin);
      const onboardingUrl = existing.employee.onboardingToken
        ? `${origin}/hr/onboarding/${existing.employee.onboardingToken}`
        : `${origin}/hr`;
      await sendEmail({
        to: existing.employee.workEmail,
        subject: `Action Required: Re-upload ${existing.title} — Dexta Africa HR`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden; color: #18181b;">
            ${renderDextaEmailHeader({
              origin: emailOrigin,
              eyebrow: "DEXTA AFRICA LIMITED • HR DOCUMENT VAULT",
              title: "Document Re-upload Requested",
            })}
            <div style="padding: 24px 26px; font-size: 14px; line-height: 1.7; color: #3f3f46;">
              <p style="margin: 0 0 12px;">Hello <strong>${existing.employee.fullName}</strong>,</p>
              <p style="margin: 0 0 12px;">HR reviewed your uploaded <strong>${existing.title}</strong> and requested a clearer/updated file.</p>
              <p style="margin: 0 0 18px; font-size: 13px; color: #dc2626; font-weight: 700;">HR Reason: ${scanNotes || "Please upload a clearer, valid copy."}</p>
              <p style="margin: 0;"><a href="${onboardingUrl}" style="display: inline-block; background: #ed2618; color: #fff; text-decoration: none; padding: 11px 20px; border-radius: 10px; font-weight: 700; font-size: 13px;">Open Onboarding Vault</a></p>
            </div>
            ${renderDextaEmailFooter()}
          </div>
        `,
        includeBulkHeaders: false,
      }).catch(() => {});
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: `HR_DOCUMENT_${verificationStatus}`,
      entity: "EmployeeDocument",
      entityId: id,
      metadata: { scanNotes },
    }).catch(() => {});

    return NextResponse.json({ document: updated });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to verify document" },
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
    if (scope.isAuditor || (!scope.isHr && !scope.isManagement)) {
      return NextResponse.json(
        { error: "Forbidden: Only HR or Management may delete vault documents." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Document ID is required" }, { status: 400 });
    }

    const existing = await db.employeeDocument.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    await db.employeeDocument.delete({ where: { id } });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_DOCUMENT_DELETED",
      entity: "EmployeeDocument",
      entityId: id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { employeeId: existing.employeeId, title: existing.title },
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete document" },
      { status: 500 }
    );
  }
}

