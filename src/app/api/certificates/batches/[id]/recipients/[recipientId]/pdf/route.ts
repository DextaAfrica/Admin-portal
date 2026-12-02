import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureCertificateSchema } from "@/lib/certificates/schema";
import { generateCertificatePdf } from "@/lib/certificates/pdf-generator";
import { CertificateFieldConfig, DEFAULT_CERTIFICATE_FIELDS } from "@/lib/certificates/types";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string; recipientId: string } }
) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureCertificateSchema();

    const recipient = await prisma.certificateRecipient.findFirst({
      where: {
        id: params.recipientId,
        batchId: params.id,
      },
      include: {
        batch: {
          include: { template: true },
        },
      },
    });

    if (!recipient) {
      return NextResponse.json({ error: "Certificate recipient not found" }, { status: 404 });
    }

    let fields: CertificateFieldConfig[] = DEFAULT_CERTIFICATE_FIELDS;
    try {
      const parsed = JSON.parse(recipient.batch.template.fieldsJson || "[]");
      if (Array.isArray(parsed) && parsed.length > 0) fields = parsed;
    } catch {
      fields = DEFAULT_CERTIFICATE_FIELDS;
    }

    const issueDate = new Date(recipient.sentAt || recipient.createdAt).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });

    const pdfBuffer = await generateCertificatePdf({
      backgroundUrl: recipient.batch.template.backgroundUrl,
      canvasWidth: recipient.batch.template.canvasWidth,
      canvasHeight: recipient.batch.template.canvasHeight,
      fields,
      participantName: recipient.fullName,
      certificateCode: recipient.certificateCode,
      programTitle: recipient.batch.programName || recipient.batch.title,
      issueDate,
    });

    const safeFileName = recipient.fullName.replace(/[^a-zA-Z0-9_-]+/g, "_");
    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Certificate_${safeFileName}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate certificate PDF" },
      { status: 500 }
    );
  }
}
