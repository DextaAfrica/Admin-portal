import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";

export const dynamic = "force-dynamic";

function normalizeHeader(h: string): string {
  return String(h || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function parseMoney(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) return Math.max(0, val);
  const cleaned = String(val ?? "").replace(/[₦,\sNGN]/gi, "").trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function pickField(row: Record<string, unknown>, candidates: string[]): unknown {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const found = entries.find(([k]) => normalizeHeader(k) === normalizeHeader(cand));
    if (found && found[1] !== undefined && String(found[1]).trim() !== "") return found[1];
  }
  for (const cand of candidates) {
    const found = entries.find(([k]) => normalizeHeader(k).includes(normalizeHeader(cand)));
    if (found && found[1] !== undefined && String(found[1]).trim() !== "") return found[1];
  }
  return undefined;
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor || !scope.isHr) {
      return NextResponse.json(
        { error: "Only HR Personnel can import staff payroll rosters." },
        { status: 403 }
      );
    }

    await ensureHrSchema();

    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Please upload an .xlsx, .xls, or .csv file." }, { status: 400 });
    }

    const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MiB cap prevents zip-bomb / OOM
    const fileName = (file.name || "").toLowerCase();
    if (!/\.(xlsx|xls|csv)$/.test(fileName)) {
      return NextResponse.json(
        { error: "Unsupported file format. Only .xlsx, .xls, and .csv files are permitted." },
        { status: 400 }
      );
    }
    if (file.size === 0 || file.size > MAX_IMPORT_BYTES) {
      return NextResponse.json(
        { error: "File size must be between 1 byte and 5 MB." },
        { status: 413 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const workbook = XLSX.read(buffer, { type: "buffer", sheetRows: 2001 });

    let createdCount = 0;
    let updatedCount = 0;
    const processed: Array<{
      employeeNumber: string;
      fullName: string;
      department: string;
      monthlyGross: number;
      employmentCategory: string;
      action: "created" | "updated";
    }> = [];

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      const sheetIsContract = /contract/i.test(sheetName);

      for (const row of rows) {
        const fullName = String(
          pickField(row, ["fullName", "staffName", "employeeName", "name"]) || ""
        ).trim();
        if (!fullName || /^(total|grand total|subtotal|sn|s\/n)$/i.test(fullName)) continue;

        const rawEmail = String(
          pickField(row, ["workEmail", "email", "officialEmail", "mail"]) || ""
        )
          .trim()
          .toLowerCase();
        const rawEmpNo = String(
          pickField(row, ["employeeNumber", "staffId", "employeeId", "empId", "id"]) || ""
        ).trim();

        const department = String(
          pickField(row, ["department", "dept", "division"]) || "Operations"
        ).trim();
        const jobTitle = String(
          pickField(row, ["jobTitle", "role", "designation", "position", "title"]) || "Staff Member"
        ).trim();
        const phone = String(
          pickField(row, ["phone", "phoneNumber", "mobile", "telephone"]) || "+234 000 000 0000"
        ).trim();

        const gross = parseMoney(
          pickField(row, ["monthlyGross", "grossSalary", "grossPay", "gross", "salary", "totalEmolument"])
        );
        const basic = parseMoney(pickField(row, ["basicSalary", "basic"]));
        const allowances = parseMoney(pickField(row, ["allowances", "totalAllowances"]));
        const effectiveGross = gross > 0 ? gross : basic + allowances;

        const bankName = String(pickField(row, ["bankName", "bank"]) || "").trim() || null;
        const bankAccountNumber =
          String(pickField(row, ["bankAccountNumber", "accountNumber", "acctNo", "accountNo", "nuban"]) || "").trim() ||
          null;
        const pfaName = String(pickField(row, ["pfaName", "pfa", "pensionAdmin"]) || "").trim() || null;
        const pensionPin =
          String(pickField(row, ["pensionPin", "rsaPin", "rsa", "pencomPin"]) || "").trim() || null;
        const taxId = String(pickField(row, ["taxId", "tin", "payeTin"]) || "").trim() || null;
        const annualRentPaid = parseMoney(pickField(row, ["annualRentPaid", "annualRent", "rentPaid", "rent"]));
        const rawDob = pickField(row, ["dateOfBirth", "dob", "birthday", "birthDate"]);
        const parsedDob = rawDob ? new Date(String(rawDob)) : null;
        const validDob = parsedDob && !Number.isNaN(parsedDob.getTime()) ? parsedDob : null;
        const rawStart = pickField(row, ["startDate", "resumptionDate", "hireDate", "employmentDate"]);
        const parsedStart = rawStart ? new Date(String(rawStart)) : null;
        const validStart = parsedStart && !Number.isNaN(parsedStart.getTime()) ? parsedStart : null;

        const rawCategory = String(
          pickField(row, ["employmentCategory", "category", "employmentType", "type"]) || ""
        ).trim();
        const employmentCategory =
          sheetIsContract || /contract|consult/i.test(rawCategory) ? "CONTRACT" : "STAFF";
        const whtRaw = String(pickField(row, ["whtEnabled", "wht", "taxMode"]) || "").trim();
        const whtEnabled =
          employmentCategory === "CONTRACT" && (/true|yes|1|wht|5%/i.test(whtRaw) || whtRaw === "");
        const nhfRaw = String(pickField(row, ["nhfEnabled", "nhf"]) || "").trim();
        const nhfEnabled = /true|yes|1/i.test(nhfRaw);

        const slugName = fullName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, ".")
          .replace(/(^\.|\.$)/g, "");
        const workEmail = rawEmail || `${slugName}@dextaafrica.com`;

        const existing = await prisma.employeeProfile.findFirst({
          where: {
            OR: [
              ...(rawEmpNo ? [{ employeeNumber: rawEmpNo }] : []),
              { workEmail },
              { fullName },
            ],
          },
        });

        const baseSalary = effectiveGross > 0 ? Math.round(effectiveGross * 0.4 * 100) / 100 : basic;
        const computedAllowances =
          effectiveGross > 0 ? Math.round((effectiveGross - baseSalary) * 100) / 100 : allowances;

        if (existing) {
          await prisma.employeeProfile.update({
            where: { id: existing.id },
            data: {
              department,
              jobTitle,
              ...(phone !== "+234 000 000 0000" ? { phone } : {}),
              ...(effectiveGross > 0
                ? {
                    monthlyGross: effectiveGross,
                    baseSalary,
                    allowances: computedAllowances,
                  }
                : {}),
              ...(bankName ? { bankName } : {}),
              ...(bankAccountNumber ? { bankAccountNumber } : {}),
              ...(pfaName ? { pfaName } : {}),
              ...(pensionPin ? { pensionPin } : {}),
              ...(taxId ? { taxId } : {}),
              ...(annualRentPaid > 0 ? { annualRentPaid } : {}),
              ...(validDob ? { dateOfBirth: validDob } : {}),
              ...(validStart ? { startDate: validStart } : {}),
              employmentCategory,
              whtEnabled,
              nhfEnabled,
            },
          });
          updatedCount += 1;
          processed.push({
            employeeNumber: existing.employeeNumber,
            fullName: existing.fullName,
            department,
            monthlyGross: effectiveGross || existing.monthlyGross,
            employmentCategory,
            action: "updated",
          });
        } else {
          const empNo =
            rawEmpNo || `DXT-${String(Math.floor(100 + Math.random() * 900))}-${Date.now().toString().slice(-3)}`;
          const linkedUser = await prisma.user.findUnique({ where: { email: workEmail } });
          const created = await prisma.employeeProfile.create({
            data: {
              userId: linkedUser?.id || null,
              employeeNumber: empNo,
              fullName,
              workEmail,
              phone,
              department,
              jobTitle,
              employmentType: employmentCategory === "CONTRACT" ? "CONTRACT" : "FULL_TIME",
              employmentCategory,
              status: "ACTIVE",
              startDate: validStart || new Date(),
              ...(validDob ? { dateOfBirth: validDob } : {}),
              monthlyGross: effectiveGross,
              baseSalary,
              allowances: computedAllowances,
              bankName,
              bankAccountNumber,
              pfaName,
              pensionPin,
              taxId,
              annualRentPaid,
              whtEnabled,
              nhfEnabled,
            },
          });
          createdCount += 1;
          processed.push({
            employeeNumber: created.employeeNumber,
            fullName: created.fullName,
            department,
            monthlyGross: created.monthlyGross,
            employmentCategory,
            action: "created",
          });
        }
      }
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_PAYROLL_ROSTER_IMPORTED",
      entity: "EmployeeProfile",
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { fileName: file.name, createdCount, updatedCount },
    });

    return NextResponse.json({
      success: true,
      createdCount,
      updatedCount,
      totalProcessed: processed.length,
      processed,
    });
  } catch (err: unknown) {
    console.error("Payroll import error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import payroll roster" },
      { status: 500 }
    );
  }
}
