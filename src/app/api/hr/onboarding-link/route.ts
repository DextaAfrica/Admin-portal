import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";
import { sendEmail } from "@/lib/email/dispatcher";
import { dispatchHrDepartmentNotifications } from "@/lib/hr/notifications";
import { logAuditEvent } from "@/lib/auth/audit";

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
    const { employeeId } = await req.json();
    if (!employeeId) {
      return NextResponse.json({ error: "employeeId is required" }, { status: 400 });
    }

    const emp = await prisma.employeeProfile.findUnique({ where: { id: employeeId } });
    if (!emp) {
      return NextResponse.json({ error: "Employee profile not found" }, { status: 404 });
    }

    const token =
      emp.onboardingToken || `ONB-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;

    if (!emp.onboardingToken) {
      await prisma.employeeProfile.update({
        where: { id: emp.id },
        data: { onboardingToken: token },
      });
    }

    // Prefer configured canonical app URL in production to prevent Host/Origin header poisoning
    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      (process.env.NODE_ENV !== "production" ? req.headers.get("origin") : null) ||
      "http://ops.localhost:3000";
    const onboardingUrl = `${origin.replace(/\/+$/, "")}/hr/onboarding/${token}`;

    const recipient = emp.workEmail || emp.personalEmail;
    let emailSent = false;
    if (recipient) {
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden; color: #18181b;">
          <div style="background: #18181b; color: #ffffff; padding: 24px 26px; border-bottom: 4px solid #ed2618;">
            <p style="margin: 0; font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: #f87171; font-weight: 800;">DEXTA AFRICA LIMITED • HR ONBOARDING</p>
            <h1 style="margin: 6px 0 0; font-size: 20px; font-weight: 800;">Complete Your Onboarding Document Vault</h1>
          </div>
          <div style="padding: 24px 26px; font-size: 14px; line-height: 1.7; color: #3f3f46;">
            <p style="margin: 0 0 12px;">Dear <strong>${emp.fullName}</strong>,</p>
            <p style="margin: 0 0 16px;">
              To complete your personnel onboarding for <strong>${emp.jobTitle} (${emp.department})</strong>, please review our NDPA Data Privacy &amp; Retention Policy and upload your required onboarding documents using your secure link below:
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
