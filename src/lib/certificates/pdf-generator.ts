import fs from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { s3Client, activeBucketName, storageProvider } from "../storage/s3";
import { CertificateFieldConfig, DEFAULT_CERTIFICATE_FIELDS } from "./types";

export type { CertificateFieldConfig };
export { DEFAULT_CERTIFICATE_FIELDS };

function hexToRgb(hex: string) {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return rgb(0.07, 0.09, 0.15);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(isNaN(r) ? 0.1 : r, isNaN(g) ? 0.1 : g, isNaN(b) ? 0.1 : b);
}

async function loadAssetBytes(backgroundUrl: string): Promise<{ bytes: Uint8Array; mimeHint: string }> {
  // 1. Support data URLs
  if (backgroundUrl.startsWith("data:")) {
    const match = backgroundUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      return { bytes: Uint8Array.from(Buffer.from(match[2], "base64")), mimeHint: match[1] };
    }
  }

  // 2. Direct resolution for /api/storage/file?key=... (avoids HTTP loopback issues)
  const keyMatch = backgroundUrl.match(/[?&]key=([^&]+)/);
  if (keyMatch && (backgroundUrl.includes("/api/storage/file") || backgroundUrl.includes("/api/storage/download"))) {
    const cleanKey = decodeURIComponent(keyMatch[1]).replace(/^\/+/, "");
    if (s3Client && storageProvider !== "local") {
      try {
        const res = await s3Client.send(
          new GetObjectCommand({ Bucket: activeBucketName, Key: cleanKey })
        );
        if (res.Body) {
          const byteArray = await res.Body.transformToByteArray();
          return { bytes: byteArray, mimeHint: res.ContentType || cleanKey.toLowerCase() };
        }
      } catch (s3Err) {
        console.warn(`[Certificate PDF] S3/R2 fetch failed for '${cleanKey}', checking local disk:`, s3Err);
      }
    }

    const localUploadPath = path.join(process.cwd(), "public", "uploads", cleanKey);
    try {
      const data = await fs.readFile(localUploadPath);
      return { bytes: new Uint8Array(data), mimeHint: cleanKey.toLowerCase() };
    } catch {
      // Continue to public/ or HTTP fallback
    }
  }

  // 3. Support local public/ paths (e.g. /images/..., /uploads/...)
  if (backgroundUrl.startsWith("/")) {
    const publicCandidate = path.join(process.cwd(), "public", backgroundUrl.replace(/^\/+/, ""));
    try {
      const data = await fs.readFile(publicCandidate);
      return { bytes: new Uint8Array(data), mimeHint: backgroundUrl.toLowerCase() };
    } catch {
      // Fallback to HTTP fetch against local Next.js server
    }
  }

  // 4. Remote HTTP(S) URL fallback
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://127.0.0.1:3000";
  const resolvedUrl = backgroundUrl.startsWith("http")
    ? backgroundUrl
    : `${baseUrl.replace(/\/+$/, "")}${backgroundUrl.startsWith("/") ? "" : "/"}${backgroundUrl}`;

  const res = await fetch(resolvedUrl);
  if (!res.ok) {
    throw new Error(`Failed to load certificate template asset (${res.status})`);
  }
  const arr = await res.arrayBuffer();
  return {
    bytes: new Uint8Array(arr),
    mimeHint: res.headers.get("content-type") || backgroundUrl.toLowerCase(),
  };
}

