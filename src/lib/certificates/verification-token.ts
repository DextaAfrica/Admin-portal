import crypto from "crypto";

interface VerificationPayload {
  c: string; // certificateCode
  v: number; // token version
}

function getSigningSecret(): string {
  const secret =
    process.env.CERT_VERIFY_SECRET ||
    process.env.APP_SECRET ||
    process.env.OPS_APP_SECRET ||
    process.env.ADMIN_APP_SECRET ||
    process.env.NEXTAUTH_SECRET;

  if (secret && secret.length >= 16) {
    return secret;
  }

  // Deterministic process-local fallback only for local dev when no env secret is set
  return crypto
    .createHash("sha256")
    .update(`dexta-cert-verify:${process.cwd()}:${process.env.DATABASE_URL || "local"}`)
    .digest("hex");
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(encodedPayload)
    .digest("base64url");
}

/**
 * Generates a tamper-proof, opaque, URL-safe verification token for a certificate code.
 * Prevents certificate ID enumeration on public verification routes.
 */
export function createVerificationToken(certificateCode: string): string {
  const payload: VerificationPayload = {
    c: certificateCode.trim(),
    v: 1,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

/**
 * Validates an opaque verification token using constant-time HMAC comparison.
 * Raw certificate codes (e.g. DXT-CERT-2026-XXXXXX) are intentionally rejected.
 */
export function verifyVerificationToken(token: string): string | null {
  const trimmed = (token || "").trim();
  const dotIdx = trimmed.indexOf(".");
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1) {
    return null;
  }

  const encoded = trimmed.slice(0, dotIdx);
  const providedSig = trimmed.slice(dotIdx + 1);
  const expectedSig = signPayload(encoded);

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<VerificationPayload>;
    if (decoded.v !== 1 || typeof decoded.c !== "string" || !decoded.c.trim()) {
      return null;
    }
    return decoded.c.trim();
  } catch {
    return null;
  }
}

/**
 * Resolves the public verification base URL, explicitly never using admin.dextaafrica.com.
 */
export function getPublicVerifyBaseUrl(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_VERIFY_URL,
    process.env.OPS_APP_URL,
    process.env.NEXT_PUBLIC_APP_URL,
  ];

  for (const candidate of candidates) {
    const clean = (candidate || "").trim().replace(/\/+$/, "");
    if (!clean) continue;
    if (/^https?:\/\/admin\./i.test(clean)) continue;
    return clean;
  }

  return "https://ops.dextaafrica.com";
}

export function buildGatedVerifyUrl(certificateCode: string, baseUrl?: string): string {
  const origin = (baseUrl || getPublicVerifyBaseUrl()).replace(/\/+$/, "");
  const token = createVerificationToken(certificateCode);
  return `${origin}/verify/${encodeURIComponent(token)}`;
}
