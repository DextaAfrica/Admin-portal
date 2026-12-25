import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  verifyTotpToken,
  verifyAndBurnRecoveryCode,
  verifyMfaChallengeToken,
  hashCode,
  constantTimeEqual,
  isMfaLockedOut,
  recordMfaFailure,
  clearMfaFailures,
} from "@/lib/auth/mfa";
import {
  createSession,
  SESSION_DURATION_DAYS,
  getCookieDomain,
  getSessionCookieName,
} from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/auth/audit";
import { resolveUserHomeDashboard } from "@/lib/auth/workspace-routing";

export async function POST(req: NextRequest) {
  try {
    const { userId, code, isRecoveryCode } = await req.json();

    if (!userId || !code) {
      return NextResponse.json(
        { error: "Verification code is required" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || user.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Account not found or access is paused" },
        { status: 400 }
      );
    }

    const cleanCode = String(code).trim();

    // 0. Enforce per-user MFA brute-force lockout (max 5 failed attempts / 15 min)
    const lockout = isMfaLockedOut(user.id);
    if (lockout.locked) {
      return NextResponse.json(
        {
          error: `Too many failed verification attempts. Try again in ${Math.ceil(lockout.retryAfterSec / 60)} minute(s).`,
        },
        { status: 429, headers: { "Retry-After": String(lockout.retryAfterSec) } }
      );
    }

    // 1. Verify the caller actually completed primary password authentication
    // via either the HMAC-signed dexta_mfa_challenge cookie OR an active
    // server-side MFA_OTP_<userId> record created during /api/auth/login.
    const challengeCookie = req.cookies.get("dexta_mfa_challenge")?.value;
    const verifiedTicket = challengeCookie ? verifyMfaChallengeToken(challengeCookie) : null;
    const hasValidCookieTicket = Boolean(verifiedTicket && verifiedTicket.userId === user.id);

    let dbOtpRecord: { value: string } | null = null;
    try {
      dbOtpRecord = await prisma.systemSetting.findUnique({
        where: { key: `MFA_OTP_${user.id}` },
      });
    } catch {
      dbOtpRecord = null;
    }

    let hasActiveServerChallenge = false;
    let storedServerOtp = "";
    if (dbOtpRecord && dbOtpRecord.value) {
      const [otp, expStr] = dbOtpRecord.value.split(":");
      if (otp && Date.now() < Number(expStr)) {
        hasActiveServerChallenge = true;
        storedServerOtp = otp;
      }
    }

    if (!hasValidCookieTicket && !hasActiveServerChallenge) {
      return NextResponse.json(
        { error: "MFA challenge expired or invalid. Please sign in again." },
        { status: 401 }
      );
    }

    let isValid = false;

    if (isRecoveryCode) {
      isValid = await verifyAndBurnRecoveryCode({
        userId: user.id,
        code: cleanCode,
      });
    } else {
      // 2a. Check HMAC-signed challenge cookie OTP hash (constant-time)
      if (hasValidCookieTicket && verifiedTicket) {
        if (constantTimeEqual(verifiedTicket.otpHash, hashCode(cleanCode))) {
          isValid = true;
        }
      }

      // 2b. Check server-backed OTP (constant-time)
      if (!isValid && hasActiveServerChallenge && storedServerOtp) {
        if (constantTimeEqual(storedServerOtp, cleanCode)) {
          isValid = true;
        }
      }

      // 2c. Check Authenticator TOTP secret with replay protection
      if (!isValid && user.twoFactorSecret) {
        isValid = verifyTotpToken({
          token: cleanCode,
          secret: user.twoFactorSecret,
          userId: user.id,
        });
      }
    }

    if (!isValid) {
      const failure = recordMfaFailure(user.id);
      if (failure.locked) {
        await prisma.systemSetting.delete({ where: { key: `MFA_OTP_${user.id}` } }).catch(() => {});
      }

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: failure.locked ? "MFA_CHALLENGE_LOCKED" : "MFA_CHALLENGE_FAILED",
        entity: "User",
        entityId: user.id,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        userAgent: req.headers.get("user-agent"),
        metadata: { isRecoveryCode, remainingAttempts: failure.remainingAttempts },
      });

      return NextResponse.json(
        {
          error: failure.locked
            ? "Too many failed attempts. Your MFA challenge has been locked for 15 minutes."
            : isRecoveryCode
            ? "Invalid or previously used backup access code."
            : "Incorrect 6-digit verification code. Please check the code and try again.",
        },
        { status: failure.locked ? 429 : 400 }
      );
    }

    // Clear brute-force counter & burn one-time server OTP on success
    clearMfaFailures(user.id);
    await prisma.systemSetting.delete({ where: { key: `MFA_OTP_${user.id}` } }).catch(() => {});

    // Strict Subdomain & Directorate Platform Gate Enforcement
    const host = (req.headers.get("host") || "").toLowerCase();
    const isAdminHost = host.startsWith("admin.") || host.includes("admin.dextaafrica") || host.includes("admin.localhost");
    const isOpsHost = host.startsWith("ops.") || host.includes("ops.dextaafrica") || host.includes("ops.localhost");

    const dept = ((user as any).department || "").toUpperCase();
    if (isAdminHost && dept !== "IT") {
      return NextResponse.json(
        {
          error: "This account is not authorized to sign in to this portal.",
        },
        { status: 403 }
      );
    }

    if (isOpsHost && dept === "IT") {
      return NextResponse.json(
        {
          error: "This account is not authorized to sign in to this portal.",
        },
        { status: 403 }
      );
    }

    // Success: create authenticated workspace session
    const session = await createSession({
      userId: user.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent") || "unknown",
    });

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "MFA_CHALLENGE_SUCCESS",
      entity: "User",
      entityId: user.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { method: isRecoveryCode ? "RECOVERY_CODE" : "OTP" },
    });

    const mustChangePassword = Boolean((user as any).mustChangePassword);
    const redirectUrl = resolveUserHomeDashboard(user as any);

    const res = NextResponse.json({
      success: true,
      mustChangePassword,
      redirectUrl,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        mustChangePassword,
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

    res.cookies.delete("dexta_mfa_challenge");

    return res;
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verification error" },
      { status: 500 }
    );
  }
}
