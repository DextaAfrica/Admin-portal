import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { s3Client, activeBucketName, storageProvider, getPresignedDownloadUrl } from "@/lib/storage/s3";
import {
  decryptStoragePayload,
  isEncryptedStoragePayload,
  isStorageVaultUnlocked,
} from "@/lib/storage/vault-encryption";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import fs from "fs";
import path from "path";

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Asset ID is required" }, { status: 400 });
    }

    const asset = await prisma.storageAsset.findUnique({
      where: { id },
      include: {
        uploader: { select: { fullName: true, email: true } },
      },
    });

    if (!asset) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    // Log the download event for zero-trust security audit trails
    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "ASSET_DOWNLOADED",
      entity: "StorageAsset",
      entityId: asset.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { key: asset.key, fileName: asset.fileName, fileSize: asset.fileSize },
    });

    // 1. Cloudflare R2 / AWS S3 Cloud Storage (fetch & decrypt if encrypted)
    if (s3Client && storageProvider !== "local") {
      try {
        const command = new GetObjectCommand({
          Bucket: activeBucketName,
          Key: asset.key,
        });
        const response = await s3Client.send(command);
        if (response.Body) {
          const byteArray = await response.Body.transformToByteArray();
          const rawBuf = Buffer.from(byteArray);
          const isEncrypted = isEncryptedStoragePayload(rawBuf);
          if (isEncrypted && !isStorageVaultUnlocked(req, user.id)) {
            return NextResponse.json(
              { error: "Document Vault is locked. Verify your Email OTP to decrypt and download." },
              { status: 403 }
            );
          }
          const finalBuf = isEncrypted ? decryptStoragePayload(rawBuf) : rawBuf;

          if (!isEncrypted && searchParams.get("redirect") === "false") {
            const presignedUrl = await getPresignedDownloadUrl({
              key: asset.key,
              expiresInSeconds: 300,
            });
            return NextResponse.json({
              success: true,
              downloadUrl: presignedUrl,
              fileName: asset.fileName,
              fileSize: asset.fileSize,
              mimeType: asset.mimeType,
            });
          }

          return new NextResponse(new Uint8Array(finalBuf), {
            headers: {
              "Content-Disposition": `attachment; filename="${encodeURIComponent(asset.fileName)}"`,
              "Content-Type": asset.mimeType || "application/octet-stream",
              "Content-Length": String(finalBuf.length),
              "X-Content-Type-Options": "nosniff",
              "Cache-Control": isEncrypted ? "private, no-store, no-cache, must-revalidate" : "private, max-age=300",
            },
          });
        }
      } catch (s3Err) {
        console.error("S3 download/decryption error:", s3Err);
      }
    }

    // 2. Server Disk Storage Streaming Fallback (decrypt if encrypted, with path-traversal containment)
    const cleanKey = asset.key.replace(/^\/+/, "");
    const candidateRoots = [
      path.resolve(process.cwd(), "public", "uploads"),
      path.resolve(process.cwd(), "data", "uploads"),
    ];

    for (const rootDir of candidateRoots) {
      const localFilePath = path.resolve(rootDir, cleanKey);
      if (!localFilePath.startsWith(rootDir + path.sep)) {
        continue;
      }
      if (fs.existsSync(localFilePath)) {
        const rawBuf = fs.readFileSync(localFilePath);
        const isEncrypted = isEncryptedStoragePayload(rawBuf);
        if (isEncrypted && !isStorageVaultUnlocked(req, user.id)) {
          return NextResponse.json(
            { error: "Document Vault is locked. Verify your Email OTP to decrypt and download." },
            { status: 403 }
          );
        }
        const fileBuffer = isEncrypted ? decryptStoragePayload(rawBuf) : rawBuf;
        return new NextResponse(new Uint8Array(fileBuffer), {
          headers: {
            "Content-Disposition": `attachment; filename="${encodeURIComponent(asset.fileName)}"`,
            "Content-Type": asset.mimeType || "application/octet-stream",
            "Content-Length": String(fileBuffer.length),
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": isEncrypted ? "private, no-store, no-cache, must-revalidate" : "private, max-age=300",
          },
        });
      }
    }

    // 3. Fallback: If asset URL is a public CDN link
    if (asset.url.startsWith("http")) {
      return NextResponse.redirect(asset.url);
    }

    return NextResponse.json({ error: "Storage file data unavailable" }, { status: 404 });
  } catch (err: unknown) {
    console.error("Download error:", err);
    return NextResponse.json(
      { error: "Failed to download asset" },
      { status: 500 }
    );
  }
}
