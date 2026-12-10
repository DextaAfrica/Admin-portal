import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import * as XLSX from "xlsx";
import zlib from "node:zlib";

export const dynamic = "force-dynamic";

export type AudienceSegment =
  | "REALTOR"
  | "LEAD"
  | "CLIENT"
  | "INVESTOR"
  | "PARTNER"
  | "CONTRACTOR"
  | "NEWSLETTER";

export interface ExtractedAudienceContact {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  company: string;
  databaseId: string;
  category: AudienceSegment;
}

function normalizeCategory(raw: unknown, fallback: AudienceSegment): AudienceSegment {
  const s = String(raw || "").toUpperCase();
  if (s.includes("REALTOR") || s.includes("AGENT") || s.includes("BROKER")) return "REALTOR";
  if (s.includes("LEAD") || s.includes("PROSPECT")) return "LEAD";
  if (s.includes("INVESTOR")) return "INVESTOR";
  if (s.includes("PARTNER")) return "PARTNER";
  if (s.includes("CONTRACTOR") || s.includes("VENDOR")) return "CONTRACTOR";
  if (s.includes("CLIENT")) return "CLIENT";
  if (s.includes("NEWSLETTER")) return "NEWSLETTER";
  return fallback;
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "Valued", lastName: "Partner" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function pickColumn(row: Record<string, unknown>, candidates: string[]): string {
  const keys = Object.keys(row);
  for (const c of candidates) {
    const found = keys.find((k) => k.toLowerCase().replace(/[^a-z0-9]/g, "") === c);
    if (found && row[found] !== undefined && row[found] !== "") {
      return String(row[found]).trim();
    }
  }
  return "";
}

/**
 * Pure-Node DOCX text extractor: reads word/document.xml from PKZIP local headers
 * and converts Word paragraphs/table rows into newline/tab-delimited text.
 */
function extractDocxText(buffer: Buffer): string {
  let offset = 0;
  while (offset + 30 <= buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) break;
    const compressionMethod = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const fileName = buffer.toString("utf8", nameStart, nameStart + fileNameLen);
    const dataStart = nameStart + fileNameLen + extraLen;
    const dataEnd = dataStart + compressedSize;

    if (fileName === "word/document.xml" && compressedSize > 0 && dataEnd <= buffer.length) {
      const rawSlice = buffer.subarray(dataStart, dataEnd);
      const xmlBuf =
        compressionMethod === 0
          ? rawSlice
          : compressionMethod === 8
            ? zlib.inflateRawSync(rawSlice)
            : Buffer.alloc(0);
      const xml = xmlBuf.toString("utf8");
      return xml
        .replace(/<\/w:tc>/g, "\t")
        .replace(/<\/w:tr>/g, "\n")
        .replace(/<\/w:p>/g, "\n")
        .replace(/<w:tab\/>/g, "\t")
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");
    }

    if (compressedSize === 0 && (buffer.readUInt16LE(offset + 6) & 0x08) !== 0) {
      // Data descriptor present; scan for next PK signature
      const nextSig = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), dataStart);
      if (nextSig === -1) break;
      offset = nextSig;
    } else {
      offset = dataEnd;
    }
  }
  return "";
}

