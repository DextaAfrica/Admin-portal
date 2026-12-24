import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";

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
        payload: JSON.parse(submission.payloadJson || "{}"),
        attachments: JSON.parse(submission.attachmentsJson || "[]"),
        updatedAt: submission.updatedAt,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load form" },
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
    const existing = await prisma.hrFormSubmission.findUnique({ where: { token } });
    if (!existing) {
      return NextResponse.json({ error: "Form link not found or expired." }, { status: 404 });
    }

    const body = await req.json();
    const payload = body.payload || {};
    const attachments = Array.isArray(body.attachments) ? body.attachments : [];
    const employeeName = String(
      body.employeeName || payload.employeeName || payload.candidateName || payload.traineeName || existing.employeeName
    ).trim();
    const employeeEmail = String(
      body.employeeEmail || payload.employeeEmail || existing.employeeEmail
    )
      .trim()
      .toLowerCase();

    const updated = await prisma.hrFormSubmission.update({
      where: { token },
      data: {
        employeeName,
        employeeEmail,
        status: "SUBMITTED",
        payloadJson: JSON.stringify(payload),
        attachmentsJson: JSON.stringify(attachments),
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
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit form" },
      { status: 500 }
    );
  }
}
