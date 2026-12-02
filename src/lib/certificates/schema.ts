import { prisma } from "@/lib/prisma";

let certSchemaInitialized = false;

export async function ensureCertificateSchema() {
  if (certSchemaInitialized) return;

  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CertificateTemplate" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "description" TEXT,
        "backgroundUrl" TEXT NOT NULL,
        "backgroundType" TEXT NOT NULL DEFAULT 'IMAGE',
        "canvasWidth" INTEGER NOT NULL DEFAULT 1200,
        "canvasHeight" INTEGER NOT NULL DEFAULT 850,
        "fieldsJson" TEXT NOT NULL DEFAULT '[]',
        "createdBy" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CertificateBatch" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "templateId" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "programName" TEXT NOT NULL DEFAULT '',
        "emailSubject" TEXT NOT NULL DEFAULT '',
        "emailBody" TEXT NOT NULL DEFAULT '',
        "batchSize" INTEGER NOT NULL DEFAULT 25,
        "delaySeconds" INTEGER NOT NULL DEFAULT 2,
        "totalRecipients" INTEGER NOT NULL DEFAULT 0,
        "sentCount" INTEGER NOT NULL DEFAULT 0,
        "failedCount" INTEGER NOT NULL DEFAULT 0,
        "status" TEXT NOT NULL DEFAULT 'DRAFT',
        "createdBy" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "completedAt" DATETIME,
        CONSTRAINT "CertificateBatch_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CertificateTemplate" ("id") ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CertificateRecipient" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "batchId" TEXT NOT NULL,
        "fullName" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "certificateCode" TEXT NOT NULL,
        "metadataJson" TEXT NOT NULL DEFAULT '{}',
        "status" TEXT NOT NULL DEFAULT 'QUEUED',
        "errorMessage" TEXT,
        "sentAt" DATETIME,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "CertificateRecipient_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "CertificateBatch" ("id") ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);

    await prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS "CertificateRecipient_certificateCode_key"
      ON "CertificateRecipient"("certificateCode")
    `);

    certSchemaInitialized = true;
  } catch (err) {
    console.warn("ensureCertificateSchema warning:", err);
  }
}