export async function generateCertificatePdf({
  backgroundUrl,
  canvasWidth = 1200,
  canvasHeight = 850,
  fields,
  participantName,
  certificateCode,
  programTitle,
  issueDate,
  verifyBaseUrl = process.env.NEXT_PUBLIC_VERIFY_URL ||
    process.env.OPS_APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://ops.dextaafrica.com",
}: {
  backgroundUrl: string;
  canvasWidth?: number;
  canvasHeight?: number;
  fields: CertificateFieldConfig[];
  participantName: string;
  certificateCode: string;
  programTitle: string;
  issueDate: string;
  verifyBaseUrl?: string;
}): Promise<Buffer> {
  const { bytes, mimeHint } = await loadAssetBytes(backgroundUrl);

  const isPdf =
    mimeHint.includes("pdf") ||
    (bytes.length >= 4 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46);

  let pdfDoc: PDFDocument;
  let page;

  if (isPdf) {
    // Embed the source PDF page as an isolated Form XObject onto a clean page.
    // Drawing directly onto an existing PDF page inherits any un-restored CTM
    // (transformation matrix) left by Canva/Figma/Illustrator, which can push
    // or scale overlaid participant names off-page.
    const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    pdfDoc = await PDFDocument.create();
    const [embeddedPage] = await pdfDoc.embedPdf(srcDoc, [0]);
    const width = embeddedPage.width || canvasWidth || 1200;
    const height = embeddedPage.height || canvasHeight || 850;
    page = pdfDoc.addPage([width, height]);
    page.drawPage(embeddedPage, { x: 0, y: 0, width, height });
  } else {
    pdfDoc = await PDFDocument.create();
    const isPng =
      mimeHint.includes("png") ||
      (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47);
    const embeddedImage = isPng ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
    const width = embeddedImage.width || canvasWidth;
    const height = embeddedImage.height || canvasHeight;
    page = pdfDoc.addPage([width, height]);
    page.drawImage(embeddedImage, { x: 0, y: 0, width, height });
  }

  const pageSize = page.getSize();
  const originX = 0;
  const originY = 0;
  const width = pageSize.width;
  const height = pageSize.height;

  const fontSans = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontSansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontSerif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const fontSerifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);
  const fontMonoBold = await pdfDoc.embedFont(StandardFonts.CourierBold);

  // Scale factor relative to design canvas width
  const scale = width / (canvasWidth || 1200);
  const activeFields =
    Array.isArray(fields) && fields.length > 0 ? fields : DEFAULT_CERTIFICATE_FIELDS;

  for (const field of activeFields) {
    if (!field.enabled) continue;

    if (field.key === "qr_code") {
      const verifyUrl = `${verifyBaseUrl.replace(/\/+$/, "")}/verify/${encodeURIComponent(certificateCode)}`;
      const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
        margin: 1,
        width: 240,
        color: { dark: "#111827", light: "#FFFFFF" },
      });
      const qrBase64 = qrDataUrl.split(",")[1];
      const qrImage = await pdfDoc.embedPng(Buffer.from(qrBase64, "base64"));
      const size = (field.qrSize || 78) * scale;
      const x = originX + (field.xPercent / 100) * width - size / 2;
      const y = originY + height - (field.yPercent / 100) * height - size / 2;
      page.drawImage(qrImage, { x, y, width: size, height: size });
      continue;
    }

    let text = "";
    if (field.key === "participant_name") text = participantName;
    else if (field.key === "certificate_id") text = `ID: ${certificateCode}`;
    else if (field.key === "issue_date") text = issueDate;
    else if (field.key === "program_title") text = programTitle;

    if (!text) continue;
    if (field.uppercase) text = text.toUpperCase();

    const family = field.fontFamily || (field.key === "participant_name" ? "serif" : "sans");
    const font =
      family === "serif"
        ? field.bold
          ? fontSerifBold
          : fontSerif
        : family === "mono"
          ? field.bold
            ? fontMonoBold
            : fontMono
          : field.bold
            ? fontSansBold
            : fontSans;
    let fontSize = (field.fontSize || 24) * scale;

    // Auto-fit long participant names so they never overflow the certificate margins
    const maxAllowedWidth = width * 0.82;
    let textWidth = font.widthOfTextAtSize(text, fontSize);
    while (textWidth > maxAllowedWidth && fontSize > 12) {
      fontSize -= 1;
      textWidth = font.widthOfTextAtSize(text, fontSize);
    }

    const anchorX = originX + (field.xPercent / 100) * width;
    let drawX = anchorX;
    if (field.align === "center") drawX = anchorX - textWidth / 2;
    else if (field.align === "right") drawX = anchorX - textWidth;

    const drawY = originY + height - (field.yPercent / 100) * height - fontSize * 0.35;

    page.drawText(text, {
      x: drawX,
      y: drawY,
      size: fontSize,
      font,
      color: hexToRgb(field.color || "#111827"),
    });
  }

  const outBytes = await pdfDoc.save();
  return Buffer.from(outBytes);
}
