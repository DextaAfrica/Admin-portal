import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { s3Client, activeBucketName, storageProvider } from "@/lib/storage/s3";
import {
  decryptStoragePayload,
  isEncryptedStoragePayload,
  isStorageVaultUnlocked,
} from "@/lib/storage/vault-encryption";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import fs from "fs";
import path from "path";

// MIME type mapping for high-performance streaming
const MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".csv": "text/csv",
  ".txt": "text/plain",
};

/**
 * Public Asset Delivery Proxy
 * Serves Cloudflare R2 / AWS S3 assets directly to browsers and email clients
 * with immutable edge caching, eliminating private S3 authorization errors.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const key = searchParams.get("key");

    if (!key) {
      return NextResponse.json({ error: "Missing asset key" }, { status: 400 });
    }

    const cleanKey = key.replace(/^\/+/, "");
    if (!cleanKey || cleanKey.includes("..") || cleanKey.includes("\\")) {
      return NextResponse.json({ error: "Invalid asset key" }, { status: 400 });
    }
    const ext = path.extname(cleanKey).toLowerCase();
    const defaultMime = MIME_MAP[ext] || "application/octet-stream";
    const sandboxHeader: Record<string, string> =
      ext === ".svg" || ext === ".pdf"
        ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" }
        : {};

    // 1. Fetch from Cloudflare R2 / AWS S3
    if (s3Client && storageProvider !== "local") {
      try {
        const command = new GetObjectCommand({
          Bucket: activeBucketName,
          Key: cleanKey,
        });

        const response = await s3Client.send(command);
        if (response.Body) {
          const byteArray = await response.Body.transformToByteArray();
          const rawBuf = Buffer.from(byteArray);
          const isEncrypted = isEncryptedStoragePayload(rawBuf);
          if (isEncrypted) {
            const { user } = await getCurrentSession();
            if (!user) {
              return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
            }
            if (!isStorageVaultUnlocked(req, user.id)) {
              return NextResponse.json({ error: "Vault locked. Unlock with Email OTP." }, { status: 403 });
            }
          }
          const buffer = isEncrypted ? decryptStoragePayload(rawBuf) : rawBuf;
          const mimeType = isEncrypted ? defaultMime : response.ContentType || defaultMime;

          return new NextResponse(new Uint8Array(buffer), {
            status: 200,
            headers: {
              "Content-Type": mimeType,
              "Content-Length": String(buffer.length),
              "Cache-Control": isEncrypted
                ? "private, no-store, no-cache, must-revalidate"
                : "public, max-age=31536000, immutable",
              "X-Content-Type-Options": "nosniff",
              "Access-Control-Allow-Origin": isEncrypted ? "null" : "*",
              ...sandboxHeader,
            },
          });
        }
      } catch (s3Err) {
        console.warn(`[Storage Proxy] Remote R2 fetch failed for '${cleanKey}', trying local:`, s3Err);
      }
    }

    // 2. Fallback to Local Disk Storage
    const candidateDirs = [
      path.join(process.cwd(), "public", "uploads"),
      path.join(process.cwd(), "data", "uploads"),
    ];
    for (const rootDir of candidateDirs) {
      const resolvedPath = path.resolve(rootDir, cleanKey);
      if (resolvedPath.startsWith(rootDir + path.sep) && fs.existsSync(resolvedPath)) {
        const rawBuf = fs.readFileSync(resolvedPath);
        const isEncrypted = isEncryptedStoragePayload(rawBuf);
        if (isEncrypted) {
          const { user } = await getCurrentSession();
          if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
          }
          if (!isStorageVaultUnlocked(req, user.id)) {
            return NextResponse.json({ error: "Vault locked. Unlock with Email OTP." }, { status: 403 });
          }
        }
        const fileBuffer = isEncrypted ? decryptStoragePayload(rawBuf) : rawBuf;
        return new NextResponse(new Uint8Array(fileBuffer), {
          status: 200,
          headers: {
            "Content-Type": defaultMime,
            "Content-Length": String(fileBuffer.length),
            "Cache-Control": isEncrypted
              ? "private, no-store, no-cache, must-revalidate"
              : "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
            "Access-Control-Allow-Origin": "*",
            ...sandboxHeader,
          },
        });
      }
    }

    return NextResponse.json({ error: "File not found" }, { status: 404 });
  } catch (err: unknown) {
    console.error("[Storage Proxy] Error streaming asset:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to stream asset" },
      { status: 500 }
    );
  }
}
