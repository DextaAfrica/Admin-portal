import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { CRM_NO_STORE_HEADERS, isHeadOfSales } from "@/lib/crm/sales-engine";
import { sendEmail } from "@/lib/email/dispatcher";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: CRM_NO_STORE_HEADERS });
    }

    const head = isHeadOfSales(user);
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");

    const where: any = {};
    if (!head) {
      where.assignedToUserId = user.id;
    }
    if (status && status !== "ALL") {
      where.status = status;
    }

    const [followUps, fliers, channels] = await Promise.all([
      prisma.salesFollowUp.findMany({
        where,
        include: {
          client: { select: { id: true, name: true, company: true, email: true, phone: true, lifecycleStage: true } },
        },
        orderBy: [{ status: "asc" }, { dueDate: "asc" }],
        take: 150,
      }),
      prisma.storageAsset.findMany({
        where: { folder: { in: ["campaigns", "email-media", "public", "general"] } },
        select: { id: true, fileName: true, url: true, mimeType: true, folder: true },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.internalChannel.findMany({
        where: { type: { in: ["GENERAL", "DEPARTMENT", "EXECUTIVE"] } },
        select: { id: true, name: true, department: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({ followUps, fliers, channels }, { headers: CRM_NO_STORE_HEADERS });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load follow-ups" },
      { status: 500, headers: CRM_NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: CRM_NO_STORE_HEADERS });
    }

    const body = await req.json();
    const action = String(body.action || "schedule");

    if (action === "schedule") {
      const clientId = String(body.clientId || "");
      const subject = String(body.subject || "").trim();
      const channel = String(body.channel || "CALL").toUpperCase();
      const dueDate = body.dueDate ? new Date(body.dueDate) : new Date(Date.now() + 24 * 3600 * 1000);
      if (!clientId || !subject) {
        return NextResponse.json({ error: "Client and subject are required." }, { status: 400, headers: CRM_NO_STORE_HEADERS });
      }

      const followUp = await prisma.salesFollowUp.create({
        data: {
          clientId,
          dealId: body.dealId ? String(body.dealId) : null,
          assignedToUserId: user.id,
          assignedToName: user.fullName,
          channel,
          subject,
          notes: body.notes ? String(body.notes) : null,
          dueDate,
          priority: String(body.priority || "NORMAL").toUpperCase(),
          status: "PENDING",
          flierAssetUrl: body.flierAssetUrl ? String(body.flierAssetUrl) : null,
        },
      });

      await prisma.crmClient.update({
        where: { id: clientId },
        data: { nextFollowUpAt: dueDate },
      }).catch(() => {});

      return NextResponse.json({ followUp }, { status: 201, headers: CRM_NO_STORE_HEADERS });
    }

    if (action === "send_flier_email") {
      const clientId = String(body.clientId || "");
      const subject = String(body.subject || "Dexta Africa Product Portfolio & Investment Opportunity").trim();
      const messageBody = String(body.message || "").trim();
      const flierUrl = body.flierUrl ? String(body.flierUrl) : null;

      const client = await prisma.crmClient.findUnique({ where: { id: clientId } });
      if (!client || !client.email) {
        return NextResponse.json({ error: "Client email not found." }, { status: 400, headers: CRM_NO_STORE_HEADERS });
      }

      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 28px; border: 1px solid #e4e4e7; border-radius: 12px; background: #ffffff; color: #09090b;">
          <div style="font-size: 20px; font-weight: 800; margin-bottom: 16px;">De<span style="color:#ED2618;">x</span>ta Africa</div>
          <p>Dear <strong>${client.name}</strong>,</p>
          <p style="line-height: 1.6; color: #3f3f46;">${messageBody || "Thank you for connecting with Dexta Africa. Below are our flagship product features, advisory solutions, and investment opportunities tailored for your organization."}</p>
          ${flierUrl ? `<div style="margin: 20px 0; padding: 14px; background: #fafafa; border-radius: 8px; border: 1px solid #e4e4e7;"><a href="${flierUrl}" style="color: #ED2618; font-weight: 700; text-decoration: none;">View / Download Product Brochure &amp; Flier &rarr;</a></div>` : ""}
          <p style="font-size: 13px; color: #71717a;">Warm regards,<br/><strong>${user.fullName}</strong> &bull; Dexta Africa Commercial Team</p>
        </div>
      `;

      const res = await sendEmail({ to: client.email, subject, html });

      await prisma.salesFollowUp.create({
        data: {
          clientId: client.id,
          assignedToUserId: user.id,
          assignedToName: user.fullName,
          channel: "EMAIL",
          subject,
          notes: messageBody || "Product flier & features sent",
          dueDate: new Date(),
          status: "COMPLETED",
          outcome: res.success ? "Email & Flier Dispatched" : `Dispatch Error: ${res.error}`,
          flierAssetUrl: flierUrl,
          completedAt: new Date(),
        },
      });

      return NextResponse.json({ sent: res.success, error: res.error }, { headers: CRM_NO_STORE_HEADERS });
    }

    if (action === "run_due_drips") {
      const now = new Date();
      const head = isHeadOfSales(user);
      const dueClients = await prisma.crmClient.findMany({
        where: {
          dripStep: { in: [1, 2] },
          dripNextAt: { lte: now },
          lifecycleStage: { in: ["PROSPECT", "LEAD"] },
          ...(head ? {} : { assignedToUserId: user.id }),
        },
        take: 25,
      });

      let dispatched = 0;
      for (const c of dueClients) {
        const nextStep = c.dripStep + 1;
        const subject =
          nextStep === 2
            ? `Dexta Africa Product Features & ROI Highlights for ${c.company || c.name}`
            : `Exclusive Investment & Retainer Opportunity — Dexta Africa`;
        const bodyCopy =
          nextStep === 2
            ? "Following up on our introductory brochure, here is a quick overview of how our enterprise infrastructure, advisory, and development solutions deliver measurable value."
            : "We would love to schedule a brief executive session to walk you through our high-yield investor allocation and recurring retainer packages.";

        const mailRes = await sendEmail({
          to: c.email,
          subject,
          html: `<div style="font-family:sans-serif;max-width:580px;margin:0 auto;padding:24px;border:1px solid #e4e4e7;border-radius:12px;"><h2 style="margin:0 0 12px 0;">De<span style="color:#ED2618;">x</span>ta Africa</h2><p>Hello <strong>${c.name}</strong>,</p><p>${bodyCopy}</p><p style="font-size:12px;color:#71717a;">Automated Commercial Follow-Up &bull; ${c.assignedTo || user.fullName}</p></div>`,
        }).catch(() => ({ success: false }));

        if (mailRes.success) dispatched++;

        await prisma.crmClient.update({
          where: { id: c.id },
          data: {
            dripStep: nextStep,
            dripNextAt: nextStep === 2 ? new Date(Date.now() + 4 * 86400000) : null,
          },
        });

        await prisma.salesFollowUp.create({
          data: {
            clientId: c.id,
            assignedToUserId: c.assignedToUserId || user.id,
            assignedToName: c.assignedTo || user.fullName,
            channel: "DRIP_CAMPAIGN",
            subject,
            dueDate: now,
            status: "COMPLETED",
            dripStep: nextStep,
            outcome: mailRes.success ? `Auto-Drip Step ${nextStep} Sent` : "Auto-Drip Attempted",
            completedAt: now,
          },
        });
      }

      return NextResponse.json({ processed: dueClients.length, dispatched }, { headers: CRM_NO_STORE_HEADERS });
    }

    if (action === "send_messenger_ping") {
      const channelId = String(body.channelId || "");
      const message = String(body.message || "").trim();
      if (!channelId || !message) {
        return NextResponse.json({ error: "Channel and message are required." }, { status: 400, headers: CRM_NO_STORE_HEADERS });
      }
      const msg = await prisma.internalMessage.create({
        data: {
          channelId,
          senderId: user.id,
          senderName: user.fullName,
          senderDepartment: String(user.department || "COMMERCIAL").toUpperCase(),
          senderRole: String(user.role || "USER").toUpperCase(),
          body: message,
          priority: body.priority === "URGENT" ? "URGENT" : "NORMAL",
        },
      });
      return NextResponse.json({ message: msg }, { status: 201, headers: CRM_NO_STORE_HEADERS });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400, headers: CRM_NO_STORE_HEADERS });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Follow-up operation failed" },
      { status: 500, headers: CRM_NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: CRM_NO_STORE_HEADERS });
    }

    const body = await req.json();
    const id = String(body.id || "");
    const status = String(body.status || "COMPLETED").toUpperCase();
    const outcome = body.outcome ? String(body.outcome).trim() : null;

    const updated = await prisma.salesFollowUp.update({
      where: { id },
      data: {
        status,
        outcome,
        completedAt: status === "COMPLETED" ? new Date() : null,
        ...(body.dueDate ? { dueDate: new Date(body.dueDate) } : {}),
      },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: `SALES_FOLLOWUP_${status}`,
      entity: "SalesFollowUp",
      entityId: id,
      metadata: { outcome },
    });

    return NextResponse.json({ followUp: updated }, { headers: CRM_NO_STORE_HEADERS });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update follow-up" },
      { status: 500, headers: CRM_NO_STORE_HEADERS }
    );
  }
}
