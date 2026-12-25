import { decryptVaultBuffer, encryptVaultBuffer } from "@/lib/hr/vault-crypto";

const ENC_MAGIC = Buffer.from("DEXTA_ENC_V1:", "utf8");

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
