import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureCertificateSchema } from "@/lib/certificates/schema";
import { buildGatedVerifyUrl } from "@/lib/certificates/verification-token";
import { backendApi } from "@/lib/backend-api";

export const dynamic = "force-dynamic";

function generateCertificateCode(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `DXT-CERT-${year}-${suffix}`;
}

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureCertificateSchema();

    const batches = await prisma.certificateBatch.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        template: { select: { id: true, name: true, backgroundUrl: true } },
        recipients: { orderBy: { createdAt: "asc" } },
      },
    });

    const enrichedBatches = batches.map((b) => ({
      ...b,
      recipients: b.recipients.map((r) => ({
        ...r,
        verifyUrl: buildGatedVerifyUrl(r.certificateCode),
      })),
    }));

    return NextResponse.json({ batches: enrichedBatches });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load certificate batches" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureCertificateSchema();

    const body = await req.json();
    const {
      templateId,
      title,
      programName = "",
      emailSubject = "Your Official Dexta Africa Certificate",
      emailBody = "<p>Congratulations {{name}},</p><p>Please find your official certificate for <strong>{{program}}</strong> attached to this email.</p><p>Certificate ID: <strong>{{certificate_id}}</strong></p>",
      batchSize = 25,
      delaySeconds = 2,
      recipients = [],
    } = body as {
      templateId: string;
      title: string;
      programName?: string;
      emailSubject?: string;
      emailBody?: string;
      batchSize?: number;
      delaySeconds?: number;
      recipients: Array<{ fullName: string; email: string; extra?: Record<string, string> }>;
    };

    if (!templateId || !title?.trim() || !Array.isArray(recipients) || recipients.length === 0) {
      return NextResponse.json(
        { error: "templateId, batch title, and at least one recipient are required" },
        { status: 400 }
      );
    }

    const batch = await prisma.certificateBatch.create({
      data: {
        templateId,
        title: title.trim(),
        programName: programName.trim(),
        emailSubject: emailSubject.trim(),
        emailBody,
        batchSize: Math.max(1, Math.min(100, Number(batchSize) || 25)),
        delaySeconds: Math.max(0, Math.min(30, Number(delaySeconds) || 2)),
        totalRecipients: recipients.length,
        status: "DRAFT",
        createdBy: user.email,
        recipients: {
          create: recipients.map((r) => ({
            fullName: r.fullName.trim(),
            email: r.email.toLowerCase().trim(),
            certificateCode: generateCertificateCode(),
            metadataJson: JSON.stringify(r.extra || {}),
            status: "QUEUED",
          })),
        },
      },
      include: {
        template: true,
        recipients: true,
      },
    });

    // Sync generated certificate codes back to matching Dexta Clan Academy members
    for (const rec of batch.recipients) {
      await prisma.dextaClanMember
        .updateMany({
          where: { email: rec.email.toLowerCase().trim() },
          data: {
            certificateNumber: rec.certificateCode,
            status: "certified",
          },
        })
        .catch(() => {});
    }

    backendApi.certificates
      .syncBatch(
        {
          id: batch.id,
          templateId: batch.templateId,
          title: batch.title,
          programName: batch.programName,
          emailSubject: batch.emailSubject,
          emailBody: batch.emailBody,
          batchSize: batch.batchSize,
          delaySeconds: batch.delaySeconds,
          totalRecipients: batch.totalRecipients,
          sentCount: batch.sentCount,
          failedCount: batch.failedCount,
          status: batch.status,
          createdBy: user.email,
          recipients: batch.recipients.map((rec) => ({
            id: rec.id,
            batchId: batch.id,
            fullName: rec.fullName,
            email: rec.email,
            certificateCode: rec.certificateCode,
            status: rec.status,
          })),
        },
        user.email
      )
      .catch((err) => console.warn("Certificate batch Go sync skipped:", err?.message || err));

    const enrichedBatch = {
      ...batch,
      recipients: batch.recipients.map((r) => ({
        ...r,
        verifyUrl: buildGatedVerifyUrl(r.certificateCode),
      })),
    };

    return NextResponse.json({ batch: enrichedBatch }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create certificate batch" },
      { status: 500 }
    );
  }
}
