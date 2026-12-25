import { NextRequest, NextResponse } from "next/server";
import { parseBirthdayMonthDay } from "@/lib/hr/birthday";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/auth/audit";
import { CreateHrEmployeeSchema, formatZodError } from "@/lib/validation/schemas";
import { backendApi } from "@/lib/backend-api";
import { dispatchHrDepartmentNotifications } from "@/lib/hr/notifications";
import { resolveHrScope } from "@/lib/hr/access";
import { syncUsersAndEmployeeProfiles } from "@/lib/hr/profile-sync";

export const dynamic = "force-dynamic";

const db = prisma as any;

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const dept = (user.department || "").toUpperCase();
    const role = (user.role || "").toUpperCase();
    if (role !== "SUPER_ADMIN" && dept !== "HR") {
      return NextResponse.json(
        { error: "Forbidden: Access restricted to People & HR Directorate" },
        { status: 403 }
      );
    }

    await syncUsersAndEmployeeProfiles();

    const { searchParams } = new URL(req.url);
    const department = searchParams.get("department");
    const status = searchParams.get("status");
    const search = searchParams.get("search")?.toLowerCase().trim();

    const where: any = {};
    if (department && department !== "ALL") {
      where.department = department;
    }
    if (status && status !== "ALL") {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { fullName: { contains: search } },
        { workEmail: { contains: search } },
        { jobTitle: { contains: search } },
        { employeeNumber: { contains: search } },
      ];
    }

    const [employees, totalCount, activeCount, onLeaveCount, onboardingCount] =
      await Promise.all([
        db.employeeProfile.findMany({
          where,
          include: {
            documents: true,
            user: {
              select: {
                id: true,
                role: true,
                status: true,
                twoFactorEnabled: true,
                lastLoginAt: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        db.employeeProfile.count(),
        db.employeeProfile.count({ where: { status: "ACTIVE" } }),
        db.employeeProfile.count({ where: { status: "ON_LEAVE" } }),
        db.employeeProfile.count({ where: { status: "ONBOARDING" } }),
      ]);

    return NextResponse.json({
      employees,
      stats: {
        totalCount,
        activeCount,
        onLeaveCount,
        onboardingCount,
      },
    });
  } catch (err: unknown) {
    console.error("HR Employees API error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const dept = (user.department || "").toUpperCase();
    const role = (user.role || "").toUpperCase();
    if (role !== "SUPER_ADMIN" && dept !== "HR") {
      return NextResponse.json(
        { error: "Forbidden: Access restricted to People & HR Directorate" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = CreateHrEmployeeSchema.safeParse(body);
    if (!parsed.success) {
      const err = formatZodError(parsed.error);
      return NextResponse.json(err, { status: 400 });
    }

    const {
      fullName,
      workEmail,
      phone,
      department,
      jobTitle,
      employmentType,
      status,
      startDate,
      location,
      emergencyContact,
      notes,
    } = parsed.data;

    const existing = await db.employeeProfile.findFirst({
      where: { workEmail },
    });

    if (existing) {
      return NextResponse.json(
        {
          error: "An employee with this work email already exists",
          fieldErrors: { workEmail: ["An employee record with this corporate email already exists"] },
        },
        { status: 409 }
      );
    }

    const empCount = await db.employeeProfile.count();
    const empNumber = `DXT-${department.slice(0, 3).toUpperCase()}-${String(empCount + 101).padStart(3, "0")}`;

    const employeeData = {
      employeeNumber: empNumber,
      fullName,
      workEmail,
      phone: phone || "+234 800 000 0000",
      department,
      jobTitle,
      employmentType,
      status,
      startDate: new Date(startDate),
      ...(parseBirthdayMonthDay(body.dateOfBirth)
        ? { dateOfBirth: parseBirthdayMonthDay(body.dateOfBirth)! }
        : {}),
      ...(body.maritalStatus ? { maritalStatus: String(body.maritalStatus).trim() } : {}),
      ...(body.weddingAnniversary ? { weddingAnniversary: new Date(body.weddingAnniversary) } : {}),
      ...(body.personalEmail ? { personalEmail: String(body.personalEmail).trim() } : {}),
      location,
      emergencyContact,
      notes,
    };

    const scope = resolveHrScope(user);
    if (scope.isHrAssistant) {
      const approvalRequest = await db.hrApprovalRequest.create({
        data: {
          requestType: "EMPLOYEE_ONBOARD",
          entityTable: "EmployeeProfile",
          title: `Onboard Staff: ${fullName}`,
          summary: `${user.fullName} (HR Assistant) submitted onboarding for ${fullName} (${jobTitle}, ${department}).`,
          payloadJson: JSON.stringify({ employeeData }),
          requestedById: user.id,
          requestedByName: user.fullName,
          requestedByEmail: user.email,
        },
      });
      await dispatchHrDepartmentNotifications(["HR"], {
        title: `HR Manager Approval Needed: Onboard ${fullName}`,
        message: `${user.fullName} submitted ${fullName} (${jobTitle}) for HR Manager onboarding approval.`,
        type: "APPROVAL_REQUEST",
        link: "/hr?tab=approvals",
      });
      return NextResponse.json({ queuedForHrApproval: true, approvalRequest }, { status: 202 });
    }

    const employee = await db.employeeProfile.create({
      data: employeeData,
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_EMPLOYEE_ONBOARDED",
      entity: "EmployeeProfile",
      entityId: employee.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { fullName, workEmail, department, jobTitle },
    });

    // Workflow Step 19: Notify IT & Admin/Operations for work tools, system access, and workspace setup
    await dispatchHrDepartmentNotifications(["IT", "OPERATIONS"], {
      title: `New Staff Onboarding: ${fullName}`,
      message: `${fullName} (${jobTitle}, ${department}) starts ${new Date(startDate).toLocaleDateString()}. Please prepare work tools, system access, and workspace.`,
      type: "APPROVAL_REQUEST",
      link: "/it",
      metadata: { employeeId: employee.id, employeeNumber: empNumber, workEmail },
    });

    // Non-blocking sync to Go Core Backend
    backendApi.hr
      .syncEmployee(
        {
          employeeNumber: employee.employeeNumber,
          fullName: employee.fullName,
          workEmail: employee.workEmail,
          phone: employee.phone,
          department: employee.department,
          jobTitle: employee.jobTitle,
          employmentType: employee.employmentType,
          status: employee.status,
          startDate: employee.startDate instanceof Date ? employee.startDate.toISOString() : String(employee.startDate),
        },
        user.email
      )
      .catch((err) => console.warn("HR Go backend sync skipped:", err?.message || err));

    return NextResponse.json({ employee }, { status: 201 });
  } catch (err: unknown) {
    console.error("Create Employee API error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal error" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const {
      id,
      fullName,
      personalEmail,
      dateOfBirth,
      maritalStatus,
      weddingAnniversary,
      startDate,
      status,
      department,
      jobTitle,
      phone,
      location,
      notes,
      monthlyGross,
      employmentCategory,
      bankName,
      bankAccountNumber,
      pfaName,
      pensionPin,
      taxId,
      annualRentPaid,
      nhfEnabled,
      whtEnabled,
      pensionExempt,
      guarantorName,
      guarantorPhone,
      annualLeaveBalance,
    } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "Employee ID is required" }, { status: 400 });
    }

    const grossNum = monthlyGross !== undefined ? Math.max(0, Number(monthlyGross) || 0) : undefined;

    const updateData = {
      ...(fullName && { fullName }),
      ...(personalEmail !== undefined && { personalEmail: personalEmail || null }),
      ...(dateOfBirth !== undefined && {
        dateOfBirth: parseBirthdayMonthDay(dateOfBirth),
      }),
      ...(maritalStatus !== undefined && { maritalStatus: maritalStatus || null }),
      ...(weddingAnniversary !== undefined && {
        weddingAnniversary: weddingAnniversary ? new Date(weddingAnniversary) : null,
      }),
      ...(startDate && { startDate: new Date(startDate) }),
      ...(status && { status }),
      ...(department && { department }),
      ...(jobTitle && { jobTitle }),
      ...(phone && { phone }),
      ...(location && { location }),
      ...(notes !== undefined && { notes }),
      ...(grossNum !== undefined && {
        monthlyGross: grossNum,
        baseSalary: Math.round(grossNum * 0.4 * 100) / 100,
        allowances: Math.round(grossNum * 0.6 * 100) / 100,
      }),
      ...(employmentCategory && { employmentCategory }),
      ...(bankName !== undefined && { bankName: bankName || null }),
      ...(bankAccountNumber !== undefined && { bankAccountNumber: bankAccountNumber || null }),
      ...(pfaName !== undefined && { pfaName: pfaName || null }),
      ...(pensionPin !== undefined && { pensionPin: pensionPin || null }),
      ...(taxId !== undefined && { taxId: taxId || null }),
      ...(annualRentPaid !== undefined && { annualRentPaid: Math.max(0, Number(annualRentPaid) || 0) }),
      ...(nhfEnabled !== undefined && { nhfEnabled: Boolean(nhfEnabled) }),
      ...(whtEnabled !== undefined && { whtEnabled: Boolean(whtEnabled) }),
      ...(pensionExempt !== undefined && { pensionExempt: Boolean(pensionExempt) }),
      ...(guarantorName !== undefined && { guarantorName: guarantorName || null }),
      ...(guarantorPhone !== undefined && { guarantorPhone: guarantorPhone || null }),
      ...(annualLeaveBalance !== undefined && { annualLeaveBalance: Math.max(0, Math.round(Number(annualLeaveBalance) || 0)) }),
    };

    const scope = resolveHrScope(user);
    if (scope.isHrAssistant) {
      const targetEmp = await db.employeeProfile.findUnique({ where: { id }, select: { fullName: true } });
      const approvalRequest = await db.hrApprovalRequest.create({
        data: {
          requestType: "EMPLOYEE_UPDATE",
          entityId: id,
          entityTable: "EmployeeProfile",
          title: `Update Staff Profile: ${targetEmp?.fullName || id}`,
          summary: `${user.fullName} (HR Assistant) requested profile/compensation updates for ${targetEmp?.fullName || id}.`,
          payloadJson: JSON.stringify({ updateData }),
          requestedById: user.id,
          requestedByName: user.fullName,
          requestedByEmail: user.email,
        },
      });
      return NextResponse.json({ queuedForHrApproval: true, approvalRequest }, { status: 202 });
    }

    const updated = await db.employeeProfile.update({
      where: { id },
      data: updateData,
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_EMPLOYEE_UPDATED",
      entity: "EmployeeProfile",
      entityId: id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { status, department, jobTitle },
    });

    // Non-blocking sync to Go Core Backend
    backendApi.hr
      .syncEmployee(
        {
          employeeNumber: updated.employeeNumber,
          fullName: updated.fullName,
          workEmail: updated.workEmail,
          phone: updated.phone,
          department: updated.department,
          jobTitle: updated.jobTitle,
          employmentType: updated.employmentType,
          status: updated.status,
          startDate: updated.startDate instanceof Date ? updated.startDate.toISOString() : String(updated.startDate),
        },
        user.email
      )
      .catch((err) => console.warn("HR Go backend sync skipped:", err?.message || err));

    return NextResponse.json({ employee: updated });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update employee" },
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

    const dept = (user.department || "").toUpperCase();
    const role = (user.role || "").toUpperCase();
    if (role !== "SUPER_ADMIN" && dept !== "HR" && dept !== "EXECUTIVE") {
      return NextResponse.json(
        { error: "Forbidden: Only HR or Executive may delete employee records" },
        { status: 403 }
      );
    }

    await syncUsersAndEmployeeProfiles();

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Employee ID is required" }, { status: 400 });
    }

    const existing = await db.employeeProfile.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Employee record not found" }, { status: 404 });
    }

    await db.employeeProfile.delete({ where: { id } });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_EMPLOYEE_DELETED",
      entity: "EmployeeProfile",
      entityId: id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { fullName: existing.fullName, employeeNumber: existing.employeeNumber },
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete employee" },
      { status: 500 }
    );
  }
}

