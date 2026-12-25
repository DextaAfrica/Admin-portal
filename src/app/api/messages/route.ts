import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { ensureEnterpriseSchema } from "@/lib/enterprise/schema";
import { recordVerifiedWorkAction } from "@/lib/telemetry/work-monitor";
import { logAuditEvent } from "@/lib/auth/audit";
import {
  generateDextaBotReply,
  getChannelChatMeta,
  saveChannelChatMeta,
} from "@/lib/messages/assistant";
import { syncUsersAndEmployeeProfiles } from "@/lib/hr/profile-sync";
import { canAccessChannel } from "@/lib/messages/access";
import { decryptVaultText, encryptVaultText } from "@/lib/hr/vault-crypto";
import { sendWebPushToUsers } from "@/lib/notifications/web-push";

function decodeMessageBody(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.startsWith("enc:v1:") ? decryptVaultText(raw, raw) : raw;
}

export const dynamic = "force-dynamic";

const db = prisma as any;

const DEFAULT_CHANNELS = [
  { slug: "general", name: "General Dispatch", type: "GENERAL", department: "ALL", description: "Company-wide announcements & cross-team coordination" },
  { slug: "executive", name: "Executive Command", type: "EXECUTIVE", department: "EXECUTIVE", description: "MD/CEO & Executive Directorate leadership channel" },
  { slug: "finance", name: "Finance & Treasury", type: "DEPARTMENT", department: "FINANCE", description: "Treasury inflows, disbursements & ledger coordination" },
  { slug: "operations", name: "Operations & Field", type: "DEPARTMENT", department: "OPERATIONS", description: "Site execution, logistics & GM operations" },
  { slug: "hr", name: "People & Culture (HR)", type: "DEPARTMENT", department: "HR", description: "Workforce onboarding, leaves & staff welfare" },
  { slug: "crm", name: "Commercial & CRM", type: "DEPARTMENT", department: "CRM", description: "Client follow-ups, deal closing & pipeline updates" },
  { slug: "it-support", name: "IT Infrastructure & Helpdesk", type: "DEPARTMENT", department: "IT", description: "Account recovery, MFA & systems support" },
];

