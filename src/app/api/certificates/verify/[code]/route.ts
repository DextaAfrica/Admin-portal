import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureCertificateSchema } from "@/lib/certificates/schema";
import { verifyVerificationToken } from "@/lib/certificates/verification-token";
import { createRateLimiter, getClientIp } from "@/lib/security/rate-limit";
import { backendApi } from "@/lib/backend-api";

export const dynamic = "force-dynamic";

const isRateLimited = createRateLimiter({ windowMs: 60_000, maxRequests: 20 });

const SECURITY_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function GET(
  req: NextRequest,
  { params }: { params: { code: string } }
) {
  const host = (req.headers.get("host") || "").split(":")[0].toLowerCase();
  if (host.startsWith("admin.")) {
    return NextResponse.json(
      { verified: false, error: "Not found" },
      { status: 404, headers: SECURITY_HEADERS }
    );
  }

  const clientIp = getClientIp(req);
  if (isRateLimited(clientIp)) {
    return NextResponse.json(
      { verified: false, error: "Too many verification requests. Please wait a moment." },
      { status: 429, headers: SECURITY_HEADERS }
    );
  }

  try {
    const rawToken = decodeURIComponent(params.code || "").trim();
    const certificateCode = verifyVerificationToken(rawToken);

    if (!certificateCode) {
      return NextResponse.json(
        {
          verified: false,
          error: "Invalid or unsigned verification credential.",
        },
        { status: 403, headers: SECURITY_HEADERS }
      );
    }

    await ensureCertificateSchema();

    const record = await prisma.certificateRecipient.findUnique({
      where: { certificateCode },
      include: {
        batch: {
          include: {
            template: { select: { name: true } },
          },
        },
      },
    });

    if (record) {
      return NextResponse.json(
        {
          verified: true,
          credential: {
            fullName: record.fullName,
            programName: record.batch.programName || record.batch.title,
            templateName: record.batch.template.name,
            issuedAt: record.sentAt || record.createdAt,
            authority: "Dexta Africa Limited",
          },
        },
        { headers: SECURITY_HEADERS }
      );
    }

    // Fallback to Go Core Backend only after cryptographic token verification succeeds
    const goRes = await backendApi.certificates.verify(certificateCode).catch(() => null);
    const goData = goRes?.data as
      | {
          fullName?: string;
          programName?: string;
          templateName?: string;
          issuedAt?: string;
        }
      | undefined;

    if (goData?.fullName) {
      return NextResponse.json(
        {
          verified: true,
          credential: {
            fullName: goData.fullName,
            programName: goData.programName || "Dexta Africa Program",
            templateName: goData.templateName || "Official Certificate",
            issuedAt: goData.issuedAt || new Date().toISOString(),
            authority: "Dexta Africa Limited",
          },
        },
        { headers: SECURITY_HEADERS }
      );
    }

    return NextResponse.json(
      { verified: false, error: "Credential record not found" },
      { status: 404, headers: SECURITY_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { verified: false, error: "Verification service unavailable" },
      { status: 500, headers: SECURITY_HEADERS }
    );
  }
}