function extractContactsFromText(
  text: string,
  defaultCategory: AudienceSegment
): ExtractedAudienceContact[] {
  const lines = text
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const results: ExtractedAudienceContact[] = [];

  for (const line of lines) {
    const emailMatch = line.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
    if (!emailMatch) continue;
    const email = emailMatch[0].toLowerCase();
    if (seen.has(email)) continue;
    seen.add(email);

    const dbIdMatch = line.match(/\b([A-Z]{1,4}-\d{2,6})\b/);
    const phoneMatch = line.match(/(\+?\d[\d\s-]{7,15}\d)/);

    let cleaned = line.replace(emailMatch[0], "");
    if (dbIdMatch) cleaned = cleaned.replace(dbIdMatch[0], "");
    if (phoneMatch) cleaned = cleaned.replace(phoneMatch[0], "");

    // Strip contact type keywords from the name segment
    const category = normalizeCategory(line, defaultCategory);
    cleaned = cleaned
      .replace(/\b(Realtor|Agent|Broker|Lead|Client|Investor|Partner|Contractor|Newsletter)\b/gi, "")
      .replace(/[<>(),;\t|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const parts = cleaned.split(/\s*-\s*|\s{2,}/).filter(Boolean);
    const rawName = parts[0] || email.split("@")[0].replace(/[._-]+/g, " ");
    const company = parts[1] || "";
    const { firstName, lastName } = splitFullName(rawName);

    results.push({
      firstName,
      lastName,
      email,
      phone: phoneMatch?.[1]?.trim() || "",
      company,
      databaseId: dbIdMatch?.[1] || "",
      category,
    });
  }

  return results;
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const formData = await req.formData();
    const file = formData.get("file");
    const defaultCategory = normalizeCategory(formData.get("defaultCategory"), "REALTOR");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a PDF, Excel (.xlsx/.xls), Word (.docx), CSV, or TXT file." },
        { status: 400 }
      );
    }

    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: "File size must be under 15MB." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const lowerName = file.name.toLowerCase();
    let extracted: ExtractedAudienceContact[] = [];
    let sourceType = "TEXT";

    if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls") || lowerName.endsWith(".csv")) {
      sourceType = "SPREADSHEET";
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const sheetName = workbook.SheetNames[0];
      const rows = sheetName
        ? XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName], { defval: "" })
        : [];

      const seen = new Set<string>();
      for (const row of rows) {
        const email = pickColumn(row, ["email", "emailaddress", "workemail", "contactemail"]).toLowerCase();
        if (!email || !email.includes("@") || seen.has(email)) continue;
        seen.add(email);

        let firstName = pickColumn(row, ["firstname", "first"]);
        let lastName = pickColumn(row, ["lastname", "last", "surname"]);
        const fullName = pickColumn(row, [
          "fullname",
          "name",
          "investorname",
          "partnername",
          "realtorname",
          "clientname",
          "leadname",
          "contactname",
        ]);
        if (!firstName && fullName) {
          const split = splitFullName(fullName);
          firstName = split.firstName;
          lastName = lastName || split.lastName;
        }
        if (!firstName) {
          const fallback = splitFullName(email.split("@")[0].replace(/[._-]+/g, " "));
          firstName = fallback.firstName;
          lastName = lastName || fallback.lastName;
        }

        const databaseId = pickColumn(row, [
          "databaseid",
          "dbid",
          "memberid",
          "realtorid",
          "clientid",
          "contactid",
          "uniqueid",
          "code",
          "id",
        ]);
        const rawType = pickColumn(row, [
          "contacttype",
          "category",
          "segment",
          "type",
          "role",
        ]);

        extracted.push({
          firstName,
          lastName,
          email,
          phone: pickColumn(row, ["phone", "phonenumber", "mobile", "tel"]),
          company: pickColumn(row, ["company", "organization", "organisation", "firm", "fund", "brokerage"]),
          databaseId,
          category: normalizeCategory(rawType, defaultCategory),
        });
      }
    } else if (lowerName.endsWith(".docx")) {
      sourceType = "WORD";
      const text = extractDocxText(buffer);
      extracted = extractContactsFromText(text, defaultCategory);
    } else if (lowerName.endsWith(".pdf")) {
      sourceType = "PDF";
      const pdfParseModule = await import("pdf-parse");
      const pdfParse = (pdfParseModule as any).default || pdfParseModule;
      const parsed = await pdfParse(buffer);
      extracted = extractContactsFromText(parsed?.text || "", defaultCategory);
    } else {
      extracted = extractContactsFromText(buffer.toString("utf8"), defaultCategory);
    }

    if (extracted.length === 0) {
      return NextResponse.json(
        { error: "No valid contacts with email addresses were found in this file." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      fileName: file.name,
      sourceType,
      count: extracted.length,
      extracted,
    });
  } catch (err: unknown) {
    console.error("[Audience Extract Document] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to extract contacts from file" },
      { status: 500 }
    );
  }
}
