import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { canAccessChannel } from "@/lib/messages/access";
import { decryptVaultBuffer, encryptVaultBuffer } from "@/lib/hr/vault-crypto";

export const dynamic = "force-dynamic";

const db = prisma as any;

const ALLOWED_EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "video/webm": "webm",
  "video/mp4": "mp4",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/plain": "txt",
};

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const formData = await req.formData();
    const file = formData.get("file");
    const channelId = String(formData.get("channelId") || "").replace(/[^a-zA-Z0-9_-]/g, "");

    if (!file || !(file instanceof File) || !channelId) {
      return NextResponse.json({ error: "Media file and channelId are required" }, { status: 400 });
    }

    const ch = await db.internalChannel.findUnique({ where: { id: channelId } }).catch(() => null);
    if (!ch || !canAccessChannel(ch, user)) {
      return NextResponse.json({ error: "Forbidden: Channel access denied" }, { status: 403 });
    }

    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: "Media file exceeds 15MB limit" }, { status: 400 });
    }

    const baseMime = (file.type || "").split(";")[0].trim().toLowerCase();
    const ext = ALLOWED_EXTENSIONS[baseMime];
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported media file type." },
        { status: 400 }
      );
    }
    const fileName = `${crypto.randomUUID()}.${ext}.enc`;

    const mediaDir = path.join(process.cwd(), "data", "chat-media", channelId);
    fs.mkdirSync(mediaDir, { recursive: true });
    const plainBuffer = Buffer.from(await file.arrayBuffer());
    const encBuffer = encryptVaultBuffer(plainBuffer);
    fs.writeFileSync(path.join(mediaDir, fileName), encBuffer);

    const url = `/api/messages/media?channelId=${encodeURIComponent(channelId)}&file=${encodeURIComponent(fileName)}`;
    return NextResponse.json({ success: true, url, mimeType: baseMime, fileName });
  } catch (err: unknown) {
    console.error("POST /api/messages/media error:", err);
    return NextResponse.json(
      { error: "Failed to upload encrypted media" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const channelId = (req.nextUrl.searchParams.get("channelId") || "").replace(/[^a-zA-Z0-9_-]/g, "");
    const file = path.basename(req.nextUrl.searchParams.get("file") || "");
    if (!channelId || !file) {
      return NextResponse.json({ error: "channelId and file required" }, { status: 400 });
    }

    const ch = await db.internalChannel.findUnique({ where: { id: channelId } }).catch(() => null);
    if (!ch || !canAccessChannel(ch, user)) {
      return NextResponse.json({ error: "Forbidden: Channel access denied" }, { status: 403 });
    }

    const fullPath = path.join(process.cwd(), "data", "chat-media", channelId, file);
    if (!fs.existsSync(fullPath)) {
      return NextResponse.json({ error: "Media not found" }, { status: 404 });
    }

    const rawBuf = fs.readFileSync(fullPath);
    const plainBuf = file.endsWith(".enc") ? decryptVaultBuffer(rawBuf) : rawBuf;
    const baseName = file.endsWith(".enc") ? file.slice(0, -4) : file;
    const ext = path.extname(baseName).toLowerCase();
    const contentType =
      ext === ".mp3"
        ? "audio/mpeg"
        : ext === ".ogg"
          ? "audio/ogg"
          : ext === ".m4a"
            ? "audio/mp4"
            : ext === ".wav"
              ? "audio/wav"
              : ext === ".mp4"
                ? "video/mp4"
                : ext === ".png"
                  ? "image/png"
                  : ext === ".jpg"
                    ? "image/jpeg"
                    : ext === ".webp"
                      ? "image/webp"
                      : ext === ".gif"
                        ? "image/gif"
                        : ext === ".pdf"
                          ? "application/pdf"
                          : ext === ".txt"
                            ? "text/plain"
                            : ext === ".webm"
                              ? "audio/webm"
                              : "application/octet-stream";

    return new NextResponse(new Uint8Array(plainBuf), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "Pragma": "no-cache",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to stream encrypted media" }, { status: 500 });
  }
}
