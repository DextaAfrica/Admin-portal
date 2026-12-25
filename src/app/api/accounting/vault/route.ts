import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { requireAccountingAccess } from "@/lib/accounting/auth-guard";
import {
  decryptVaultBuffer,
  decryptVaultText,
  encryptVaultBuffer,
  encryptVaultText,
} from "@/lib/hr/vault-crypto";
import { generateSpreadsheetPdfBuffer } from "@/lib/accounting/pdf-documents";
import { sendEmail } from "@/lib/email/dispatcher";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

const VAULT_COOKIE = "dexta_finance_vault_unlock";
const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

function getCookieSecret(): string {
  return process.env.APP_SECRET || process.env.SESSION_SECRET || "dexta-finance-vault-dev-secret-32chars";
}

function signVaultUnlockCookie(userId: string): string {
  const exp = Date.now() + 30 * 60 * 1000; // 30 minutes
  const payload = `${userId}:${exp}`;
  const sig = crypto.createHmac("sha256", getCookieSecret()).update(payload).digest("hex");
  return `${payload}:${sig}`;
}

function isVaultUnlocked(req: NextRequest, userId: string): boolean {
  const token = req.cookies.get(VAULT_COOKIE)?.value;
  if (!token) return false;
  const parts = token.split(":");
  if (parts.length !== 3) return false;
  const [uid, expStr, sig] = parts;
  if (uid !== userId) return false;
  if (Date.now() > Number(expStr)) return false;
  const expected = crypto.createHmac("sha256", getCookieSecret()).update(`${uid}:${expStr}`).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

function scanBufferSafety(fileName: string, buf: Buffer): { safe: boolean; reason?: string } {
  const lower = fileName.toLowerCase();
  const blockedExts = [".exe", ".bat", ".sh", ".ps1", ".js", ".html", ".htm", ".svg", ".php"];
  if (blockedExts.some((ext) => lower.endsWith(ext))) {
    return { safe: false, reason: `Blocked executable or active-script file type: ${fileName}` };
  }
  const headText = buf.subarray(0, 4096).toString("utf8").toLowerCase();
  if (headText.includes("<script") || headText.includes("javascript:")) {
    return { safe: false, reason: "Active script injection detected in file header." };
  }
  return { safe: true };
}

export async function GET(req: NextRequest) {
  try {
    const { user, denied } = await requireAccountingAccess(false);
    if (denied || !user) return denied!;

    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action") || "status";
    const unlocked = isVaultUnlocked(req, user.id);

    if (action === "open") {
      if (!unlocked) {
        return NextResponse.json(
          { error: "Finance Vault is locked. Verify your Email OTP first." },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      const doc = await prisma.financeVaultDocument.findUnique({
        where: { id: String(searchParams.get("id") || "") },
      });
      if (!doc) {
        return NextResponse.json({ error: "Document not found" }, { status: 404, headers: NO_STORE_HEADERS });
      }
      const sheets = doc.sheetJson ? JSON.parse(decryptVaultText(doc.sheetJson, "{}")) : null;
      return NextResponse.json(
        {
          document: {
            id: doc.id,
            title: doc.title,
            category: doc.category,
            fileName: doc.fileName,
            mimeType: doc.mimeType,
            sha256Hash: doc.sha256Hash,
            scanStatus: doc.scanStatus,
            uploadedBy: doc.uploadedBy,
            createdAt: doc.createdAt,
            sheets,
          },
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (action === "download") {
      if (!unlocked) {
        return NextResponse.json(
          { error: "Finance Vault is locked. Verify your Email OTP to export." },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      const doc = await prisma.financeVaultDocument.findUnique({
        where: { id: String(searchParams.get("id") || "") },
      });
      if (!doc) {
        return NextResponse.json({ error: "Document not found" }, { status: 404, headers: NO_STORE_HEADERS });
      }

      const format = searchParams.get("format") || "raw";
      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "FINANCE_VAULT_EXPORT",
        entity: "FinanceVaultDocument",
        entityId: doc.id,
        metadata: { fileName: doc.fileName, format },
      });

      if (format === "pdf" && doc.sheetJson) {
        const sheets = JSON.parse(decryptVaultText(doc.sheetJson, "{}"));
        const firstSheetName = Object.keys(sheets)[0] || "Sheet1";
        const rows = sheets[firstSheetName] || [];
        const pdf = await generateSpreadsheetPdfBuffer({
          title: doc.title,
          sheetName: firstSheetName,
          rows,
          exportedBy: user.fullName,
        });
        return new NextResponse(new Uint8Array(pdf), {
          headers: {
            ...NO_STORE_HEADERS,
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="${doc.title.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf"`,
          },
        });
      }

      const decrypted = decryptVaultBuffer(Buffer.from(doc.encryptedData, "base64"));
      return new NextResponse(new Uint8Array(decrypted), {
        headers: {
          ...NO_STORE_HEADERS,
          "Content-Type": doc.mimeType || "application/octet-stream",
          "Content-Disposition": `attachment; filename="${doc.fileName}"`,
        },
      });
    }

    const documents = await prisma.financeVaultDocument.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        category: true,
        fileName: true,
        mimeType: true,
        fileSize: true,
        sha256Hash: true,
        scanStatus: true,
        uploadedBy: true,
        approvedBy: true,
        createdAt: true,
        updatedAt: true,
      },
      take: 100,
    });

    return NextResponse.json({ unlocked, documents }, { headers: NO_STORE_HEADERS });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Finance Vault error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, canApprove, denied } = await requireAccountingAccess(false);
    if (denied || !user) return denied!;

    const contentType = req.headers.get("content-type") || "";

    // Multipart upload (Excel / CSV / PDF / Supporting Document)
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      const title = String(formData.get("title") || file?.name || "Finance Template").trim();
      const category = String(formData.get("category") || "TEMPLATE").toUpperCase();

      if (!file) {
        return NextResponse.json({ error: "Please attach a file." }, { status: 400, headers: NO_STORE_HEADERS });
      }
      if (file.size > 15 * 1024 * 1024) {
        return NextResponse.json({ error: "Maximum file size is 15MB." }, { status: 400, headers: NO_STORE_HEADERS });
      }

      const rawBuf = Buffer.from(await file.arrayBuffer());
      const scan = scanBufferSafety(file.name, rawBuf);
      if (!scan.safe) {
        return NextResponse.json({ error: scan.reason }, { status: 400, headers: NO_STORE_HEADERS });
      }

      const sha256Hash = crypto.createHash("sha256").update(rawBuf).digest("hex");
      const encryptedData = encryptVaultBuffer(rawBuf).toString("base64");

      let sheetJson: string | null = null;
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls") || lowerName.endsWith(".csv")) {
        const wb = XLSX.read(rawBuf, { type: "buffer" });
        const parsedSheets: Record<string, Array<Array<string | number>>> = {};
        for (const name of wb.SheetNames.slice(0, 8)) {
          const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: "" }) as Array<
            Array<string | number>
          >;
          parsedSheets[name] = rows.slice(0, 250);
        }
        sheetJson = encryptVaultText(JSON.stringify(parsedSheets));
      }

      const doc = await prisma.financeVaultDocument.create({
        data: {
          title,
          category,
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          fileSize: file.size,
          sha256Hash,
          scanStatus: "VERIFIED",
          encryptedData,
          sheetJson,
          uploadedBy: user.fullName,
          approvedBy: canApprove ? user.fullName : null,
        },
        select: {
          id: true,
          title: true,
          category: true,
          fileName: true,
          fileSize: true,
          sha256Hash: true,
          scanStatus: true,
          uploadedBy: true,
          createdAt: true,
        },
      });

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "FINANCE_VAULT_UPLOAD",
        entity: "FinanceVaultDocument",
        entityId: doc.id,
        metadata: { fileName: file.name, sha256Hash, hasSpreadsheet: Boolean(sheetJson) },
      });

      return NextResponse.json({ document: doc }, { status: 201, headers: NO_STORE_HEADERS });
    }

    const body = await req.json();
    const action = String(body.action || "");

    if (action === "request_otp") {
      const otp = String(crypto.randomInt(100000, 999999));
      await prisma.systemSetting.upsert({
        where: { key: `FINANCE_VAULT_OTP_${user.id}` },
        create: {
          key: `FINANCE_VAULT_OTP_${user.id}`,
          value: `${otp}:${Date.now() + 10 * 60 * 1000}`,
          description: "Finance Vault OTP unlock code",
        },
        update: {
          value: `${otp}:${Date.now() + 10 * 60 * 1000}`,
        },
      });

      await sendEmail({
        to: user.email,
        subject: `${otp} — Dexta Finance Vault Unlock Code`,
        html: `<p>Hello <strong>${user.fullName}</strong>,</p><p>Use this one-time code to unlock the Encrypted Finance Document Vault (valid for 10 minutes):</p><h2 style="letter-spacing:6px;color:#ED2618;">${otp}</h2>`,
      });

      return NextResponse.json({ sent: true }, { headers: NO_STORE_HEADERS });
    }

    if (action === "verify_otp") {
      const code = String(body.code || "").trim();
      const row = await prisma.systemSetting.findUnique({ where: { key: `FINANCE_VAULT_OTP_${user.id}` } });
      if (!row) {
        return NextResponse.json({ error: "No active OTP. Request a new code." }, { status: 400, headers: NO_STORE_HEADERS });
      }
      const [storedOtp, expStr] = row.value.split(":");
      if (Date.now() > Number(expStr) || storedOtp !== code) {
        return NextResponse.json({ error: "Invalid or expired OTP code." }, { status: 400, headers: NO_STORE_HEADERS });
      }
      await prisma.systemSetting.delete({ where: { key: `FINANCE_VAULT_OTP_${user.id}` } }).catch(() => {});

      const res = NextResponse.json({ unlocked: true }, { headers: NO_STORE_HEADERS });
      res.cookies.set(VAULT_COOKIE, signVaultUnlockCookie(user.id), {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 30 * 60,
      });
      return res;
    }

    if (action === "lock") {
      const res = NextResponse.json({ unlocked: false }, { headers: NO_STORE_HEADERS });
      res.cookies.delete(VAULT_COOKIE);
      return res;
    }

    if (action === "save_sheet") {
      if (!isVaultUnlocked(req, user.id)) {
        return NextResponse.json({ error: "Vault is locked." }, { status: 403, headers: NO_STORE_HEADERS });
      }
      const docId = String(body.id || "");
      const sheets = body.sheets as Record<string, Array<Array<string | number>>>;
      if (!docId || !sheets || typeof sheets !== "object") {
        return NextResponse.json({ error: "Document ID and sheet data are required." }, { status: 400, headers: NO_STORE_HEADERS });
      }

      const wb = XLSX.utils.book_new();
      for (const [sheetName, rows] of Object.entries(sheets)) {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31) || "Sheet1");
      }
      const newBuf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
      const sha256Hash = crypto.createHash("sha256").update(newBuf).digest("hex");

      await prisma.financeVaultDocument.update({
        where: { id: docId },
        data: {
          fileSize: newBuf.length,
          sha256Hash,
          encryptedData: encryptVaultBuffer(newBuf).toString("base64"),
          sheetJson: encryptVaultText(JSON.stringify(sheets)),
        },
      });

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "FINANCE_VAULT_EDIT_SHEET",
        entity: "FinanceVaultDocument",
        entityId: docId,
        metadata: { sha256Hash },
      });

      return NextResponse.json({ saved: true, sha256Hash }, { headers: NO_STORE_HEADERS });
    }

    return NextResponse.json({ error: "Unsupported vault action" }, { status: 400, headers: NO_STORE_HEADERS });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Vault operation failed" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
