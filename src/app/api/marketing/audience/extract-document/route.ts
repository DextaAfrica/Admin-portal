import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import * as XLSX from "xlsx";

export const dynamic = "force-dynamic";

export interface ExtractedAudienceContact {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  company: string;
  category: "INVESTOR" | "PARTNER" | "CLIENT" | "NEWSLETTER";
}

function normalizeCategory(raw: unknown, fallback: ExtractedAudienceContact["category"]): ExtractedAudienceContact["category"] {
  const s = String(raw || "").toUpperCase();
  if (s.includes("INVESTOR")) return "INVESTOR";
  if (s.includes("PARTNER")) return "PARTNER";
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

function extractContactsFromText(
  text: string,
  defaultCategory: ExtractedAudienceContact["category"]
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

    const phoneMatch = line.match(/(\+?\d[\d\s-]{7,15}\d)/);
    let cleaned = line.replace(emailMatch[0], "");
    if (phoneMatch) cleaned = cleaned.replace(phoneMatch[0], "");
    cleaned = cleaned.replace(/[<>(),;\t|]+/g, " ").replace(/\s+/g, " ").trim();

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
      category: normalizeCategory(line, defaultCategory),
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
    const defaultCategory = normalizeCategory(formData.get("defaultCategory"), "INVESTOR");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a PDF, Excel (.xlsx/.xls), CSV, or TXT file." },
        { status: 400 }
      );
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "File size must be under 10MB." }, { status: 400 });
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
        const fullName = pickColumn(row, ["fullname", "name", "investorname", "partnername", "contactname"]);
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

        extracted.push({
          firstName,
          lastName,
          email,
          phone: pickColumn(row, ["phone", "phonenumber", "mobile", "tel"]),
          company: pickColumn(row, ["company", "organization", "organisation", "firm", "fund"]),
          category: normalizeCategory(pickColumn(row, ["category", "segment", "type", "role"]), defaultCategory),
        });
      }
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
