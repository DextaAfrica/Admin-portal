import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureCertificateSchema } from "@/lib/certificates/schema";
import { backendApi } from "@/lib/backend-api";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { code: string } }
) {
  try {
    await ensureCertificateSchema();

    const record = await prisma.certificateRecipient.findUnique({
      where: { certificateCode: params.code },
      include: {
        batch: {
          include: {
            template: { select: { name: true } },
          },
        },
      },
    });

    if (record) {
      return NextResponse.json({
        verified: true,
        certificate: {
          certificateCode: record.certificateCode,
          fullName: record.fullName,
          email: record.email,
          programName: record.batch.programName || record.batch.title,
          batchTitle: record.batch.title,
          templateName: record.batch.template.name,
          status: record.status,
          issuedAt: record.sentAt || record.createdAt,
        },
      });
    }

    // Fallback to Go Core Backend if not in local SQLite
    const goRes = await backendApi.certificates.verify(params.code).catch(() => null);
    if (goRes?.data) {
      return NextResponse.json({ verified: true, certificate: goRes.data });
    }

    return NextResponse.json(
      { verified: false, error: "Certificate code not found" },
      { status: 404 }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { verified: false, error: err instanceof Error ? err.message : "Verification error" },
      { status: 500 }
    );
  }
}
