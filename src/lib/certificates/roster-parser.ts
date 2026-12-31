import * as XLSX from "xlsx";

export interface ParsedParticipant {
  fullName: string;
  email: string;
  extra?: Record<string, string>;
}

export interface InvalidRosterRow {
  raw: string;
  reason: string;
}

export interface RosterParseResult {
  validRecipients: ParsedParticipant[];
  invalidRows: InvalidRosterRow[];
  duplicatesSkipped: number;
  detectedFormat: string;
}

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

function cleanName(raw: string): string {
  return raw
    .replace(/[<>"'()[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isLikelyEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

function extractFromRows(rows: Array<Record<string, unknown>>): {
  valid: ParsedParticipant[];
  invalid: InvalidRosterRow[];
} {
  const valid: ParsedParticipant[] = [];
  const invalid: InvalidRosterRow[] = [];

  for (const row of rows) {
    const entries = Object.entries(row).map(([k, v]) => ({
      key: k.toLowerCase().trim(),
      origKey: k,
      val: String(v ?? "").trim(),
    }));

    if (entries.every((e) => !e.val)) continue;

    // 1. Find email column or any cell containing an email
    let email = "";
    const emailCol = entries.find(
      (e) =>
        (e.key.includes("email") || e.key.includes("e-mail") || e.key.includes("mail")) &&
        EMAIL_REGEX.test(e.val)
    );
    if (emailCol) {
      email = emailCol.val.match(EMAIL_REGEX)?.[0]?.toLowerCase() || "";
    } else {
      const anyEmail = entries.find((e) => EMAIL_REGEX.test(e.val));
      if (anyEmail) {
        email = anyEmail.val.match(EMAIL_REGEX)?.[0]?.toLowerCase() || "";
      }
    }

    // 2. Find name column (fullName, name, participant, student, attendee, or first+last)
    let fullName = "";
    const fullNameCol = entries.find(
      (e) =>
        e.key === "name" ||
        e.key === "full name" ||
        e.key === "fullname" ||
        e.key.includes("participant") ||
        e.key.includes("recipient") ||
        e.key.includes("student") ||
        e.key.includes("attendee") ||
        e.key.includes("member")
    );
    if (fullNameCol && fullNameCol.val && !EMAIL_REGEX.test(fullNameCol.val)) {
      fullName = cleanName(fullNameCol.val);
    } else {
      const firstCol = entries.find((e) => e.key.includes("first"));
      const lastCol = entries.find((e) => e.key.includes("last") || e.key.includes("surname"));
      if (firstCol?.val || lastCol?.val) {
        fullName = cleanName(`${firstCol?.val || ""} ${lastCol?.val || ""}`);
      } else {
        // Fallback: first non-email, non-numeric string column
        const fallbackCol = entries.find(
          (e) => e.val && !EMAIL_REGEX.test(e.val) && !/^\d+$/.test(e.val)
        );
        if (fallbackCol) fullName = cleanName(fallbackCol.val);
      }
    }

    if (!email || !isLikelyEmail(email)) {
      invalid.push({
        raw: entries.map((e) => e.val).filter(Boolean).join(" | "),
        reason: "Missing or invalid email address",
      });
      continue;
    }

    if (!fullName || fullName.length < 2) {
      // Derive readable fallback from email local-part if needed
      const local = email.split("@")[0].replace(/[._-]+/g, " ");
      fullName = local.replace(/\b\w/g, (c) => c.toUpperCase());
    }

    const extra: Record<string, string> = {};
    for (const e of entries) {
      if (e.val && e.val.toLowerCase() !== email && cleanName(e.val) !== fullName) {
        extra[e.origKey] = e.val;
      }
    }

    valid.push({ fullName, email, extra });
  }

  return { valid, invalid };
}

function extractFromFreeText(text: string): {
  valid: ParsedParticipant[];
  invalid: InvalidRosterRow[];
} {
  const valid: ParsedParticipant[] = [];
  const invalid: InvalidRosterRow[] = [];

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    // Skip obvious header lines
    if (/^(no\.?|s\/n|#|name|full\s*name|participant)[\s,|;\t]+(email|e-mail)/i.test(line)) {
      continue;
    }

    const emailMatch = line.match(EMAIL_REGEX);
    if (!emailMatch) {
      continue;
    }

    const email = emailMatch[0].toLowerCase();
    // Remove the email and common separators / index numbers to isolate the participant's name
    let nameCandidate = line
      .replace(emailMatch[0], " ")
      .replace(/^\s*\d+[.)\s-]+/, "")
      .replace(/[|,;\t<>()[\]]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    // If line had trailing role/status after name, trim obvious extra tokens only if needed
    nameCandidate = cleanName(nameCandidate);

    if (!nameCandidate || nameCandidate.length < 2) {
      const local = email.split("@")[0].replace(/[._-]+/g, " ");
      nameCandidate = local.replace(/\b\w/g, (c) => c.toUpperCase());
    }

    valid.push({ fullName: nameCandidate, email });
  }

  return { valid, invalid };
}

export async function parseParticipantRoster(
  buffer: Buffer,
  fileName: string
): Promise<RosterParseResult> {
  const lower = fileName.toLowerCase();
  let valid: ParsedParticipant[] = [];
  let invalid: InvalidRosterRow[] = [];
  let detectedFormat = "UNKNOWN";

  if (lower.endsWith(".csv") || lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    detectedFormat = lower.endsWith(".csv") ? "CSV" : "EXCEL";
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const firstSheetName = workbook.SheetNames[0];
    if (firstSheetName) {
      const sheet = workbook.Sheets[firstSheetName];
      // Scan the top 20 rows to locate the real header row (handles title/summary banners above headers)
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: "",
      });
      let headerRowIndex = 0;
      for (let r = 0; r < Math.min(20, matrix.length); r++) {
        const cells = (matrix[r] || []).map((c) => String(c || "").toLowerCase().trim());
        const hasEmail = cells.some((c) => c.includes("email") || c.includes("e-mail"));
        const hasName = cells.some((c) => c.includes("name") || c.includes("participant"));
        if (hasEmail && hasName) {
          headerRowIndex = r;
          break;
        }
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
        range: headerRowIndex,
      });
      const extracted = extractFromRows(rows);
      valid = extracted.valid;
      invalid = extracted.invalid;
    }
  } else if (lower.endsWith(".pdf")) {
    detectedFormat = "PDF";
    // Dynamic import to avoid pdf-parse test-file loading issues during build
    const pdfParseMod = await import("pdf-parse");
    const pdfParse = (pdfParseMod as any).default || pdfParseMod;
    const parsed = await pdfParse(buffer);
    const extracted = extractFromFreeText(parsed.text || "");
    valid = extracted.valid;
    invalid = extracted.invalid;
  } else {
    detectedFormat = "TEXT";
    const text = buffer.toString("utf-8");
    const extracted = extractFromFreeText(text);
    valid = extracted.valid;
    invalid = extracted.invalid;
  }

  // Deduplicate by email address (keeping first occurrence)
  const seen = new Set<string>();
  const uniqueValid: ParsedParticipant[] = [];
  let duplicatesSkipped = 0;

  for (const item of valid) {
    if (seen.has(item.email)) {
      duplicatesSkipped++;
      continue;
    }
    seen.add(item.email);
    uniqueValid.push(item);
  }

  return {
    validRecipients: uniqueValid,
    invalidRows: invalid,
    duplicatesSkipped,
    detectedFormat,
  };
}
