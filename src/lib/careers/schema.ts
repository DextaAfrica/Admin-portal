import { ensureColumn } from "@/lib/db/ensure-column";

let careersSchemaEnsured = false;

export async function ensureCareersSchema(): Promise<void> {
  if (careersSchemaEnsured) return;
  try {
    const columns: Array<[string, string, string]> = [
      ["CareerOpening", "flierUrl", "TEXT"],
      ["CareerOpening", "maxApplicants", "INTEGER DEFAULT 0"],
      ["CareerOpening", "autoAckSubject", "TEXT"],
      ["CareerOpening", "autoAckBody", "TEXT"],
      ["CareerOpening", "screeningQuestions", "TEXT DEFAULT '[]'"],
      ["CareerInquiry", "portfolioUrl", "TEXT"],
      ["CareerInquiry", "yearsExperience", "INTEGER DEFAULT 0"],
      ["CareerInquiry", "screeningAnswers", "TEXT DEFAULT '{}'"],
      ["CareerInquiry", "matchScore", "INTEGER DEFAULT 0"],
      ["CareerInquiry", "stage", "TEXT DEFAULT 'APPLIED'"],
      ["CareerInquiry", "autoAckStatus", "TEXT DEFAULT 'PENDING'"],
      ["CareerInquiry", "autoAckSentAt", "DATETIME"],
      ["CareerInquiry", "interviewDate", "DATETIME"],
      ["CareerInquiry", "interviewMode", "TEXT"],
      ["CareerInquiry", "interviewVenue", "TEXT"],
      ["CareerInquiry", "interviewInvitedAt", "DATETIME"],
    ];

    // Run sequentially so SQLite never hits SQLITE_BUSY on concurrent ALTER TABLEs
    for (const [table, col, def] of columns) {
      await ensureColumn(table, col, def);
    }

    careersSchemaEnsured = true;
  } catch (err) {
    console.warn("[Careers Schema Guard] Non-fatal ensure warning:", err);
  }
}
