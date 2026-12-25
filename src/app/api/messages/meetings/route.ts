import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getChannelChatMeta, saveChannelChatMeta } from "@/lib/messages/assistant";
import { canAccessChannel } from "@/lib/messages/access";
import { sendEmail } from "@/lib/email/dispatcher";
import {
  renderDextaEmailFooter,
  renderDextaEmailHeader,
  resolveEmailAssetOrigin,
} from "@/lib/hr/email-brand";
import { signMeetingRsvpToken } from "@/lib/messages/access";
import { sendWebPushToUsers } from "@/lib/notifications/web-push";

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
  agenda?: string;
  hostId: string;
  hostName: string;
  channelId?: string | null;
  invitedUserIds?: string[];
  rsvps?: Record<string, { userId: string; name: string; status: string; respondedAt: string }>;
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

function isUserAllowedInRoom(room: RoomState, userId: string): boolean {
  if (room.hostId === userId) return true;
  if (Array.isArray(room.invitedUserIds) && room.invitedUserIds.length > 0) {
    return room.invitedUserIds.includes(userId);
  }
  return true;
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

    if (!isUserAllowedInRoom(room, user.id)) {
      return NextResponse.json(
        { error: "Forbidden: You were not invited to this private meeting room." },
        { status: 403 }
      );
    }

    const now = Date.now();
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
        agenda: room.agenda || "",
        hostId: room.hostId,
        hostName: room.hostName,
        invitedCount: room.invitedUserIds?.length || 0,
        rsvps: Object.values(room.rsvps || {}),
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
      if (!room || !isUserAllowedInRoom(room, user.id)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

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

    const roomId = `dxt-meet-${crypto.randomBytes(4).toString("hex")}`;
    const title = String(body.title || "Dexta Africa Video Meeting").trim();
    const agenda = String(body.agenda || "").trim();
    const channelId = body.channelId ? String(body.channelId) : null;
    const callMode = body.callMode === "AUDIO" ? "AUDIO" : "VIDEO";
    const invitedUserIds: string[] = Array.isArray(body.invitedUserIds)
      ? Array.from(new Set(body.invitedUserIds.map((id: unknown) => String(id)).filter(Boolean)))
      : [];

    if (channelId) {
      const ch = await db.internalChannel.findUnique({ where: { id: channelId } }).catch(() => null);
      if (!ch || !canAccessChannel(ch, user)) {
        return NextResponse.json({ error: "Forbidden: Channel access denied" }, { status: 403 });
      }
    }

    const room: RoomState = {
      roomId,
      title,
      agenda,
      hostId: user.id,
      hostName: user.fullName || user.email,
      channelId,
      invitedUserIds: invitedUserIds.length > 0 ? Array.from(new Set([user.id, ...invitedUserIds])) : [],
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

    // Notify all invited staff members (in-app notification + Dexta-branded email)
    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      (process.env.NODE_ENV !== "production" ? req.headers.get("origin") : null) ||
      "http://ops.localhost:3000";
    const cleanOrigin = origin.replace(/\/+$/, "");
    const fullJoinUrl = `${cleanOrigin}${joinUrl}`;
    const emailOrigin = resolveEmailAssetOrigin(cleanOrigin);

    if (invitedUserIds.length > 0) {
      const invitedUsers = await prisma.user.findMany({
        where: { id: { in: invitedUserIds.filter((id) => id !== user.id) }, status: "ACTIVE" },
        select: { id: true, email: true, fullName: true },
      });

      for (const inv of invitedUsers) {
        const rsvpToken = signMeetingRsvpToken(roomId, inv.id);
        const acceptUrl = `${cleanOrigin}/api/messages/meetings/rsvp?token=${encodeURIComponent(rsvpToken)}&response=ACCEPTED`;
        const tentativeUrl = `${cleanOrigin}/api/messages/meetings/rsvp?token=${encodeURIComponent(rsvpToken)}&response=TENTATIVE`;
        const declineUrl = `${cleanOrigin}/api/messages/meetings/rsvp?token=${encodeURIComponent(rsvpToken)}&response=DECLINED`;

        await db.dashboardNotification
          .create({
            data: {
              userId: inv.id,
              department: "ALL",
              title: `Meeting Invite: ${title}`,
              message: `${user.fullName || user.email} invited you to join a live ${callMode.toLowerCase()} meeting.`,
              type: "INTERNAL_MESSAGE",
              link: joinUrl,
              isRead: false,
            },
          })
          .catch(() => {});

        await sendEmail({
          to: inv.email,
          subject: `Meeting Invite: ${title} — Dexta Africa`,
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden; color: #18181b;">
              ${renderDextaEmailHeader({
                origin: emailOrigin,
                eyebrow: "DEXTA AFRICA LIMITED • LIVE MEETING INVITE",
                title,
              })}
              <div style="padding: 24px 26px; font-size: 14px; line-height: 1.7; color: #3f3f46;">
                <p style="margin: 0 0 12px;">Hello <strong>${inv.fullName}</strong>,</p>
                <p style="margin: 0 0 12px;"><strong>${user.fullName || user.email}</strong> has invited you to a live ${callMode.toLowerCase()} meeting on the Dexta Africa Portal.</p>
                ${agenda ? `<p style="margin: 0 0 16px;"><strong>Agenda:</strong> ${agenda}</p>` : ""}
                <p style="margin: 18px 0 14px;">
                  <a href="${fullJoinUrl}" style="display: inline-block; background: #ed2618; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 12px 22px; border-radius: 10px;">
                    Join Live Meeting Room
                  </a>
                </p>
                <p style="margin: 0 0 8px; font-size: 12px; font-weight: 700; color: #18181b;">Respond to this invite (RSVP):</p>
                <div>
                  <a href="${acceptUrl}" style="display: inline-block; background: #10b981; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 12px; padding: 8px 14px; border-radius: 8px; margin-right: 6px;">Accept</a>
                  <a href="${tentativeUrl}" style="display: inline-block; background: #f59e0b; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 12px; padding: 8px 14px; border-radius: 8px; margin-right: 6px;">Tentative</a>
                  <a href="${declineUrl}" style="display: inline-block; background: #71717a; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 12px; padding: 8px 14px; border-radius: 8px;">Decline</a>
                </div>
              </div>
              ${renderDextaEmailFooter()}
            </div>
          `,
          includeBulkHeaders: false,
        }).catch(() => {});
      }

      await sendWebPushToUsers(
        invitedUsers.map((i) => i.id),
        {
          title: `Meeting Invite: ${title}`,
          body: `${user.fullName || user.email} invited you to a live ${callMode.toLowerCase()} meeting. Tap to sign in & join.`,
          url: joinUrl,
          tag: `meeting-${roomId}`,
        }
      ).catch(() => {});
    }

    return NextResponse.json(
      { success: true, roomId, joinUrl, title, notifiedCount: invitedUserIds.length },
      { status: 201 }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to manage meeting" },
      { status: 500 }
    );
  }
}
