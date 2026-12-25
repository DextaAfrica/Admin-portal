import { authenticator } from "otplib";
import QRCode from "qrcode";
import crypto from "crypto";
import { prisma } from "../prisma";

// Configure otplib window tolerance for mobile clock drift
authenticator.options = {
  window: 1, // +/- 30 seconds
};

const MFA_MAX_ATTEMPTS = 5;
const MFA_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const mfaAttemptStore = new Map<string, { count: number; lockedUntil: number }>();
const usedTotpStore = new Map<string, number>(); // key: `${userId}:${codeHash}` -> expiresAt

function getMfaSigningKey(): string {
  const secret = process.env.APP_SECRET || "";
  if (secret.length < 32) {
    throw new Error("APP_SECRET (at least 32 characters) is required for MFA signing.");
  }
  return secret;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Signs an MFA challenge payload with HMAC-SHA256 using APP_SECRET so the
 * challenge cookie cannot be forged or tampered with by a client.
 */
export function signMfaChallengeToken(
  userId: string,
  otpHash: string,
  expiresAtMs: number
): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, h: otpHash, exp: expiresAtMs }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getMfaSigningKey())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

/**
 * Verifies an HMAC-signed MFA challenge cookie. Returns null if invalid,
 * tampered with, or expired.
 */
export function verifyMfaChallengeToken(
  token: string
): { userId: string; otpHash: string; expiresAtMs: number } | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [payload, providedSig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", getMfaSigningKey())
      .update(payload)
      .digest("base64url");
    if (!constantTimeEqual(providedSig, expectedSig)) return null;

    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      typeof decoded?.uid !== "string" ||
      typeof decoded?.h !== "string" ||
      typeof decoded?.exp !== "number"
    ) {
      return null;
    }
    if (Date.now() > decoded.exp) return null;
    return { userId: decoded.uid, otpHash: decoded.h, expiresAtMs: decoded.exp };
  } catch {
    return null;
  }
}

/**
 * Per-user MFA brute-force protection: locks out after 5 failed attempts for 15 minutes.
 */
export function isMfaLockedOut(userId: string): { locked: boolean; retryAfterSec: number } {
  const entry = mfaAttemptStore.get(userId);
  if (!entry) return { locked: false, retryAfterSec: 0 };
  if (entry.lockedUntil > Date.now()) {
    return {
      locked: true,
      retryAfterSec: Math.ceil((entry.lockedUntil - Date.now()) / 1000),
    };
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= Date.now()) {
    mfaAttemptStore.delete(userId);
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordMfaFailure(userId: string): { locked: boolean; remainingAttempts: number } {
  const now = Date.now();
  const entry = mfaAttemptStore.get(userId) || { count: 0, lockedUntil: 0 };
  entry.count += 1;
  if (entry.count >= MFA_MAX_ATTEMPTS) {
    entry.lockedUntil = now + MFA_LOCKOUT_MS;
    mfaAttemptStore.set(userId, entry);
    return { locked: true, remainingAttempts: 0 };
  }
  mfaAttemptStore.set(userId, entry);
  return { locked: false, remainingAttempts: MFA_MAX_ATTEMPTS - entry.count };
}

export function clearMfaFailures(userId: string): void {
  mfaAttemptStore.delete(userId);
}

export async function generateMfaSecret({ email }: { email: string }) {
  const secret = authenticator.generateSecret();
  const serviceName = "Dexta Africa Admin";
  const otpauth = authenticator.keyuri(email, serviceName, secret);
  const qrCodeDataUrl = await QRCode.toDataURL(otpauth, {
    width: 256,
    margin: 2,
    color: {
      dark: "#000000",
      light: "#ffffff",
    },
  });

  return {
    secret,
    otpauth,
    qrCodeDataUrl,
  };
}

export function verifyTotpToken({
  token,
  secret,
  userId,
}: {
  token: string;
  secret: string;
  userId?: string;
}): boolean {
  try {
    const clean = token.trim();
    if (!/^\d{6}$/.test(clean)) return false;

    // Prevent TOTP replay within the 90-second validity window
    if (userId) {
      const now = Date.now();
      const replayKey = `${userId}:${hashCode(clean)}`;
      const exp = usedTotpStore.get(replayKey);
      if (exp && exp > now) {
        return false;
      }
      const valid = authenticator.check(clean, secret);
      if (valid) {
        usedTotpStore.set(replayKey, now + 90_000);
        // Opportunistic cleanup of expired replay entries
        if (usedTotpStore.size > 5000) {
          usedTotpStore.forEach((v, k) => {
            if (v <= now) usedTotpStore.delete(k);
          });
        }
      }
      return valid;
    }

    return authenticator.check(clean, secret);
  } catch {
    return false;
  }
}

export function hashCode(code: string): string {
  return crypto.createHash("sha256").update(code.trim()).digest("hex");
}

export async function generateAndStoreRecoveryCodes(userId: string): Promise<string[]> {
  // Delete old recovery codes
  await prisma.twoFactorRecoveryCode.deleteMany({
    where: { userId },
  });

  const rawCodes: string[] = [];
  const codeRecords = [];

  for (let i = 0; i < 10; i++) {
    const raw = crypto.randomBytes(5).toString("hex").toUpperCase(); // 10-char alphanumeric
    rawCodes.push(raw);
    codeRecords.push({
      userId,
      codeHash: hashCode(raw),
      isUsed: false,
    });
  }

  await prisma.twoFactorRecoveryCode.createMany({
    data: codeRecords,
  });

  return rawCodes;
}

export async function verifyAndBurnRecoveryCode({
  userId,
  code,
}: {
  userId: string;
  code: string;
}): Promise<boolean> {
  const hash = hashCode(code);
  // Atomic single-use burn prevents TOCTOU race conditions on concurrent requests
  const updated = await prisma.twoFactorRecoveryCode.updateMany({
    where: {
      userId,
      codeHash: hash,
      isUsed: false,
    },
    data: {
      isUsed: true,
      usedAt: new Date(),
    },
  });

  return updated.count === 1;
}
