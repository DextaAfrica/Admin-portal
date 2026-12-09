import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import {
  s3Client,
  activeBucketName,
  storageProvider,
  resolvePublicAssetUrl,
} from "@/lib/storage/s3";
import path from "path";

const EXT_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".csv": "text/csv",
  ".txt": "text/plain",
};

async function syncR2ObjectsToDatabase(uploaderId: string) {
  if (!s3Client || storageProvider === "local") return;
  try {
    const res = await s3Client.send(
      new ListObjectsV2Command({
        Bucket: activeBucketName,
        MaxKeys: 200,
      })
    );
    const contents = res.Contents || [];
    for (const obj of contents) {
      const key = obj.Key;
      if (!key || key.endsWith("/")) continue;
      const existing = await prisma.storageAsset.findUnique({ where: { key } }).catch(() => null);
      if (existing) continue;

      const fileName = path.basename(key);
      const ext = path.extname(fileName).toLowerCase();
      const folder = key.includes("/") ? key.split("/")[0] || "general" : "general";
      await prisma.storageAsset
        .create({
          data: {
            bucket: activeBucketName,
            key,
            fileName,
            fileSize: Number(obj.Size || 0),
            mimeType: EXT_MIME[ext] || "application/octet-stream",
            url: resolvePublicAssetUrl(key),
            folder,
            uploadedById: uploaderId,
          },
        })
        .catch(() => {});
    }
  } catch (err) {
    console.warn("[Storage Assets] R2 bucket sync skipped:", err);
  }
}

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const folder = searchParams.get("folder");
    const scope = searchParams.get("scope"); // "mine" | "all"
    const kind = searchParams.get("kind"); // "image" | "pdf" | "all"
    const search = searchParams.get("search")?.trim();
    const shouldSync = searchParams.get("sync") !== "0";

    if (shouldSync) {
      await syncR2ObjectsToDatabase(user.id);
    }

    const where: any = {};

    if (kind === "image") {
      where.mimeType = { startsWith: "image/" };
    } else if (kind === "pdf") {
      where.mimeType = "application/pdf";
    }

    if (scope === "mine") {
      where.uploadedById = user.id;
    }

    if (folder && folder !== "all") {
      if (folder === "personal") {
        where.uploadedById = user.id;
        where.folder = "personal";
      } else {
        where.folder = folder;
      }
    }

    if (search) {
      where.OR = [
        { fileName: { contains: search } },
        { folder: { contains: search } },
        { key: { contains: search } },
      ];
    }

    let assets: any[] = [];
    let totalFiles = 0;
    let totalBytes = 0;
    let myFilesCount = 0;
    let myFilesBytes = 0;

    try {
      assets = await prisma.storageAsset.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: {
          uploader: {
            select: { fullName: true, email: true },
          },
        },
      });

      const [totalAggregate, myAggregate] = await Promise.all([
        prisma.storageAsset.aggregate({
          _sum: { fileSize: true },
          _count: { id: true },
        }),
        prisma.storageAsset.aggregate({
          where: { uploadedById: user.id },
          _sum: { fileSize: true },
          _count: { id: true },
        }),
      ]);

      totalFiles = totalAggregate._count.id || 0;
      totalBytes = totalAggregate._sum.fileSize || 0;
      myFilesCount = myAggregate._count.id || 0;
      myFilesBytes = myAggregate._sum.fileSize || 0;
    } catch {
      // Self-heal table if not exists
      try {
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "StorageAsset" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "bucket" TEXT NOT NULL,
            "key" TEXT NOT NULL,
            "fileName" TEXT NOT NULL,
            "fileSize" INTEGER NOT NULL,
            "mimeType" TEXT NOT NULL,
            "url" TEXT NOT NULL,
            "folder" TEXT NOT NULL DEFAULT 'general',
            "uploadedById" TEXT,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "StorageAsset_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
          );
        `);
      } catch {
        // ignore
      }
    }

    return NextResponse.json({
      assets,
      stats: {
        totalFiles,
        totalBytes,
        myFilesCount,
        myFilesBytes,
      },
    });
  } catch (err: unknown) {
    console.error("Storage assets error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load assets" },
      { status: 500 }
    );
  }
}
