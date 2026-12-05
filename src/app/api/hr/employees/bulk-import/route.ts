import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/auth/audit";
import { resolveHrScope } from "@/lib/hr/access";
import { dispatchHrDepartmentNotifications } from "@/lib/hr/notifications";

export const dynamic = "force-dynamic";

const db = prisma as any;

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor || (!scope.isHr && !scope.isManagement)) {
      return NextResponse.json(
        { error: "Only HR or Management can bulk onboard employees." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const items: any[] = Array.isArray(body.employees) ? body.employees : [];
    const sourceFileName = String(body.sourceFileName || "Uploaded Document");

    if (items.length === 0) {
      return NextResponse.json({ error: "No employee records provided to import." }, { status: 400 });
    }

    let empCount = await db.employeeProfile.count();
    const created: any[] = [];
    const skipped: string[] = [];

    for (const item of items) {
      const fullName = String(item.fullName || "").trim();
      const workEmail = String(item.workEmail || "").trim().toLowerCase();
      if (!fullName || !workEmail) continue;

      const existing = await db.employeeProfile.findFirst({
        where: { workEmail },
        select: { id: true },
      });

      if (existing) {
        skipped.push(workEmail);
        continue;
      }

      empCount += 1;
      const department = String(item.department || "Operations").trim();
      const empNumber = `DXT-${department.slice(0, 3).toUpperCase()}-${String(empCount + 100).padStart(3, "0")}`;

      const emp = await db.employeeProfile.create({
        data: {
          employeeNumber: empNumber,
          fullName,
          workEmail,
          phone: String(item.phone || "+234 800 000 0000").trim(),
          department,
          jobTitle: String(item.jobTitle || "Staff Member").trim(),
          employmentType: String(item.employmentType || "FULL_TIME"),
          status: "ACTIVE",
          startDate: item.startDate ? new Date(item.startDate) : new Date(),
          baseSalary: Number(item.baseSalary) || 0,
          notes: `Imported automatically from ${sourceFileName}`,
        },
      });

      await db.employmentHistory.create({
        data: {
          employeeId: emp.id,
          changeType: "HIRED",
          newValue: `${emp.jobTitle} (${emp.department})`,
          approvedBy: user.email,
          notes: `Automated onboarding import from ${sourceFileName}`,
        },
      });

      created.push(emp);
    }

    if (created.length > 0) {
      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "HR_BULK_ONBOARDED",
        entity: "EmployeeProfile",
        entityId: created[0].id,
        metadata: { createdCount: created.length, skippedCount: skipped.length, sourceFileName },
      });

      await dispatchHrDepartmentNotifications(["IT", "OPERATIONS"], {
        title: `Bulk Staff Onboarding (${created.length} New Colleagues)`,
        message: `${created.length} staff record(s) imported from ${sourceFileName}. Please prepare work tools, system access, and workspace.`,
        type: "APPROVAL_REQUEST",
        link: "/it",
      });
    }

    return NextResponse.json({
      createdCount: created.length,
      skippedCount: skipped.length,
      skippedEmails: skipped,
      employees: created,
    });
  } catch (err: unknown) {
    console.error("Bulk import employees error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import employees" },
      { status: 500 }
    );
  }
}
