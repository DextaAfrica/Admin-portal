import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";

export const dynamic = "force-dynamic";

function localDateStr(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.APP_TIMEZONE || "Africa/Lagos",
  }).format(new Date());
}

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureHrSchema();
    const scope = resolveHrScope(user);
    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date") || "";

    const myProfile = await prisma.employeeProfile.findFirst({
      where: { OR: [{ userId: user.id }, { workEmail: user.email.toLowerCase() }] },
    });

    const whereClause: any = {};
    if (date) whereClause.date = date;
    if (!scope.isHr && !scope.isManagement && !scope.isManager) {
      if (!myProfile) return NextResponse.json({ records: [] });
      whereClause.employeeId = myProfile.id;
    }

    const records = await prisma.attendanceRecord.findMany({
      where: whereClause,
      include: {
        employee: { select: { fullName: true, employeeNumber: true, department: true, jobTitle: true } },
      },
      orderBy: [{ date: "desc" }, { clockInAt: "desc" }],
      take: 250,
    });

    return NextResponse.json({ records, today: localDateStr() });
  } catch (err: unknown) {
    console.error("Attendance GET error:", err);
    return NextResponse.json({ error: "Failed to load attendance" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor) {
      return NextResponse.json({ error: "Read-only role cannot log attendance." }, { status: 403 });
    }

    await ensureHrSchema();
    const body = await req.json();
    const action = String(body.action || "clock_in");
    const today = body.date || localDateStr();

    let targetEmployeeId = body.employeeId;
    if (!targetEmployeeId) {
      let profile = await prisma.employeeProfile.findFirst({
        where: { OR: [{ userId: user.id }, { workEmail: user.email.toLowerCase() }] },
      });
      if (!profile) {
        profile = await prisma.employeeProfile.create({
          data: {
            userId: user.id,
            employeeNumber: `DXT-${Math.floor(100 + Math.random() * 900)}`,
            fullName: user.fullName || user.email,
            workEmail: user.email.toLowerCase(),
            phone: "Pending",
            department: user.department || "Operations",
            jobTitle: user.jobTitle || "Staff",
            startDate: new Date(),
          },
        });
      }
      targetEmployeeId = profile.id;
    } else if (!scope.isHr && !scope.isManagement) {
      return NextResponse.json({ error: "Only HR/Admin can log attendance for others." }, { status: 403 });
    }

    const now = new Date();
    const existing = await prisma.attendanceRecord.findUnique({
      where: { employeeId_date: { employeeId: targetEmployeeId, date: today } },
    });

    if (action === "clock_in") {
      // Lateness threshold: after 09:15 WAT
      const lagosHour = Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: process.env.APP_TIMEZONE || "Africa/Lagos",
          hour: "2-digit",
          hour12: false,
        }).format(now)
      );
      const lagosMinute = Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: process.env.APP_TIMEZONE || "Africa/Lagos",
          minute: "2-digit",
        }).format(now)
      );
      const isLate = lagosHour > 9 || (lagosHour === 9 && lagosMinute > 15);

      const record = existing
        ? await prisma.attendanceRecord.update({
            where: { id: existing.id },
            data: { clockInAt: existing.clockInAt || now, status: body.status || existing.status },
          })
        : await prisma.attendanceRecord.create({
            data: {
              employeeId: targetEmployeeId,
              date: today,
              clockInAt: now,
              status: body.status || (isLate ? "LATE" : "PRESENT"),
              recordedBy: body.employeeId ? user.email : "SELF",
            },
          });

      return NextResponse.json({ record });
    }

    if (action === "clock_out") {
      if (!existing) {
        return NextResponse.json({ error: "No clock-in record found for today." }, { status: 404 });
      }
      const record = await prisma.attendanceRecord.update({
        where: { id: existing.id },
        data: { clockOutAt: now },
      });
      return NextResponse.json({ record });
    }

    if (action === "explain") {
      if (!existing) return NextResponse.json({ error: "Attendance record not found." }, { status: 404 });
      const record = await prisma.attendanceRecord.update({
        where: { id: existing.id },
        data: { explanation: String(body.explanation || "").trim() },
      });
      return NextResponse.json({ record });
    }

    if (action === "manager_confirm") {
      if (!scope.isManager && !scope.isHr) {
        return NextResponse.json({ error: "Only Line Managers or HR can confirm attendance." }, { status: 403 });
      }
      if (!existing) return NextResponse.json({ error: "Attendance record not found." }, { status: 404 });
      const record = await prisma.attendanceRecord.update({
        where: { id: existing.id },
        data: {
          managerConfirmed: true,
          confirmedBy: user.email,
          hrActionNotes: body.hrActionNotes || existing.hrActionNotes,
        },
      });
      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "HR_ATTENDANCE_CONFIRMED",
        entity: "AttendanceRecord",
        entityId: record.id,
      });
      return NextResponse.json({ record });
    }

    return NextResponse.json({ error: "Unsupported attendance action." }, { status: 400 });
  } catch (err: unknown) {
    console.error("Attendance POST error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Attendance update failed" },
      { status: 500 }
    );
  }
}
