import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email/dispatcher";
import { ensureHrSchema } from "@/lib/hr/schema";
import {
  renderDextaEmailFooter,
  renderDextaEmailHeader,
  resolveEmailAssetOrigin,
} from "@/lib/hr/email-brand";

export type HrCelebrationType =
  | "BIRTHDAY"
  | "WORK_ANNIVERSARY"
  | "WEDDING_ANNIVERSARY"
  | "APPRECIATION";

export function buildBirthdayEmailHtml(params: {
  fullName: string;
  jobTitle: string;
  department: string;
  customMessage?: string;
}): string {
  const origin = resolveEmailAssetOrigin();
  const greeting =
    params.customMessage?.trim() ||
    `Wishing you a joyful birthday filled with good health, fulfillment, and continued success. Thank you for the energy and excellence you bring to ${params.department} as ${params.jobTitle}.`;

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden; color: #18181b;">
      ${renderDextaEmailHeader({
        origin,
        eyebrow: "DEXTA AFRICA LIMITED • BIRTHDAY CELEBRATION",
        title: `Happy Birthday, ${params.fullName}!`,
      })}
      <div style="padding: 28px 26px; line-height: 1.7; font-size: 14px; color: #3f3f46;">
        <p style="margin: 0 0 14px;">Dear <strong>${params.fullName}</strong>,</p>
        <p style="margin: 0 0 18px;">${greeting}</p>
        <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 14px 18px; text-align: center; color: #991b1b; font-weight: 700; font-size: 13px;">
          From all of us at Dexta Africa Limited — Have a wonderful celebration!
        </div>
      </div>
      ${renderDextaEmailFooter()}
    </div>
  `;
}

export function buildWorkAnniversaryEmailHtml(params: {
  fullName: string;
  jobTitle: string;
  department: string;
  yearsCount: number;
  customMessage?: string;
}): string {
  const origin = resolveEmailAssetOrigin();
  const yearLabel = params.yearsCount === 1 ? "1 Year" : `${params.yearsCount} Years`;
  const message =
    params.customMessage?.trim() ||
    `Today marks ${yearLabel} of your impactful journey with Dexta Africa Limited! Your dedication as ${params.jobTitle} in ${params.department} continues to inspire our team and drive our mission forward.`;

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden; color: #18181b;">
      ${renderDextaEmailHeader({
        origin,
        eyebrow: "DEXTA AFRICA LIMITED • WORK ANNIVERSARY",
        title: `Happy ${yearLabel} Work Anniversary!`,
      })}
      <div style="padding: 28px 26px; line-height: 1.7; font-size: 14px; color: #3f3f46;">
        <p style="margin: 0 0 14px;">Dear <strong>${params.fullName}</strong>,</p>
        <p style="margin: 0 0 18px;">${message}</p>
        <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 14px 18px; text-align: center; color: #065f46; font-weight: 700; font-size: 13px;">
          Thank you for ${yearLabel} of excellence at Dexta Africa Limited!
        </div>
      </div>
      ${renderDextaEmailFooter()}
    </div>
  `;
}

export function buildWeddingAnniversaryEmailHtml(params: {
  fullName: string;
  yearsCount: number;
  customMessage?: string;
}): string {
  const origin = resolveEmailAssetOrigin();
  const yearLabel =
    params.yearsCount >= 1
      ? params.yearsCount === 1
        ? "1st Wedding Anniversary"
        : `${params.yearsCount}th Wedding Anniversary`
      : "Wedding Anniversary";
  const message =
    params.customMessage?.trim() ||
    `Warmest congratulations to you and your spouse on your ${yearLabel}! At Dexta Africa Limited, we celebrate not only your professional excellence but also the joy, love, and harmony in your home.`;

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden; color: #18181b;">
      ${renderDextaEmailHeader({
        origin,
        eyebrow: "DEXTA AFRICA LIMITED • FAMILY MILESTONE",
        title: `Happy ${yearLabel}, ${params.fullName}!`,
      })}
      <div style="padding: 28px 26px; line-height: 1.7; font-size: 14px; color: #3f3f46;">
        <p style="margin: 0 0 14px;">Dear <strong>${params.fullName}</strong>,</p>
        <p style="margin: 0 0 18px;">${message}</p>
        <div style="background: #fdf2f8; border: 1px solid #fbcfe8; border-radius: 12px; padding: 14px 18px; text-align: center; color: #9d174d; font-weight: 700; font-size: 13px;">
          Wishing you many more blissful years together — Dexta Africa Family
        </div>
      </div>
      ${renderDextaEmailFooter()}
    </div>
  `;
}

export function buildAppreciationEmailHtml(params: {
  fullName: string;
  jobTitle: string;
  department: string;
  customTitle?: string;
  customMessage?: string;
}): string {
  const origin = resolveEmailAssetOrigin();
  const title = params.customTitle?.trim() || `Thank You for Making a Difference, ${params.fullName}!`;
  const message =
    params.customMessage?.trim() ||
    `We want to take a moment to recognize and appreciate your outstanding contributions as ${params.jobTitle} in ${params.department}. Your commitment, professionalism, and teamwork help Dexta Africa Limited thrive every day.`;

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden; color: #18181b;">
      ${renderDextaEmailHeader({
        origin,
        eyebrow: "DEXTA AFRICA LIMITED • EMPLOYEE APPRECIATION",
        title,
      })}
      <div style="padding: 28px 26px; line-height: 1.7; font-size: 14px; color: #3f3f46;">
        <p style="margin: 0 0 14px;">Dear <strong>${params.fullName}</strong>,</p>
        <p style="margin: 0 0 18px;">${message}</p>
        <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 14px 18px; text-align: center; color: #1e40af; font-weight: 700; font-size: 13px;">
          With gratitude from Leadership &amp; People Operations — Dexta Africa Limited
        </div>
      </div>
      ${renderDextaEmailFooter()}
    </div>
  `;
}

