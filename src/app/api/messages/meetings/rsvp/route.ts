import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendWebPushToUsers } from "@/lib/notifications/web-push";
import { verifyMeetingRsvpToken } from "@/lib/messages/access";

export const dynamic = "force-dynamic";

const db = prisma as any;

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  const response = (req.nextUrl.searchParams.get("response") || "ACCEPTED").toUpperCase();
  const validStatus = ["ACCEPTED", "TENTATIVE", "DECLINED"].includes(response)
    ? response
    : "ACCEPTED";

  const parsed = verifyMeetingRsvpToken(token);
  if (!parsed) {
    return new NextResponse("Invalid or expired meeting RSVP link.", { status: 400 });
  }

  const row = await prisma.systemSetting
    .findUnique({ where: { key: `MEET_ROOM_${parsed.roomId}` } })
    .catch(() => null);
  if (!row?.value) {
    return new NextResponse("Meeting room no longer exists.", { status: 404 });
  }

  const room = JSON.parse(row.value);
  const user = await prisma.user.findUnique({
    where: { id: parsed.userId },
    select: { id: true, fullName: true, email: true },
  });
  if (!user) {
    return new NextResponse("Staff record not found.", { status: 404 });
  }

  room.rsvps = room.rsvps || {};
  room.rsvps[user.id] = {
    userId: user.id,
    name: user.fullName,
    status: validStatus,
    respondedAt: new Date().toISOString(),
  };

  await prisma.systemSetting.update({
    where: { key: `MEET_ROOM_${parsed.roomId}` },
    data: { value: JSON.stringify(room) },
  });

  if (room.hostId && room.hostId !== user.id) {
    await db.dashboardNotification
      .create({
        data: {
          userId: room.hostId,
          department: "ALL",
          title: `Meeting RSVP (${validStatus}): ${user.fullName}`,
          message: `${user.fullName} responded ${validStatus.toLowerCase()} to "${room.title}".`,
          type: "INTERNAL_MESSAGE",
          link: `/meetings/${parsed.roomId}`,
          isRead: false,
        },
      })
      .catch(() => {});

    await sendWebPushToUsers([room.hostId], {
      title: `RSVP ${validStatus}: ${user.fullName}`,
      body: `${user.fullName} responded ${validStatus.toLowerCase()} for "${room.title}".`,
      url: `/meetings/${parsed.roomId}`,
      tag: `rsvp-${parsed.roomId}-${user.id}`,
    }).catch(() => {});
  }

  const escapeHtml = (s: unknown) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const joinHref = `/meetings/${encodeURIComponent(parsed.roomId)}`;
  const html = `<!doctype html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <title>Meeting RSVP Confirmed — Dexta Africa</title>
    </head>
    <body style="margin:0;background:#09090b;color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;">
      <div style="max-width:460px;width:100%;background:#18181b;border:1px solid #27272a;border-radius:18px;padding:32px;text-align:center;">
        <img src="/images/dexta-logo-light.png" alt="Dexta Africa" style="height:34px;margin:0 auto 18px;display:block;" />
        <p style="margin:0;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#34d399;font-weight:800;">MEETING RSVP RECORDED</p>
        <h1 style="margin:10px 0 8px;font-size:20px;">Response: ${escapeHtml(validStatus)}</h1>
        <p style="margin:0 0 22px;font-size:13px;color:#a1a1aa;line-height:1.6;">
          Thank you, <strong>${escapeHtml(user.fullName)}</strong>. Your response for <strong>${escapeHtml(room.title)}</strong> has been sent to the host (${escapeHtml(room.hostName)}).
        </p>
        <a href="${joinHref}" style="display:inline-block;background:#ed2618;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-size:13px;font-weight:700;">
          Open Meeting Room (Sign In if Needed)
        </a>
      </div>
    </body>
  </html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
    },
  });
}