async function ensureDefaultChannels(user?: { id: string; fullName?: string | null }) {
  await ensureEnterpriseSchema();
  for (const ch of DEFAULT_CHANNELS) {
    try {
      await db.internalChannel.upsert({
        where: { slug: ch.slug },
        update: {},
        create: ch,
      });
    } catch {}
  }
  if (user?.id) {
    try {
      await db.internalChannel.upsert({
        where: { slug: `bot-${user.id}` },
        update: {},
        create: {
          slug: `bot-${user.id}`,
          name: "Dexta AI Assistant",
          type: "DIRECT",
          department: "AI",
          participantIds: JSON.stringify([user.id]),
          description: "Smart HR, Payroll, Attendance & Operations Assistant",
        },
      });
    } catch {}
  }
}

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await Promise.all([ensureDefaultChannels(user), syncUsersAndEmployeeProfiles()]);

    const { searchParams } = new URL(req.url);
    const channelId = searchParams.get("channelId");

    const allChannels = await db.internalChannel.findMany({
      orderBy: { createdAt: "asc" },
    });

    const authorizedChannels = allChannels.filter((ch: any) => canAccessChannel(ch, user));

    // Attach unreadCount and lastMessage preview for each authorized channel
    const channelsWithMeta = await Promise.all(
      authorizedChannels.map(async (ch: any) => {
        const recent = await db.internalMessage.findMany({
          where: { channelId: ch.id },
          orderBy: { createdAt: "desc" },
          take: 30,
          select: { id: true, body: true, senderName: true, createdAt: true, readByIds: true, priority: true },
        });
        let unreadCount = 0;
        for (const m of recent) {
          try {
            const readIds: string[] = JSON.parse(m.readByIds || "[]");
            if (!readIds.includes(user.id)) unreadCount++;
          } catch {}
        }
        const latest = recent[0] || null;
        return {
          ...ch,
          unreadCount,
          lastMessage: latest
            ? {
                body: decodeMessageBody(latest.body),
                senderName: latest.senderName,
                createdAt: latest.createdAt,
                priority: latest.priority,
              }
            : null,
        };
      })
    );

    // Fetch messages for requested channel (or first authorized channel)
    const activeChannel =
      channelsWithMeta.find((c: any) => c.id === channelId) || channelsWithMeta[0] || null;

    let messages: any[] = [];
    let channelMeta: any = null;
    if (activeChannel) {
      const [rawMessages, meta] = await Promise.all([
        db.internalMessage.findMany({
          where: { channelId: activeChannel.id },
          orderBy: { createdAt: "asc" },
          take: 100,
        }),
        getChannelChatMeta(activeChannel.id),
      ]);
      messages = rawMessages.map((m: any) => ({
        ...m,
        body: decodeMessageBody(m.body),
      }));
      channelMeta = meta;
    }

    // Colleagues list for Direct Messaging (privacy-safe: internal active staff synced with EmployeeProfile)
    const [rawColleagues, empProfiles] = await Promise.all([
      prisma.user.findMany({
        where: {
          status: "ACTIVE",
          id: { not: user.id },
          role: { notIn: ["CLIENT", "INVESTOR", "PARTNER"] },
          primaryWorkspace: { not: "client" },
        },
        select: { id: true, email: true, fullName: true, department: true, jobTitle: true },
        orderBy: { fullName: "asc" },
      }),
      prisma.employeeProfile.findMany({
        select: { userId: true, workEmail: true, employeeNumber: true, jobTitle: true, department: true },
      }),
    ]);

    const empByUserId = new Map(empProfiles.filter((e) => e.userId).map((e) => [e.userId!, e]));
    const empByEmail = new Map(empProfiles.map((e) => [e.workEmail.toLowerCase(), e]));

    const colleagues = rawColleagues.map((u) => {
      const emp = empByUserId.get(u.id) || empByEmail.get(u.email.toLowerCase());
      return {
        id: u.id,
        fullName: u.fullName,
        department: emp?.department || u.department,
        jobTitle: emp?.jobTitle || u.jobTitle,
        employeeNumber: emp?.employeeNumber || null,
      };
    });

    return NextResponse.json({
      currentUserId: user.id,
      currentUserDepartment: user.department,
      channels: channelsWithMeta,
      activeChannelId: activeChannel?.id || null,
      messages,
      channelMeta,
      colleagues,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load messages" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await Promise.all([ensureDefaultChannels(user), syncUsersAndEmployeeProfiles()]);

    const body = await req.json();
    const { channelId, recipientUserId, messageBody, priority = "NORMAL", replyTo, attachment } = body;

    if (!messageBody?.trim() && !attachment) {
      return NextResponse.json({ error: "Message text or attachment is required" }, { status: 400 });
    }

    let targetChannel: any = null;

    if (recipientUserId) {
      // Create or reuse Direct Message channel (full UUIDs to prevent collisions)
      const pair = [user.id, recipientUserId].sort();
      const dmSlug = `dm-${pair[0]}--${pair[1]}`;
      const recipient = await prisma.user.findUnique({
        where: { id: recipientUserId },
        select: { id: true, fullName: true, department: true },
      });
      if (!recipient) {
        return NextResponse.json({ error: "Recipient not found" }, { status: 404 });
      }
      targetChannel = await db.internalChannel.upsert({
        where: { slug: dmSlug },
        update: {},
        create: {
          slug: dmSlug,
          name: `${user.fullName} ↔ ${recipient.fullName}`,
          type: "DIRECT",
          department: null,
          participantIds: JSON.stringify(pair),
          description: "Encrypted Direct Message Thread",
        },
      });
    } else if (channelId) {
      targetChannel = await db.internalChannel.findUnique({ where: { id: channelId } });
    }

    if (!targetChannel || !canAccessChannel(targetChannel, user)) {
      return NextResponse.json({ error: "Forbidden: Channel access denied" }, { status: 403 });
    }

    const plainBody =
      (messageBody || "").trim() || (attachment?.type === "VOICE" ? "Voice Note" : "Media Attachment");

    const msg = await db.internalMessage.create({
      data: {
        channelId: targetChannel.id,
        senderId: user.id,
        senderName: user.fullName || user.email,
        senderDepartment: (user.department || "OPERATIONS").toUpperCase(),
        senderRole: (user.role || "STAFF").toUpperCase(),
        body: encryptVaultText(plainBody),
        priority: String(priority).toUpperCase(),
        readByIds: JSON.stringify([user.id]),
      },
    });

    const meta = await getChannelChatMeta(targetChannel.id);
    if (replyTo && replyTo.id && replyTo.body) {
      meta.replies[msg.id] = {
        id: String(replyTo.id),
        senderName: String(replyTo.senderName || "Colleague"),
        body: String(replyTo.body).slice(0, 140),
      };
    }
    if (attachment && attachment.url) {
      meta.attachments = meta.attachments || {};
      meta.attachments[msg.id] = attachment;
    }
    delete meta.typing[user.id];
    await saveChannelChatMeta(targetChannel.id, meta);

    let botMessage: any = null;
    const isBotChannel = String(targetChannel.slug || "").startsWith("bot-");
    const mentionsBot = /@dexta\b/i.test(messageBody);
    if (isBotChannel || mentionsBot) {
      const botText = await generateDextaBotReply(messageBody, user);
      botMessage = await db.internalMessage.create({
        data: {
          channelId: targetChannel.id,
          senderId: "dexta-ai-assistant",
          senderName: "Dexta AI Assistant",
          senderDepartment: "AI",
          senderRole: "ASSISTANT",
          body: encryptVaultText(botText),
          priority: "NORMAL",
          readByIds: JSON.stringify([user.id]),
        },
      });
    }

    // Notify recipients on DM or URGENT channel message (in-app + off-session device push)
    if (targetChannel.type === "DIRECT" && recipientUserId) {
      try {
        await db.dashboardNotification.create({
          data: {
            userId: recipientUserId,
            department: "ALL",
            title: `Direct Message from ${user.fullName}`,
            message: plainBody.slice(0, 120),
            type: "INTERNAL_MESSAGE",
            link: `/messages?channelId=${targetChannel.id}`,
            isRead: false,
          },
        });
        await sendWebPushToUsers([recipientUserId], {
          title: `Message from ${user.fullName}`,
          body: plainBody.slice(0, 120),
          url: `/messages?channelId=${targetChannel.id}`,
          tag: `dm-${targetChannel.id}`,
        });
      } catch {}
    } else if (String(priority).toUpperCase() === "URGENT") {
      try {
        await db.dashboardNotification.create({
          data: {
            department: targetChannel.department || "ALL",
            title: `[URGENT in #${targetChannel.name}] ${user.fullName}`,
            message: plainBody.slice(0, 120),
            type: "INTERNAL_MESSAGE",
            link: `/messages?channelId=${targetChannel.id}`,
            isRead: false,
          },
        });
        const deptUsers = await prisma.user.findMany({
          where: {
            status: "ACTIVE",
            id: { not: user.id },
            ...(targetChannel.department && targetChannel.department !== "ALL"
              ? { department: targetChannel.department }
              : {}),
          },
          select: { id: true },
        });
        await sendWebPushToUsers(
          deptUsers.map((u) => u.id),
          {
            title: `[URGENT] ${targetChannel.name}`,
            body: `${user.fullName}: ${plainBody.slice(0, 110)}`,
            url: `/messages?channelId=${targetChannel.id}`,
            tag: `urgent-${targetChannel.id}`,
          }
        );
      } catch {}
    }

    await recordVerifiedWorkAction(user.id, "/messages");

    if (String(priority).toUpperCase() === "URGENT") {
      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "URGENT_INTERNAL_MESSAGE_SENT",
        entity: "InternalMessage",
        entityId: msg.id,
        metadata: { channel: targetChannel.slug },
      }).catch(() => {});
    }

    return NextResponse.json(
      { success: true, message: msg, botMessage, channel: targetChannel },
      { status: 201 }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send message" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureEnterpriseSchema();
    const { channelId, action, messageId, emoji, messageBody } = await req.json();
    if (!channelId) return NextResponse.json({ error: "channelId required" }, { status: 400 });

    const targetChannel = await db.internalChannel.findUnique({ where: { id: channelId } });
    if (!targetChannel || !canAccessChannel(targetChannel, user)) {
      return NextResponse.json({ error: "Forbidden: Channel access denied" }, { status: 403 });
    }

    if (action === "typing") {
      const meta = await getChannelChatMeta(channelId);
      meta.typing[user.id] = { name: user.fullName || user.email, at: Date.now() };
      await saveChannelChatMeta(channelId, meta);
      return NextResponse.json({ success: true });
    }

    if (action === "react" && messageId && emoji) {
      const meta = await getChannelChatMeta(channelId);
      const msgReactions = meta.reactions[messageId] || {};
      const list = Array.isArray(msgReactions[emoji]) ? msgReactions[emoji] : [];
      if (list.includes(user.id)) {
        msgReactions[emoji] = list.filter((id) => id !== user.id);
        if (msgReactions[emoji].length === 0) delete msgReactions[emoji];
      } else {
        msgReactions[emoji] = [...list, user.id];
      }
      meta.reactions[messageId] = msgReactions;
      await saveChannelChatMeta(channelId, meta);
      return NextResponse.json({ success: true, channelMeta: meta });
    }

    if (action === "pin" && messageId) {
      const meta = await getChannelChatMeta(channelId);
      meta.pinnedMessageId = meta.pinnedMessageId === messageId ? null : messageId;
      await saveChannelChatMeta(channelId, meta);
      return NextResponse.json({ success: true, channelMeta: meta });
    }

    if (action === "star" && messageId) {
      const meta = await getChannelChatMeta(channelId);
      meta.starred = meta.starred || {};
      const userStars = Array.isArray(meta.starred[user.id]) ? meta.starred[user.id] : [];
      meta.starred[user.id] = userStars.includes(messageId)
        ? userStars.filter((id) => id !== messageId)
        : [...userStars, messageId];
      await saveChannelChatMeta(channelId, meta);
      return NextResponse.json({ success: true, channelMeta: meta });
    }

    if (action === "edit" && messageId) {
      const trimmed = String(messageBody || "").trim();
      if (!trimmed) return NextResponse.json({ error: "Message text cannot be empty" }, { status: 400 });
      const existingMsg = await db.internalMessage.findUnique({ where: { id: messageId } });
      if (!existingMsg || existingMsg.channelId !== channelId) {
        return NextResponse.json({ error: "Message not found" }, { status: 404 });
      }
      if (existingMsg.senderId !== user.id) {
        return NextResponse.json({ error: "You can only edit your own messages" }, { status: 403 });
      }
      await db.internalMessage.update({
        where: { id: messageId },
        data: { body: encryptVaultText(trimmed) },
      });
      const meta = await getChannelChatMeta(channelId);
      meta.edited = meta.edited || {};
      meta.edited[messageId] = new Date().toISOString();
      await saveChannelChatMeta(channelId, meta);
      return NextResponse.json({ success: true, channelMeta: meta });
    }

    const msgs = await db.internalMessage.findMany({
      where: { channelId },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    for (const m of msgs) {
      let readIds: string[] = [];
      try {
        readIds = JSON.parse(m.readByIds || "[]");
      } catch {}
      if (!readIds.includes(user.id)) {
        readIds.push(user.id);
        await db.internalMessage.update({
          where: { id: m.id },
          data: { readByIds: JSON.stringify(readIds) },
        });
      }
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to mark read" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const messageId = req.nextUrl.searchParams.get("messageId");
    if (!messageId) return NextResponse.json({ error: "messageId required" }, { status: 400 });

    const existing = await db.internalMessage.findUnique({ where: { id: messageId } });
    if (!existing) return NextResponse.json({ error: "Message not found" }, { status: 404 });
    if (existing.senderId !== user.id && (user.role || "").toUpperCase() !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "You can only delete your own messages." }, { status: 403 });
    }

    await db.internalMessage.delete({ where: { id: messageId } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete message" }, { status: 500 });
  }
}
