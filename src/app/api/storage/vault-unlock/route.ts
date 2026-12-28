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
      await prisma.systemSetting.upsert({
        where: { key: `STORAGE_VAULT_OTP_${user.id}` },
        create: {
          key: `STORAGE_VAULT_OTP_${user.id}`,
          value: `${otp}:${Date.now() + 10 * 60 * 1000}`,
          description: "Document Storage Vault OTP unlock code",
        },
        update: {
          value: `${otp}:${Date.now() + 10 * 60 * 1000}`,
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
      const [storedOtp, expStr] = row.value.split(":");
      if (Date.now() > Number(expStr) || storedOtp !== code) {
        return NextResponse.json(
          { error: "Invalid or expired OTP code." },
          { status: 400, headers: NO_STORE }
        );
      }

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
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Vault unlock failed" },
      { status: 500, headers: NO_STORE }
    );
  }
}
