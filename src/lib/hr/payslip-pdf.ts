import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface PayslipPdfInput {
  period: string;
  runTitle: string;
  employeeName: string;
  department: string;
  employmentCategory?: string;
  basicSalary: number;
  housingAllowance?: number;
  transportAllowance?: number;
  feedingAllowance?: number;
  clothingAllowance?: number;
  otherAllowance?: number;
  bonuses: number;
  salaryAdjustment?: number;
  grossPay: number;
  employeePension: number;
  employerPension: number;
  payeTax: number;
  nsitf: number;
  nhfDeduction?: number;
  whtDeduction?: number;
  rentReliefAnnual?: number;
  leaveDeduction?: number;
  loanDeduction?: number;
  unpaidDays?: number;
  otherDeductions: number;
  totalDeductions: number;
  netPay: number;
  pfaName?: string | null;
  pensionPin?: string | null;
  taxId?: string | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
}

function fmtNGN(amount: number | undefined): string {
  return `NGN ${Number(amount || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function generatePayslipPdfBuffer(item: PayslipPdfInput): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const red = rgb(0.93, 0.15, 0.09);
  const dark = rgb(0.09, 0.1, 0.13);
  const muted = rgb(0.42, 0.45, 0.5);
  const lightBg = rgb(0.97, 0.97, 0.98);
  const border = rgb(0.88, 0.89, 0.91);
  const emerald = rgb(0.04, 0.52, 0.34);

  let y = 790;
  const left = 44;
  const right = 551;
  const width = right - left;

  // Brand Header
  page.drawText("DEXTA AFRICA LIMITED", {
    x: left,
    y,
    size: 11,
    font: fontBold,
    color: red,
  });
  y -= 20;
  page.drawText("OFFICIAL MONTHLY PAYSLIP", {
    x: left,
    y,
    size: 18,
    font: fontBold,
    color: dark,
  });
  page.drawText(`Period: ${item.period}`, {
    x: right - 110,
    y: y + 4,
    size: 11,
    font: fontBold,
    color: dark,
  });
  y -= 15;
  page.drawText(`${item.runTitle}  •  Nigeria Tax Act 2025 Compliant`, {
    x: left,
    y,
    size: 9.5,
    font: fontRegular,
    color: muted,
  });
  y -= 12;
  page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 2, color: red });
  y -= 22;

  // Employee Info Box
  page.drawRectangle({
    x: left,
    y: y - 74,
    width,
    height: 82,
    color: lightBg,
    borderColor: border,
    borderWidth: 1,
  });

  const infoRows: Array<[string, string, string, string]> = [
    ["Employee Name:", item.employeeName, "Bank Name:", item.bankName || "Not Provided"],
    ["Department:", item.department, "Account Number:", item.bankAccountNumber || "Not Provided"],
    ["Category:", item.employmentCategory || "STAFF", "PFA / RSA PIN:", `${item.pfaName || "—"} ${item.pensionPin ? `(${item.pensionPin})` : ""}`],
    ["Tax ID (TIN):", item.taxId || "Pending", "Rent Relief (Annual):", fmtNGN(item.rentReliefAnnual)],
  ];

  let iy = y - 10;
  for (const [l1, v1, l2, v2] of infoRows) {
    page.drawText(l1, { x: left + 12, y: iy, size: 8.5, font: fontRegular, color: muted });
    page.drawText(v1.slice(0, 32), { x: left + 95, y: iy, size: 8.5, font: fontBold, color: dark });
    page.drawText(l2, { x: left + 275, y: iy, size: 8.5, font: fontRegular, color: muted });
    page.drawText(v2.slice(0, 30), { x: left + 365, y: iy, size: 8.5, font: fontBold, color: dark });
    iy -= 18;
  }

  y -= 104;

  // Two-column Earnings & Deductions headers
  const colW = (width - 16) / 2;
  const col2X = left + colW + 16;

  page.drawRectangle({ x: left, y: y - 22, width: colW, height: 22, color: dark });
  page.drawText("EARNINGS BREAKDOWN", { x: left + 10, y: y - 15, size: 9, font: fontBold, color: rgb(1, 1, 1) });

  page.drawRectangle({ x: col2X, y: y - 22, width: colW, height: 22, color: red });
  page.drawText("STATUTORY & OTHER DEDUCTIONS", { x: col2X + 10, y: y - 15, size: 9, font: fontBold, color: rgb(1, 1, 1) });

  const earnings: Array<[string, number]> = [
    ["Basic Salary", item.basicSalary],
    ["Housing Allowance", item.housingAllowance || 0],
    ["Transport Allowance", item.transportAllowance || 0],
    ["Feeding Allowance", item.feedingAllowance || 0],
    ["Clothing Allowance", item.clothingAllowance || 0],
    ["Other Allowance", item.otherAllowance || 0],
  ];
  if (item.bonuses > 0) earnings.push(["Performance Bonus", item.bonuses]);
  if ((item.salaryAdjustment || 0) !== 0) earnings.push(["Salary Adjustment", item.salaryAdjustment || 0]);

  const deductions: Array<[string, number]> = [
    ["PAYE Income Tax (NTA 2025)", item.payeTax],
    ["Employee Pension (8%)", item.employeePension],
  ];
  if ((item.nhfDeduction || 0) > 0) deductions.push(["NHF (2.5% of Basic)", item.nhfDeduction || 0]);
  if ((item.whtDeduction || 0) > 0) deductions.push(["Withholding Tax (5% WHT)", item.whtDeduction || 0]);
  if ((item.leaveDeduction || 0) > 0) {
    deductions.push([`Unpaid Leave (${item.unpaidDays || 0}d)`, item.leaveDeduction || 0]);
  }
  if ((item.loanDeduction || 0) > 0) deductions.push(["Loan / Salary Advance", item.loanDeduction || 0]);
  if (item.otherDeductions > 0) deductions.push(["Other Deductions", item.otherDeductions]);

  let ey = y - 40;
  for (const [label, val] of earnings) {
    page.drawText(label, { x: left + 10, y: ey, size: 9, font: fontRegular, color: dark });
    page.drawText(fmtNGN(val), { x: left + colW - 95, y: ey, size: 9, font: fontBold, color: dark });
    ey -= 18;
  }

  let dy = y - 40;
  for (const [label, val] of deductions) {
    page.drawText(label, { x: col2X + 10, y: dy, size: 9, font: fontRegular, color: dark });
    page.drawText(fmtNGN(val), { x: col2X + colW - 95, y: dy, size: 9, font: fontBold, color: dark });
    dy -= 18;
  }

  const totalsY = Math.min(ey, dy) - 8;
  page.drawLine({ start: { x: left, y: totalsY + 12 }, end: { x: left + colW, y: totalsY + 12 }, thickness: 1, color: border });
  page.drawText("TOTAL GROSS PAY", { x: left + 10, y: totalsY - 4, size: 9.5, font: fontBold, color: dark });
  page.drawText(fmtNGN(item.grossPay), { x: left + colW - 95, y: totalsY - 4, size: 9.5, font: fontBold, color: emerald });

  page.drawLine({ start: { x: col2X, y: totalsY + 12 }, end: { x: col2X + colW, y: totalsY + 12 }, thickness: 1, color: border });
  page.drawText("TOTAL DEDUCTIONS", { x: col2X + 10, y: totalsY - 4, size: 9.5, font: fontBold, color: red });
  page.drawText(fmtNGN(item.totalDeductions), { x: col2X + colW - 95, y: totalsY - 4, size: 9.5, font: fontBold, color: red });

  // Net Pay Banner
  const netY = totalsY - 76;
  page.drawRectangle({ x: left, y: netY, width, height: 54, color: dark });
  page.drawText("NET PAY CREDITED TO BANK", {
    x: left + 16,
    y: netY + 34,
    size: 8.5,
    font: fontBold,
    color: rgb(0.75, 0.78, 0.82),
  });
  page.drawText(fmtNGN(item.netPay), {
    x: left + 16,
    y: netY + 12,
    size: 17,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  page.drawText(`Employer Pension (10%): ${fmtNGN(item.employerPension)}`, {
    x: right - 210,
    y: netY + 32,
    size: 8.5,
    font: fontRegular,
    color: rgb(0.85, 0.87, 0.9),
  });
  page.drawText(`Employer NSITF (1%): ${fmtNGN(item.nsitf)}`, {
    x: right - 210,
    y: netY + 15,
    size: 8.5,
    font: fontRegular,
    color: rgb(0.85, 0.87, 0.9),
  });

  page.drawText(
    "This is an official computer-generated payslip issued by Dexta Africa Limited HR & Accounts.",
    { x: left, y: 42, size: 8, font: fontRegular, color: muted }
  );

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}
