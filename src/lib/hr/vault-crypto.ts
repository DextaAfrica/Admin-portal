import crypto from "crypto";
import { NextRequest } from "next/server";

export const HR_VAULT_COOKIE_NAME = "dexta_hr_vault_session";

function getVaultMasterKey(): Buffer {
  const raw =
    process.env.HR_VAULT_ENCRYPTION_KEY ||
    process.env.SESSION_SECRET ||
    process.env.APP_SECRET ||
    "";
  if (raw.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "HR_VAULT_ENCRYPTION_KEY or APP_SECRET (min 32 chars) must be set in production."
      );
    }
    return crypto
      .createHash("sha256")
      .update("dexta-africa-hr-vault-dev-only-key")
      .digest();
  }
  return crypto.createHash("sha256").update(raw).digest(); // 32 bytes for AES-256
}

/**
 * Encrypts a raw file buffer using AES-256-GCM.
 * Format: [12-byte IV][16-byte AuthTag][Ciphertext]
 */
export function encryptVaultBuffer(plain: Buffer): Buffer {
  const key = getVaultMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]);
}

/**
 * Decrypts an AES-256-GCM encrypted vault buffer.
 */
export function decryptVaultBuffer(payload: Buffer): Buffer {
  if (payload.length < 28) {
    throw new Error("Corrupted encrypted vault payload.");
  }
  const key = getVaultMasterKey();
  const iv = payload.subarray(0, 12);
  const authTag = payload.subarray(12, 28);
  const ciphertext = payload.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function encryptVaultText(plainText: string): string {
  const enc = encryptVaultBuffer(Buffer.from(plainText, "utf8"));
  return `enc:v1:${enc.toString("base64")}`;
}

export function decryptVaultText(stored: string | null | undefined, fallback = "{}"): string {
  if (!stored) return fallback;
  if (!stored.startsWith("enc:v1:")) return stored;
  try {
    const raw = Buffer.from(stored.slice("enc:v1:".length), "base64");
    return decryptVaultBuffer(raw).toString("utf8");
  } catch {
    return fallback;
  }
}

export function signVaultSessionCookie(onboardingToken: string, ttlMs = 30 * 60 * 1000): string {
  const exp = Date.now() + ttlMs;
  const data = `${onboardingToken}.${exp}`;
  const sig = crypto
    .createHmac("sha256", getVaultMasterKey())
    .update(data)
    .digest("hex");
  return `${data}.${sig}`;
}

export function verifyVaultSessionCookie(
  cookieVal: string | undefined,
  expectedToken: string
): boolean {
  if (!cookieVal) return false;
  const parts = cookieVal.split(".");
  if (parts.length !== 3) return false;
  const [tok, expStr, sig] = parts;
  if (tok !== expectedToken) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;

  const expectedSig = crypto
    .createHmac("sha256", getVaultMasterKey())
    .update(`${tok}.${expStr}`)
    .digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig));
  } catch {
    return false;
  }
}

export function isOnboardingVaultUnlocked(req: NextRequest, onboardingToken: string): boolean {
  const cookie = req.cookies.get(HR_VAULT_COOKIE_NAME)?.value;
  return verifyVaultSessionCookie(cookie, onboardingToken);
}
