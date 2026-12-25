export const BIRTHDAY_MONTHS = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
] as const;

/**
 * Parses either "MM-DD" or "YYYY-MM-DD" / ISO string and normalizes to neutral year 2000 (leap year)
 * so employee birth years and ages are never stored or exposed.
 */
export function parseBirthdayMonthDay(raw: unknown): Date | null {
  const val = String(raw || "").trim();
  if (!val) return null;

  const mmdd = /^(\d{1,2})-(\d{1,2})$/.exec(val);
  if (mmdd) {
    const month = Number(mmdd[1]);
    const day = Number(mmdd[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(Date.UTC(2000, month - 1, day));
    }
    return null;
  }

  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(Date.UTC(2000, parsed.getUTCMonth(), parsed.getUTCDate()));
}

/**
 * Formats a stored Date as "MM-DD" for privacy-preserving month & day inputs.
 */
export function formatBirthdayMonthDay(dateVal: Date | string | null | undefined): string {
  if (!dateVal) return "";
  const d = typeof dateVal === "string" ? new Date(dateVal) : dateVal;
  if (Number.isNaN(d.getTime())) return "";
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${m}-${day}`;
}
