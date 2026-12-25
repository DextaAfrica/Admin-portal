import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email/dispatcher";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isItOrAdmin(user: { role?: string; department?: string }): boolean {
  const role = String(user.role || "").toUpperCase();
  const dept = String(user.department || "").toUpperCase();
  return role === "SUPER_ADMIN" || role === "ADMIN" || role === "IT_ADMIN" || dept === "IT";
}

function parseSyncValue(raw: string): {
  targetEmail: string;
  mode: "REDIRECT" | "COPY";
  updatedBy?: string;
  updatedAt?: string;
} | null {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.targetEmail === "string" && EMAIL_REGEX.test(parsed.targetEmail.trim())) {
      return {
        targetEmail: parsed.targetEmail.trim(),
        mode: parsed.mode === "COPY" ? "COPY" : "REDIRECT",
        updatedBy: parsed.updatedBy,
        updatedAt: parsed.updatedAt,
      };
    }
  } catch {
    if (EMAIL_REGEX.test(raw.trim())) {
      return { targetEmail: raw.trim(), mode: "REDIRECT" };
    }
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const requestedAccount = searchParams.get("accountEmail")?.trim().toLowerCase();
    const canManageOthers = isItOrAdmin(user);
    const accountEmail =
      requestedAccount && canManageOthers ? requestedAccount : user.email.toLowerCase();

    const setting = await prisma.systemSetting.findUnique({
      where: { key: `EMAIL_SYNC:${accountEmail}` },
    });

    const parsed = setting ? parseSyncValue(setting.value) : null;

    let allMappings: Array<{
      accountEmail: string;
      receivingEmail: string;
      mode: "REDIRECT" | "COPY";
      updatedAt: Date;
    }> = [];

    if (canManageOthers) {
      const rows = await prisma.systemSetting.findMany({
        where: { key: { startsWith: "EMAIL_SYNC:" } },
        orderBy: { updatedAt: "desc" },
      });
      allMappings = rows
        .map((row) => {
          const item = parseSyncValue(row.value);
          if (!item) return null;
          return {
            accountEmail: row.key.replace(/^EMAIL_SYNC:/, ""),
            receivingEmail: item.targetEmail,
            mode: item.mode,
            updatedAt: row.updatedAt,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));
    }

    return NextResponse.json({
      accountEmail,
      receivingEmail: parsed?.targetEmail || "",
      mode: parsed?.mode || "REDIRECT",
      updatedAt: setting?.updatedAt || null,
      canManageOthers,
      allMappings,
    });
  } catch (err: unknown) {
    console.error("GET /api/auth/email-sync error:", err);
    return NextResponse.json(
      { error: "Failed to load email sync settings" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const receivingEmail = String(body.receivingEmail || "").trim().toLowerCase();
    const mode: "REDIRECT" | "COPY" = body.mode === "COPY" ? "COPY" : "REDIRECT";
    const sendTest = Boolean(body.sendTest);
    const requestedAccount = String(body.accountEmail || "").trim().toLowerCase();

    const canManageOthers = isItOrAdmin(user);
    if (requestedAccount && requestedAccount !== user.email.toLowerCase() && !canManageOthers) {
      return NextResponse.json(
        { error: "Only Systems IT / Administrators can configure email sync for other accounts." },
        { status: 403 }
      );
    }

    const targetAccountEmail = requestedAccount || user.email.toLowerCase();

    if (!EMAIL_REGEX.test(targetAccountEmail) || targetAccountEmail.length > 160) {
      return NextResponse.json({ error: "Invalid target account email." }, { status: 400 });
    }

    if (!EMAIL_REGEX.test(receivingEmail) || receivingEmail.length > 160) {
      return NextResponse.json(
        { error: "Please enter a valid receiving email address (max 160 chars)." },
        { status: 400 }
      );
    }

    if (receivingEmail === targetAccountEmail) {
      return NextResponse.json(
        { error: "Receiving email must be different from the account email." },
        { status: 400 }
      );
    }

    const payload = {
      targetEmail: receivingEmail,
      mode,
      updatedBy: user.email,
      updatedAt: new Date().toISOString(),
    };

    await prisma.systemSetting.upsert({
      where: { key: `EMAIL_SYNC:${targetAccountEmail}` },
      create: {
        key: `EMAIL_SYNC:${targetAccountEmail}`,
        value: JSON.stringify(payload),
        description: `Synchronized receiving inbox for ${targetAccountEmail}`,
      },
      update: {
        value: JSON.stringify(payload),
        description: `Synchronized receiving inbox for ${targetAccountEmail}`,
      },
    });

    // Keep EmployeeProfile.personalEmail in sync if a record exists for this corporate email
    await prisma.employeeProfile
      .updateMany({
        where: { workEmail: targetAccountEmail },
        data: { personalEmail: receivingEmail },
      })
      .catch(() => {});

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "UPDATE_EMAIL_SYNC",
      entity: "SystemSetting",
      entityId: `EMAIL_SYNC:${targetAccountEmail}`,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: {
        accountEmail: targetAccountEmail,
        receivingEmail,
        mode,
      },
    });

    let testDelivery: { success: boolean; error?: string } | null = null;
    if (sendTest) {
      testDelivery = await sendEmail({
        to: targetAccountEmail,
        subject: `Email Sync Active: ${targetAccountEmail} → ${receivingEmail}`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 32px; border: 1px solid #e4e4e7; border-radius: 12px; background: #ffffff; color: #09090b;">
            <div style="font-size: 20px; font-weight: 800; color: #09090b; margin-bottom: 16px;">
              De<span style="color: #ED2618;">x</span>ta <span style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #71717a; margin-left: 6px;">Inbox Synchronization</span>
            </div>
            <h2 style="font-size: 18px; font-weight: 700; margin: 0 0 12px 0;">Receiving Email Synchronized</h2>
            <p style="font-size: 14px; line-height: 1.6; color: #52525b; margin: 0 0 16px 0;">
              All portal emails (2FA verification codes, security alerts, password resets, payslips, and notifications) addressed to <strong>${targetAccountEmail}</strong> are now synchronized to <strong>${receivingEmail}</strong> (${mode === "COPY" ? "Mirror / Copy mode" : "Direct Redirect mode"}).
            </p>
            <div style="font-size: 12px; color: #71717a; border-top: 1px solid #f4f4f5; padding-top: 14px;">
              Configured by ${user.fullName} (${user.email})
            </div>
          </div>
        `,
      });
    }

    return NextResponse.json({
      success: true,
      accountEmail: targetAccountEmail,
      receivingEmail,
      mode,
      testDelivery,
    });
  } catch (err: unknown) {
    console.error("PUT /api/auth/email-sync error:", err);
    return NextResponse.json(
      { error: "Failed to save email sync settings" },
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

    const { searchParams } = new URL(req.url);
    const requestedAccount = searchParams.get("accountEmail")?.trim().toLowerCase();
    const canManageOthers = isItOrAdmin(user);

    if (requestedAccount && requestedAccount !== user.email.toLowerCase() && !canManageOthers) {
      return NextResponse.json(
        { error: "Only Systems IT / Administrators can remove email sync for other accounts." },
        { status: 403 }
      );
    }

    const targetAccountEmail = requestedAccount || user.email.toLowerCase();
    await prisma.systemSetting.deleteMany({
      where: { key: `EMAIL_SYNC:${targetAccountEmail}` },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "REMOVE_EMAIL_SYNC",
      entity: "SystemSetting",
      entityId: `EMAIL_SYNC:${targetAccountEmail}`,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { accountEmail: targetAccountEmail },
    });

    return NextResponse.json({ success: true, accountEmail: targetAccountEmail });
  } catch (err: unknown) {
    console.error("DELETE /api/auth/email-sync error:", err);
    return NextResponse.json(
      { error: "Failed to remove email sync" },
      { status: 500 }
    );
  }
}
