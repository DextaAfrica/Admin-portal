import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import {
  generateCertificatePdf,
  CertificateFieldConfig,
  DEFAULT_CERTIFICATE_FIELDS,
} from "@/lib/certificates/pdf-generator";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const {
      backgroundUrl,
      canvasWidth = 1200,
      canvasHeight = 850,
      fields = DEFAULT_CERTIFICATE_FIELDS,
      participantName = "Adaeze Okafor",
      certificateCode = "DXT-CERT-2026-PREVIEW",
      programTitle = "Dexta Africa Executive Leadership Cohort",
      issueDate = new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }),
    } = body as {
      backgroundUrl: string;
      canvasWidth?: number;
      canvasHeight?: number;
      fields: CertificateFieldConfig[];
      participantName?: string;
      certificateCode?: string;
      programTitle?: string;
      issueDate?: string;
    };

    if (!backgroundUrl) {
      return NextResponse.json({ error: "backgroundUrl is required" }, { status: 400 });
    }

    const pdfBuffer = await generateCertificatePdf({
      backgroundUrl,
      canvasWidth,
      canvasHeight,
      fields,
      participantName,
      certificateCode,
      programTitle,
      issueDate,
    });

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="certificate-preview.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err: unknown) {
    console.error("Certificate preview error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate certificate preview" },
      { status: 500 }
    );
  }
}
