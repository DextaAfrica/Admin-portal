import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { canAccessChannel } from "@/lib/messages/access";
import { decryptVaultText, encryptVaultText } from "@/lib/hr/vault-crypto";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

const db = prisma as any;

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const channelId = req.nextUrl.searchParams.get("channelId");
    const mode = req.nextUrl.searchParams.get("mode") || "encrypted";

    const allChannels = await db.internalChannel.findMany({ orderBy: { createdAt: "asc" } });
    const authorized = allChannels.filter((ch: any) =>
      channelId ? ch.id === channelId && canAccessChannel(ch, user) : canAccessChannel(ch, user)
    );

    if (channelId && authorized.length === 0) {
      return NextResponse.json({ error: "Forbidden or channel not found" }, { status: 403 });
    }

    const exportPayload = [];
    for (const ch of authorized) {
      const msgs = await db.internalMessage.findMany({
        where: { channelId: ch.id },
        orderBy: { createdAt: "asc" },
      });
      exportPayload.push({
        channelId: ch.id,
        name: ch.name,
        type: ch.type,
        department: ch.department,
        messages: msgs.map((m: any) => ({
          id: m.id,
          senderName: m.senderName,
          senderDepartment: m.senderDepartment,
          priority: m.priority,
          body: m.body?.startsWith("enc:v1:") ? decryptVaultText(m.body, m.body) : m.body,
          createdAt: m.createdAt,
        })),
      });
    }

    const jsonString = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        exportedBy: user.email,
        channelCount: exportPayload.length,
        channels: exportPayload,
      },
      null,
      2
    );
    const sha256 = crypto.createHash("sha256").update(jsonString).digest("hex");

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "INTERNAL_CHAT_BACKUP_EXPORTED",
      entity: "InternalChannel",
      entityId: channelId || "ALL",
      metadata: { mode, channelCount: exportPayload.length, sha256 },
    }).catch(() => {});

    if (mode === "json") {
      return new NextResponse(jsonString, {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="dexta-chat-backup-${new Date().toISOString().slice(0, 10)}.json"`,
          "X-Backup-SHA256": sha256,
        },
      });
    }

    const encryptedEnvelope = JSON.stringify(
      {
        format: "DEXTA_E2E_CHAT_BACKUP_V1",
        cipher: "AES-256-GCM",
        sha256,
        exportedAt: new Date().toISOString(),
        payload: encryptVaultText(jsonString),
      },
      null,
      2
    );

    return new NextResponse(encryptedEnvelope, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="dexta-chat-backup-${new Date().toISOString().slice(0, 10)}.dextabak"`,
        "X-Backup-SHA256": sha256,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to export chat backup" },
      { status: 500 }
    );
  }
}
