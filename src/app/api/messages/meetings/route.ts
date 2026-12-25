import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getChannelChatMeta, saveChannelChatMeta } from "@/lib/messages/assistant";

export const dynamic = "force-dynamic";

const db = prisma as any;

interface RoomSignal {
  id: string;
  fromUserId: string;
  toUserId?: string;
  type: "offer" | "answer" | "ice";
  payload: unknown;
  at: number;
}

interface RoomState {
  roomId: string;
  title: string;
  hostId: string;
  hostName: string;
  channelId?: string | null;
  createdAt: string;
  participants: Record<string, { userId: string; name: string; department: string; lastSeen: number }>;
  signals: RoomSignal[];
}

async function getRoom(roomId: string): Promise<RoomState | null> {
  const row = await prisma.systemSetting
    .findUnique({ where: { key: `MEET_ROOM_${roomId}` } })
    .catch(() => null);
  if (!row?.value) return null;
  try {
    return JSON.parse(row.value) as RoomState;
  } catch {
    return null;
  }
}

async function saveRoom(room: RoomState): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: `MEET_ROOM_${room.roomId}` },
    create: {
      key: `MEET_ROOM_${room.roomId}`,
      value: JSON.stringify(room),
      description: `Dexta Video Meeting Room ${room.title}`,
    },
    update: { value: JSON.stringify(room) },
  });
}

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const roomId = (req.nextUrl.searchParams.get("roomId") || "").replace(/[^a-zA-Z0-9_-]/g, "");
    if (!roomId) return NextResponse.json({ error: "roomId required" }, { status: 400 });

    let room = await getRoom(roomId);
    if (!room) {
      room = {
        roomId,
        title: "Dexta Africa Instant Meeting",
        hostId: user.id,
        hostName: user.fullName || user.email,
        createdAt: new Date().toISOString(),
        participants: {},
        signals: [],
      };
    }

    const now = Date.now();
    // Prune stale participants (>20s) and old signals (>30s)
    const activeParticipants: RoomState["participants"] = {};
    for (const [uid, p] of Object.entries(room.participants || {})) {
      if (now - p.lastSeen < 20_000) activeParticipants[uid] = p;
    }
    activeParticipants[user.id] = {
      userId: user.id,
      name: user.fullName || user.email,
      department: user.department || "STAFF",
      lastSeen: now,
    };

    const recentSignals = (room.signals || []).filter((s) => now - s.at < 30_000);
    room.participants = activeParticipants;
    room.signals = recentSignals;
    await saveRoom(room);

    const signalsForMe = recentSignals.filter(
      (s) => s.fromUserId !== user.id && (!s.toUserId || s.toUserId === user.id)
    );

    return NextResponse.json({
      room: {
        roomId: room.roomId,
        title: room.title,
        hostId: room.hostId,
        hostName: room.hostName,
        createdAt: room.createdAt,
        participants: Object.values(activeParticipants),
      },
      currentUserId: user.id,
      signals: signalsForMe,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load meeting room" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const action = String(body.action || "create");

    if (action === "signal") {
      const roomId = String(body.roomId || "").replace(/[^a-zA-Z0-9_-]/g, "");
      const room = await getRoom(roomId);
      if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });

      const now = Date.now();
      room.signals = [
        ...(room.signals || []).filter((s) => now - s.at < 30_000),
        {
          id: crypto.randomUUID(),
          fromUserId: user.id,
          toUserId: body.toUserId ? String(body.toUserId) : undefined,
          type: body.type,
          payload: body.payload,
          at: now,
        },
      ];
      await saveRoom(room);
      return NextResponse.json({ success: true });
    }

    if (action === "leave") {
      const roomId = String(body.roomId || "").replace(/[^a-zA-Z0-9_-]/g, "");
      const room = await getRoom(roomId);
      if (room && room.participants[user.id]) {
        delete room.participants[user.id];
        await saveRoom(room);
      }
      return NextResponse.json({ success: true });
    }

    // Create a new video meeting & post invite card to channel/DM if channelId provided
    const roomId = `dxt-meet-${crypto.randomBytes(4).toString("hex")}`;
    const title = String(body.title || "Dexta Africa Video Meeting").trim();
    const channelId = body.channelId ? String(body.channelId) : null;
    const callMode = body.callMode === "AUDIO" ? "AUDIO" : "VIDEO";

    const room: RoomState = {
      roomId,
      title,
      hostId: user.id,
      hostName: user.fullName || user.email,
      channelId,
      createdAt: new Date().toISOString(),
      participants: {
        [user.id]: {
          userId: user.id,
          name: user.fullName || user.email,
          department: user.department || "STAFF",
          lastSeen: Date.now(),
        },
      },
      signals: [],
    };
    await saveRoom(room);

    const joinUrl = `/meetings/${roomId}`;
    if (channelId) {
      const msg = await db.internalMessage.create({
        data: {
          channelId,
          senderId: user.id,
          senderName: user.fullName || user.email,
          senderDepartment: (user.department || "OPERATIONS").toUpperCase(),
          senderRole: (user.role || "STAFF").toUpperCase(),
          body: `${user.fullName || "A colleague"} started a live ${callMode === "AUDIO" ? "Voice" : "Video"} Meeting: "${title}"`,
          priority: "NORMAL",
          readByIds: JSON.stringify([user.id]),
        },
      });
      const meta = await getChannelChatMeta(channelId);
      meta.attachments = meta.attachments || {};
      meta.attachments[msg.id] = {
        type: "MEETING",
        url: joinUrl,
        roomId,
        title,
        callMode,
      };
      await saveChannelChatMeta(channelId, meta);
    }

    return NextResponse.json({ success: true, roomId, joinUrl, title }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to manage meeting" },
      { status: 500 }
    );
  }
}