export async function sendHrCelebrationEmail(params: {
  employee: {
    id: string;
    fullName: string;
    workEmail: string;
    personalEmail?: string | null;
    jobTitle: string;
    department: string;
  };
  type: HrCelebrationType;
  yearsCount?: number;
  customTitle?: string;
  customMessage?: string;
  force?: boolean;
}): Promise<{ success: boolean; skipped?: boolean; error?: string }> {
  await ensureHrSchema();
  const year = new Date().getUTCFullYear();
  const to = params.employee.workEmail || params.employee.personalEmail;
  if (!to) return { success: false, error: "No email on staff profile" };

  if (!params.force) {
    const existing = await prisma.hrCelebrationLog.findFirst({
      where: { employeeId: params.employee.id, type: params.type, year, status: "SENT" },
    });
    if (existing) return { success: true, skipped: true };
  }

  const yearsCount = params.yearsCount || 1;
  let subject = "";
  let html = "";

  if (params.type === "BIRTHDAY") {
    subject = `Happy Birthday, ${params.employee.fullName}! — Dexta Africa Limited`;
    html = buildBirthdayEmailHtml({
      fullName: params.employee.fullName,
      jobTitle: params.employee.jobTitle,
      department: params.employee.department,
      customMessage: params.customMessage,
    });
  } else if (params.type === "WORK_ANNIVERSARY") {
    subject = `Happy ${yearsCount === 1 ? "1 Year" : `${yearsCount} Years`} Work Anniversary, ${params.employee.fullName}!`;
    html = buildWorkAnniversaryEmailHtml({
      fullName: params.employee.fullName,
      jobTitle: params.employee.jobTitle,
      department: params.employee.department,
      yearsCount,
      customMessage: params.customMessage,
    });
  } else if (params.type === "WEDDING_ANNIVERSARY") {
    subject = `Happy Wedding Anniversary, ${params.employee.fullName}! — Dexta Africa Limited`;
    html = buildWeddingAnniversaryEmailHtml({
      fullName: params.employee.fullName,
      yearsCount,
      customMessage: params.customMessage,
    });
  } else {
    subject =
      params.customTitle?.trim() ||
      `Thank You & Appreciation, ${params.employee.fullName} — Dexta Africa Limited`;
    html = buildAppreciationEmailHtml({
      fullName: params.employee.fullName,
      jobTitle: params.employee.jobTitle,
      department: params.employee.department,
      customTitle: params.customTitle,
      customMessage: params.customMessage,
    });
  }

  const res = await sendEmail({ to, subject, html, includeBulkHeaders: false });

  await prisma.hrCelebrationLog.upsert({
    where: {
      employeeId_type_year: {
        employeeId: params.employee.id,
        type: params.type,
        year,
      },
    },
    create: {
      employeeId: params.employee.id,
      employeeName: params.employee.fullName,
      email: to,
      type: params.type,
      year,
      yearsCount:
        params.type === "WORK_ANNIVERSARY" || params.type === "WEDDING_ANNIVERSARY"
          ? yearsCount
          : 0,
      status: res.success ? "SENT" : "FAILED",
      error: res.error || null,
    },
    update: {
      status: res.success ? "SENT" : "FAILED",
      error: res.error || null,
      sentAt: new Date(),
    },
  });

  return res;
}

export async function processDailyHrCelebrations(): Promise<{
  sentCount: number;
  checkedCount: number;
}> {
  await ensureHrSchema();
  const now = new Date();
  const todayMonth = now.getUTCMonth();
  const todayDate = now.getUTCDate();
  const currentYear = now.getUTCFullYear();

  const employees = await prisma.employeeProfile.findMany({
    where: { status: { in: ["ACTIVE", "PROBATION", "ON_LEAVE"] } },
  });

  let sentCount = 0;
  for (const emp of employees) {
    if (emp.dateOfBirth) {
      const dob = new Date(emp.dateOfBirth);
      if (dob.getUTCMonth() === todayMonth && dob.getUTCDate() === todayDate) {
        const r = await sendHrCelebrationEmail({ employee: emp, type: "BIRTHDAY" });
        if (r.success && !r.skipped) sentCount += 1;
      }
    }
    if (emp.startDate) {
      const sd = new Date(emp.startDate);
      const years = currentYear - sd.getUTCFullYear();
      if (years >= 1 && sd.getUTCMonth() === todayMonth && sd.getUTCDate() === todayDate) {
        const r = await sendHrCelebrationEmail({
          employee: emp,
          type: "WORK_ANNIVERSARY",
          yearsCount: years,
        });
        if (r.success && !r.skipped) sentCount += 1;
      }
    }
    if (emp.weddingAnniversary) {
      const wa = new Date(emp.weddingAnniversary);
      const years = currentYear - wa.getUTCFullYear();
      if (years >= 1 && wa.getUTCMonth() === todayMonth && wa.getUTCDate() === todayDate) {
        const r = await sendHrCelebrationEmail({
          employee: emp,
          type: "WEDDING_ANNIVERSARY",
          yearsCount: years,
        });
        if (r.success && !r.skipped) sentCount += 1;
      }
    }
  }

  return { sentCount, checkedCount: employees.length };
}
