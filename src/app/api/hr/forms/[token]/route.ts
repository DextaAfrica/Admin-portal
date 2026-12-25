import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import { decryptVaultText, encryptVaultText } from "@/lib/hr/vault-crypto";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    await ensureHrSchema();
    const { token } = await context.params;
    const submission = await prisma.hrFormSubmission.findUnique({
      where: { token },
    });
    if (!submission) {
      return NextResponse.json({ error: "Form link not found or expired." }, { status: 404 });
    }

    return NextResponse.json({
      submission: {
        id: submission.id,
        formType: submission.formType,
        token: submission.token,
        employeeId: submission.employeeId,
        employeeName: submission.employeeName,
        employeeEmail: submission.employeeEmail,
        status: submission.status,
        payload: JSON.parse(decryptVaultText(submission.payloadJson, "{}")),
        attachments: JSON.parse(decryptVaultText(submission.attachmentsJson, "[]")),
        updatedAt: submission.updatedAt,
      },
    });
  } catch (err: unknown) {
    console.error("GET /api/hr/forms/[token] error:", err);
    return NextResponse.json(
      { error: "Failed to load form" },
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
    if (!token || token.length > 128) {
      return NextResponse.json({ error: "Invalid form token." }, { status: 400 });
    }

    const existing = await prisma.hrFormSubmission.findUnique({ where: { token } });
    if (!existing) {
      return NextResponse.json({ error: "Form link not found or expired." }, { status: 404 });
    }

    // Prevent post-submission tampering: once submitted/reviewed/approved, form is immutable
    const editableStatuses = new Set(["DRAFT", "SENT", "PENDING", "OPEN"]);
    if (!editableStatuses.has((existing.status || "").toUpperCase())) {
      return NextResponse.json(
        { error: "This form has already been submitted and locked." },
        { status: 409 }
      );
    }

    const body = await req.json();
    const payload = body?.payload && typeof body.payload === "object" ? body.payload : {};
    const attachments = Array.isArray(body?.attachments) ? body.attachments.slice(0, 20) : [];
    const payloadJson = JSON.stringify(payload);
    const attachmentsJson = JSON.stringify(attachments);

    if (payloadJson.length > 64_000 || attachmentsJson.length > 32_000) {
      return NextResponse.json(
        { error: "Submission payload exceeds maximum allowed size." },
        { status: 413 }
      );
    }

    const employeeName = String(
      body.employeeName || payload.employeeName || payload.candidateName || payload.traineeName || existing.employeeName
    ).trim().slice(0, 120);
    const employeeEmail = String(
      body.employeeEmail || payload.employeeEmail || existing.employeeEmail
    )
      .trim()
      .toLowerCase()
      .slice(0, 160);

    const updated = await prisma.hrFormSubmission.update({
      where: { token },
      data: {
        employeeName,
        employeeEmail,
        status: "SUBMITTED",
        payloadJson: encryptVaultText(payloadJson),
        attachmentsJson: encryptVaultText(attachmentsJson),
      },
    });

    return NextResponse.json({
      success: true,
      submission: {
        id: updated.id,
        formType: updated.formType,
        token: updated.token,
        status: updated.status,
        employeeName: updated.employeeName,
      },
    });
  } catch (err: unknown) {
    console.error("POST /api/hr/forms/[token] error:", err);
    return NextResponse.json(
      { error: "Failed to submit form" },
      { status: 500 }
    );
  }
}
