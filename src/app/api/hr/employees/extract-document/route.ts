import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { resolveHrScope } from "@/lib/hr/access";
import * as XLSX from "xlsx";

export const dynamic = "force-dynamic";

export interface ExtractedEmployee {
  fullName: string;
  workEmail: string;
  phone: string;
  department: string;
  jobTitle: string;
  employmentType: "FULL_TIME" | "CONTRACT" | "EXECUTIVE" | "INTERN";
  startDate: string;
  baseSalary: number;
}

const KNOWN_DEPARTMENTS = [
  "Executive",
  "Engineering",
  "Architecture",
  "Operations",
  "Finance",
  "Legal",
  "HR",
  "IT",
];

function normalizeDepartment(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "Operations";
  const lower = s.toLowerCase();
  for (const d of KNOWN_DEPARTMENTS) {
    if (lower.includes(d.toLowerCase())) return d;
  }
  if (lower.includes("human")) return "HR";
  if (lower.includes("tech") || lower.includes("system")) return "IT";
  if (lower.includes("account")) return "Finance";
  return s;
}

function normalizeEmploymentType(raw: unknown): ExtractedEmployee["employmentType"] {
  const s = String(raw || "").toUpperCase();
  if (s.includes("CONTRACT")) return "CONTRACT";
  if (s.includes("EXEC")) return "EXECUTIVE";
  if (s.includes("INTERN")) return "INTERN";
  return "FULL_TIME";
}

function normalizeDate(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return new Date().toISOString().slice(0, 10);
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function pickColumn(row: Record<string, unknown>, candidates: string[]): unknown {
  const keys = Object.keys(row);
  for (const c of candidates) {
    const found = keys.find((k) => k.toLowerCase().replace(/[^a-z0-9]/g, "") === c);
    if (found && row[found] !== undefined && row[found] !== "") return row[found];
  }
  return "";
}

function extractFromPlainText(text: string, fileName: string): ExtractedEmployee[] {
  const cleanText = text.replace(/\r/g, "\n");
  const lines = cleanText
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = cleanText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  const phoneMatch = cleanText.match(/(\+?\d[\d\s-]{8,16}\d)/);
  const nameLabeled = cleanText.match(/(?:Full\s*Name|Name|Candidate|Employee)\s*[:\-]\s*([A-Za-z][A-Za-z\s.'-]{2,60})/i);
  const titleLabeled = cleanText.match(/(?:Job\s*Title|Position|Role|Designation)\s*[:\-]\s*([A-Za-z][A-Za-z0-9\s,&/.-]{2,60})/i);
  const deptLabeled = cleanText.match(/(?:Department|Unit|Team)\s*[:\-]\s*([A-Za-z][A-Za-z\s&/-]{1,40})/i);
  const salaryLabeled = cleanText.match(/(?:Salary|Compensation|Gross|Pay)\s*[:\-]?\s*(?:NGN|₦)?\s*([\d,]{4,12})/i);

  const fallbackName =
    nameLabeled?.[1]?.trim() ||
    lines.find((l) => /^[A-Z][a-z]+(\s+[A-Z][a-z]+){1,3}$/.test(l)) ||
    fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");

  const emailLocal = fallbackName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");

  return [
    {
      fullName: fallbackName,
      workEmail: emailMatch?.[0] || `${emailLocal || "staff"}@dextaafrica.com`,
      phone: phoneMatch?.[1]?.trim() || "+234 800 000 0000",
      department: normalizeDepartment(deptLabeled?.[1] || cleanText),
      jobTitle: titleLabeled?.[1]?.trim() || "Staff Member",
      employmentType: normalizeEmploymentType(cleanText),
      startDate: new Date().toISOString().slice(0, 10),
      baseSalary: salaryLabeled?.[1] ? Number(salaryLabeled[1].replace(/,/g, "")) || 0 : 0,
    },
  ];
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor || (!scope.isHr && !scope.isManagement)) {
      return NextResponse.json(
        { error: "Only HR or Management can extract and import staff documents." },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Please attach a PDF, Excel (.xlsx/.xls), CSV, or TXT file." }, { status: 400 });
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "File size must be under 10MB." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const lowerName = file.name.toLowerCase();
    let extracted: ExtractedEmployee[] = [];
    let sourceType = "DOCUMENT";

    if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls") || lowerName.endsWith(".csv")) {
      sourceType = "SPREADSHEET";
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const firstSheet = workbook.SheetNames[0];
      const rows = firstSheet
        ? XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheet], { defval: "" })
        : [];

      extracted = rows
        .map((row) => {
          const fullName = String(
            pickColumn(row, ["fullname", "name", "employeename", "staffname"]) || ""
          ).trim();
          const workEmail = String(
            pickColumn(row, ["workemail", "email", "corporateemail", "emailaddress"]) || ""
          ).trim();
          if (!fullName && !workEmail) return null;

          const fallbackName = fullName || workEmail.split("@")[0].replace(/[._-]+/g, " ");
          const emailLocal = fallbackName.toLowerCase().replace(/[^a-z0-9]+/g, ".");
          return {
            fullName: fallbackName,
            workEmail: workEmail || `${emailLocal}@dextaafrica.com`,
            phone: String(pickColumn(row, ["phone", "phonenumber", "mobile", "tel"]) || "+234 800 000 0000").trim(),
            department: normalizeDepartment(pickColumn(row, ["department", "dept", "unit"])),
            jobTitle: String(pickColumn(row, ["jobtitle", "role", "title", "position", "designation"]) || "Staff Member").trim(),
            employmentType: normalizeEmploymentType(pickColumn(row, ["employmenttype", "type", "contracttype"])),
            startDate: normalizeDate(pickColumn(row, ["startdate", "resumptiondate", "joined"])),
            baseSalary: Number(String(pickColumn(row, ["basesalary", "salary", "monthlysalary", "pay"]) || "0").replace(/[^0-9.]/g, "")) || 0,
          };
        })
        .filter((r): r is ExtractedEmployee => Boolean(r));
    } else if (lowerName.endsWith(".pdf")) {
      sourceType = "PDF";
      const pdfParseModule = await import("pdf-parse");
      const pdfParse = (pdfParseModule as any).default || pdfParseModule;
      const parsed = await pdfParse(buffer);
      extracted = extractFromPlainText(parsed?.text || "", file.name);
    } else {
      sourceType = "TEXT";
      extracted = extractFromPlainText(buffer.toString("utf8"), file.name);
    }

    if (extracted.length === 0) {
      return NextResponse.json(
        { error: "No employee details could be detected in this file. Please check the file format or columns." },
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
    console.error("Extract employee document error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to parse document" },
      { status: 500 }
    );
  }
}
