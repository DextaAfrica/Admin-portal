import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureCertificateSchema } from "@/lib/certificates/schema";
import {
  generateCertificatePdf,
  CertificateFieldConfig,
  DEFAULT_CERTIFICATE_FIELDS,
} from "@/lib/certificates/pdf-generator";
import { sendEmail } from "@/lib/email/dispatcher";
import { backendApi } from "@/lib/backend-api";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function interpolateTemplate(
  tpl: string,
  vars: { name: string; email: string; program: string; certificate_id: string; verify_url: string }
): string {
  return tpl
    .replace(/\{\{\s*name\s*\}\}/gi, vars.name)
    .replace(/\{\{\s*participant_name\s*\}\}/gi, vars.name)
    .replace(/\{\{\s*email\s*\}\}/gi, vars.email)
    .replace(/\{\{\s*program\s*\}\}/gi, vars.program)
    .replace(/\{\{\s*certificate_id\s*\}\}/gi, vars.certificate_id)
    .replace(/\{\{\s*verify_url\s*\}\}/gi, vars.verify_url);
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureCertificateSchema();

    const body = await req.json().catch(() => ({}));
    const retryFailedOnly = Boolean(body?.retryFailedOnly);

    const batch = await prisma.certificateBatch.findUnique({
      where: { id: params.id },
      include: {
        template: true,
        recipients: true,
      },
    });

    if (!batch) {
      return NextResponse.json({ error: "Certificate batch not found" }, { status: 404 });
    }

    const targets = batch.recipients.filter((r) =>
      retryFailedOnly ? r.status === "FAILED" : r.status !== "SENT"
    );

    if (targets.length === 0) {
      return NextResponse.json({ batch, message: "All certificates in this batch have already been sent." });
    }

    await prisma.certificateBatch.update({
      where: { id: batch.id },
      data: { status: "PROCESSING" },
    });

    let fields: CertificateFieldConfig[] = DEFAULT_CERTIFICATE_FIELDS;
    try {
      const parsedFields = JSON.parse(batch.template.fieldsJson || "[]");
      if (Array.isArray(parsedFields) && parsedFields.length > 0) {
        fields = parsedFields;
      }
    } catch {
      fields = DEFAULT_CERTIFICATE_FIELDS;
    }

    const issueDate = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });

    const baseUrl = (
      process.env.NEXT_PUBLIC_VERIFY_URL ||
      process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ||
      "https://dextaafrica.com"
    ).replace(/\/+$/, "");

    let sentInRun = 0;
    let failedInRun = 0;

    for (let i = 0; i < targets.length; i += batch.batchSize) {
      const chunk = targets.slice(i, i + batch.batchSize);

      for (const recipient of chunk) {
        const verifyUrl = `${baseUrl}/verify/${encodeURIComponent(recipient.certificateCode)}`;
        try {
          const pdfBuffer = await generateCertificatePdf({
            backgroundUrl: batch.template.backgroundUrl,
            canvasWidth: batch.template.canvasWidth,
            canvasHeight: batch.template.canvasHeight,
            fields,
            participantName: recipient.fullName,
            certificateCode: recipient.certificateCode,
            programTitle: batch.programName || batch.title,
            issueDate,
            verifyBaseUrl: baseUrl,
          });

          const subject = interpolateTemplate(
            batch.emailSubject || "Your Official Dexta Africa Certificate",
            {
              name: recipient.fullName,
              email: recipient.email,
              program: batch.programName || batch.title,
              certificate_id: recipient.certificateCode,
              verify_url: verifyUrl,
            }
          );

          const htmlBody = interpolateTemplate(batch.emailBody, {
            name: recipient.fullName,
            email: recipient.email,
            program: batch.programName || batch.title,
            certificate_id: recipient.certificateCode,
            verify_url: verifyUrl,
          });

          const programLabel = batch.programName || batch.title;
          const wrappedHtml = `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
              <div style="background-color: #0f172a; padding: 24px; text-align: center; border-bottom: 3px solid #dc2626;">
                <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700; letter-spacing: 0.5px;">DEXTA AFRICA</h1>
                <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">Official Certificate &amp; Credential</p>
              </div>

              <div style="padding: 32px 28px;">
                <div style="color: #334155; font-size: 14px; line-height: 1.65; margin-bottom: 24px;">
                  ${htmlBody}
                </div>

                <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
                  <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                    <tr>
                      <td style="padding: 6px 0; color: #64748b; width: 140px;">Recipient:</td>
                      <td style="padding: 6px 0; color: #0f172a; font-weight: 600;">${recipient.fullName}</td>
                    </tr>
                    <tr>
                      <td style="padding: 6px 0; color: #64748b;">Program / Cohort:</td>
                      <td style="padding: 6px 0; color: #0f172a; font-weight: 600;">${programLabel}</td>
                    </tr>
                    <tr>
                      <td style="padding: 6px 0; color: #64748b;">Issued Date:</td>
                      <td style="padding: 6px 0; color: #0f172a; font-weight: 600;">${issueDate}</td>
                    </tr>
                    <tr>
                      <td style="padding: 6px 0; color: #64748b;">Certificate ID:</td>
                      <td style="padding: 6px 0; color: #dc2626; font-family: monospace; font-weight: 700;">${recipient.certificateCode}</td>
                    </tr>
                  </table>
                </div>

                <div style="text-align: center; margin-bottom: 24px;">
                  <a href="${verifyUrl}" style="display: inline-block; background-color: #dc2626; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 700; padding: 12px 24px; border-radius: 8px;">
                    Verify Credential Online &rarr;
                  </a>
                </div>

                <p style="color: #64748b; font-size: 12px; line-height: 1.5; margin: 0;">
                  Your personalized official certificate PDF is attached to this email. Anyone can independently verify its authenticity at <a href="${verifyUrl}" style="color: #dc2626; text-decoration: none; font-weight: 600;">${verifyUrl}</a>.
                </p>
              </div>

              <div style="background-color: #f8fafc; padding: 16px 24px; border-top: 1px solid #e2e8f0; text-align: center;">
                <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                  &copy; ${new Date().getFullYear()} Dexta Africa Limited &bull; Official Credential Registry
                </p>
              </div>
            </div>
          `;

          const safeFileName = recipient.fullName.replace(/[^a-zA-Z0-9_-]+/g, "_");
          const result = await sendEmail({
            to: recipient.email,
            subject,
            html: wrappedHtml,
            attachments: [
              {
                filename: `Certificate_${safeFileName}.pdf`,
                content: pdfBuffer,
                contentType: "application/pdf",
              },
            ],
          });

          if (!result.success) {
            throw new Error(result.error || "SMTP delivery failed");
          }

          await prisma.certificateRecipient.update({
            where: { id: recipient.id },
            data: {
              status: "SENT",
              errorMessage: null,
              sentAt: new Date(),
            },
          });
          sentInRun++;
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : "Delivery failed";
          await prisma.certificateRecipient.update({
            where: { id: recipient.id },
            data: {
              status: "FAILED",
              errorMessage: msg,
            },
          });
          failedInRun++;
        }
      }

      if (i + batch.batchSize < targets.length && batch.delaySeconds > 0) {
        await sleep(batch.delaySeconds * 1000);
      }
    }

    const updatedRecipients = await prisma.certificateRecipient.findMany({
      where: { batchId: batch.id },
      orderBy: { createdAt: "asc" },
    });

    const totalSent = updatedRecipients.filter((r) => r.status === "SENT").length;
    const totalFailed = updatedRecipients.filter((r) => r.status === "FAILED").length;
    const finalStatus =
      totalFailed === 0 && totalSent === updatedRecipients.length
        ? "COMPLETED"
        : totalSent > 0
          ? "PARTIAL_FAILURE"
          : "FAILED";

    const updatedBatch = await prisma.certificateBatch.update({
      where: { id: batch.id },
      data: {
        sentCount: totalSent,
        failedCount: totalFailed,
        status: finalStatus,
        completedAt: new Date(),
      },
      include: {
        template: true,
        recipients: { orderBy: { createdAt: "asc" } },
      },
    });

    backendApi.certificates
      .syncBatch(
        {
          id: updatedBatch.id,
          templateId: updatedBatch.templateId,
          title: updatedBatch.title,
          programName: updatedBatch.programName,
          emailSubject: updatedBatch.emailSubject,
          emailBody: updatedBatch.emailBody,
          batchSize: updatedBatch.batchSize,
          delaySeconds: updatedBatch.delaySeconds,
          totalRecipients: updatedBatch.totalRecipients,
          sentCount: updatedBatch.sentCount,
          failedCount: updatedBatch.failedCount,
          status: updatedBatch.status,
          createdBy: user.email,
          completedAt: updatedBatch.completedAt?.toISOString(),
          recipients: updatedBatch.recipients.map((rec) => ({
            id: rec.id,
            batchId: updatedBatch.id,
            fullName: rec.fullName,
            email: rec.email,
            certificateCode: rec.certificateCode,
            status: rec.status,
            errorMessage: rec.errorMessage || "",
            sentAt: rec.sentAt?.toISOString() || null,
          })),
        },
        user.email
      )
      .catch(() => {});

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CERTIFICATE_BATCH_DISPATCHED",
      entity: "CertificateBatch",
      entityId: updatedBatch.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { sentInRun, failedInRun, totalSent, totalFailed },
    }).catch(() => {});

    return NextResponse.json({
      batch: updatedBatch,
      summary: { sentInRun, failedInRun, totalSent, totalFailed },
    });
  } catch (err: unknown) {
    console.error("Certificate batch dispatch error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to dispatch certificates" },
      { status: 500 }
    );
  }
}
