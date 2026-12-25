import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email/dispatcher";
import { generatePayslipPdfBuffer } from "@/lib/hr/payslip-pdf";

function fmtNaira(n: number | undefined): string {
  return `₦${Number(n || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function dispatchPayslipEmailForItem(
  run: { id: string; period: string; title: string },
  item: {
    id: string;
    employeeId: string;
    employeeName: string;
    department: string;
    employmentCategory: string;
    basicSalary: number;
    housingAllowance: number;
    transportAllowance: number;
    feedingAllowance: number;
    clothingAllowance: number;
    otherAllowance: number;
    bonuses: number;
    salaryAdjustment: number;
    grossPay: number;
    employeePension: number;
    employerPension: number;
    payeTax: number;
    nsitf: number;
    nhfDeduction: number;
    whtDeduction: number;
    rentReliefAnnual: number;
    leaveDeduction: number;
    loanDeduction: number;
    unpaidDays: number;
    otherDeductions: number;
    totalDeductions: number;
    netPay: number;
    pfaName: string | null;
    pensionPin: string | null;
    taxId: string | null;
    bankName: string | null;
    bankAccountNumber: string | null;
  }
): Promise<{ success: boolean; error?: string }> {
  const emp = await prisma.employeeProfile.findUnique({
    where: { id: item.employeeId },
    select: { workEmail: true, personalEmail: true },
  });

  const recipientEmail = emp?.workEmail || emp?.personalEmail;
  if (!recipientEmail) {
    const err = "No email address on EmployeeProfile";
    await prisma.payrollItem.update({
      where: { id: item.id },
      data: { payslipEmailStatus: "FAILED", payslipEmailError: err },
    });
    return { success: false, error: err };
  }

  try {
    const pdfBuffer = await generatePayslipPdfBuffer({
      period: run.period,
      runTitle: run.title,
      ...item,
    });

    const safeFileName = `Dexta_Africa_Payslip_${run.period}_${item.employeeName.replace(/[^a-zA-Z0-9]+/g, "_")}.pdf`;

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #18181b; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden;">
        <div style="background: #18181b; color: #ffffff; padding: 22px 26px; border-bottom: 4px solid #ed2618;">
          <p style="margin: 0; font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: #f87171; font-weight: 700;">DEXTA AFRICA LIMITED</p>
          <h1 style="margin: 6px 0 0; font-size: 20px; font-weight: 800;">Salary Payment &amp; Payslip Notification</h1>
          <p style="margin: 4px 0 0; font-size: 13px; color: #d4d4d8;">${run.title} (${run.period})</p>
        </div>
        <div style="padding: 24px 26px;">
          <p style="margin: 0 0 14px; font-size: 14px; line-height: 1.6;">Dear <strong>${item.employeeName}</strong>,</p>
          <p style="margin: 0 0 18px; font-size: 14px; line-height: 1.6; color: #3f3f46;">
            Your salary payment for <strong>${run.period}</strong> has been disbursed by Accounts. Your official NTA 2025 payslip PDF is attached to this email.
          </p>

          <div style="background: #fafafa; border: 1px solid #e4e4e7; border-radius: 10px; padding: 16px; margin-bottom: 18px;">
            <p style="margin: 0 0 4px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #71717a; font-weight: 700;">Net Pay Disbursed</p>
            <p style="margin: 0; font-size: 24px; font-weight: 800; color: #059669;">${fmtNaira(item.netPay)}</p>
            <p style="margin: 6px 0 0; font-size: 12px; color: #52525b;">
              Bank: <strong>${item.bankName || "On File"}</strong> • Account: <strong>${item.bankAccountNumber || "On File"}</strong>
            </p>
          </div>

          <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
            <tr>
              <td style="padding: 7px 0; border-bottom: 1px solid #f4f4f5; color: #52525b;">Gross Pay</td>
              <td style="padding: 7px 0; border-bottom: 1px solid #f4f4f5; text-align: right; font-weight: 700;">${fmtNaira(item.grossPay)}</td>
            </tr>
            <tr>
              <td style="padding: 7px 0; border-bottom: 1px solid #f4f4f5; color: #52525b;">PAYE Income Tax (NTA 2025)</td>
              <td style="padding: 7px 0; border-bottom: 1px solid #f4f4f5; text-align: right; font-weight: 600;">${fmtNaira(item.payeTax)}</td>
            </tr>
            <tr>
              <td style="padding: 7px 0; border-bottom: 1px solid #f4f4f5; color: #52525b;">Employee Pension (8%)</td>
              <td style="padding: 7px 0; border-bottom: 1px solid #f4f4f5; text-align: right; font-weight: 600;">${fmtNaira(item.employeePension)}</td>
            </tr>
            ${
              item.leaveDeduction > 0
                ? `<tr>
                    <td style="padding: 7px 0; border-bottom: 1px solid #f4f4f5; color: #b45309;">Unpaid Leave Deduction (${item.unpaidDays}d)</td>
                    <td style="padding: 7px 0; border-bottom: 1px solid #f4f4f5; text-align: right; font-weight: 600; color: #b45309;">${fmtNaira(item.leaveDeduction)}</td>
                  </tr>`
                : ""
            }
            <tr>
              <td style="padding: 7px 0; color: #18181b; font-weight: 700;">Total Deductions</td>
              <td style="padding: 7px 0; text-align: right; font-weight: 700; color: #dc2626;">${fmtNaira(item.totalDeductions)}</td>
            </tr>
          </table>

          <p style="margin: 20px 0 0; font-size: 12px; color: #71717a;">
            For any payroll enquiries, please reply to Human Resources or Accounts.
          </p>
        </div>
      </div>
    `;

    const result = await sendEmail({
      to: recipientEmail,
      subject: `Payslip & Salary Payment Confirmation — ${run.period} (${item.employeeName})`,
      html,
      includeBulkHeaders: false,
      attachments: [
        {
          filename: safeFileName,
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    if (result.success) {
      await prisma.payrollItem.update({
        where: { id: item.id },
        data: {
          payslipEmailStatus: "SENT",
          payslipEmailSentAt: new Date(),
          payslipEmailError: null,
        },
      });
      return { success: true };
    } else {
      await prisma.payrollItem.update({
        where: { id: item.id },
        data: {
          payslipEmailStatus: "FAILED",
          payslipEmailError: result.error || "SMTP send failed",
        },
      });
      return { success: false, error: result.error };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Payslip dispatch error";
    await prisma.payrollItem.update({
      where: { id: item.id },
      data: { payslipEmailStatus: "FAILED", payslipEmailError: msg },
    });
    return { success: false, error: msg };
  }
}
