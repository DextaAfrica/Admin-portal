import crypto from "crypto";
import { NextRequest } from "next/server";
import { decryptVaultBuffer, encryptVaultBuffer } from "@/lib/hr/vault-crypto";

const ENC_MAGIC = Buffer.from("DEXTA_ENC_V1:", "utf8");
export const STORAGE_VAULT_COOKIE = "dexta_storage_vault_unlock";

// Only public marketing / email / career media remain unencrypted for email-client rendering
const PUBLIC_ASSET_FOLDERS = new Set(["campaigns", "email-media", "avatars", "public", "careers"]);

export function shouldEncryptStorageFolder(folder: string): boolean {
  const clean = String(folder || "general").toLowerCase().trim();
  return !PUBLIC_ASSET_FOLDERS.has(clean);
}

export function encryptStoragePayload(plain: Buffer): Buffer {
  return Buffer.concat([ENC_MAGIC, encryptVaultBuffer(plain)]);
}

export function isEncryptedStoragePayload(buf: Buffer): boolean {
  return (
    buf.length >= ENC_MAGIC.length + 28 &&
    buf.subarray(0, ENC_MAGIC.length).equals(ENC_MAGIC)
  );
}

export function decryptStoragePayload(buf: Buffer): Buffer {
  if (!isEncryptedStoragePayload(buf)) return buf;
  return decryptVaultBuffer(buf.subarray(ENC_MAGIC.length));
}

function getStorageCookieSecret(): string {
  return process.env.APP_SECRET || process.env.SESSION_SECRET || "dexta-storage-vault-dev-secret-32c";
}

export function signStorageVaultCookie(userId: string): string {
  const exp = Date.now() + 30 * 60 * 1000;
  const payload = `${userId}:${exp}`;
  const sig = crypto.createHmac("sha256", getStorageCookieSecret()).update(payload).digest("hex");
  return `${payload}:${sig}`;
}

export function isStorageVaultUnlocked(req: NextRequest, userId: string): boolean {
  const token = req.cookies.get(STORAGE_VAULT_COOKIE)?.value;
  if (!token) return false;
  const parts = token.split(":");
  if (parts.length !== 3) return false;
  const [uid, expStr, sig] = parts;
  if (uid !== userId) return false;
  if (Date.now() > Number(expStr)) return false;
  const expected = crypto
    .createHmac("sha256", getStorageCookieSecret())
    .update(`${uid}:${expStr}`)
    .digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}
