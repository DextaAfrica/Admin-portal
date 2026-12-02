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

    const where =
      scope.isHr || scope.isManagement
        ? {}
        : myProfile
        ? { employeeId: myProfile.id }
        : { employeeId: "none" };

    const cases = await prisma.disciplinaryCase.findMany({
      where,
      include: { employee: { select: { fullName: true, employeeNumber: true, department: true } } },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ cases });
  } catch (err: unknown) {
    console.error("Relations GET error:", err);
    return NextResponse.json({ error: "Failed to load disciplinary cases" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor || (!scope.isHr && !scope.isManagement && !scope.isManager)) {
      return NextResponse.json({ error: "Only HR or Managers can log incidents." }, { status: 403 });
    }

    await ensureHrSchema();
    const body = await req.json();
    if (!body.employeeId || !body.incidentTitle || !body.description) {
      return NextResponse.json({ error: "Employee, title, and description are required." }, { status: 400 });
    }

    const reference = `DSC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const created = await prisma.disciplinaryCase.create({
      data: {
        reference,
        employeeId: body.employeeId,
        incidentTitle: String(body.incidentTitle).trim(),
        description: String(body.description).trim(),
        queryDetails: body.issueQuery ? String(body.queryDetails || body.description).trim() : null,
        queryIssuedAt: body.issueQuery ? new Date() : null,
        status: body.issueQuery ? "QUERY_ISSUED" : "REPORTED",
      },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_DISCIPLINARY_CASE_CREATED",
      entity: "DisciplinaryCase",
      entityId: created.id,
      metadata: { reference },
    });

    return NextResponse.json({ disciplinaryCase: created }, { status: 201 });
  } catch (err: unknown) {
    console.error("Relations POST error:", err);
    return NextResponse.json({ error: "Failed to log incident" }, { status: 500 });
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
    const { id, action } = body;
    if (!id || !action) return NextResponse.json({ error: "Case id and action required." }, { status: 400 });

    let data: any = {};
    if (action === "issue_query") {
      if (!scope.isHr) return NextResponse.json({ error: "Only HR can issue queries." }, { status: 403 });
      data = {
        queryDetails: String(body.queryDetails || "").trim(),
        queryIssuedAt: new Date(),
        status: "QUERY_ISSUED",
      };
    } else if (action === "employee_respond") {
      data = {
        employeeResponse: String(body.employeeResponse || "").trim(),
        respondedAt: new Date(),
        status: "RESPONSE_SUBMITTED",
      };
    } else if (action === "hr_recommend") {
      if (!scope.isHr) return NextResponse.json({ error: "Only HR can submit recommendations." }, { status: 403 });
      data = {
        hrRecommendation: String(body.hrRecommendation || "").trim(),
        status: "PENDING_MGMT_DECISION",
      };
    } else if (action === "mgmt_decide") {
      if (!scope.isManagement) return NextResponse.json({ error: "Only Management can approve final decision." }, { status: 403 });
      data = {
        mgmtDecision: String(body.mgmtDecision || "").trim(),
        approvedBy: user.email,
        status: "CLOSED",
      };
    } else {
      return NextResponse.json({ error: "Invalid action." }, { status: 400 });
    }

    const updated = await prisma.disciplinaryCase.update({
      where: { id },
      data,
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: `HR_DISCIPLINARY_${action.toUpperCase()}`,
      entity: "DisciplinaryCase",
      entityId: id,
    });

    return NextResponse.json({ disciplinaryCase: updated });
  } catch (err: unknown) {
    console.error("Relations PATCH error:", err);
    return NextResponse.json({ error: "Failed to update disciplinary case" }, { status: 500 });
  }
}
