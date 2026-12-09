import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureCertificateSchema } from "@/lib/certificates/schema";
import {
  buildGatedVerifyUrl,
  getPublicVerifyBaseUrl,
} from "@/lib/certificates/verification-token";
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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
    const includeOfficialBadge = Boolean(body?.includeOfficialBadge);
    const includeCredentialSummary = Boolean(body?.includeCredentialSummary);
    const includeVerifyLink = Boolean(body?.includeVerifyLink);
    const rawSignatureImageUrl =
      typeof body?.signatureImageUrl === "string" ? body.signatureImageUrl.trim() : "";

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

    const baseUrl = getPublicVerifyBaseUrl();

    let sentInRun = 0;
    let failedInRun = 0;

    for (let i = 0; i < targets.length; i += batch.batchSize) {
      const chunk = targets.slice(i, i + batch.batchSize);

      for (const recipient of chunk) {
        const verifyUrl = buildGatedVerifyUrl(recipient.certificateCode, baseUrl);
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
          const safeRecipientName = escapeHtml(recipient.fullName);
          const safeProgramLabel = escapeHtml(programLabel);
          const safeCertificateCode = escapeHtml(recipient.certificateCode);
          const safeVerifyUrl = escapeHtml(verifyUrl);
          const safeSubjectTitle = escapeHtml(subject);

          const headerBadgeHtml = includeOfficialBadge
            ? `<td align="right" valign="middle" style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #64748b;">
                    Official Credential
                  </td>`
            : "";

          const credentialSummaryHtml = includeCredentialSummary
            ? `<!-- Credential Summary Box -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; margin-bottom: 28px;">
                <tr>
                  <td style="padding: 22px 24px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; font-size: 14px;">
                      <tr>
                        <td class="dexta-meta-label" style="padding: 8px 0; color: #64748b; width: 170px; font-weight: 500; vertical-align: top;">Recipient:</td>
                        <td class="dexta-meta-value" style="padding: 8px 0; color: #0f172a; font-weight: 700;">${safeRecipientName}</td>
                      </tr>
                      <tr>
                        <td class="dexta-meta-label" style="padding: 8px 0; color: #64748b; width: 170px; font-weight: 500; vertical-align: top;">Program / Cohort:</td>
                        <td class="dexta-meta-value" style="padding: 8px 0; color: #0f172a; font-weight: 600;">${safeProgramLabel}</td>
                      </tr>
                      <tr>
                        <td class="dexta-meta-label" style="padding: 8px 0; color: #64748b; width: 170px; font-weight: 500; vertical-align: top;">Issued Date:</td>
                        <td class="dexta-meta-value" style="padding: 8px 0; color: #0f172a; font-weight: 600;">${escapeHtml(issueDate)}</td>
                      </tr>
                      <tr>
                        <td class="dexta-meta-label" style="padding: 8px 0 0 0; color: #64748b; width: 170px; font-weight: 500; vertical-align: top;">Certificate ID:</td>
                        <td class="dexta-meta-value" style="padding: 8px 0 0 0; color: #dc2626; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-weight: 700; letter-spacing: 0.03em;">${safeCertificateCode}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>`
            : "";

          const verifyLinkHtml = includeVerifyLink
            ? `<!-- Primary CTA -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 24px;">
                <tr>
                  <td align="left">
                    <a href="${safeVerifyUrl}" class="dexta-cta-btn" style="display: inline-block; background-color: #dc2626; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 14px 32px; border-radius: 10px;">
                      Verify Credential Online &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <p style="color: #64748b; font-size: 13px; line-height: 1.6; margin: 0;">
                Your personalized official certificate PDF is attached to this email. Anyone can independently verify its authenticity at
                <a href="${safeVerifyUrl}" style="color: #dc2626; text-decoration: none; font-weight: 600; word-break: break-all;">${safeVerifyUrl}</a>.
              </p>`
            : "";

          const resolvedSignatureUrl = rawSignatureImageUrl.startsWith("/")
            ? `${baseUrl}${rawSignatureImageUrl}`
            : /^https?:\/\//i.test(rawSignatureImageUrl)
              ? rawSignatureImageUrl
              : "";

          const signatureBannerHtml = resolvedSignatureUrl
            ? `<div style="margin: 24px 0 0 0;">
                <img src="${escapeHtml(resolvedSignatureUrl)}" alt="Email Signature" style="width: 100%; max-width: 560px; height: auto; display: block; border-radius: 12px; border: 0;" />
              </div>`
            : "";

          const wrappedHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeSubjectTitle}</title>
  <style>
    @media only screen and (max-width: 640px) {
      .dexta-outer-pad { padding: 16px 10px !important; }
      .dexta-card-pad { padding: 24px 20px !important; }
      .dexta-header-pad { padding: 20px !important; }
      .dexta-title { font-size: 21px !important; }
      .dexta-meta-label { display: block !important; width: 100% !important; padding-bottom: 2px !important; }
      .dexta-meta-value { display: block !important; width: 100% !important; padding-top: 0 !important; padding-bottom: 12px !important; }
      .dexta-cta-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; -webkit-font-smoothing: antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; background-color: #f8fafc;">
    <tr>
      <td align="center" class="dexta-outer-pad" style="padding: 32px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 760px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-top: 4px solid #dc2626; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 16px rgba(15, 23, 42, 0.04);">
          <!-- Top Brand Header -->
          <tr>
            <td class="dexta-header-pad" style="padding: 26px 40px; border-bottom: 1px solid #f1f5f9;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" valign="middle">
                    <img src="${escapeHtml(baseUrl)}/images/dexta-logo-dark.png" alt="Dexta Africa" height="28" style="display: block; height: 28px; width: auto; border: 0;" />
                  </td>
                  ${headerBadgeHtml}
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td class="dexta-card-pad" style="padding: 36px 40px;">
              <div style="display: inline-block; background-color: #fef2f2; border: 1px solid #fecaca; color: #dc2626; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; padding: 6px 14px; border-radius: 9999px; margin-bottom: 18px;">
                ${safeProgramLabel}
              </div>

              <h1 class="dexta-title" style="margin: 0 0 18px 0; font-size: 24px; line-height: 1.3; font-weight: 800; color: #0f172a; letter-spacing: -0.02em;">
                Official Certificate of Participation
              </h1>

              <div style="color: #334155; font-size: 15px; line-height: 1.7; margin-bottom: ${includeCredentialSummary || includeVerifyLink ? "28px" : "0"};">
                ${htmlBody}
              </div>

              ${credentialSummaryHtml}

              ${verifyLinkHtml}

              ${signatureBannerHtml}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 40px; border-top: 1px solid #e2e8f0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="font-size: 12px; color: #64748b; line-height: 1.5;">
                    <strong style="color: #0f172a;">Dexta Africa Limited</strong> &bull; Official Credential Registry<br />
                    <span style="color: #94a3b8;">&copy; ${new Date().getFullYear()} Dexta Africa Limited. All rights reserved.</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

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
