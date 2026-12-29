import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email/dispatcher";
import { logAuditEvent } from "@/lib/auth/audit";
import { CLAN_NO_STORE, ensureClanSchema, requireClanAccess } from "@/lib/clan/auth-guard";

export const dynamic = "force-dynamic";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function GET(req: NextRequest) {
  try {
    const { denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureClanSchema();

    const { searchParams } = new URL(req.url);
    const cohortId = searchParams.get("cohortId");

    const sessions = await prisma.dextaClanSession.findMany({
      where: cohortId ? { cohortId } : undefined,
      orderBy: { scheduledAt: cohortId ? "asc" : "desc" },
      take: 100,
    });

    return NextResponse.json({ success: true, sessions }, { headers: CLAN_NO_STORE });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load live classes" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureClanSchema();

    const body = await req.json();
    const action = String(body.action || "create");

    if (action === "broadcast_materials" || action === "send_followup") {
      const cohortId = String(body.cohortId || "").trim();
      const memberIds: string[] = Array.isArray(body.memberIds) ? body.memberIds : [];
      const subject = String(body.subject || "").trim();
      const messageBody = String(body.message || "").trim();
      const materialsUrl = String(body.materialsUrl || "").trim();
      const meetingUrl = String(body.meetingUrl || "").trim();
      const respectMarketingOptIn = Boolean(body.marketingOnly);

      if (!subject || !messageBody) {
        return NextResponse.json(
          { error: "Email subject and message are required." },
          { status: 400 }
        );
      }

      const members =
        memberIds.length > 0
          ? await prisma.dextaClanMember.findMany({
              where: { id: { in: memberIds } },
              select: { id: true, fullName: true, email: true, marketingConsent: true },
            })
          : cohortId
          ? await prisma.dextaClanMember.findMany({
              where: { cohortId, status: { not: "dropped" } },
              select: { id: true, fullName: true, email: true, marketingConsent: true },
            })
          : [];

      const eligible = members.filter((m) =>
        respectMarketingOptIn ? m.marketingConsent !== false : Boolean(m.email)
      );

      if (eligible.length === 0) {
        return NextResponse.json(
          { error: "No eligible recipients found for this dispatch." },
          { status: 400 }
        );
      }

      let sentCount = 0;
      for (const m of eligible) {
        const html = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 28px; border: 1px solid #e4e4e7; border-radius: 14px; background: #ffffff; color: #09090b;">
            <div style="border-bottom: 1px solid #f4f4f5; padding-bottom: 14px; margin-bottom: 18px;">
              <span style="font-size: 20px; font-weight: 800; color: #09090b;">De<span style="color: #ED2618;">x</span>ta Clan</span>
              <span style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #71717a; margin-left: 8px;">Executive Academy</span>
            </div>
            <p style="font-size: 14px; line-height: 1.6;">Hello <strong>${escapeHtml(m.fullName)}</strong>,</p>
            <div style="font-size: 14px; line-height: 1.7; color: #27272a; white-space: pre-line;">${escapeHtml(messageBody)}</div>
            ${
              meetingUrl
                ? `<div style="margin-top: 18px;"><a href="${escapeHtml(meetingUrl)}" style="display: inline-block; background: #ED2618; color: #ffffff; padding: 10px 18px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 13px;">Join Live Class Session</a></div>`
                : ""
            }
            ${
              materialsUrl
                ? `<div style="margin-top: 12px;"><a href="${escapeHtml(materialsUrl)}" style="display: inline-block; background: #18181b; color: #ffffff; padding: 10px 18px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 13px;">Access Class Materials &amp; Slides</a></div>`
                : ""
            }
            <p style="margin-top: 24px; font-size: 11px; color: #71717a; border-top: 1px solid #f4f4f5; padding-top: 12px;">
              Sent by Dexta Clan Academy • NDPR Compliant Communication
            </p>
          </div>
        `;
        await sendEmail({ to: m.email, subject, html }).catch(() => {});
        sentCount++;
      }

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "CLAN_EMAIL_BROADCAST",
        entity: "DextaClanMember",
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        userAgent: req.headers.get("user-agent"),
        metadata: { cohortId, subject, sentCount, respectMarketingOptIn },
      }).catch(() => {});

      return NextResponse.json({ success: true, sentCount }, { headers: CLAN_NO_STORE });
    }

    const cohortId = String(body.cohortId || "").trim();
    const title = String(body.title || "").trim();
    const scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : null;
    if (!cohortId || !title || !scheduledAt || Number.isNaN(scheduledAt.getTime())) {
      return NextResponse.json(
        { error: "cohortId, session title, and valid date/time are required." },
        { status: 400 }
      );
    }

    const session = await prisma.dextaClanSession.create({
      data: {
        cohortId,
        title,
        instructor: String(body.instructor || user.fullName || "Dexta Faculty").trim(),
        scheduledAt,
        meetingUrl: String(body.meetingUrl || "").trim(),
        materialsUrl: String(body.materialsUrl || "").trim(),
        recordingUrl: String(body.recordingUrl || "").trim(),
        notes: String(body.notes || "").trim(),
      },
    });

    return NextResponse.json({ success: true, id: session.id }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Live class action failed" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureClanSchema();
    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get("id") || "");
    if (!id) return NextResponse.json({ error: "Session id is required" }, { status: 400 });

    await prisma.dextaClanSession.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete session" },
      { status: 500 }
    );
  }
}
