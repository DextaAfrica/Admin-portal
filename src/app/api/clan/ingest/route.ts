import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { CLAN_NO_STORE, ensureClanSchema, requireClanAccess } from "@/lib/clan/auth-guard";
import { parseParticipantRoster } from "@/lib/certificates/roster-parser";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureClanSchema();

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: "Please upload an Excel (.xlsx/.xls), CSV, or PDF roster file." },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const parsed = await parseParticipantRoster(buffer, file.name);
      return NextResponse.json({
        success: true,
        fileName: file.name,
        rows: (parsed.validRecipients || []).map((p) => ({
          fullName: p.fullName,
          email: p.email,
          phone: p.extra?.phone || p.extra?.Phone || "",
          company: p.extra?.company || p.extra?.Company || p.extra?.brokerage || "",
          jobTitle: p.extra?.jobTitle || p.extra?.role || p.extra?.Role || "",
          specialization: p.extra?.specialization || p.extra?.track || "",
        })),
        invalidRows: parsed.invalidRows || [],
        duplicatesSkipped: parsed.duplicatesSkipped || 0,
      });
    }

    const body = await req.json();
    const cohortId = String(body.cohortId || "").trim();
    const defaultStatus = String(body.defaultStatus || "attended").trim();
    const syncAudience = Boolean(body.syncAudience ?? true);
    const rows: Array<{
      fullName: string;
      email: string;
      phone?: string;
      company?: string;
      jobTitle?: string;
      specialization?: string;
      status?: string;
    }> = Array.isArray(body.rows) ? body.rows : [];

    if (!cohortId || rows.length === 0) {
      return NextResponse.json(
        { error: "Target cohort and at least one parsed participant row are required." },
        { status: 400 }
      );
    }

    let added = 0;
    let updated = 0;

    for (const r of rows) {
      const fullName = String(r.fullName || "").trim();
      const email = String(r.email || "").toLowerCase().trim();
      if (!fullName || !email || !email.includes("@")) continue;

      const status = String(r.status || defaultStatus || "attended").trim();
      const existing = await prisma.dextaClanMember.findFirst({
        where: { cohortId, email },
      });

      if (existing) {
        await prisma.dextaClanMember.update({
          where: { id: existing.id },
          data: {
            fullName,
            phone: String(r.phone || "").trim() || existing.phone,
            company: String(r.company || "").trim() || existing.company,
            jobTitle: String(r.jobTitle || "").trim() || existing.jobTitle,
            specialization:
              String(r.specialization || "").trim() || existing.specialization,
            status,
          },
        });
        updated++;
      } else {
        await prisma.dextaClanMember.create({
          data: {
            cohortId,
            fullName,
            email,
            phone: String(r.phone || "").trim(),
            company: String(r.company || "").trim(),
            jobTitle: String(r.jobTitle || "").trim(),
            specialization: String(r.specialization || "").trim(),
            status,
            attendanceScore: 100,
            ndprConsent: true,
            marketingConsent: syncAudience,
            consentTimestamp: new Date(),
            onboardingStatus: "ONBOARDED",
            notes: "Imported from Cohort Roster",
          },
        });
        added++;
      }

      if (syncAudience) {
        const parts = fullName.split(/\s+/);
        await prisma.audienceSubscriber
          .upsert({
            where: { email },
            create: {
              email,
              firstName: parts[0] || fullName,
              lastName: parts.slice(1).join(" "),
              phone: String(r.phone || "").trim() || null,
              company: String(r.company || "").trim() || null,
              category: "ACADEMY",
              tags: JSON.stringify(["dexta-clan", cohortId]),
              notes: `Imported from Dexta Clan Cohort (${cohortId})`,
            },
            update: {
              firstName: parts[0] || fullName,
              lastName: parts.slice(1).join(" ") || undefined,
              phone: String(r.phone || "").trim() || undefined,
              company: String(r.company || "").trim() || undefined,
            },
          })
          .catch(() => {});
      }
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CLAN_ROSTER_INGESTED",
      entity: "DextaClanMember",
      entityId: cohortId,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { cohortId, added, updated, syncAudience },
    }).catch(() => {});

    return NextResponse.json({ success: true, added, updated }, { headers: CLAN_NO_STORE });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to ingest cohort roster" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}
