import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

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
};

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const formData = await req.formData();
    const file = formData.get("file");
    const channelId = String(formData.get("channelId") || "general").replace(/[^a-zA-Z0-9_-]/g, "");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Media file is required" }, { status: 400 });
    }
    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: "Media file exceeds 15MB limit" }, { status: 400 });
    }

    const baseMime = (file.type || "audio/webm").split(";")[0].trim().toLowerCase();
    const ext = ALLOWED_EXTENSIONS[baseMime] || "webm";
    const fileName = `${crypto.randomUUID()}.${ext}`;

    const mediaDir = path.join(process.cwd(), "data", "chat-media", channelId);
    fs.mkdirSync(mediaDir, { recursive: true });
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(path.join(mediaDir, fileName), buffer);

    const url = `/api/messages/media?channelId=${encodeURIComponent(channelId)}&file=${encodeURIComponent(fileName)}`;
    return NextResponse.json({ success: true, url, mimeType: baseMime, fileName });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to upload media" },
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

    // Verify channel exists when not a generic fallback
    const ch = await db.internalChannel.findUnique({ where: { id: channelId } }).catch(() => null);
    if (ch && ch.type === "DIRECT") {
      try {
        const participants: string[] = JSON.parse(ch.participantIds || "[]");
        if (!participants.includes(user.id)) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
      } catch {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const fullPath = path.join(process.cwd(), "data", "chat-media", channelId, file);
    if (!fs.existsSync(fullPath)) {
      return NextResponse.json({ error: "Media not found" }, { status: 404 });
    }

    const buf = fs.readFileSync(fullPath);
    const ext = path.extname(file).toLowerCase();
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
                : "audio/webm";

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to stream media" }, { status: 500 });
  }
}
