import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureCertificateSchema } from "@/lib/certificates/schema";
import { logAuditEvent } from "@/lib/auth/audit";
import { CLAN_NO_STORE, ensureClanSchema, requireClanAccess } from "@/lib/clan/auth-guard";

export const dynamic = "force-dynamic";

function generateCertificateCode(cohortNumber?: number): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `DXC-${year}-${String(cohortNumber || 0).padStart(2, "0")}-${suffix}`;
}

export async function GET() {
  try {
    const { denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureCertificateSchema();

    const templates = await prisma.certificateTemplate.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, backgroundUrl: true },
    });

    return NextResponse.json({ success: true, templates }, { headers: CLAN_NO_STORE });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load certificate templates" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = await requireClanAccess();
    if (denied) return denied;

    await Promise.all([ensureClanSchema(), ensureCertificateSchema()]);

    const body = await req.json();
    const cohortId = String(body.cohortId || "").trim();
    const memberIds: string[] = Array.isArray(body.memberIds) ? body.memberIds : [];
    let templateId = String(body.templateId || "").trim();

    if (!templateId) {
      const firstTpl = await prisma.certificateTemplate.findFirst({
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      if (!firstTpl) {
        return NextResponse.json(
          { error: "Please create at least one Certificate Template in Certificate Studio first." },
          { status: 400 }
        );
      }
      templateId = firstTpl.id;
    }

    const cohort = cohortId
      ? await prisma.dextaClanCohort.findUnique({ where: { id: cohortId } })
      : null;

    const members =
      memberIds.length > 0
        ? await prisma.dextaClanMember.findMany({ where: { id: { in: memberIds } } })
        : cohortId
        ? await prisma.dextaClanMember.findMany({
            where: {
              cohortId,
              status: { in: ["enrolled", "attended", "certified"] },
            },
          })
        : [];

    if (members.length === 0) {
      return NextResponse.json(
        { error: "No eligible cohort members selected for certificate issuance." },
        { status: 400 }
      );
    }

    const programName = String(
      body.programName || cohort?.name || "Dexta Clan Executive Real Estate Academy"
    ).trim();
    const batchTitle = String(
      body.title || `${programName} — Graduation Batch`
    ).trim();

    const recipientCreates = members.map((m) => {
      const code = m.certificateNumber || generateCertificateCode(cohort?.cohortNumber);
      return {
        memberId: m.id,
        fullName: m.fullName,
        email: String(m.email).toLowerCase().trim(),
        certificateCode: code,
      };
    });

    const batch = await prisma.certificateBatch.create({
      data: {
        templateId,
        title: batchTitle,
        programName,
        emailSubject: `Your Official Dexta Clan Certificate — ${programName}`,
        emailBody:
          "<p>Congratulations <strong>{{name}}</strong>,</p><p>You have successfully completed <strong>{{program}}</strong>. Your official Dexta Africa Certificate is attached.</p><p>Verification ID: <strong>{{certificate_id}}</strong></p>",
        batchSize: 25,
        delaySeconds: 2,
        totalRecipients: recipientCreates.length,
        status: "DRAFT",
        createdBy: user.email,
        recipients: {
          create: recipientCreates.map((r) => ({
            fullName: r.fullName,
            email: r.email,
            certificateCode: r.certificateCode,
            extraFields: JSON.stringify({ program: programName }),
          })),
        },
      },
    });

    for (const r of recipientCreates) {
      await prisma.dextaClanMember.update({
        where: { id: r.memberId },
        data: { status: "certified", certificateNumber: r.certificateCode },
      });
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CLAN_CERTIFICATES_ISSUED",
      entity: "CertificateBatch",
      entityId: batch.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { cohortId, issuedCount: recipientCreates.length, batchId: batch.id },
    }).catch(() => {});

    return NextResponse.json(
      {
        success: true,
        batchId: batch.id,
        issuedCount: recipientCreates.length,
      },
      { headers: CLAN_NO_STORE }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate certificate batch" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}
