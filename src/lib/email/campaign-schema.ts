import { prisma } from "@/lib/prisma";
import { ensureColumn } from "@/lib/db/ensure-column";

let emailCampaignSchemaEnsured = false;

/**
 * Self-healing schema guard for EmailCampaign scheduling & batching tables (SQLite + PostgreSQL).
 */
export async function ensureEmailCampaignsSchema() {
  if (emailCampaignSchemaEnsured) return;
  await ensureColumn("EmailCampaign", "scheduledTarget", "TEXT DEFAULT 'ALL'");
  await ensureColumn("EmailCampaign", "scheduledRecipients", "TEXT");
  await ensureColumn("EmailCampaign", "batchConfig", "TEXT");
  await ensureColumn("EmailCampaign", "totalBatches", "INTEGER DEFAULT 0");
  await ensureColumn("EmailCampaign", "completedBatches", "INTEGER DEFAULT 0");
  await ensureColumn("EmailCampaign", "sentCount", "INTEGER DEFAULT 0");
  await ensureColumn("EmailCampaign", "failedCount", "INTEGER DEFAULT 0");

  // Heal AudienceSubscriber columns added in recent releases (e.g. databaseId)
  await ensureColumn("AudienceSubscriber", "firstName", "TEXT");
  await ensureColumn("AudienceSubscriber", "lastName", "TEXT");
  await ensureColumn("AudienceSubscriber", "phone", "TEXT");
  await ensureColumn("AudienceSubscriber", "company", "TEXT");
  await ensureColumn("AudienceSubscriber", "databaseId", "TEXT");
  await ensureColumn("AudienceSubscriber", "notes", "TEXT");

  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "EmailCampaignBatch" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "campaignId" TEXT NOT NULL,
        "batchNumber" INTEGER NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'PENDING',
        "totalCount" INTEGER NOT NULL DEFAULT 0,
        "sentCount" INTEGER NOT NULL DEFAULT 0,
        "failedCount" INTEGER NOT NULL DEFAULT 0,
        "scheduledFor" DATETIME,
        "startedAt" DATETIME,
        "completedAt" DATETIME,
        "lastError" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "EmailCampaignRecipient" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "campaignId" TEXT NOT NULL,
        "batchId" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "firstName" TEXT NOT NULL DEFAULT '',
        "lastName" TEXT NOT NULL DEFAULT '',
        "fullName" TEXT NOT NULL DEFAULT '',
        "company" TEXT NOT NULL DEFAULT '',
        "category" TEXT NOT NULL DEFAULT '',
        "status" TEXT NOT NULL DEFAULT 'PENDING',
        "messageId" TEXT,
        "error" TEXT,
        "attempts" INTEGER NOT NULL DEFAULT 0,
        "sentAt" DATETIME,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "AudienceSubscriber_databaseId_idx" ON "AudienceSubscriber"("databaseId");`);
    emailCampaignSchemaEnsured = true;
  } catch (err) {
    console.warn("[EmailCampaignBatch Schema Guard]:", err);
  }
}
