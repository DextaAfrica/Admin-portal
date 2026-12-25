import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import {
  EMPLOYEE_DATA_PRIVACY_POLICY,
  NDPA_PRIVACY_POLICY_VERSION,
  REQUIRED_ONBOARDING_DOCUMENTS,
} from "@/lib/hr/privacy-policy";
import { dispatchHrNotification } from "@/lib/hr/notifications";

export const dynamic = "force-dynamic";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    await ensureHrSchema();
    const { token } = await context.params;
    const emp = await prisma.employeeProfile.findUnique({
      where: { onboardingToken: token },
      include: { documents: { orderBy: { createdAt: "desc" } } },
    });

    if (!emp) {
      return NextResponse.json({ error: "Invalid or expired onboarding link." }, { status: 404 });
    }

    return NextResponse.json({
      employee: {
        id: emp.id,
        employeeNumber: emp.employeeNumber,
        fullName: emp.fullName,
        department: emp.department,
        jobTitle: emp.jobTitle,
        privacyPolicyAcceptedAt: emp.privacyPolicyAcceptedAt,
        privacyPolicyVersion: emp.privacyPolicyVersion,
      },
      policy: EMPLOYEE_DATA_PRIVACY_POLICY,
      checklist: REQUIRED_ONBOARDING_DOCUMENTS,
      documents: emp.documents.map((d) => ({
        id: d.id,
        title: d.title,
        category: d.category,
        fileUrl: d.fileUrl,
        verificationStatus: d.verificationStatus,
        scanNotes: d.scanNotes,
        sha256Hash: d.sha256Hash,
        updatedAt: d.updatedAt,
      })),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load onboarding portal" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    await ensureHrSchema();
    const { token } = await context.params;
    const emp = await prisma.employeeProfile.findUnique({
      where: { onboardingToken: token },
    });

    if (!emp) {
      return NextResponse.json({ error: "Invalid or expired onboarding link." }, { status: 404 });
    }

    const contentType = req.headers.get("content-type") || "";
    const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";

    if (contentType.includes("application/json")) {
      const body = await req.json();
      if (body.action === "accept_privacy_policy") {
        const updated = await prisma.employeeProfile.update({
          where: { id: emp.id },
          data: {
            privacyPolicyAcceptedAt: new Date(),
            privacyPolicyVersion: NDPA_PRIVACY_POLICY_VERSION,
            privacyConsentIp: clientIp,
          },
        });
        return NextResponse.json({
          success: true,
          privacyPolicyAcceptedAt: updated.privacyPolicyAcceptedAt,
        });
      }
      return NextResponse.json({ error: "Unsupported JSON action" }, { status: 400 });
    }

    if (!emp.privacyPolicyAcceptedAt) {
      return NextResponse.json(
        { error: "Please accept the Employee Data Privacy & Retention Policy before uploading documents." },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const category = String(formData.get("category") || "").trim().toUpperCase();
    const title = String(formData.get("title") || category).trim();

    if (!file || !(file instanceof File) || !category) {
      return NextResponse.json({ error: "File and document category are required." }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Invalid file type. Only PDF, PNG, JPG, and WebP files are accepted." },
        { status: 400 }
      );
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File exceeds 10MB limit. Please upload a compressed PDF or image." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const sha256Hash = crypto.createHash("sha256").update(buffer).digest("hex");

    const uploadDir = path.join(process.cwd(), "public", "uploads", "onboarding", emp.id);
    fs.mkdirSync(uploadDir, { recursive: true });
    const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const fullPath = path.join(uploadDir, safeName);
    fs.writeFileSync(fullPath, buffer);
    const fileUrl = `/uploads/onboarding/${emp.id}/${safeName}`;

    // Replace rejected or previous draft of same category if present, or create new
    const existingRejected = await prisma.employeeDocument.findFirst({
      where: { employeeId: emp.id, category, verificationStatus: "REJECTED_REUPLOAD" },
    });

    const doc = existingRejected
      ? await prisma.employeeDocument.update({
          where: { id: existingRejected.id },
          data: {
            title,
            fileUrl,
            fileSize: file.size,
            mimeType: file.type,
            verified: false,
            verificationStatus: "PENDING_HR_REVIEW",
            scanNotes: null,
            sha256Hash,
          },
        })
      : await prisma.employeeDocument.create({
          data: {
            employeeId: emp.id,
            title,
            category,
            fileUrl,
            fileSize: file.size,
            mimeType: file.type,
            verified: false,
            verificationStatus: "PENDING_HR_REVIEW",
            sha256Hash,
          },
        });

    await dispatchHrNotification({
      department: "HR",
      title: `Onboarding Document Uploaded: ${emp.fullName}`,
      message: `${emp.fullName} uploaded ${title} (${category}) for HR verification scan.`,
      type: "APPROVAL_REQUEST",
      link: "/hr?tab=documents",
    }).catch(() => {});

    return NextResponse.json({ success: true, document: doc }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Document upload failed" },
      { status: 500 }
    );
  }
}
