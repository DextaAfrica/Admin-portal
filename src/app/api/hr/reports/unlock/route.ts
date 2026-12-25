import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import {
  HR_REPORT_COOKIE_NAME,
  isReportUnlocked,
  signReportUnlockToken,
} from "@/lib/hr/report-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { user } = await getCurrentSession();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return NextResponse.json({
    unlocked: isReportUnlocked(req, user.id),
  });
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { secretPass } = await req.json();
    const pass = String(secretPass || "");
    if (!pass) {
      return NextResponse.json({ error: "Secret passphrase is required." }, { status: 400 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    });

    const setting = await prisma.systemSetting
      .findUnique({ where: { key: "HR_REPORT_SECRET_KEY" } })
      .catch(() => null);

    let verified = false;
    if (dbUser?.passwordHash) {
      verified = await bcrypt.compare(pass, dbUser.passwordHash);
    }
    if (!verified && setting?.value) {
      if (setting.value.startsWith("$2")) {
        verified = await bcrypt.compare(pass, setting.value);
      } else {
        verified = pass === setting.value;
      }
    }

    if (!verified) {
      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "HR_REPORT_UNLOCK_FAILED",
        entity: "HrReportVault",
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        userAgent: req.headers.get("user-agent"),
      }).catch(() => {});
      return NextResponse.json(
        { error: "Invalid secret passphrase or account password." },
        { status: 403 }
      );
    }

    const token = signReportUnlockToken(user.id, 15 * 60 * 1000);
    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_REPORT_ACCESS_UNLOCKED",
      entity: "HrReportVault",
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
    }).catch(() => {});

    const res = NextResponse.json({ unlocked: true, expiresInSeconds: 900 });
    res.cookies.set(HR_REPORT_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 900,
      path: "/",
    });
    return res;
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to unlock reports" },
      { status: 500 }
    );
  }
}
