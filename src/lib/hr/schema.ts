import { prisma } from "@/lib/prisma";
import { ensureColumn } from "@/lib/db/ensure-column";

let hrSchemaEnsured = false;

export async function ensureHrSchema(): Promise<void> {
  if (hrSchemaEnsured) return;
  try {
    // Expand EmployeeProfile columns
    await Promise.all([
      ensureColumn("EmployeeProfile", "probationEndDate", "DATETIME"),
      ensureColumn("EmployeeProfile", "confirmationStatus", "TEXT DEFAULT 'PENDING'"),
      ensureColumn("EmployeeProfile", "managerId", "TEXT"),
      ensureColumn("EmployeeProfile", "nextOfKinName", "TEXT"),
      ensureColumn("EmployeeProfile", "nextOfKinPhone", "TEXT"),
      ensureColumn("EmployeeProfile", "bankName", "TEXT"),
      ensureColumn("EmployeeProfile", "bankAccountNumber", "TEXT"),
      ensureColumn("EmployeeProfile", "pensionPin", "TEXT"),
      ensureColumn("EmployeeProfile", "taxId", "TEXT"),
      ensureColumn("EmployeeProfile", "guarantorName", "TEXT"),
      ensureColumn("EmployeeProfile", "guarantorPhone", "TEXT"),
      ensureColumn("EmployeeProfile", "baseSalary", "REAL DEFAULT 0"),
      ensureColumn("EmployeeProfile", "allowances", "REAL DEFAULT 0"),
      ensureColumn("LeaveRequest", "managerStatus", "TEXT DEFAULT 'PENDING'"),
      ensureColumn("LeaveRequest", "managerReviewedById", "TEXT"),
      ensureColumn("LeaveRequest", "managerNotes", "TEXT"),
      ensureColumn("LeaveRequest", "managerReviewedAt", "DATETIME"),
    ]);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ManpowerRequisition" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "reference" TEXT NOT NULL UNIQUE,
        "department" TEXT NOT NULL,
        "jobTitle" TEXT NOT NULL,
        "headcount" INTEGER NOT NULL DEFAULT 1,
        "employmentType" TEXT NOT NULL DEFAULT 'FULL_TIME',
        "justification" TEXT NOT NULL,
        "jobDescription" TEXT NOT NULL DEFAULT '',
        "salaryRange" TEXT NOT NULL DEFAULT '',
        "requestedById" TEXT NOT NULL,
        "requestedBy" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'PENDING_HR_REVIEW',
        "hrNotes" TEXT,
        "managementNotes" TEXT,
        "approvedBy" TEXT,
        "approvedAt" DATETIME,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "JobCandidate" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "requisitionId" TEXT,
        "fullName" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "phone" TEXT NOT NULL DEFAULT '',
        "department" TEXT NOT NULL,
        "roleApplied" TEXT NOT NULL,
        "cvUrl" TEXT NOT NULL DEFAULT '',
        "stage" TEXT NOT NULL DEFAULT 'APPLIED',
        "interviewDate" DATETIME,
        "interviewScore" INTEGER,
        "interviewNotes" TEXT,
        "offerSalary" REAL,
        "offerResumption" DATETIME,
        "offerStatus" TEXT NOT NULL DEFAULT 'NONE',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "EmploymentHistory" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "employeeId" TEXT NOT NULL,
        "changeType" TEXT NOT NULL,
        "previousValue" TEXT NOT NULL DEFAULT '',
        "newValue" TEXT NOT NULL DEFAULT '',
        "effectiveDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "approvedBy" TEXT NOT NULL DEFAULT '',
        "notes" TEXT NOT NULL DEFAULT '',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "AttendanceRecord" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "employeeId" TEXT NOT NULL,
        "date" TEXT NOT NULL,
        "clockInAt" DATETIME,
        "clockOutAt" DATETIME,
        "status" TEXT NOT NULL DEFAULT 'PRESENT',
        "explanation" TEXT,
        "managerConfirmed" BOOLEAN NOT NULL DEFAULT false,
        "confirmedBy" TEXT,
        "hrActionNotes" TEXT,
        "recordedBy" TEXT NOT NULL DEFAULT 'SELF',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "AttendanceRecord_employeeId_date_key" ON "AttendanceRecord"("employeeId", "date");`);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "PayrollRun" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "period" TEXT NOT NULL UNIQUE,
        "title" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'DRAFT',
        "totalGross" REAL NOT NULL DEFAULT 0,
        "totalDeductions" REAL NOT NULL DEFAULT 0,
        "totalNet" REAL NOT NULL DEFAULT 0,
        "totalPension" REAL NOT NULL DEFAULT 0,
        "totalPaye" REAL NOT NULL DEFAULT 0,
        "totalNsitf" REAL NOT NULL DEFAULT 0,
        "preparedBy" TEXT NOT NULL,
        "approvedBy" TEXT,
        "approvedAt" DATETIME,
        "paidBy" TEXT,
        "paidAt" DATETIME,
        "notes" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "PayrollItem" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "payrollRunId" TEXT NOT NULL,
        "employeeId" TEXT NOT NULL,
        "employeeName" TEXT NOT NULL,
        "department" TEXT NOT NULL,
        "baseSalary" REAL NOT NULL,
        "allowances" REAL NOT NULL DEFAULT 0,
        "bonuses" REAL NOT NULL DEFAULT 0,
        "prorationFactor" REAL NOT NULL DEFAULT 1,
        "grossPay" REAL NOT NULL,
        "employeePension" REAL NOT NULL DEFAULT 0,
        "employerPension" REAL NOT NULL DEFAULT 0,
        "payeTax" REAL NOT NULL DEFAULT 0,
        "nsitf" REAL NOT NULL DEFAULT 0,
        "otherDeductions" REAL NOT NULL DEFAULT 0,
        "totalDeductions" REAL NOT NULL DEFAULT 0,
        "netPay" REAL NOT NULL,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "PerformanceKPI" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "employeeId" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "target" TEXT NOT NULL,
        "weight" INTEGER NOT NULL DEFAULT 25,
        "cycle" TEXT NOT NULL,
        "progress" INTEGER NOT NULL DEFAULT 0,
        "status" TEXT NOT NULL DEFAULT 'ACTIVE',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "PerformanceAppraisal" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "employeeId" TEXT NOT NULL,
        "cycle" TEXT NOT NULL,
        "managerRating" INTEGER,
        "managerFeedback" TEXT,
        "hrNotes" TEXT,
        "pipRequired" BOOLEAN NOT NULL DEFAULT false,
        "pipPlan" TEXT,
        "mgmtDecision" TEXT,
        "status" TEXT NOT NULL DEFAULT 'DRAFT',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "TrainingProgram" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "title" TEXT NOT NULL,
        "department" TEXT NOT NULL DEFAULT 'ALL',
        "facilitator" TEXT NOT NULL DEFAULT '',
        "venue" TEXT NOT NULL DEFAULT '',
        "scheduledDate" DATETIME,
        "budget" REAL NOT NULL DEFAULT 0,
        "status" TEXT NOT NULL DEFAULT 'PROPOSED',
        "approvedBy" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "TrainingEnrollment" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "programId" TEXT NOT NULL,
        "employeeId" TEXT NOT NULL,
        "attended" BOOLEAN NOT NULL DEFAULT false,
        "rating" INTEGER,
        "evaluation" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "TrainingEnrollment_programId_employeeId_key" ON "TrainingEnrollment"("programId", "employeeId");`);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "DisciplinaryCase" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "reference" TEXT NOT NULL UNIQUE,
        "employeeId" TEXT NOT NULL,
        "incidentTitle" TEXT NOT NULL,
        "description" TEXT NOT NULL,
        "queryIssuedAt" DATETIME,
        "queryDetails" TEXT,
        "employeeResponse" TEXT,
        "respondedAt" DATETIME,
        "hrRecommendation" TEXT,
        "mgmtDecision" TEXT,
        "approvedBy" TEXT,
        "status" TEXT NOT NULL DEFAULT 'REPORTED',
        "documentUrl" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "EmployeeLifecycleChange" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "employeeId" TEXT NOT NULL,
        "changeType" TEXT NOT NULL,
        "proposedDetail" TEXT NOT NULL,
        "managerNotes" TEXT,
        "hrNotes" TEXT,
        "status" TEXT NOT NULL DEFAULT 'PENDING_MANAGER',
        "approvedBy" TEXT,
        "approvedAt" DATETIME,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "OffboardingRecord" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "employeeId" TEXT NOT NULL UNIQUE,
        "exitType" TEXT NOT NULL,
        "resignationUrl" TEXT,
        "noticePeriodDays" INTEGER NOT NULL DEFAULT 30,
        "lastWorkingDay" DATETIME NOT NULL,
        "handoverDone" BOOLEAN NOT NULL DEFAULT false,
        "itCleared" BOOLEAN NOT NULL DEFAULT false,
        "adminCleared" BOOLEAN NOT NULL DEFAULT false,
        "financeCleared" BOOLEAN NOT NULL DEFAULT false,
        "exitInterviewNotes" TEXT,
        "finalEntitlement" REAL NOT NULL DEFAULT 0,
        "status" TEXT NOT NULL DEFAULT 'INITIATED',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "HRComplianceRecord" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "title" TEXT NOT NULL,
        "category" TEXT NOT NULL,
        "dueDate" DATETIME NOT NULL,
        "amount" REAL NOT NULL DEFAULT 0,
        "reference" TEXT,
        "receiptUrl" TEXT,
        "status" TEXT NOT NULL DEFAULT 'UPCOMING',
        "completedAt" DATETIME,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    hrSchemaEnsured = true;
  } catch (err) {
    console.warn("[HR Schema Guard] Non-fatal ensure warning:", err);
  }
}
