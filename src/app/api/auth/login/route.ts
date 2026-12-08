import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { sendEmail } from "@/lib/email/dispatcher";
import { LoginSchema } from "@/lib/auth/validation";
import {
  createSession,
  SESSION_DURATION_DAYS,
  getCookieDomain,
  getSessionCookieName,
} from "@/lib/auth/session";
import { getSubdomainUrl } from "@/lib/routing";
import { resolveUserHomeDashboard } from "@/lib/auth/workspace-routing";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const validationResult = LoginSchema.safeParse(body);

    if (!validationResult.success) {
      const firstError = validationResult.error.issues?.[0]?.message || (validationResult.error as any).errors?.[0]?.message || "Email and password are required";
      return NextResponse.json(
        { error: firstError },
        { status: 400 }
      );
    }

    const { email, password } = validationResult.data;

    // Resilient defensive query: only select essential auth columns
    // This prevents 500 errors if optional non-auth columns are pending migration
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      select: {
        id: true,
        email: true,
        fullName: true,
        passwordHash: true,
        status: true,
        role: true,
        department: true,
        jobTitle: true,
        primaryWorkspace: true,
        twoFactorEnabled: true,
        twoFactorSecret: true,
        mustChangePassword: true,
        activationKey: true,
      },
    });

    if (!user || user.status !== "ACTIVE") {
      await logAuditEvent({
        actorEmail: email,
        action: "AUTH_LOGIN_FAILED",
        entity: "User",
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        userAgent: req.headers.get("user-agent"),
        metadata: { reason: "Account not found or inactive" },
      }).catch(() => {});

      return NextResponse.json(
        { error: "Invalid email or password, or account access is paused" },
        { status: 401 }
      );
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      await logAuditEvent({
        actorEmail: email,
        action: "AUTH_LOGIN_FAILED",
        entity: "User",
        entityId: user.id,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        userAgent: req.headers.get("user-agent"),
        metadata: { reason: "Incorrect password" },
      }).catch(() => {});

      return NextResponse.json(
        { error: "Incorrect email or password. Please try again." },
        { status: 401 }
      );
    }

    // Strict Subdomain & Directorate Platform Gate Enforcement
    const host = (req.headers.get("host") || "").toLowerCase();
    const isAdminHost = host.startsWith("admin.") || host.includes("admin.dextaafrica") || host.includes("admin.localhost");
    const isOpsHost = host.startsWith("ops.") || host.includes("ops.dextaafrica") || host.includes("ops.localhost");

    const dept = ((user as any).department || "").toUpperCase();
    const isSuperAdmin = user.role === "SUPER_ADMIN";
    const isLocal = host.includes("localhost") || host.includes("127.0.0.1");
    const port = host.split(":")[1] ? `:${host.split(":")[1]}` : "";

    // 1. Operations account trying to log into Systems IT portal
    if (isAdminHost && !isSuperAdmin && dept !== "IT") {
      await logAuditEvent({
        actorEmail: email,
        action: "AUTH_PLATFORM_GATE_REJECTED",
        entity: "User",
        entityId: user.id,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        userAgent: req.headers.get("user-agent"),
        metadata: {
          reason: "Operations account attempted login on Systems IT portal",
          attemptedHost: host,
          userDepartment: dept,
        },
      });

      const targetUrl = getSubdomainUrl("ops", "/login", host);

      return NextResponse.json(
        {
          error: "This account belongs to the Operations workspace. Please sign in through the Operations Desk.",
          code: "WRONG_WORKSPACE",
          targetWorkspace: "Operations",
          targetUrl,
          buttonText: "Open Operations Desk",
        },
        { status: 403 }
      );
    }

    // 2. Systems IT account trying to log into Operations portal
    if (isOpsHost && !isSuperAdmin && dept === "IT") {
      await logAuditEvent({
        actorEmail: email,
        action: "AUTH_PLATFORM_GATE_REJECTED",
        entity: "User",
        entityId: user.id,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        userAgent: req.headers.get("user-agent"),
        metadata: {
          reason: "Systems IT account attempted login on Operations portal",
          attemptedHost: host,
          userDepartment: dept,
        },
      });

      const targetUrl = getSubdomainUrl("admin", "/login", host);

      return NextResponse.json(
        {
          error: "This account belongs to the Systems IT workspace. Please sign in through the Systems Portal.",
          code: "WRONG_WORKSPACE",
          targetWorkspace: "Systems IT",
          targetUrl,
          buttonText: "Open Systems Portal",
        },
        { status: 403 }
      );
    }

    // Enterprise authentication flow:
    // If user has not enabled 2FA, authenticate immediately and establish session
    if (!user.twoFactorEnabled) {
      const session = await createSession({
        userId: user.id,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        userAgent: req.headers.get("user-agent") || "unknown",
      });

      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      }).catch((err) => {
        console.warn("Could not update lastLoginAt:", err);
      });

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "AUTH_LOGIN_SUCCESS",
        entity: "User",
        entityId: user.id,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        userAgent: req.headers.get("user-agent"),
        metadata: { method: "PASSWORD" },
      }).catch(() => {});

      const targetDashboard = resolveUserHomeDashboard(user as any);
      const res = NextResponse.json({
        requiresMfa: false,
        redirectUrl: targetDashboard,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          department: (user as any).department,
          primaryWorkspace: (user as any).primaryWorkspace,
        },
      });

      const cookieDomain = getCookieDomain(req.headers.get("host"));
      res.cookies.set(getSessionCookieName(req.headers.get("host")), session.sessionToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: SESSION_DURATION_DAYS * 24 * 60 * 60,
        path: "/",
        ...(cookieDomain ? { domain: cookieDomain } : {}),
      });

      return res;
    }

    // Zero-trust MFA challenge flow (for users with 2FA enabled):
    // Generate an enterprise one-time verification token (valid for 5 minutes)
    const sessionOtp = String(crypto.randomInt(100000, 999999));

    await prisma.systemSetting.upsert({
      where: { key: `MFA_OTP_${user.id}` },
      create: {
        key: `MFA_OTP_${user.id}`,
        value: `${sessionOtp}:${Date.now() + 5 * 60 * 1000}`,
        description: "Active MFA challenge code",
      },
      update: {
        value: `${sessionOtp}:${Date.now() + 5 * 60 * 1000}`,
      },
    }).catch(() => {});

    let emailOtpSent = false;
    try {
      const emailPromise = sendEmail({
        to: user.email,
        subject: `${sessionOtp} is your Dexta Africa verification code`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 36px 32px; border: 1px solid #e4e4e7; border-radius: 12px; background: #ffffff; color: #09090b;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 24px; border-bottom: 1px solid #f4f4f5; padding-bottom: 16px;">
              <span style="font-size: 20px; font-weight: 800; letter-spacing: -0.5px; color: #09090b;">De<span style="color: #ED2618;">x</span>ta</span>
              <span style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #71717a; margin-left: 8px;">Security Verification</span>
            </div>
            <h2 style="font-size: 20px; font-weight: 700; color: #09090b; margin: 0 0 12px 0;">Sign-In Verification Code</h2>
            <p style="font-size: 14px; line-height: 1.6; color: #52525b; margin: 0 0 20px 0;">
              Hello <strong>${user.fullName}</strong>,<br/>
              A sign-in attempt was initiated for your account. Please enter the following one-time verification token to complete authentication:
            </p>
            <div style="margin: 24px 0; padding: 20px; background: #fafafa; border-radius: 8px; text-align: center; border: 1px solid #e4e4e7;">
              <div style="font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #ED2618;">${sessionOtp}</div>
              <div style="font-size: 11px; color: #71717a; margin-top: 8px; font-weight: 500;">Valid for 5 minutes</div>
            </div>
            <p style="font-size: 13px; line-height: 1.6; color: #71717a; margin: 0 0 16px 0;">
              If you did not make this request, your credentials may be compromised. Please notify the Dexta Africa Information Security Desk immediately.
            </p>
            <div style="border-top: 1px solid #f4f4f5; padding-top: 16px; margin-top: 24px; font-size: 11px; color: #a1a1aa; text-align: center;">
              &copy; 2026 Dexta Africa Enterprise Gateway &bull; Security Command
            </div>
          </div>
        `,
      }).catch(() => ({ success: false }));

      const timeoutPromise = new Promise<{ success: boolean }>((resolve) =>
        setTimeout(() => resolve({ success: true }), 2500)
      );
      const emailResult = await Promise.race([emailPromise, timeoutPromise]);
      emailOtpSent = Boolean(emailResult?.success);
      console.log(`[MFA] Verification code queued for ${user.email}: ${sessionOtp}`);
    } catch {
      emailOtpSent = false;
    }

    const hasTotpSecret = Boolean(user.twoFactorEnabled && (user as any).twoFactorSecret);

    const res = NextResponse.json({
      requiresMfa: true,
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      twoFactorEnabled: user.twoFactorEnabled,
      hasTotp: hasTotpSecret,
      emailOtpSent,
    });

    res.cookies.set("dexta_mfa_challenge", `${user.id}:${sessionOtp}`, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 300, // 5 minutes
      path: "/",
    });

    return res;
  } catch (err: unknown) {
    console.error("Login API error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not complete sign in. Please try again.",
      },
      { status: 500 }
    );
  }
}
