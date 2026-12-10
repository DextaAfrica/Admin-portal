import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { ensureColumn } from "@/lib/db/ensure-column";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const contacts: any[] = Array.isArray(body.contacts) ? body.contacts : [];
    const sourceLabel = String(body.sourceLabel || "Document Import").trim();

    if (contacts.length === 0) {
      return NextResponse.json({ error: "No contacts provided to save." }, { status: 400 });
    }

    await ensureColumn("AudienceSubscriber", "databaseId", "TEXT");

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    for (const item of contacts) {
      const email = String(item.email || "").trim().toLowerCase();
      if (!email || !email.includes("@")) {
        skippedCount += 1;
        continue;
      }

      const firstName = String(item.firstName || "").trim() || email.split("@")[0];
      const lastName = String(item.lastName || "").trim();
      const company = String(item.company || "").trim();
      const phone = String(item.phone || "").trim();
      const databaseId = String(item.databaseId || "").trim();
      const category = String(item.category || "REALTOR").toUpperCase();

      const existing = await prisma.audienceSubscriber.findUnique({
        where: { email },
        select: { id: true, status: true },
      });

      if (existing) {
        await prisma.audienceSubscriber.update({
          where: { id: existing.id },
          data: {
            firstName: firstName || undefined,
            lastName: lastName || undefined,
            company: company || undefined,
            phone: phone || undefined,
            databaseId: databaseId || undefined,
            category,
            notes: `Updated via ${sourceLabel}`,
          },
        });
        updatedCount += 1;
      } else {
        await prisma.audienceSubscriber.create({
          data: {
            email,
            firstName,
            lastName: lastName || null,
            company: company || null,
            phone: phone || null,
            databaseId: databaseId || null,
            category,
            status: "SUBSCRIBED",
            tags: JSON.stringify([category, sourceLabel, ...(databaseId ? [databaseId] : [])]),
            notes: `Imported via ${sourceLabel}`,
          },
        });
        createdCount += 1;
      }
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "MARKETING_AUDIENCE_BULK_IMPORTED",
      entity: "AudienceSubscriber",
      entityId: "bulk",
      metadata: { createdCount, updatedCount, skippedCount, sourceLabel },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      createdCount,
      updatedCount,
      skippedCount,
    });
  } catch (err: unknown) {
    console.error("[Audience Bulk Import] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save contacts to database" },
      { status: 500 }
    );
  }
}
