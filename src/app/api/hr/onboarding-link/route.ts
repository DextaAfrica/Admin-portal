import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";
import { sendEmail } from "@/lib/email/dispatcher";
import { dispatchHrDepartmentNotifications } from "@/lib/hr/notifications";
import { logAuditEvent } from "@/lib/auth/audit";
import {
  renderDextaEmailFooter,
  renderDextaEmailHeader,
  resolveEmailAssetOrigin,
} from "@/lib/hr/email-brand";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isManagement && !scope.isSuperAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await ensureHrSchema();
    const { employeeId, action, employeeIds, onlyMissingDocs = true } = await req.json();

    if (action === "send_bulk") {
      const targetList = await prisma.employeeProfile.findMany({
        where: {
          status: { in: ["ACTIVE", "ONBOARDING", "PROBATION", "ON_LEAVE"] },
          ...(Array.isArray(employeeIds) && employeeIds.length > 0
            ? { id: { in: employeeIds } }
            : {}),
        },
        include: { documents: true },
        orderBy: { fullName: "asc" },
      });

      const origin =
        process.env.NEXT_PUBLIC_APP_URL ||
        (process.env.NODE_ENV !== "production" ? req.headers.get("origin") : null) ||
        "http://ops.localhost:3000";
      const cleanOrigin = origin.replace(/\/+$/, "");
      const emailOrigin = resolveEmailAssetOrigin(cleanOrigin);
      const expiresAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);

      let sentCount = 0;
      let skippedCount = 0;
      let failedCount = 0;

      for (const emp of targetList) {
        const hasBank = Boolean(emp.bankName && emp.bankAccountNumber);
        const hasPolicy = Boolean(emp.privacyPolicyAcceptedAt);
        const docCount = emp.documents.length;
        const isComplete = hasPolicy && hasBank && docCount >= 4;

        if (onlyMissingDocs && isComplete) {
          skippedCount += 1;
          continue;
        }

        const recipient = emp.workEmail || emp.personalEmail;
        if (!recipient) {
          skippedCount += 1;
          continue;
        }

        const token =
          emp.onboardingToken || `ONB-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;

        await prisma.employeeProfile.update({
          where: { id: emp.id },
          data: {
            onboardingToken: token,
            onboardingExpiresAt: expiresAt,
          },
        });

        const onboardingUrl = `${cleanOrigin}/hr/onboarding/${token}`;
        const html = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden; color: #18181b;">
            ${renderDextaEmailHeader({
              origin: emailOrigin,
              eyebrow: "DEXTA AFRICA LIMITED • STAFF ONBOARDING & RECORDS VAULT",
              title: "Complete Your Personnel Records & Document Vault",
            })}
            <div style="padding: 24px 26px; font-size: 14px; line-height: 1.7; color: #3f3f46;">
              <p style="margin: 0 0 12px;">Dear <strong>${emp.fullName}</strong>,</p>
              <p style="margin: 0 0 16px;">
                As part of Dexta Africa Limited's enterprise personnel records update for <strong>${emp.jobTitle} (${emp.department})</strong>, please open your encrypted onboarding vault to verify your Biodata, Birthday, Wedding Anniversary (if applicable), Next of Kin, Salary Bank/PFA/TIN details, and upload your required credentials. <strong>This secure link is active for 5 days.</strong>
              </p>
              <div style="margin: 22px 0;">
                <a href="${onboardingUrl}" style="display: inline-block; background: #ed2618; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 12px 22px; border-radius: 10px;">
                  Open Secure Onboarding Vault
                </a>
              </div>
              <p style="margin: 0; font-size: 12px; color: #71717a;">
                Staff ID: <strong>${emp.employeeNumber}</strong> • Protected by OTP verification &amp; AES-256-GCM encryption.
              </p>
            </div>
            ${renderDextaEmailFooter()}
          </div>
        `;

        const mailRes = await sendEmail({
          to: recipient,
          subject: `Action Required: Complete Your Dexta Africa Personnel Onboarding Vault`,
          html,
          includeBulkHeaders: false,
        }).catch(() => ({ success: false }));

        if (mailRes.success) {
          sentCount += 1;
        } else {
          failedCount += 1;
        }
      }

      await Promise.all([
        dispatchHrDepartmentNotifications(["IT"], {
          title: `Bulk Onboarding Vault Links Dispatched (${sentCount} staff)`,
          message: `${user.fullName} issued 5-day encrypted onboarding vault links to ${sentCount} staff member(s) (${skippedCount} skipped, ${failedCount} failed).`,
          type: "SYSTEM_ALERT",
          link: "/hr?tab=documents",
        }).catch(() => {}),
        logAuditEvent({
          actorId: user.id,
          actorEmail: user.email,
          action: "HR_BULK_ONBOARDING_LINKS_SENT",
          entity: "EmployeeProfile",
          metadata: { sentCount, skippedCount, failedCount, onlyMissingDocs },
        }).catch(() => {}),
      ]);

      return NextResponse.json({
        success: true,
        sentCount,
        skippedCount,
        failedCount,
        totalTargeted: targetList.length,
      });
    }

    if (action === "send_reminders") {
      const now = new Date();
      const pendingStaff = await prisma.employeeProfile.findMany({
        where: {
          onboardingToken: { not: null },
          onboardingExpiresAt: { gt: now },
          status: { in: ["ONBOARDING", "ACTIVE", "PROBATION"] },
        },
        include: { documents: true },
      });

      const origin =
        req.headers.get("origin") ||
        process.env.NEXT_PUBLIC_APP_URL ||
        "http://ops.localhost:3000";
      let remindedCount = 0;

      for (const s of pendingStaff) {
        const hasBank = Boolean(s.bankName && s.bankAccountNumber);
        const docCount = s.documents.length;
        if (s.privacyPolicyAcceptedAt && hasBank && docCount >= 3) continue;
        const email = s.workEmail || s.personalEmail;
        if (!email || !s.onboardingToken) continue;

        const daysLeft = Math.max(
          1,
          Math.ceil(((s.onboardingExpiresAt?.getTime() || now.getTime()) - now.getTime()) / (1000 * 60 * 60 * 24))
        );
        const emailOrigin = resolveEmailAssetOrigin(origin);
        await sendEmail({
          to: email,
          subject: `Reminder (${daysLeft} day(s) left): Complete Your Dexta Africa Onboarding`,
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden; color: #18181b;">
              ${renderDextaEmailHeader({
                origin: emailOrigin,
                eyebrow: "DEXTA AFRICA LIMITED • HR ONBOARDING REMINDER",
                title: "Onboarding Completion Reminder",
              })}
              <div style="padding: 24px 26px; font-size: 14px; line-height: 1.7; color: #3f3f46;">
                <p style="margin: 0 0 12px;">Hello <strong>${s.fullName}</strong>,</p>
                <p style="margin: 0 0 16px;">Your secure onboarding portal is still incomplete (${docCount} document(s) uploaded, bank/payroll details ${hasBank ? "saved" : "pending"}). Your link remains active for <strong>${daysLeft} more day(s)</strong>.</p>
                <p style="margin: 20px 0 0;"><a href="${origin}/hr/onboarding/${s.onboardingToken}" style="display: inline-block; background: #ed2618; color: #fff; text-decoration: none; padding: 12px 22px; border-radius: 10px; font-weight: 700; font-size: 13px;">Complete Onboarding Now</a></p>
              </div>
              ${renderDextaEmailFooter()}
            </div>
          `,
          includeBulkHeaders: false,
        }).catch(() => {});
        remindedCount += 1;
      }

      return NextResponse.json({ success: true, remindedCount });
    }

    if (!employeeId) {
      return NextResponse.json({ error: "employeeId is required" }, { status: 400 });
    }

    const emp = await prisma.employeeProfile.findUnique({ where: { id: employeeId } });
    if (!emp) {
      return NextResponse.json({ error: "Employee profile not found" }, { status: 404 });
    }

    const token =
      emp.onboardingToken || `ONB-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;
    const expiresAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000); // Active for 5 days

    await prisma.employeeProfile.update({
      where: { id: emp.id },
      data: {
        onboardingToken: token,
        onboardingExpiresAt: expiresAt,
      },
    });

    // Prefer configured canonical app URL in production to prevent Host/Origin header poisoning
    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      (process.env.NODE_ENV !== "production" ? req.headers.get("origin") : null) ||
      "http://ops.localhost:3000";
    const onboardingUrl = `${origin.replace(/\/+$/, "")}/hr/onboarding/${token}`;

    const recipient = emp.workEmail || emp.personalEmail;
    let emailSent = false;
    if (recipient) {
      const emailOrigin = resolveEmailAssetOrigin(origin);
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden; color: #18181b;">
          ${renderDextaEmailHeader({
            origin: emailOrigin,
            eyebrow: "DEXTA AFRICA LIMITED • HR ONBOARDING",
            title: "Complete Your Onboarding Document Vault",
          })}
          <div style="padding: 24px 26px; font-size: 14px; line-height: 1.7; color: #3f3f46;">
            <p style="margin: 0 0 12px;">Dear <strong>${emp.fullName}</strong>,</p>
            <p style="margin: 0 0 16px;">
              To complete your personnel onboarding for <strong>${emp.jobTitle} (${emp.department})</strong>, please review our NDPA Data Privacy &amp; Retention Policy, enter your Biodata, Next of Kin, and Salary Bank/PFA/TIN details, and upload your required documents. <strong>This secure link is active for 5 days.</strong>
            </p>
            <div style="margin: 22px 0;">
              <a href="${onboardingUrl}" style="display: inline-block; background: #ed2618; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 12px 22px; border-radius: 10px;">
                Open Secure Onboarding Vault
              </a>
            </div>
            <p style="margin: 0; font-size: 12px; color: #71717a;">
              Required items: Government ID, Academic/Professional Certificates, Biodata, Guarantor Form, Bank/PFA/TIN, and Countersigned Contract.
            </p>
          </div>
          ${renderDextaEmailFooter()}
        </div>
      `;
      const mailRes = await sendEmail({
        to: recipient,
        subject: `Action Required: Complete Your Dexta Africa Onboarding Vault`,
        html,
        includeBulkHeaders: false,
      });
      emailSent = mailRes.success;
    }

    await Promise.all([
      dispatchHrDepartmentNotifications(["IT"], {
        title: `Onboarding Vault Link Issued: ${emp.fullName}`,
        message: `HR dispatched an encrypted onboarding vault link to ${recipient || "staff"} (OTP protected).`,
        type: "SYSTEM_ALERT",
        link: "/hr?tab=documents",
      }).catch(() => {}),
      logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "HR_ONBOARDING_LINK_SENT",
        entity: "EmployeeProfile",
        entityId: emp.id,
        metadata: { recipient, emailSent },
      }).catch(() => {}),
    ]);

    return NextResponse.json({
      success: true,
      emailSent,
    });
  } catch (err: unknown) {
    console.error("POST /api/hr/onboarding-link error:", err);
    return NextResponse.json(
      { error: "Failed to generate onboarding link" },
      { status: 500 }
    );
  }
}
