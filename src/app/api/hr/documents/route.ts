import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/auth/audit";
import { resolveHrScope } from "@/lib/hr/access";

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

