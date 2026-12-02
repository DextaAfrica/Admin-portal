import { prisma } from "@/lib/prisma";

let visitorsSchemaEnsured = false;

/**
 * Self-healing schema guard for VisitorLog (SQLite + PostgreSQL compatible).
 * Prevents 500 errors if a production deployment starts before prisma db push / ensure-schema.js runs.
 */
export async function ensureVisitorsSchema(): Promise<void> {
  if (visitorsSchemaEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "VisitorLog" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "passCode" TEXT NOT NULL UNIQUE,
        "fullName" TEXT NOT NULL,
        "phone" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "company" TEXT NOT NULL DEFAULT '',
        "position" TEXT NOT NULL DEFAULT '',
        "purpose" TEXT NOT NULL,
        "purposeOther" TEXT NOT NULL DEFAULT '',
        "hostName" TEXT NOT NULL,
        "department" TEXT NOT NULL,
        "hasAppointment" BOOLEAN NOT NULL DEFAULT false,
        "invitedBy" TEXT NOT NULL DEFAULT '',
        "visitDescription" TEXT NOT NULL DEFAULT '',
        "visitDate" TEXT NOT NULL,
        "checkInAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "checkOutAt" DATETIME,
        "status" TEXT NOT NULL DEFAULT 'checked_in',
        "agreedGuidelines" BOOLEAN NOT NULL DEFAULT false,
        "consentedData" BOOLEAN NOT NULL DEFAULT false,
        "declaredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "ipAddress" TEXT NOT NULL DEFAULT '',
        "userAgent" TEXT NOT NULL DEFAULT '',
        "checkedOutBy" TEXT NOT NULL DEFAULT '',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "VisitorLog_passCode_key" ON "VisitorLog"("passCode");`);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "VisitorLog_status_idx" ON "VisitorLog"("status");`);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "VisitorLog_visitDate_idx" ON "VisitorLog"("visitDate");`);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "VisitorLog_department_idx" ON "VisitorLog"("department");`);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "VisitorLog_email_idx" ON "VisitorLog"("email");`);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "VisitorLog_phone_idx" ON "VisitorLog"("phone");`);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "VisitorLog_checkInAt_idx" ON "VisitorLog"("checkInAt");`);

    visitorsSchemaEnsured = true;
  } catch (err) {
    console.warn("[Visitors Schema Guard] Non-fatal ensure warning:", err);
  }
}
