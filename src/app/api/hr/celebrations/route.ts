import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";
import {
  processDailyHrCelebrations,
  sendHrCelebrationEmail,
} from "@/lib/hr/celebrations-engine";

export const dynamic = "force-dynamic";

function daysUntilNextOccurrence(dateVal: Date, now: Date): number {
  const month = dateVal.getUTCMonth();
  const day = dateVal.getUTCDate();
  let next = new Date(Date.UTC(now.getUTCFullYear(), month, day));
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (next < todayUtc) {
    next = new Date(Date.UTC(now.getUTCFullYear() + 1, month, day));
  }
  return Math.round((next.getTime() - todayUtc.getTime()) / (1000 * 60 * 60 * 24));
}

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isManagement && !scope.isSuperAdmin && !scope.isAuditor) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await ensureHrSchema();
    const now = new Date();
    const employees = await prisma.employeeProfile.findMany({
      where: { status: { in: ["ACTIVE", "PROBATION", "ON_LEAVE"] } },
      orderBy: { fullName: "asc" },
    });

    const upcoming: Array<{
      employeeId: string;
      fullName: string;
      department: string;
      jobTitle: string;
      workEmail: string;
      type: "BIRTHDAY" | "WORK_ANNIVERSARY" | "WEDDING_ANNIVERSARY";
      daysAway: number;
      yearsCount: number;
      date: string;
    }> = [];

    for (const emp of employees) {
      if (emp.dateOfBirth) {
        const dob = new Date(emp.dateOfBirth);
        const daysAway = daysUntilNextOccurrence(dob, now);
        if (daysAway <= 45) {
          upcoming.push({
            employeeId: emp.id,
            fullName: emp.fullName,
            department: emp.department,
            jobTitle: emp.jobTitle,
            workEmail: emp.workEmail,
            type: "BIRTHDAY",
            daysAway,
            yearsCount: 0,
            date: dob.toISOString(),
          });
        }
      }
      if (emp.startDate) {
        const sd = new Date(emp.startDate);
        const daysAway = daysUntilNextOccurrence(sd, now);
        const yearsCount = now.getUTCFullYear() - sd.getUTCFullYear() + (daysAway > 0 && new Date(Date.UTC(now.getUTCFullYear(), sd.getUTCMonth(), sd.getUTCDate())) < new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) ? 1 : 0);
        if (daysAway <= 45 && yearsCount >= 1) {
          upcoming.push({
            employeeId: emp.id,
            fullName: emp.fullName,
            department: emp.department,
            jobTitle: emp.jobTitle,
            workEmail: emp.workEmail,
            type: "WORK_ANNIVERSARY",
            daysAway,
            yearsCount,
            date: sd.toISOString(),
          });
        }
      }
      if (emp.weddingAnniversary) {
        const wa = new Date(emp.weddingAnniversary);
        const daysAway = daysUntilNextOccurrence(wa, now);
        const yearsCount = now.getUTCFullYear() - wa.getUTCFullYear() + (daysAway > 0 && new Date(Date.UTC(now.getUTCFullYear(), wa.getUTCMonth(), wa.getUTCDate())) < new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) ? 1 : 0);
        if (daysAway <= 45 && yearsCount >= 1) {
          upcoming.push({
            employeeId: emp.id,
            fullName: emp.fullName,
            department: emp.department,
            jobTitle: emp.jobTitle,
            workEmail: emp.workEmail,
            type: "WEDDING_ANNIVERSARY",
            daysAway,
            yearsCount,
            date: wa.toISOString(),
          });
        }
      }
    }

    upcoming.sort((a, b) => a.daysAway - b.daysAway);

    const logs = await prisma.hrCelebrationLog.findMany({
      orderBy: { sentAt: "desc" },
      take: 30,
    });

    return NextResponse.json({ upcoming, logs });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load HR celebrations" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isManagement && !scope.isSuperAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    if (body.action === "run_daily") {
      const summary = await processDailyHrCelebrations();
      return NextResponse.json({ success: true, ...summary });
    }

    const { employeeId, type, customTitle, customMessage } = body;
    if (
      !employeeId ||
      !["BIRTHDAY", "WORK_ANNIVERSARY", "WEDDING_ANNIVERSARY", "APPRECIATION"].includes(type)
    ) {
      return NextResponse.json({ error: "employeeId and valid type required" }, { status: 400 });
    }

    const emp = await prisma.employeeProfile.findUnique({ where: { id: employeeId } });
    if (!emp) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

    const baseDate =
      type === "WEDDING_ANNIVERSARY" && emp.weddingAnniversary
        ? new Date(emp.weddingAnniversary)
        : new Date(emp.startDate);
    const yearsCount = Math.max(1, new Date().getUTCFullYear() - baseDate.getUTCFullYear());
    const result = await sendHrCelebrationEmail({
      employee: emp,
      type,
      yearsCount,
      customTitle,
      customMessage,
      force: true,
    });

    return NextResponse.json(result);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send celebration email" },
      { status: 500 }
    );
  }
}
