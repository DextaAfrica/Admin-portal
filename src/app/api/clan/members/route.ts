import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { CLAN_NO_STORE, ensureClanSchema, requireClanAccess } from "@/lib/clan/auth-guard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureClanSchema();

    const { searchParams } = new URL(req.url);
    const cohortId = searchParams.get("cohortId") || "";
    const status = searchParams.get("status") || "";
    const search = searchParams.get("search")?.toLowerCase().trim() || "";

    const [members, certRecipients] = await Promise.all([
      prisma.dextaClanMember.findMany({
        where: {
          ...(cohortId && cohortId !== "ALL" ? { cohortId } : {}),
          ...(status && status !== "ALL" ? { status } : {}),
        },
        include: {
          cohort: { select: { name: true, cohortNumber: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 2000,
      }),
      prisma.certificateRecipient.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          email: true,
          certificateCode: true,
          status: true,
          sentAt: true,
          batchId: true,
        },
      }),
    ]);

    const certByEmail = new Map<
      string,
      { certificateCode: string; status: string; sentAt: Date | null; batchId: string }
    >();
    for (const cr of certRecipients) {
      const key = cr.email.toLowerCase().trim();
      if (!certByEmail.has(key) || cr.status === "SENT") {
        certByEmail.set(key, cr);
      }
    }

    const filtered = members
      .map((m) => {
        const cert = certByEmail.get(m.email.toLowerCase().trim());
        return {
          ...m,
          certificateNumber: m.certificateNumber || cert?.certificateCode || "",
          certificateStatus: cert?.status || "",
          certificateSentAt: cert?.sentAt || null,
          certificateBatchId: cert?.batchId || null,
          cohortName: m.cohort?.name || "",
          cohortNumber: m.cohort?.cohortNumber || 0,
          cohort: undefined,
        };
      })
      .filter((m) => {
        if (!search) return true;
        return (
          m.fullName.toLowerCase().includes(search) ||
          m.email.toLowerCase().includes(search) ||
          (m.batchName || "").toLowerCase().includes(search) ||
          (m.company || "").toLowerCase().includes(search) ||
          (m.jobTitle || "").toLowerCase().includes(search) ||
          (m.certificateNumber || "").toLowerCase().includes(search)
        );
      });

    return NextResponse.json({ success: true, members: filtered }, { headers: CLAN_NO_STORE });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch clan members" },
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
    const rawItems = Array.isArray(body)
      ? body
      : Array.isArray(body?.items)
      ? body.items
      : Array.isArray(body?.members)
      ? body.members
      : [body];

    if (!rawItems || rawItems.length === 0) {
      return NextResponse.json({ error: "No member details provided" }, { status: 400 });
    }

    let addedCount = 0;
    let updatedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < rawItems.length; i++) {
      const row = rawItems[i];
      const fullName = String(
        row.fullName || row.name || row["Full Name"] || row["Name"] || ""
      ).trim();
      const email = String(
        row.email || row["Email"] || row["Email Address"] || ""
      )
        .toLowerCase()
        .trim();

      if (!fullName || !email) {
        errors.push(`Row ${i + 1}: Missing Full Name or Email`);
        continue;
      }

      const cohortId = String(
        row.cohortId || row.cohort || row["Cohort"] || ""
      ).trim();
      if (!cohortId) {
        errors.push(`Row ${i + 1}: Missing target cohortId`);
        continue;
      }
      const cohortExists = await prisma.dextaClanCohort.findUnique({
        where: { id: cohortId },
        select: { id: true },
      });
      if (!cohortExists) {
        errors.push(`Row ${i + 1}: Target cohort "${cohortId}" not found`);
        continue;
      }
      const existing = await prisma.dextaClanMember.findFirst({
        where: { email, cohortId },
      });

      const payload = {
        fullName,
        phone: String(row.phone || row["Phone"] || "").trim(),
        company: String(
          row.company || row.agency || row.brokerage || row["Company"] || row["Brokerage"] || ""
        ).trim(),
        jobTitle: String(row.jobTitle || row.role || row["Job Title"] || row["Role"] || "").trim(),
        specialization: String(row.specialization || row["Specialization"] || "").trim(),
        status: String(row.status || "applied").trim(),
        notes: String(row.notes || "").trim(),
      };

      if (existing) {
        await prisma.dextaClanMember.update({
          where: { id: existing.id },
          data: payload,
        });
        updatedCount++;
      } else {
        await prisma.dextaClanMember.create({
          data: {
            cohortId,
            email,
            ...payload,
          },
        });
        addedCount++;
      }
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CLAN_MEMBERS_UPSERTED",
      entity: "DextaClanMember",
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { addedCount, updatedCount },
    }).catch(() => {});

    return NextResponse.json(
      {
        success: true,
        addedCount,
        updatedCount,
        errors,
      },
      { headers: CLAN_NO_STORE }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save clan members" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}
