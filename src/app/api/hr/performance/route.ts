import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";
import {
  ROLE_KPI_TEMPLATES,
  computePerformanceMonitor,
  resolveTemplateKeyForDepartment,
} from "@/lib/hr/performance-engine";
import { dispatchHrDepartmentNotifications } from "@/lib/hr/notifications";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureHrSchema();
    const scope = resolveHrScope(user);
    const cycle = req.nextUrl.searchParams.get("cycle") || "2026-Q4";

    const myProfile = await prisma.employeeProfile.findFirst({
      where: { OR: [{ userId: user.id }, { workEmail: user.email.toLowerCase() }] },
    });

    const canViewAll = scope.isHr || scope.isManagement || scope.isManager || scope.isAuditor;
    const whereEmp = canViewAll
      ? { cycle }
      : myProfile
        ? { employeeId: myProfile.id, cycle }
        : { employeeId: "none", cycle };

    const [kpis, appraisals, monitor] = await Promise.all([
      prisma.performanceKPI.findMany({
        where: whereEmp,
        include: {
          employee: { select: { fullName: true, department: true, jobTitle: true, employeeNumber: true } },
        },
        orderBy: [{ employeeId: "asc" }, { createdAt: "desc" }],
      }),
      prisma.performanceAppraisal.findMany({
        where: whereEmp,
        include: {
          employee: { select: { fullName: true, department: true, jobTitle: true, employeeNumber: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      computePerformanceMonitor({
        cycle,
        onlyEmployeeId: canViewAll ? undefined : myProfile?.id || "none",
      }),
    ]);

    return NextResponse.json({
      cycle,
      kpis,
      appraisals,
      scorecards: monitor.scorecards,
      departmentSummary: monitor.departmentSummary,
      hrOpsTelemetry: monitor.hrOpsTelemetry,
      templateKeys: Object.keys(ROLE_KPI_TEMPLATES),
    });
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
      return NextResponse.json(
        { error: "Only Managers, HR, or Management can create KPIs and appraisals." },
        { status: 403 }
      );
    }

    await ensureHrSchema();
    const body = await req.json();
    const kind = String(body.kind || "kpi");
    const cycle = String(body.cycle || "2026-Q4").trim();

    if (kind === "kpi") {
      if (!body.employeeId || !body.title || !body.target) {
        return NextResponse.json(
          { error: "Employee, KPI title, and target are required." },
          { status: 400 }
        );
      }
      const kpi = await prisma.performanceKPI.create({
        data: {
          employeeId: body.employeeId,
          title: String(body.title).trim(),
          target: String(body.target).trim(),
          weight: Math.max(1, Math.min(100, Number(body.weight) || 25)),
          cycle,
        },
      });
      return NextResponse.json({ kpi }, { status: 201 });
    }

    if (kind === "assign_template") {
      const targetEmployeeIds: string[] = [];
      if (body.employeeId && body.employeeId !== "ALL") {
        targetEmployeeIds.push(String(body.employeeId));
      } else {
        const activeEmps = await prisma.employeeProfile.findMany({
          where: { status: { in: ["ACTIVE", "PROBATION", "ON_LEAVE", "ONBOARDING"] } },
          select: { id: true },
        });
        targetEmployeeIds.push(...activeEmps.map((e) => e.id));
      }

      if (targetEmployeeIds.length === 0) {
        return NextResponse.json({ error: "No active employees found." }, { status: 400 });
      }

      const employees = await prisma.employeeProfile.findMany({
        where: { id: { in: targetEmployeeIds } },
      });

      let createdCount = 0;
      for (const emp of employees) {
        const templateKey =
          body.templateKey && body.templateKey !== "AUTO"
            ? String(body.templateKey).toUpperCase()
            : resolveTemplateKeyForDepartment(emp.department);
        const items = ROLE_KPI_TEMPLATES[templateKey] || ROLE_KPI_TEMPLATES.GENERAL;

        const existing = await prisma.performanceKPI.findMany({
          where: { employeeId: emp.id, cycle },
          select: { title: true },
        });
        const existingTitles = new Set(existing.map((k) => k.title.toLowerCase()));

        for (const tpl of items) {
          if (existingTitles.has(tpl.title.toLowerCase())) continue;
          await prisma.performanceKPI.create({
            data: {
              employeeId: emp.id,
              title: tpl.title,
              target: tpl.target,
              weight: tpl.weight,
              cycle,
            },
          });
          createdCount += 1;
        }
      }

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "HR_KPI_TEMPLATE_ASSIGNED",
        entity: "PerformanceKPI",
        metadata: { cycle, employeeCount: employees.length, createdCount },
      }).catch(() => {});

      return NextResponse.json({ success: true, createdCount, employeeCount: employees.length }, { status: 201 });
    }

    if (kind === "appraisal") {
      if (!body.employeeId || !cycle) {
        return NextResponse.json(
          { error: "Employee and review cycle are required." },
          { status: 400 }
        );
      }
      const appraisal = await prisma.performanceAppraisal.create({
        data: {
          employeeId: body.employeeId,
          cycle,
          managerRating: body.managerRating ? Number(body.managerRating) : null,
          managerFeedback: body.managerFeedback || "",
          pipRequired: Boolean(body.pipRequired),
          pipPlan: body.pipPlan || "",
          status: body.managerRating ? "MANAGER_SUBMITTED" : "DRAFT",
        },
      });
      await Promise.all([
        dispatchHrDepartmentNotifications(["HR", "EXECUTIVE"], {
          title: `Performance Appraisal Submitted (${cycle})`,
          message: `${user.fullName} submitted an appraisal review for cycle ${cycle}.`,
          type: "APPROVAL_REQUEST",
          link: "/hr?tab=performance",
        }).catch(() => {}),
        logAuditEvent({
          actorId: user.id,
          actorEmail: user.email,
          action: "HR_APPRAISAL_CREATED",
          entity: "PerformanceAppraisal",
          entityId: appraisal.id,
        }).catch(() => {}),
      ]);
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
      const progress = body.progress !== undefined ? Math.max(0, Math.min(100, Number(body.progress))) : undefined;
      const autoStatus =
        body.status ||
        (progress !== undefined
          ? progress >= 100
            ? "ACHIEVED"
            : progress < 40
              ? "AT_RISK"
              : "ACTIVE"
          : undefined);
      const kpi = await prisma.performanceKPI.update({
        where: { id: body.id },
        data: {
          progress,
          status: autoStatus,
          ...(body.weight !== undefined ? { weight: Math.max(1, Math.min(100, Number(body.weight))) } : {}),
        },
      });
      return NextResponse.json({ kpi });
    }

    if (body.kind === "appraisal") {
      const appraisal = await prisma.performanceAppraisal.update({
        where: { id: body.id },
        data: {
          hrNotes: body.hrNotes !== undefined ? body.hrNotes : undefined,
          managerRating: body.managerRating !== undefined ? Number(body.managerRating) : undefined,
          managerFeedback: body.managerFeedback !== undefined ? body.managerFeedback : undefined,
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

export async function DELETE(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isManagement && !scope.isManager) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    await prisma.performanceKPI.delete({ where: { id } }).catch(() => {});
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete KPI" },
      { status: 500 }
    );
  }
}
