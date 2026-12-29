import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { logAuditEvent } from "@/lib/auth/audit";
import {
  CLAN_NO_STORE,
  detectSafeEflierExt,
  requireClanAccess,
} from "@/lib/clan/auth-guard";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = await requireClanAccess();
    if (denied) return denied;

    const fd = await req.formData();
    const file = fd.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select an E-Flier image (PNG, JPG, WebP) or PDF." },
        { status: 400, headers: CLAN_NO_STORE }
      );
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "E-Flier file must be 10MB or smaller." },
        { status: 400, headers: CLAN_NO_STORE }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const verifiedExt = detectSafeEflierExt(buffer);
    if (!verifiedExt) {
      return NextResponse.json(
        { error: "Invalid or unsupported file signature. Upload a valid PNG, JPG, WebP, or PDF." },
        { status: 400, headers: CLAN_NO_STORE }
      );
    }

    const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
    const safeName = `eflier-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${verifiedExt}`;

    const uploadDir = path.join(process.cwd(), "public", "uploads", "clan-efliers");
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, safeName), buffer);

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CLAN_EFLIER_UPLOADED",
      entity: "DextaClanCohort",
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { fileName: safeName, sha256, size: file.size },
    }).catch(() => {});

    return NextResponse.json(
      {
        success: true,
        eflierUrl: `/uploads/clan-efliers/${safeName}`,
        fileName: file.name,
        sha256,
      },
      { headers: CLAN_NO_STORE }
    );
  } catch (err: unknown) {
    console.error("POST /api/clan/eflier error:", err);
    return NextResponse.json(
      { error: "Failed to upload E-Flier" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}
