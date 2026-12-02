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

    const myProfile = await prisma.employeeProfile.findFirst({
      where: { OR: [{ userId: user.id }, { workEmail: user.email.toLowerCase() }] },
    });

    const whereEmp =
      scope.isHr || scope.isManagement || scope.isManager
        ? {}
        : myProfile
        ? { employeeId: myProfile.id }
        : { employeeId: "none" };

    const [kpis, appraisals] = await Promise.all([
      prisma.performanceKPI.findMany({
        where: whereEmp,
        include: { employee: { select: { fullName: true, department: true, jobTitle: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.performanceAppraisal.findMany({
        where: whereEmp,
        include: { employee: { select: { fullName: true, department: true, jobTitle: true } } },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({ kpis, appraisals });
  } catch (err: unknown) {
    console.error("Performance GET error:", err);
    return NextResponse.json({ error: "Failed to load performance records" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor || (!scope.isHr && !scope.isManagement && !scope.isManager)) {
      return NextResponse.json({ error: "Only Managers or HR can create KPIs and appraisals." }, { status: 403 });
    }

    await ensureHrSchema();
    const body = await req.json();
    const kind = String(body.kind || "kpi");

    if (kind === "kpi") {
      if (!body.employeeId || !body.title || !body.target) {
        return NextResponse.json({ error: "Employee, KPI title, and target are required." }, { status: 400 });
      }
      const kpi = await prisma.performanceKPI.create({
        data: {
          employeeId: body.employeeId,
          title: String(body.title).trim(),
          target: String(body.target).trim(),
          weight: Number(body.weight) || 25,
          cycle: String(body.cycle || "2026-Q4").trim(),
        },
      });
      return NextResponse.json({ kpi }, { status: 201 });
    }

    if (kind === "appraisal") {
      if (!body.employeeId || !body.cycle) {
        return NextResponse.json({ error: "Employee and review cycle are required." }, { status: 400 });
      }
      const appraisal = await prisma.performanceAppraisal.create({
        data: {
          employeeId: body.employeeId,
          cycle: String(body.cycle).trim(),
          managerRating: body.managerRating ? Number(body.managerRating) : null,
          managerFeedback: body.managerFeedback || "",
          pipRequired: Boolean(body.pipRequired),
          pipPlan: body.pipPlan || "",
          status: body.managerRating ? "MANAGER_SUBMITTED" : "DRAFT",
        },
      });
      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "HR_APPRAISAL_CREATED",
        entity: "PerformanceAppraisal",
        entityId: appraisal.id,
      });
      return NextResponse.json({ appraisal }, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported performance kind." }, { status: 400 });
  } catch (err: unknown) {
    console.error("Performance POST error:", err);
    return NextResponse.json({ error: "Failed to save performance record" }, { status: 500 });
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

    if (body.kind === "kpi") {
      const kpi = await prisma.performanceKPI.update({
        where: { id: body.id },
        data: {
          progress: body.progress !== undefined ? Number(body.progress) : undefined,
          status: body.status || undefined,
        },
      });
      return NextResponse.json({ kpi });
    }

    if (body.kind === "appraisal") {
      const appraisal = await prisma.performanceAppraisal.update({
        where: { id: body.id },
        data: {
          hrNotes: body.hrNotes !== undefined ? body.hrNotes : undefined,
          pipRequired: body.pipRequired !== undefined ? Boolean(body.pipRequired) : undefined,
          pipPlan: body.pipPlan !== undefined ? body.pipPlan : undefined,
          mgmtDecision: body.mgmtDecision !== undefined ? body.mgmtDecision : undefined,
          status: body.status || undefined,
        },
      });
      return NextResponse.json({ appraisal });
    }

    return NextResponse.json({ error: "Unsupported kind." }, { status: 400 });
  } catch (err: unknown) {
    console.error("Performance PATCH error:", err);
    return NextResponse.json({ error: "Failed to update performance record" }, { status: 500 });
  }
}
