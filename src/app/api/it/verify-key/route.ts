import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createRateLimiter, getClientIp } from "@/lib/security/rate-limit";
import bcrypt from "bcryptjs";

export const dynamic = "force-dynamic";

const db = prisma as any;
const isRateLimited = createRateLimiter({ windowMs: 5 * 60_000, maxRequests: 15 });

function safeEquals(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export async function POST(req: NextRequest) {
  if (isRateLimited(getClientIp(req))) {
    return NextResponse.json(
      { error: "Too many verification attempts. Please wait a few minutes." },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }
  try {
    const { email, activationKey } = await req.json();

    if (!email || !activationKey) {
      return NextResponse.json(
        { error: "Corporate email and IT activation key are required." },
        { status: 400 }
      );
    }

    const normalizedEmail = email.toLowerCase().trim();
    const cleanKey = activationKey.trim();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      return NextResponse.json(
        { error: "No pending IT-provisioned account found for this email. Please contact Systems IT Command." },
        { status: 404 }
      );
    }

    const staffUser = user as any;

    let isKeyValid = false;
    if (staffUser.activationKey && safeEquals(staffUser.activationKey, cleanKey)) {
      isKeyValid = true;
    } else {
      const matchTemp = await bcrypt.compare(cleanKey, staffUser.passwordHash).catch(() => false);
      if (matchTemp) {
        isKeyValid = true;
      } else {
        const ticket = await db.credentialRequest.findFirst({
          where: {
            requesterEmail: normalizedEmail,
            temporaryCode: cleanKey,
            status: { in: ["APPROVED", "FULFILLED"] },
          },
        });
        if (ticket) {
          isKeyValid = true;
        }
      }
    }

    if (!isKeyValid) {
      return NextResponse.json(
        { error: "Invalid or expired IT activation key. Please request a new key from Systems IT Command." },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        valid: true,
        user: {
          id: staffUser.id,
          fullName: staffUser.fullName,
          email: staffUser.email,
          department: staffUser.department,
          jobTitle: staffUser.jobTitle || "Operations Manager",
          role: staffUser.role,
          seniorityLevel: staffUser.seniorityLevel,
          phone: staffUser.phone,
          status: staffUser.status,
          mustChangePassword: staffUser.mustChangePassword,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    console.error("Verify provision key error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to verify activation key" },
      { status: 500 }
    );
  }
}
