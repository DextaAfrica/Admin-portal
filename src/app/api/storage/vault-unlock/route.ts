import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email/dispatcher";
import { logAuditEvent } from "@/lib/auth/audit";
import {
  isStorageVaultUnlocked,
  signStorageVaultCookie,
  STORAGE_VAULT_COOKIE,
} from "@/lib/storage/vault-encryption";
import {
  hashCode,
  constantTimeEqual,
  isMfaLockedOut,
  recordMfaFailure,
  clearMfaFailures,
} from "@/lib/auth/mfa";

export const dynamic = "force-dynamic";

const NO_STORE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

export async function GET(req: NextRequest) {
  const { user } = await getCurrentSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
  }
  return NextResponse.json(
    { unlocked: isStorageVaultUnlocked(req, user.id) },
    { headers: NO_STORE }
  );
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
    }

    const body = await req.json();
    const action = String(body.action || "");

    if (action === "request_otp") {
      const otp = String(crypto.randomInt(100000, 999999));
      const otpHash = hashCode(otp);
      await prisma.systemSetting.upsert({
        where: { key: `STORAGE_VAULT_OTP_${user.id}` },
        create: {
          key: `STORAGE_VAULT_OTP_${user.id}`,
          value: `${otpHash}:${Date.now() + 10 * 60 * 1000}`,
          description: "Document Storage Vault OTP unlock code (SHA-256 hashed)",
        },
        update: {
          value: `${otpHash}:${Date.now() + 10 * 60 * 1000}`,
        },
      });

      await sendEmail({
        to: user.email,
        subject: `${otp} — Dexta Document Vault Unlock Code`,
        html: `<p>Hello <strong>${user.fullName}</strong>,</p><p>Use this one-time verification code to unlock the Encrypted Document Storage Vault (valid for 10 minutes):</p><h2 style="letter-spacing:6px;color:#ED2618;">${otp}</h2>`,
      });

      return NextResponse.json({ sent: true }, { headers: NO_STORE });
    }

    if (action === "verify_otp") {
      const lockKey = `vault:${user.id}`;
      const lockout = isMfaLockedOut(lockKey);
      if (lockout.locked) {
        return NextResponse.json(
          { error: `Too many failed attempts. Try again in ${Math.ceil(lockout.retryAfterSec / 60)} minute(s).` },
          { status: 429, headers: { ...NO_STORE, "Retry-After": String(lockout.retryAfterSec) } }
        );
      }

      const code = String(body.code || "").trim();
      const row = await prisma.systemSetting.findUnique({
        where: { key: `STORAGE_VAULT_OTP_${user.id}` },
      });
      if (!row) {
        return NextResponse.json(
          { error: "No active OTP. Request a new code first." },
          { status: 400, headers: NO_STORE }
        );
      }
      const [storedOtpHash, expStr] = row.value.split(":");
      const isMatch = Boolean(storedOtpHash) && constantTimeEqual(storedOtpHash, hashCode(code));
      if (Date.now() > Number(expStr) || !isMatch) {
        const failure = recordMfaFailure(lockKey);
        if (failure.locked) {
          await prisma.systemSetting
            .delete({ where: { key: `STORAGE_VAULT_OTP_${user.id}` } })
            .catch(() => {});
        }
        return NextResponse.json(
          {
            error: failure.locked
              ? "Too many failed attempts. Vault unlock locked for 15 minutes."
              : "Invalid or expired OTP code.",
          },
          { status: failure.locked ? 429 : 400, headers: NO_STORE }
        );
      }

      clearMfaFailures(lockKey);
      await prisma.systemSetting
        .delete({ where: { key: `STORAGE_VAULT_OTP_${user.id}` } })
        .catch(() => {});

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "STORAGE_VAULT_UNLOCKED",
        entity: "StorageAsset",
        entityId: user.id,
      });

      const res = NextResponse.json({ unlocked: true }, { headers: NO_STORE });
      res.cookies.set(STORAGE_VAULT_COOKIE, signStorageVaultCookie(user.id), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 30 * 60,
      });
      return res;
    }

    if (action === "lock") {
      const res = NextResponse.json({ unlocked: false }, { headers: NO_STORE });
      res.cookies.delete(STORAGE_VAULT_COOKIE);
      return res;
    }

    return NextResponse.json({ error: "Unsupported vault action" }, { status: 400, headers: NO_STORE });
  } catch (err: unknown) {
    console.error("POST /api/storage/vault-unlock error:", err);
    return NextResponse.json(
      { error: "Vault unlock failed" },
      { status: 500, headers: NO_STORE }
    );
  }
}
