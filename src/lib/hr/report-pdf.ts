import fs from "fs";
import path from "path";
import { PDFDocument, StandardFonts, rgb, type PDFImage, type PDFFont, type PDFPage } from "pdf-lib";

export interface ExecutiveReportKpi {
  label: string;
  value: string;
}

export interface ExecutiveReportInput {
  reportType: string;
  title: string;
  subtitle: string;
  preparedBy: string;
  preparedByRole: string;
  referenceCode: string;
  kpis: ExecutiveReportKpi[];
  headers: string[];
  rows: unknown[][];
}

function sanitizePdfText(val: unknown): string {
  return String(val ?? "")
    .replace(/₦/g, "NGN ")
    .replace(/[^\x20-\x7E]/g, " ")
    .trim();
}

export async function generateExecutiveHrReportPdf(
  input: ExecutiveReportInput
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let logoImage: PDFImage | null = null;
  try {
    const logoPath = path.join(process.cwd(), "public", "images", "dexta-logo-dark.png");
    if (fs.existsSync(logoPath)) {
      const pngBytes = fs.readFileSync(logoPath);
      logoImage = await pdfDoc.embedPng(pngBytes);
    }
  } catch {
    logoImage = null;
  }

  // Landscape A4 for clean executive tables
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const marginX = 36;
  const usableWidth = pageWidth - marginX * 2;

  const red = rgb(0.93, 0.15, 0.09);
  const obsidian = rgb(0.09, 0.1, 0.13);
  const slateText = rgb(0.24, 0.27, 0.32);
  const muted = rgb(0.45, 0.48, 0.54);
  const border = rgb(0.86, 0.88, 0.9);
  const zebraBg = rgb(0.97, 0.98, 0.99);
  const cardBg = rgb(0.98, 0.98, 0.99);

  const generatedStr = new Date().toLocaleString("en-NG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const pages: PDFPage[] = [];

  const drawHeader = (page: PDFPage, isFirstPage: boolean): number => {
    let y = pageHeight - 36;

    if (logoImage) {
      const scaled = logoImage.scaleToFit(105, 30);
      page.drawImage(logoImage, {
        x: marginX,
        y: y - scaled.height + 6,
        width: scaled.width,
        height: scaled.height,
      });
    } else {
      page.drawText("DEXTA AFRICA LIMITED", {
        x: marginX,
        y: y - 10,
        size: 13,
        font: fontBold,
        color: red,
      });
    }

    // Classification Pill
    page.drawRectangle({
      x: pageWidth - marginX - 188,
      y: y - 16,
      width: 188,
      height: 20,
      color: rgb(0.99, 0.93, 0.93),
      borderColor: rgb(0.96, 0.78, 0.78),
      borderWidth: 1,
    });
    page.drawText("CONFIDENTIAL • MANAGEMENT REPORT", {
      x: pageWidth - marginX - 179,
      y: y - 9,
      size: 7.5,
      font: fontBold,
      color: red,
    });

    y -= 32;
    page.drawLine({
      start: { x: marginX, y },
      end: { x: pageWidth - marginX, y },
      thickness: 2,
      color: red,
    });

    y -= 20;
    page.drawText(sanitizePdfText(input.title.toUpperCase()), {
      x: marginX,
      y,
      size: isFirstPage ? 15 : 12,
      font: fontBold,
      color: obsidian,
    });

    page.drawText(
      `Ref: ${input.referenceCode}  |  Generated: ${generatedStr}  |  Prepared By: ${sanitizePdfText(input.preparedBy)} (${sanitizePdfText(input.preparedByRole)})`,
      {
        x: marginX,
        y: y - 14,
        size: 8,
        font: fontRegular,
        color: muted,
      }
    );

    if (!isFirstPage) {
      return y - 28;
    }

    y -= 28;
    page.drawText(sanitizePdfText(input.subtitle), {
      x: marginX,
      y,
      size: 9,
      font: fontRegular,
      color: slateText,
    });

    y -= 18;

    // KPI Summary Strip
    if (input.kpis.length > 0) {
      const kpiCount = Math.min(4, input.kpis.length);
      const gap = 10;
      const cardW = (usableWidth - gap * (kpiCount - 1)) / kpiCount;
      const cardH = 44;
      for (let i = 0; i < kpiCount; i++) {
        const k = input.kpis[i];
        const cx = marginX + i * (cardW + gap);
        page.drawRectangle({
          x: cx,
          y: y - cardH,
          width: cardW,
          height: cardH,
          color: cardBg,
          borderColor: border,
          borderWidth: 1,
        });
        page.drawText(sanitizePdfText(k.label.toUpperCase()).slice(0, 28), {
          x: cx + 10,
          y: y - 14,
          size: 7,
          font: fontBold,
          color: muted,
        });
        page.drawText(sanitizePdfText(k.value).slice(0, 24), {
          x: cx + 10,
          y: y - 33,
          size: 12,
          font: fontBold,
          color: obsidian,
        });
      }
      y -= cardH + 16;
    }

    return y;
  };

  const colCount = Math.max(1, input.headers.length);
  const colW = usableWidth / colCount;
  const maxCharsPerCell = Math.max(8, Math.floor((colW - 8) / 4.3));

  const drawTableHeader = (page: PDFPage, y: number): number => {
    const headerH = 22;
    page.drawRectangle({
      x: marginX,
      y: y - headerH,
      width: usableWidth,
      height: headerH,
      color: obsidian,
    });
    for (let c = 0; c < colCount; c++) {
      const text = sanitizePdfText(input.headers[c]).slice(0, maxCharsPerCell);
      page.drawText(text, {
        x: marginX + c * colW + 5,
        y: y - 14,
        size: 7.5,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
    }
    return y - headerH;
  };

  let currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
  pages.push(currentPage);
  let y = drawHeader(currentPage, true);
  y = drawTableHeader(currentPage, y);

  const rowH = 19;
  const bottomLimit = 92;

  if (input.rows.length === 0) {
    currentPage.drawText("No live records matched this report category at generation time.", {
      x: marginX + 6,
      y: y - 18,
      size: 9,
      font: fontRegular,
      color: muted,
    });
    y -= 28;
  } else {
    for (let r = 0; r < input.rows.length; r++) {
      if (y - rowH < bottomLimit) {
        currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
        pages.push(currentPage);
        y = drawHeader(currentPage, false);
        y = drawTableHeader(currentPage, y);
      }

      if (r % 2 === 1) {
        currentPage.drawRectangle({
          x: marginX,
          y: y - rowH,
          width: usableWidth,
          height: rowH,
          color: zebraBg,
        });
      }

      currentPage.drawLine({
        start: { x: marginX, y: y - rowH },
        end: { x: pageWidth - marginX, y: y - rowH },
        thickness: 0.5,
        color: border,
      });

      const row = input.rows[r];
      for (let c = 0; c < colCount; c++) {
        const cellText = sanitizePdfText(row[c]).slice(0, maxCharsPerCell);
        currentPage.drawText(cellText, {
          x: marginX + c * colW + 5,
          y: y - 13,
          size: 7.5,
          font: c === 0 ? fontBold : fontRegular,
          color: slateText,
        });
      }

      y -= rowH;
    }
  }

  // Sign-off Block on last page
  if (y < 105) {
    currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
    pages.push(currentPage);
    y = drawHeader(currentPage, false);
  }

  const signY = Math.max(46, y - 34);
  const sigW = (usableWidth - 40) / 3;
  const signLabels = [
    `Prepared By: ${sanitizePdfText(input.preparedBy)}`,
    "Verified By: HR Manager",
    "Approved By: Executive / MD",
  ];
  for (let i = 0; i < 3; i++) {
    const sx = marginX + i * (sigW + 20);
    currentPage.drawLine({
      start: { x: sx, y: signY + 14 },
      end: { x: sx + sigW, y: signY + 14 },
      thickness: 0.8,
      color: muted,
    });
    currentPage.drawText(signLabels[i], {
      x: sx,
      y: signY + 2,
      size: 7.5,
      font: fontBold,
      color: slateText,
    });
  }

  // Add Page X of Y footers across all pages
  const totalPages = pages.length;
  for (let i = 0; i < totalPages; i++) {
    const p = pages[i];
    p.drawText(
      `Dexta Africa Limited • Strictly Confidential HR & Management Document • Ref ${input.referenceCode}`,
      { x: marginX, y: 20, size: 7, font: fontRegular, color: muted }
    );
    p.drawText(`Page ${i + 1} of ${totalPages}`, {
      x: pageWidth - marginX - 58,
      y: 20,
      size: 7.5,
      font: fontBold,
      color: muted,
    });
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}
