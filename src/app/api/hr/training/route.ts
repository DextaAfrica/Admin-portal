import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureHrSchema();
    const scope = resolveHrScope(user);
    const canSeeAllRoster = scope.isHr || scope.isManagement;

    const programs = await prisma.trainingProgram.findMany({
      include: canSeeAllRoster
        ? {
            enrollments: {
              include: { employee: { select: { fullName: true, department: true } } },
            },
          }
        : undefined,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ programs });
  } catch (err: unknown) {
    console.error("Training GET error:", err);
    return NextResponse.json({ error: "Failed to load training programs" }, { status: 500 });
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

    if (body.kind === "enroll") {
      if (!body.programId || !body.employeeId) {
        return NextResponse.json({ error: "Program and employee required." }, { status: 400 });
      }
      const enrollment = await prisma.trainingEnrollment.upsert({
        where: { programId_employeeId: { programId: body.programId, employeeId: body.employeeId } },
        create: {
          programId: body.programId,
          employeeId: body.employeeId,
          attended: Boolean(body.attended),
        },
        update: { attended: Boolean(body.attended) },
      });
      return NextResponse.json({ enrollment }, { status: 201 });
    }

    if (!body.title) return NextResponse.json({ error: "Training title is required." }, { status: 400 });
    const program = await prisma.trainingProgram.create({
      data: {
        title: String(body.title).trim(),
        department: String(body.department || "ALL").trim(),
        facilitator: String(body.facilitator || "").trim(),
        venue: String(body.venue || "").trim(),
        scheduledDate: body.scheduledDate ? new Date(body.scheduledDate) : null,
        budget: Number(body.budget) || 0,
        status: scope.isManagement ? "APPROVED" : "PROPOSED",
        approvedBy: scope.isManagement ? user.email : null,
      },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_TRAINING_CREATED",
      entity: "TrainingProgram",
      entityId: program.id,
    });

    return NextResponse.json({ program }, { status: 201 });
  } catch (err: unknown) {
    console.error("Training POST error:", err);
    return NextResponse.json({ error: "Failed to create training program" }, { status: 500 });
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

    if (body.kind === "evaluate") {
      const enrollment = await prisma.trainingEnrollment.update({
        where: { id: body.id },
        data: {
          attended: body.attended !== undefined ? Boolean(body.attended) : undefined,
          rating: body.rating !== undefined ? Number(body.rating) : undefined,
          evaluation: body.evaluation !== undefined ? String(body.evaluation) : undefined,
        },
      });
      return NextResponse.json({ enrollment });
    }

    if (!scope.isHr && !scope.isManagement) {
      return NextResponse.json({ error: "Only HR or Management can update training status." }, { status: 403 });
    }

    const program = await prisma.trainingProgram.update({
      where: { id: body.id },
      data: {
        status: body.status,
        approvedBy: body.status === "APPROVED" ? user.email : undefined,
      },
    });
    return NextResponse.json({ program });
  } catch (err: unknown) {
    console.error("Training PATCH error:", err);
    return NextResponse.json({ error: "Failed to update training" }, { status: 500 });
  }
}
