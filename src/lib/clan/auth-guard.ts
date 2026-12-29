import { NextResponse } from "next/server";
import { getCurrentSession, type SessionUser } from "@/lib/auth/session";
import { requireDepartmentAccess } from "@/lib/auth/api-guard";

export async function ensureClanSchema() {
  // Schema is managed via Prisma migrations; never auto-seed mock cohorts.
  return;
}

export const CLAN_NO_STORE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

const CLAN_ALLOWED_DEPARTMENTS = [
  "IT",
  "EXECUTIVE",
  "MARKETING",
  "CRM",
  "SALES",
  "HR",
];

/**
 * Enforces authenticated, non-client, department-scoped access for Dexta Clan Academy APIs.
 */
export async function requireClanAccess(): Promise<
  | { user: SessionUser; denied: null }
  | { user: null; denied: NextResponse }
> {
  const { user } = await getCurrentSession();
  if (!user) {
    return {
      user: null,
      denied: NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: CLAN_NO_STORE }
      ),
    };
  }

  if (String(user.role || "").toUpperCase() === "CLIENT") {
    return {
      user: null,
      denied: NextResponse.json(
        { error: "Forbidden: Academy governance is restricted to internal staff." },
        { status: 403, headers: CLAN_NO_STORE }
      ),
    };
  }

  const deptDenied = requireDepartmentAccess(
    user,
    CLAN_ALLOWED_DEPARTMENTS,
    "Forbidden: Dexta Clan Academy management is restricted to Executive, IT, Marketing, Commercial, and HR."
  );
  if (deptDenied) {
    return { user: null, denied: deptDenied };
  }

  return { user, denied: null };
}

/**
 * Verifies file magic bytes for PNG, JPEG, WebP, or PDF to prevent spoofed MIME uploads.
 */
export function detectSafeEflierExt(buf: Buffer): ".png" | ".jpg" | ".webp" | ".pdf" | null {
  if (buf.length < 4) return null;
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return ".png";
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return ".jpg";
  }
  // PDF: %PDF-
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return ".pdf";
  }
  // WebP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return ".webp";
  }
  return null;
}
