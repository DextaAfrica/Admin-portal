import { ensureColumn } from "@/lib/db/ensure-column";

let careersSchemaEnsured = false;

export async function ensureCareersSchema(): Promise<void> {
  if (careersSchemaEnsured) return;
  try {
    await Promise.all([
      ensureColumn("CareerOpening", "flierUrl", "TEXT"),
      ensureColumn("CareerOpening", "maxApplicants", "INTEGER DEFAULT 0"),
      ensureColumn("CareerOpening", "autoAckSubject", "TEXT"),
      ensureColumn("CareerOpening", "autoAckBody", "TEXT"),
      ensureColumn("CareerOpening", "screeningQuestions", "TEXT DEFAULT '[]'"),
      ensureColumn("CareerInquiry", "portfolioUrl", "TEXT"),
      ensureColumn("CareerInquiry", "yearsExperience", "INTEGER DEFAULT 0"),
      ensureColumn("CareerInquiry", "screeningAnswers", "TEXT DEFAULT '{}'"),
      ensureColumn("CareerInquiry", "matchScore", "INTEGER DEFAULT 0"),
      ensureColumn("CareerInquiry", "stage", "TEXT DEFAULT 'APPLIED'"),
      ensureColumn("CareerInquiry", "autoAckStatus", "TEXT DEFAULT 'PENDING'"),
      ensureColumn("CareerInquiry", "autoAckSentAt", "DATETIME"),
      ensureColumn("CareerInquiry", "interviewDate", "DATETIME"),
      ensureColumn("CareerInquiry", "interviewMode", "TEXT"),
      ensureColumn("CareerInquiry", "interviewVenue", "TEXT"),
      ensureColumn("CareerInquiry", "interviewInvitedAt", "DATETIME"),
    ]);
    careersSchemaEnsured = true;
  } catch (err) {
    console.warn("[Careers Schema Guard] Non-fatal ensure warning:", err);
  }
}
