import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email/dispatcher";
import { ensureHrSchema } from "@/lib/hr/schema";

export function buildBirthdayEmailHtml(params: {
  fullName: string;
  jobTitle: string;
  department: string;
  customMessage?: string;
}): string {
  const greeting =
    params.customMessage?.trim() ||
    `Wishing you a joyful birthday filled with good health, fulfillment, and continued success. Thank you for the energy and excellence you bring to ${params.department} as ${params.jobTitle}.`;

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden; color: #18181b;">
      <div style="background: linear-gradient(135deg, #18181b 0%, #27272a 100%); color: #ffffff; padding: 28px 26px; border-bottom: 4px solid #ed2618; text-align: center;">
        <p style="margin: 0; font-size: 11px; letter-spacing: 0.2em; text-transform: uppercase; color: #f87171; font-weight: 800;">DEXTA AFRICA LIMITED</p>
        <h1 style="margin: 10px 0 0; font-size: 26px; font-weight: 800;">Happy Birthday, ${params.fullName}!</h1>
      </div>
      <div style="padding: 28px 26px; line-height: 1.7; font-size: 14px; color: #3f3f46;">
        <p style="margin: 0 0 14px;">Dear <strong>${params.fullName}</strong>,</p>
        <p style="margin: 0 0 18px;">${greeting}</p>
        <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 14px 18px; text-align: center; color: #991b1b; font-weight: 700; font-size: 13px;">
          From all of us at Dexta Africa Limited — Have a wonderful celebration!
        </div>
      </div>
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
  const yearLabel = params.yearsCount === 1 ? "1 Year" : `${params.yearsCount} Years`;
  const message =
    params.customMessage?.trim() ||
    `Today marks ${yearLabel} of your impactful journey with Dexta Africa Limited! Your dedication as ${params.jobTitle} in ${params.department} continues to inspire our team and drive our mission forward.`;

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden; color: #18181b;">
      <div style="background: linear-gradient(135deg, #18181b 0%, #27272a 100%); color: #ffffff; padding: 28px 26px; border-bottom: 4px solid #ed2618; text-align: center;">
        <p style="margin: 0; font-size: 11px; letter-spacing: 0.2em; text-transform: uppercase; color: #f87171; font-weight: 800;">DEXTA AFRICA LIMITED • MILESTONE</p>
        <h1 style="margin: 10px 0 0; font-size: 24px; font-weight: 800;">Happy ${yearLabel} Work Anniversary!</h1>
      </div>
      <div style="padding: 28px 26px; line-height: 1.7; font-size: 14px; color: #3f3f46;">
        <p style="margin: 0 0 14px;">Dear <strong>${params.fullName}</strong>,</p>
        <p style="margin: 0 0 18px;">${message}</p>
        <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 14px 18px; text-align: center; color: #065f46; font-weight: 700; font-size: 13px;">
          Thank you for ${yearLabel} of excellence at Dexta Africa Limited!
        </div>
      </div>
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
  type: "BIRTHDAY" | "WORK_ANNIVERSARY";
  yearsCount?: number;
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
  const subject =
    params.type === "BIRTHDAY"
      ? `Happy Birthday, ${params.employee.fullName}! — Dexta Africa Limited`
      : `Happy ${yearsCount === 1 ? "1 Year" : `${yearsCount} Years`} Work Anniversary, ${params.employee.fullName}!`;

  const html =
    params.type === "BIRTHDAY"
      ? buildBirthdayEmailHtml({
          fullName: params.employee.fullName,
          jobTitle: params.employee.jobTitle,
          department: params.employee.department,
          customMessage: params.customMessage,
        })
      : buildWorkAnniversaryEmailHtml({
          fullName: params.employee.fullName,
          jobTitle: params.employee.jobTitle,
          department: params.employee.department,
          yearsCount,
          customMessage: params.customMessage,
        });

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
      yearsCount: params.type === "WORK_ANNIVERSARY" ? yearsCount : 0,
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
  }

  return { sentCount, checkedCount: employees.length };
}
