import crypto from "crypto";
import { prisma } from "@/lib/prisma";

export interface WebPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  createdAt?: string;
}

interface VapidKeys {
  publicKeyB64: string;
  privateKeyPem: string;
}

function toBase64Url(buf: Buffer): string {
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(str: string): Buffer {
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  return Buffer.from(str.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64");
}

export async function getOrCreateVapidKeys(): Promise<VapidKeys> {
  const row = await prisma.systemSetting
    .findUnique({ where: { key: "WEB_PUSH_VAPID_KEYS" } })
    .catch(() => null);
  if (row?.value) {
    try {
      const parsed = JSON.parse(row.value) as VapidKeys;
      if (parsed.publicKeyB64 && parsed.privateKeyPem) return parsed;
    } catch {}
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const jwk = publicKey.export({ format: "jwk" }) as { x: string; y: string };
  const rawPub = Buffer.concat([
    Buffer.from([0x04]),
    fromBase64Url(jwk.x),
    fromBase64Url(jwk.y),
  ]);
  const keys: VapidKeys = {
    publicKeyB64: toBase64Url(rawPub),
    privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  };

  await prisma.systemSetting.upsert({
    where: { key: "WEB_PUSH_VAPID_KEYS" },
    create: {
      key: "WEB_PUSH_VAPID_KEYS",
      value: JSON.stringify(keys),
      description: "VAPID P-256 keys for Dexta device push notifications",
    },
    update: { value: JSON.stringify(keys) },
  });

  return keys;
}

export async function getUserPushSubscriptions(userId: string): Promise<WebPushSubscription[]> {
  const row = await prisma.systemSetting
    .findUnique({ where: { key: `PUSH_SUBS_${userId}` } })
    .catch(() => null);
  if (!row?.value) return [];
  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveUserPushSubscriptions(
  userId: string,
  subs: WebPushSubscription[]
): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: `PUSH_SUBS_${userId}` },
    create: {
      key: `PUSH_SUBS_${userId}`,
      value: JSON.stringify(subs),
      description: `Web Push device subscriptions for user ${userId}`,
    },
    update: { value: JSON.stringify(subs) },
  });
}

function createVapidAuthHeader(endpoint: string, vapid: VapidKeys): string {
  const url = new URL(endpoint);
  const audience = `${url.protocol}//${url.host}`;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;

  const header = toBase64Url(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = toBase64Url(
    Buffer.from(
      JSON.stringify({
        aud: audience,
        exp,
        sub: "mailto:no-reply@dextaafrica.com",
      })
    )
  );
  const unsigned = `${header}.${payload}`;
  const sig = crypto.sign("sha256", Buffer.from(unsigned), {
    key: vapid.privateKeyPem,
    dsaEncoding: "ieee-p1363",
  });
  return `vapid t=${unsigned}.${toBase64Url(sig)}, k=${vapid.publicKeyB64}`;
}

function hkdfExtractAndExpand(salt: Buffer, ikm: Buffer, info: Buffer, len: number): Buffer {
  const prk = crypto.createHmac("sha256", salt).update(ikm).digest();
  const t = crypto.createHmac("sha256", prk).update(Buffer.concat([info, Buffer.from([1])])).digest();
  return t.subarray(0, len);
}

function encryptRfc8291Payload(
  plainText: string,
  sub: WebPushSubscription
): Buffer {
  const clientPub = fromBase64Url(sub.keys.p256dh);
  const authSecret = fromBase64Url(sub.keys.auth);

  const serverEcdh = crypto.createECDH("prime256v1");
  serverEcdh.generateKeys();
  const serverPub = serverEcdh.getPublicKey();
  const sharedSecret = serverEcdh.computeSecret(clientPub);

  const salt = crypto.randomBytes(16);
  const keyInfo = Buffer.concat([
    Buffer.from("WebPush: info\0", "ascii"),
    clientPub,
    serverPub,
  ]);
  const ikm = hkdfExtractAndExpand(authSecret, sharedSecret, keyInfo, 32);

  const cek = hkdfExtractAndExpand(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0", "ascii"), 16);
  const nonce = hkdfExtractAndExpand(salt, ikm, Buffer.from("Content-Encoding: nonce\0", "ascii"), 12);

  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const padded = Buffer.concat([Buffer.from(plainText, "utf8"), Buffer.from([0x02])]);
  const encrypted = Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()]);

  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096, 0);
  const header = Buffer.concat([salt, rs, Buffer.from([serverPub.length]), serverPub]);
  return Buffer.concat([header, encrypted]);
}

export async function sendWebPushToUsers(
  userIds: string[],
  notification: { title: string; body: string; url: string; tag?: string }
): Promise<{ sent: number; failed: number }> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return { sent: 0, failed: 0 };

  const vapid = await getOrCreateVapidKeys();
  const payloadJson = JSON.stringify(notification);

  let sent = 0;
  let failed = 0;

  for (const uid of uniqueIds) {
    const subs = await getUserPushSubscriptions(uid);
    if (subs.length === 0) continue;

    const validSubs: WebPushSubscription[] = [];
    let changed = false;

    for (const sub of subs) {
      try {
        const bodyBuf = encryptRfc8291Payload(payloadJson, sub);
        const authHeader = createVapidAuthHeader(sub.endpoint, vapid);
        const res = await fetch(sub.endpoint, {
          method: "POST",
          headers: {
            Authorization: authHeader,
            "Content-Encoding": "aes128gcm",
            "Content-Type": "application/octet-stream",
            TTL: "86400",
          },
          body: new Uint8Array(bodyBuf),
        });
        if (res.status === 404 || res.status === 410) {
          changed = true;
          failed += 1;
          continue;
        }
        validSubs.push(sub);
        if (res.ok) sent += 1;
        else failed += 1;
      } catch {
        validSubs.push(sub);
        failed += 1;
      }
    }

    if (changed) {
      await saveUserPushSubscriptions(uid, validSubs);
    }
  }

  return { sent, failed };
}
