import crypto from "crypto";
import { NextRequest } from "next/server";

export const HR_REPORT_COOKIE_NAME = "dexta_hr_report_unlock";

function getSigningSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.AUTH_SECRET ||
    "dexta-africa-hr-report-vault-secret-2026"
  );
}

export function signReportUnlockToken(userId: string, ttlMs = 15 * 60 * 1000): string {
  const exp = Date.now() + ttlMs;
  const payload = `${userId}.${exp}`;
  const sig = crypto.createHmac("sha256", getSigningSecret()).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function verifyReportUnlockToken(token: string | undefined, expectedUserId: string): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [uid, expStr, sig] = parts;
  if (uid !== expectedUserId) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(`${uid}.${expStr}`)
    .digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig));
  } catch {
    return false;
  }
}

export function isReportUnlocked(req: NextRequest, userId: string): boolean {
  const token = req.cookies.get(HR_REPORT_COOKIE_NAME)?.value;
  return verifyReportUnlockToken(token, userId);
}
