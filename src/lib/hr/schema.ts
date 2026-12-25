import { prisma } from "@/lib/prisma";
import { ensureColumn } from "@/lib/db/ensure-column";

let hrSchemaEnsured = false;

export async function ensureHrSchema(): Promise<void> {
  if (hrSchemaEnsured) return;
  try {
    // Expand EmployeeProfile, LeaveRequest, PayrollRun & PayrollItem columns sequentially for SQLite safety
    const columns: Array<[string, string, string]> = [
      ["EmployeeProfile", "probationEndDate", "DATETIME"],
      ["EmployeeProfile", "dateOfBirth", "DATETIME"],
      ["EmployeeProfile", "maritalStatus", "TEXT"],
      ["EmployeeProfile", "weddingAnniversary", "DATETIME"],
      ["EmployeeProfile", "confirmationStatus", "TEXT DEFAULT 'PENDING'"],
      ["EmployeeProfile", "managerId", "TEXT"],
      ["EmployeeProfile", "nextOfKinName", "TEXT"],
      ["EmployeeProfile", "nextOfKinPhone", "TEXT"],
      ["EmployeeProfile", "bankName", "TEXT"],
      ["EmployeeProfile", "bankAccountNumber", "TEXT"],
      ["EmployeeProfile", "pensionPin", "TEXT"],
      ["EmployeeProfile", "taxId", "TEXT"],
      ["EmployeeProfile", "guarantorName", "TEXT"],
      ["EmployeeProfile", "guarantorPhone", "TEXT"],
      ["EmployeeProfile", "baseSalary", "REAL DEFAULT 0"],
      ["EmployeeProfile", "allowances", "REAL DEFAULT 0"],
      ["EmployeeProfile", "monthlyGross", "REAL DEFAULT 0"],
      ["EmployeeProfile", "employmentCategory", "TEXT DEFAULT 'STAFF'"],
      ["EmployeeProfile", "pfaName", "TEXT"],
      ["EmployeeProfile", "annualRentPaid", "REAL DEFAULT 0"],
      ["EmployeeProfile", "nhfEnabled", "BOOLEAN DEFAULT false"],
      ["EmployeeProfile", "whtEnabled", "BOOLEAN DEFAULT false"],
      ["EmployeeProfile", "pensionExempt", "BOOLEAN DEFAULT false"],
      ["EmployeeProfile", "onboardingToken", "TEXT"],
      ["EmployeeProfile", "onboardingExpiresAt", "DATETIME"],
      ["EmployeeProfile", "privacyPolicyAcceptedAt", "DATETIME"],
      ["EmployeeProfile", "privacyPolicyVersion", "TEXT"],
      ["EmployeeProfile", "privacyConsentIp", "TEXT"],
      ["EmployeeProfile", "retentionExpiresAt", "DATETIME"],
      ["EmployeeDocument", "verificationStatus", "TEXT DEFAULT 'PENDING_HR_REVIEW'"],
      ["EmployeeDocument", "scanNotes", "TEXT"],
      ["EmployeeDocument", "reviewedBy", "TEXT"],
      ["EmployeeDocument", "reviewedAt", "DATETIME"],
      ["EmployeeDocument", "sha256Hash", "TEXT"],
      ["LeaveRequest", "employeeNumber", "TEXT"],
      ["LeaveRequest", "jobTitle", "TEXT"],
      ["LeaveRequest", "employmentDate", "DATETIME"],
      ["LeaveRequest", "availableBalanceAtRequest", "INTEGER DEFAULT 0"],
      ["LeaveRequest", "contactWhileAway", "TEXT"],
      ["LeaveRequest", "reliefOfficerName", "TEXT"],
      ["LeaveRequest", "reliefOfficerEmail", "TEXT"],
      ["LeaveRequest", "reliefAccepted", "BOOLEAN DEFAULT false"],
      ["LeaveRequest", "reliefAcceptedAt", "DATETIME"],
      ["LeaveRequest", "managerStatus", "TEXT DEFAULT 'PENDING'"],
      ["LeaveRequest", "managerReviewedById", "TEXT"],
      ["LeaveRequest", "managerNotes", "TEXT"],
      ["LeaveRequest", "managerReviewedAt", "DATETIME"],
      ["LeaveRequest", "executiveStatus", "TEXT DEFAULT 'NOT_REQUIRED'"],
      ["LeaveRequest", "executiveReviewedById", "TEXT"],
      ["LeaveRequest", "executiveNotes", "TEXT"],
      ["LeaveRequest", "executiveReviewedAt", "DATETIME"],
      ["LeaveRequest", "actualResumptionDate", "DATETIME"],
      ["LeaveRequest", "additionalDaysTaken", "INTEGER DEFAULT 0"],
      ["LeaveRequest", "unpaidDays", "INTEGER DEFAULT 0"],
      ["LeaveRequest", "payrollDeductionAmount", "REAL DEFAULT 0"],
      ["LeaveRequest", "payrollPeriodSynced", "TEXT"],
      ["LeaveRequest", "resumptionConfirmedById", "TEXT"],
      ["LeaveRequest", "resumptionConfirmedAt", "DATETIME"],
      ["PayrollRun", "splitConfigJson", "TEXT"],
      ["PayrollRun", "totalEmployerPension", "REAL DEFAULT 0"],
      ["PayrollRun", "totalNhf", "REAL DEFAULT 0"],
      ["PayrollRun", "totalWht", "REAL DEFAULT 0"],
      ["PayrollRun", "financeReviewedBy", "TEXT"],
      ["PayrollRun", "financeReviewedAt", "DATETIME"],
      ["PayrollItem", "employmentCategory", "TEXT DEFAULT 'STAFF'"],
      ["PayrollItem", "basicSalary", "REAL DEFAULT 0"],
      ["PayrollItem", "housingAllowance", "REAL DEFAULT 0"],
      ["PayrollItem", "transportAllowance", "REAL DEFAULT 0"],
      ["PayrollItem", "feedingAllowance", "REAL DEFAULT 0"],
      ["PayrollItem", "clothingAllowance", "REAL DEFAULT 0"],
      ["PayrollItem", "otherAllowance", "REAL DEFAULT 0"],
      ["PayrollItem", "salaryAdjustment", "REAL DEFAULT 0"],
      ["PayrollItem", "nhfDeduction", "REAL DEFAULT 0"],
      ["PayrollItem", "whtDeduction", "REAL DEFAULT 0"],
      ["PayrollItem", "rentReliefAnnual", "REAL DEFAULT 0"],
      ["PayrollItem", "leaveDeduction", "REAL DEFAULT 0"],
      ["PayrollItem", "loanDeduction", "REAL DEFAULT 0"],
      ["PayrollItem", "unpaidDays", "INTEGER DEFAULT 0"],
      ["PayrollItem", "pfaName", "TEXT"],
      ["PayrollItem", "pensionPin", "TEXT"],
      ["PayrollItem", "taxId", "TEXT"],
      ["PayrollItem", "bankName", "TEXT"],
      ["PayrollItem", "bankAccountNumber", "TEXT"],
      ["PayrollItem", "payslipEmailStatus", "TEXT DEFAULT 'PENDING'"],
      ["PayrollItem", "payslipEmailSentAt", "DATETIME"],
      ["PayrollItem", "payslipEmailError", "TEXT"],
    ];
    for (const [table, col, def] of columns) {
      await ensureColumn(table, col, def);
    }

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

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "HrFormSubmission" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "formType" TEXT NOT NULL,
        "token" TEXT NOT NULL UNIQUE,
        "employeeId" TEXT,
        "employeeName" TEXT NOT NULL DEFAULT '',
        "employeeEmail" TEXT NOT NULL DEFAULT '',
        "status" TEXT NOT NULL DEFAULT 'DRAFT',
        "payloadJson" TEXT NOT NULL DEFAULT '{}',
        "attachmentsJson" TEXT NOT NULL DEFAULT '[]',
        "reviewedBy" TEXT,
        "reviewedAt" DATETIME,
        "notes" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "HrApprovalRequest" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "requestType" TEXT NOT NULL,
        "entityId" TEXT,
        "entityTable" TEXT NOT NULL DEFAULT '',
        "title" TEXT NOT NULL,
        "summary" TEXT NOT NULL,
        "payloadJson" TEXT NOT NULL DEFAULT '{}',
        "requestedById" TEXT NOT NULL,
        "requestedByName" TEXT NOT NULL,
        "requestedByEmail" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'PENDING_HR_MANAGER',
        "reviewedById" TEXT,
        "reviewedByName" TEXT,
        "reviewNotes" TEXT,
        "reviewedAt" DATETIME,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "HrCelebrationLog" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "employeeId" TEXT NOT NULL,
        "employeeName" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "type" TEXT NOT NULL,
        "year" INTEGER NOT NULL,
        "yearsCount" INTEGER NOT NULL DEFAULT 0,
        "status" TEXT NOT NULL DEFAULT 'SENT',
        "error" TEXT,
        "sentAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "HrCelebrationLog_employeeId_type_year_key" ON "HrCelebrationLog"("employeeId", "type", "year");`);

    await prisma.$executeRawUnsafe(`
      UPDATE "EmployeeProfile"
      SET "location" = 'Flat 6a, Block 28, Road 14, Lekki Peninsula Scheme II, Ajah, Lagos State'
      WHERE "location" = 'Lagos Executive Hub, Nigeria';
    `);

    await prisma.$executeRawUnsafe(`
      DELETE FROM "EmployeeProfile"
      WHERE "workEmail" IN (
        'amina.arch@dextaafrica.com',
        'chidi.eng@dextaafrica.com',
        'olufemi@dextaafrica.com',
        'tariq.it@dextaafrica.com',
        'sadia@dextaafrica.com'
      );
    `);

    hrSchemaEnsured = true;
  } catch (err) {
    console.warn("[HR Schema Guard] Non-fatal ensure warning:", err);
  }
}
