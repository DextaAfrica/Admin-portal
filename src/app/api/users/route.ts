import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { logAuditEvent } from "@/lib/auth/audit";
import { validateCorporateEmail, validatePhoneNumber } from "@/lib/validation/contact";
import { ensureUserWorkspaceSchema } from "@/lib/auth/user-schema";
import { sendEmail } from "@/lib/email/dispatcher";
import { resolveDefaultWorkspaceAndModules } from "@/lib/auth/workspace-routing";

function isAdminPortalRequest(req: NextRequest) {
  const host = (req.headers.get("host") || "").toLowerCase();
  return process.env.PORTAL_MODE !== "ops" && !host.startsWith("ops.");
}

export async function GET(req: NextRequest) {
  try {
    if (!isAdminPortalRequest(req)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureUserWorkspaceSchema();

    const userRole = (user.role || "").toUpperCase();
    const userDept = (user.department || "").toUpperCase();
    const isIT = userDept === "IT";
    if (!isIT) {
      return NextResponse.json(
        { error: "Access Denied: Team Member Management is restricted to Systems IT Governance and Executive Directorate." },
        { status: 403 }
      );
    }

    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        department: true,
        jobTitle: true,
        status: true,
        primaryWorkspace: true,
        assignedModules: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        createdAt: true,
        sessions: {
          orderBy: { lastActiveAt: "desc" },
          take: 1,
          select: {
            lastActiveAt: true,
            createdAt: true,
          },
        },
        _count: {
          select: { sessions: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // Privacy: Executive / SUPER_ADMIN gets full unmasked directory; IT Officers get masked emails.
    // Operational sign-in telemetry (lastLoginAt / online status) is always visible to IT Governance.
    const isFullClearance = userRole === "SUPER_ADMIN";
    const nowMs = Date.now();
    const safeUsers = users.map((u: any) => {
      const latestSession = u.sessions?.[0] || null;
      const effectiveLastLogin =
        u.lastLoginAt || latestSession?.createdAt || latestSession?.lastActiveAt || null;
      const lastActiveAt = latestSession?.lastActiveAt || null;
      const isOnline = Boolean(
        lastActiveAt && nowMs - new Date(lastActiveAt).getTime() < 15 * 60 * 1000
      );

      return {
        id: u.id,
        fullName: u.fullName,
        role: u.role,
        department: u.department,
        jobTitle: u.jobTitle,
        status: u.status,
        primaryWorkspace: u.primaryWorkspace,
        assignedModules: u.assignedModules,
        twoFactorEnabled: u.twoFactorEnabled,
        seniorityLevel: u.seniorityLevel || "SENIOR",
        _count: u._count,
        email: isFullClearance
          ? u.email
          : u.email
            ? `${u.email.charAt(0)}***@${u.email.split("@")[1] || "dextaafrica.com"}`
            : null,
        lastLoginAt: effectiveLastLogin,
        lastActiveAt,
        isOnline,
        createdAt: isFullClearance ? u.createdAt : null,
      };
    });

    return NextResponse.json(
      { users: safeUsers },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
          Pragma: "no-cache",
        },
      }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load users" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isAdminPortalRequest(req)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const { user } = await getCurrentSession();
    if (!user || user.department?.toUpperCase() !== "IT" || !["SUPER_ADMIN", "ADMIN"].includes(user.role.toUpperCase())) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await ensureUserWorkspaceSchema();
    const {
      email,
      fullName,
      password,
      role,
      department,
      seniorityLevel,
      jobTitle,
      phone,
      primaryWorkspace,
      assignedModules,
      promptPasswordChoice,
      sendWelcomeEmail,
    } = await req.json();

    if (!email || !fullName || !password) {
      return NextResponse.json(
        { error: "Email, Full Name, and Password are required" },
        { status: 400 }
      );
    }

    const emailCheck = validateCorporateEmail(email);
    if (!emailCheck.isValid) {
      return NextResponse.json(
        { error: emailCheck.error },
        { status: 400 }
      );
    }

    let sanitizedPhone: string | null = null;
    if (phone && phone.trim()) {
      const phoneCheck = validatePhoneNumber(phone);
      if (!phoneCheck.isValid) {
        return NextResponse.json(
          { error: phoneCheck.error },
          { status: 400 }
        );
      }
      sanitizedPhone = phoneCheck.formatted;
    }

    const existing = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });

    if (existing) {
      return NextResponse.json(
        { error: "A user with this email already exists" },
        { status: 409 }
      );
    }

    const workspaceKey = String(primaryWorkspace || "systems").toLowerCase();
    const resolvedDepartment = String(department || "IT").toUpperCase();
    if (resolvedDepartment !== "IT" || workspaceKey !== "systems") {
      return NextResponse.json(
        { error: "The Systems IT directory can only provision IT accounts in the Systems workspace." },
        { status: 403 }
      );
    }

    const normalizedRole = String(role || "STAFF").toUpperCase();
    if (!["STAFF", "ADMIN", "AUDITOR"].includes(normalizedRole)) {
      return NextResponse.json(
        { error: "This account flow cannot grant executive or super-administrator roles." },
        { status: 403 }
      );
    }
    const allowedModules = new Set(["systems", "users", "forms", "storage", "personal", "security", "endpoints"]);
    const requestedModules = Array.isArray(assignedModules)
      ? assignedModules.map((module) => String(module).toLowerCase())
      : typeof assignedModules === "string"
      ? assignedModules.split(",").map((module) => module.trim().toLowerCase())
      : ["systems", "storage", "personal"];
    if (requestedModules.some((module) => !allowedModules.has(module))) {
      return NextResponse.json(
        { error: "Systems IT accounts can only receive Systems IT modules." },
        { status: 400 }
      );
    }
    const resolvedWorkspace = resolveDefaultWorkspaceAndModules({
      department: "IT", jobTitle, role: normalizedRole, seniorityLevel,
      primaryWorkspace: "systems", assignedModules: requestedModules,
    });

    const passwordHash = await bcrypt.hash(password, 10);
    const newUser = await prisma.user.create({
      data: {
        email: email.toLowerCase().trim(),
        fullName,
        passwordHash,
        phone: sanitizedPhone,
        role: normalizedRole,
        department: resolvedDepartment,
        seniorityLevel: (seniorityLevel || "SENIOR").toUpperCase(),
        jobTitle: jobTitle || null,
        primaryWorkspace: "systems",
        roleBlueprint: resolvedWorkspace.roleBlueprint,
        permissionsJSON: resolvedWorkspace.permissionsJSON,
        assignedModules: resolvedWorkspace.assignedModules,
        status: "ACTIVE",
        twoFactorEnabled: false,
        mustChangePassword: promptPasswordChoice !== false,
      },
    });

    const createdUser = newUser as any;

    if (sendWelcomeEmail) {
      const portalUrl = `${(process.env.NEXT_PUBLIC_APP_URL || "https://admin.dextaafrica.com").replace(/\/$/, "")}/login`;
      try {
        await sendEmail({
          to: createdUser.email,
          subject: "Your Dexta Africa Workspace Account is Ready",
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; padding: 28px; border: 1px solid #e4e4e7; border-radius: 12px; background: #ffffff; color: #09090b;">
              <h2 style="margin: 0 0 10px 0;">Welcome to Dexta Africa, ${fullName}</h2>
              <p style="font-size: 14px; color: #52525b; line-height: 1.5;">
                Your corporate profile has been provisioned by Systems Administration.
              </p>
              <div style="background: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; padding: 14px; font-size: 13px; margin: 16px 0;">
                <div><strong>Portal:</strong> <a href="${portalUrl}">${portalUrl}</a></div>
                <div><strong>Email:</strong> ${createdUser.email}</div>
                <div><strong>Department:</strong> ${resolvedDepartment} (${workspaceKey.toUpperCase()})</div>
                <div><strong>Assigned Password:</strong> ${password}</div>
              </div>
              <p style="font-size: 12px; color: #71717a;">
                On first sign-in, you may choose to keep your assigned password or set your own personal password.
              </p>
            </div>
          `,
        });
      } catch (mailErr) {
        console.warn("[User welcome email warning]:", mailErr);
      }
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "USER_CREATED",
      entity: "User",
      entityId: createdUser.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { targetEmail: createdUser.email, assignedRole: createdUser.role, department: createdUser.department, seniorityLevel: createdUser.seniorityLevel },
    });

    return NextResponse.json({
      success: true,
      user: {
        id: createdUser.id,
        email: createdUser.email,
        fullName: createdUser.fullName,
        role: createdUser.role,
        department: createdUser.department,
        seniorityLevel: createdUser.seniorityLevel,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create user" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    if (!isAdminPortalRequest(req)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const { user } = await getCurrentSession();
    if (!user || user.department?.toUpperCase() !== "IT" || !["SUPER_ADMIN", "ADMIN"].includes(user.role.toUpperCase())) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { userId, status, role, department, seniorityLevel, jobTitle } = await req.json();

    const data: Record<string, unknown> = {};
    if (status) data.status = status;
    if (role) {
      const normalizedRole = String(role).toUpperCase();
      if (!["STAFF", "ADMIN", "AUDITOR"].includes(normalizedRole)) {
        return NextResponse.json({ error: "This account flow cannot grant executive or super-administrator roles." }, { status: 403 });
      }
      data.role = normalizedRole;
    }
    if (department && department.toUpperCase() !== "IT") {
      return NextResponse.json({ error: "Systems IT accounts must remain in the IT department." }, { status: 400 });
    }
    if (department) data.department = "IT";
    data.primaryWorkspace = "systems";
    if (seniorityLevel) data.seniorityLevel = seniorityLevel.toUpperCase();
    if (jobTitle !== undefined) data.jobTitle = jobTitle;

    const updated = await prisma.user.update({
      where: { id: userId },
      data,
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "USER_UPDATED",
      entity: "User",
      entityId: userId,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: data,
    });

    return NextResponse.json({ success: true, user: updated });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update user" },
      { status: 500 }
    );
  }
}

