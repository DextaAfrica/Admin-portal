import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureEmailCampaignsSchema } from "@/lib/email/campaign-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureEmailCampaignsSchema();

    const recentCutoff = new Date(Date.now() - 5 * 60 * 1000);
    const campaigns = await prisma.emailCampaign.findMany({
      where: {
        OR: [
          { status: { in: ["SENDING", "PAUSED"] } },
          {
            status: { in: ["SENT", "PARTIAL", "CANCELLED", "FAILED"] },
            updatedAt: { gte: recentCutoff },
            totalBatches: { gt: 0 },
          },
        ],
      },
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: {
        id: true,
        title: true,
        subject: true,
        status: true,
        recipientCount: true,
        totalBatches: true,
        completedBatches: true,
        sentCount: true,
        failedCount: true,
        updatedAt: true,
      },
    });

    const tasks = await Promise.all(
      campaigns.map(async (c) => {
        const grouped = await prisma.emailCampaignRecipient.groupBy({
          by: ["status"],
          where: { campaignId: c.id },
          _count: { _all: true },
        });

        let sent = 0;
        let failed = 0;
        let pending = 0;
        let cancelled = 0;
        for (const g of grouped) {
          if (g.status === "SENT") sent = g._count._all;
          else if (g.status === "FAILED") failed = g._count._all;
          else if (g.status === "PENDING") pending = g._count._all;
          else if (g.status === "CANCELLED") cancelled = g._count._all;
        }

        const total = sent + failed + pending + cancelled || c.recipientCount || 0;
        const processed = sent + failed + cancelled;
        const progressPct = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 0;

        return {
          id: c.id,
          title: c.title,
          subject: c.subject,
          status: c.status,
          totalRecipients: total,
          sentCount: sent,
          failedCount: failed,
          pendingCount: pending,
          cancelledCount: cancelled,
          progressPct,
          totalBatches: c.totalBatches,
          completedBatches: c.completedBatches,
          updatedAt: c.updatedAt.toISOString(),
        };
      })
    );

    return NextResponse.json(
      { tasks },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, private" } }
    );
  } catch (err: unknown) {
    console.error("[Active Campaign Tasks Error]:", err);
    return NextResponse.json({ tasks: [] }, { status: 200 });
  }
}
