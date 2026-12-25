import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";
import {
  calculateNta2025PayrollItem,
  normalizeGrossSplit,
  round2,
  type GrossSplitConfig,
} from "@/lib/hr/payroll-engine";
import { getPeriodLeaveDeductionsByUser } from "@/lib/hr/leave-engine";
import { dispatchHrNotification, dispatchHrDepartmentNotifications } from "@/lib/hr/notifications";
import { dispatchPayslipEmailForItem } from "@/lib/hr/payslip-email";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureHrSchema();
    const scope = resolveHrScope(user);

    // Strict separation of duties: only HR Manager, Management, and Finance see full payroll runs
    if (scope.canRunPayroll || scope.isHr || scope.isManagement || scope.isFinance) {
      const runs = await prisma.payrollRun.findMany({
        orderBy: { period: "desc" },
        include: {
          items: { orderBy: { employeeName: "asc" } },
        },
      });
      return NextResponse.json({ runs, restricted: false });
    }

    // Regular employees only see their own approved/paid payslips
    const myProfile = await prisma.employeeProfile.findFirst({
      where: { OR: [{ userId: user.id }, { workEmail: user.email.toLowerCase() }] },
    });

    if (!myProfile) {
      return NextResponse.json({ runs: [], myPayslips: [], restricted: true });
    }

    const myPayslips = await prisma.payrollItem.findMany({
      where: {
        employeeId: myProfile.id,
        payrollRun: { status: { in: ["APPROVED_FOR_PAYMENT", "PAID"] } },
      },
      include: {
        payrollRun: { select: { period: true, title: true, status: true, paidAt: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ runs: [], myPayslips, restricted: true });
  } catch (err: unknown) {
    console.error("Payroll GET error:", err);
    return NextResponse.json({ error: "Failed to load payroll records" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor || !scope.isHr) {
      return NextResponse.json(
        { error: "Only HR Personnel can prepare monthly payroll schedules." },
        { status: 403 }
      );
    }

    await ensureHrSchema();
    const body = await req.json();
    const period = String(body.period || new Date().toISOString().slice(0, 7)).trim();
    const title = String(body.title || `Payroll Schedule ${period}`).trim();

    const existing = await prisma.payrollRun.findUnique({ where: { period } });
    if (existing) {
      return NextResponse.json(
        { error: `A payroll run for period ${period} already exists.` },
        { status: 409 }
      );
    }

    const employees = await prisma.employeeProfile.findMany({
      where: { status: { in: ["ACTIVE", "PROBATION", "ON_LEAVE", "ONBOARDING"] } },
      orderBy: { fullName: "asc" },
    });

    if (employees.length === 0) {
      return NextResponse.json({ error: "No active employees found to generate payroll." }, { status: 400 });
    }

    const splitConfig = normalizeGrossSplit(body.splitConfig);
    const copyFromRunId = body.copyFromRunId ? String(body.copyFromRunId) : null;
    const leaveDeductionsByUser = await getPeriodLeaveDeductionsByUser(period);

    const overrides: Record<
      string,
      {
        monthlyGross?: number;
        employmentCategory?: string;
        bonuses?: number;
        salaryAdjustment?: number;
        unpaidDays?: number;
        leaveDeduction?: number;
        loanDeduction?: number;
        otherDeductions?: number;
        prorationFactor?: number;
      }
    > = { ...(body.overrides || {}) };

    if (copyFromRunId) {
      const sourceRun = await prisma.payrollRun.findUnique({
        where: { id: copyFromRunId },
        include: { items: true },
      });
      if (sourceRun) {
        for (const srcItem of sourceRun.items) {
          overrides[srcItem.employeeId] = {
            monthlyGross: round2((srcItem.baseSalary || 0) + (srcItem.allowances || 0)),
            employmentCategory: srcItem.employmentCategory,
            ...overrides[srcItem.employeeId],
          };
        }
      }
    }

    let totalGross = 0;
    let totalDeductions = 0;
    let totalNet = 0;
    let totalPension = 0;
    let totalEmployerPension = 0;
    let totalPaye = 0;
    let totalNsitf = 0;
    let totalNhf = 0;
    let totalWht = 0;

    const computedItems = employees.map((emp) => {
      const ov = overrides[emp.id] || {};
      const syncedLeave = emp.userId ? leaveDeductionsByUser[emp.userId] : undefined;
      const monthlyGross =
        ov.monthlyGross !== undefined
          ? Number(ov.monthlyGross)
          : (emp.monthlyGross ?? 0) > 0
            ? emp.monthlyGross
            : (emp.baseSalary || 0) + (emp.allowances || 0);
      const unpaidDays =
        ov.unpaidDays !== undefined ? Number(ov.unpaidDays) : syncedLeave?.unpaidDays || 0;
      const explicitLeaveDeduction =
        ov.leaveDeduction !== undefined
          ? Number(ov.leaveDeduction)
          : ov.unpaidDays === undefined && syncedLeave
            ? syncedLeave.leaveDeduction
            : undefined;

      const calc = calculateNta2025PayrollItem({
        monthlyGross,
        employmentCategory:
          ov.employmentCategory ||
          emp.employmentCategory ||
          (emp.employmentType === "CONTRACT" ? "CONTRACT" : "STAFF"),
        bonuses: Number(ov.bonuses) || 0,
        salaryAdjustment: Number(ov.salaryAdjustment) || 0,
        prorationFactor: ov.prorationFactor !== undefined ? Number(ov.prorationFactor) : 1,
        unpaidDays,
        leaveDeduction: explicitLeaveDeduction,
        loanDeduction: Number(ov.loanDeduction) || 0,
        otherDeductions: Number(ov.otherDeductions) || 0,
        annualRentPaid: emp.annualRentPaid || 0,
        nhfEnabled: Boolean(emp.nhfEnabled),
        whtEnabled: Boolean(emp.whtEnabled),
        pensionExempt: Boolean(emp.pensionExempt),
        splitConfig,
      });

      totalGross += calc.grossPay;
      totalDeductions += calc.totalDeductions;
      totalNet += calc.netPay;
      totalPension += calc.employeePension + calc.employerPension;
      totalEmployerPension += calc.employerPension;
      totalPaye += calc.payeTax;
      totalNsitf += calc.nsitf;
      totalNhf += calc.nhfDeduction;
      totalWht += calc.whtDeduction;

      return {
        employeeId: emp.id,
        employeeName: emp.fullName,
        department: emp.department,
        employmentCategory: calc.employmentCategory,
        baseSalary: calc.basicSalary,
        allowances: calc.allowancesTotal,
        basicSalary: calc.basicSalary,
        housingAllowance: calc.housingAllowance,
        transportAllowance: calc.transportAllowance,
        feedingAllowance: calc.feedingAllowance,
        clothingAllowance: calc.clothingAllowance,
        otherAllowance: calc.otherAllowance,
        bonuses: calc.bonuses,
        salaryAdjustment: calc.salaryAdjustment,
        prorationFactor: calc.prorationFactor,
        grossPay: calc.grossPay,
        employeePension: calc.employeePension,
        employerPension: calc.employerPension,
        payeTax: calc.payeTax,
        nsitf: calc.nsitf,
        nhfDeduction: calc.nhfDeduction,
        whtDeduction: calc.whtDeduction,
        rentReliefAnnual: calc.rentReliefAnnual,
        leaveDeduction: calc.leaveDeduction,
        loanDeduction: calc.loanDeduction,
        unpaidDays: calc.unpaidDays,
        otherDeductions: calc.otherDeductions,
        totalDeductions: calc.totalDeductions,
        netPay: calc.netPay,
        pfaName: emp.pfaName || null,
        pensionPin: emp.pensionPin || null,
        taxId: emp.taxId || null,
        bankName: emp.bankName || null,
        bankAccountNumber: emp.bankAccountNumber || null,
      };
    });

    const run = await prisma.payrollRun.create({
      data: {
        period,
        title,
        status: "DRAFT",
        splitConfigJson: JSON.stringify(splitConfig),
        totalGross: round2(totalGross),
        totalDeductions: round2(totalDeductions),
        totalNet: round2(totalNet),
        totalPension: round2(totalPension),
        totalEmployerPension: round2(totalEmployerPension),
        totalPaye: round2(totalPaye),
        totalNsitf: round2(totalNsitf),
        totalNhf: round2(totalNhf),
        totalWht: round2(totalWht),
        preparedBy: user.email,
        notes: body.notes || "",
        items: { create: computedItems },
      },
      include: { items: true },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_PAYROLL_PREPARED",
      entity: "PayrollRun",
      entityId: run.id,
      metadata: { period, totalNet: run.totalNet, employeeCount: computedItems.length },
    });

    return NextResponse.json({ run }, { status: 201 });
  } catch (err: unknown) {
    console.error("Payroll POST error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to prepare payroll" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor) {
      return NextResponse.json({ error: "Read-only role cannot approve or pay payroll." }, { status: 403 });
    }

    await ensureHrSchema();
    const { id, action, notes, itemId, itemPatch, splitConfig: rawSplit, newItem } = await req.json();
    if (!id || !action) return NextResponse.json({ error: "Payroll id and action required." }, { status: 400 });

    const run = await prisma.payrollRun.findUnique({ where: { id }, include: { items: true } });
    if (!run) return NextResponse.json({ error: "Payroll run not found." }, { status: 404 });

    const syncRunTotals = async (targetSplitJson?: string | null) => {
      const refreshedItems = await prisma.payrollItem.findMany({ where: { payrollRunId: id } });
      const totals = refreshedItems.reduce(
        (acc, it) => {
          acc.totalGross += it.grossPay;
          acc.totalDeductions += it.totalDeductions;
          acc.totalNet += it.netPay;
          acc.totalPension += it.employeePension + it.employerPension;
          acc.totalEmployerPension += it.employerPension;
          acc.totalPaye += it.payeTax;
          acc.totalNsitf += it.nsitf;
          acc.totalNhf += it.nhfDeduction;
          acc.totalWht += it.whtDeduction;
          return acc;
        },
        {
          totalGross: 0,
          totalDeductions: 0,
          totalNet: 0,
          totalPension: 0,
          totalEmployerPension: 0,
          totalPaye: 0,
          totalNsitf: 0,
          totalNhf: 0,
          totalWht: 0,
        }
      );

      return prisma.payrollRun.update({
        where: { id },
        data: {
          ...(targetSplitJson ? { splitConfigJson: targetSplitJson } : {}),
          totalGross: round2(totals.totalGross),
          totalDeductions: round2(totals.totalDeductions),
          totalNet: round2(totals.totalNet),
          totalPension: round2(totals.totalPension),
          totalEmployerPension: round2(totals.totalEmployerPension),
          totalPaye: round2(totals.totalPaye),
          totalNsitf: round2(totals.totalNsitf),
          totalNhf: round2(totals.totalNhf),
          totalWht: round2(totals.totalWht),
        },
        include: { items: { orderBy: { employeeName: "asc" } } },
      });
    }

    if (action === "add_item") {
      if (!scope.isHr && !scope.isManagement) {
        return NextResponse.json({ error: "Only HR or Management can add payroll line items." }, { status: 403 });
      }
      if (run.status !== "DRAFT" && run.status !== "REJECTED") {
        return NextResponse.json({ error: "Only DRAFT or REJECTED payroll runs can be edited." }, { status: 400 });
      }

      const fullName = String(newItem?.employeeName || "").trim();
      if (!fullName) {
        return NextResponse.json({ error: "Employee name is required." }, { status: 400 });
      }
      const department = String(newItem?.department || "Operations").trim();
      const jobTitle = String(newItem?.jobTitle || "Staff").trim();
      const employmentCategory =
        String(newItem?.employmentCategory || "STAFF").toUpperCase() === "CONTRACT"
          ? "CONTRACT"
          : "STAFF";
      const monthlyGross = Math.max(0, Number(newItem?.monthlyGross) || 0);
      const bankName = String(newItem?.bankName || "").trim() || null;
      const bankAccountNumber = String(newItem?.bankAccountNumber || "").trim() || null;
      const annualRentPaid = Math.max(0, Number(newItem?.annualRentPaid) || 0);
      const rawEmail = String(newItem?.workEmail || "").trim().toLowerCase();

      let emp = newItem?.employeeId
        ? await prisma.employeeProfile.findUnique({ where: { id: String(newItem.employeeId) } })
        : rawEmail
          ? await prisma.employeeProfile.findUnique({ where: { workEmail: rawEmail } })
          : null;

      if (!emp) {
        const slug = fullName.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "") || "staff";
        const workEmail =
          rawEmail || `${slug}.${crypto.randomBytes(2).toString("hex")}@dextaafrica.com`;
        const empNumber = `DXT-${department.slice(0, 3).toUpperCase()}-${crypto
          .randomInt(100, 999)}`;
        emp = await prisma.employeeProfile.create({
          data: {
            employeeNumber: empNumber,
            fullName,
            workEmail,
            phone: String(newItem?.phone || "+234 800 000 0000"),
            department,
            jobTitle,
            employmentType: employmentCategory === "CONTRACT" ? "CONTRACT" : "FULL_TIME",
            employmentCategory,
            status: "ACTIVE",
            startDate: new Date(),
            monthlyGross,
            baseSalary: round2(monthlyGross * 0.4),
            allowances: round2(monthlyGross * 0.6),
            bankName,
            bankAccountNumber,
            annualRentPaid,
          },
        });
      }

      const currentSplit: GrossSplitConfig = normalizeGrossSplit(
        run.splitConfigJson ? JSON.parse(run.splitConfigJson) : undefined
      );
      const calc = calculateNta2025PayrollItem({
        monthlyGross,
        employmentCategory,
        bonuses: Number(newItem?.bonuses) || 0,
        salaryAdjustment: Number(newItem?.salaryAdjustment) || 0,
        prorationFactor: newItem?.prorationFactor !== undefined ? Number(newItem.prorationFactor) : 1,
        unpaidDays: Number(newItem?.unpaidDays) || 0,
        loanDeduction: Number(newItem?.loanDeduction) || 0,
        otherDeductions: Number(newItem?.otherDeductions) || 0,
        annualRentPaid: emp.annualRentPaid || annualRentPaid,
        nhfEnabled: Boolean(emp.nhfEnabled),
        whtEnabled: Boolean(emp.whtEnabled),
        pensionExempt: Boolean(emp.pensionExempt),
        splitConfig: currentSplit,
      });

      await prisma.payrollItem.create({
        data: {
          payrollRunId: run.id,
          employeeId: emp.id,
          employeeName: emp.fullName,
          department: emp.department,
          employmentCategory: calc.employmentCategory,
          baseSalary: calc.basicSalary,
          allowances: calc.allowancesTotal,
          basicSalary: calc.basicSalary,
          housingAllowance: calc.housingAllowance,
          transportAllowance: calc.transportAllowance,
          feedingAllowance: calc.feedingAllowance,
          clothingAllowance: calc.clothingAllowance,
          otherAllowance: calc.otherAllowance,
          bonuses: calc.bonuses,
          salaryAdjustment: calc.salaryAdjustment,
          prorationFactor: calc.prorationFactor,
          grossPay: calc.grossPay,
          employeePension: calc.employeePension,
          employerPension: calc.employerPension,
          payeTax: calc.payeTax,
          nsitf: calc.nsitf,
          nhfDeduction: calc.nhfDeduction,
          whtDeduction: calc.whtDeduction,
          rentReliefAnnual: calc.rentReliefAnnual,
          leaveDeduction: calc.leaveDeduction,
          loanDeduction: calc.loanDeduction,
          unpaidDays: calc.unpaidDays,
          otherDeductions: calc.otherDeductions,
          totalDeductions: calc.totalDeductions,
          netPay: calc.netPay,
          pfaName: emp.pfaName || null,
          pensionPin: emp.pensionPin || null,
          taxId: emp.taxId || null,
          bankName: emp.bankName || bankName,
          bankAccountNumber: emp.bankAccountNumber || bankAccountNumber,
        },
      });

      const updated = await syncRunTotals();
      return NextResponse.json({ run: updated });
    }

    if (action === "remove_item") {
      if (!scope.isHr && !scope.isManagement) {
        return NextResponse.json({ error: "Only HR or Management can remove payroll line items." }, { status: 403 });
      }
      if (run.status !== "DRAFT" && run.status !== "REJECTED") {
        return NextResponse.json({ error: "Only DRAFT or REJECTED payroll runs can be edited." }, { status: 400 });
      }
      if (!itemId) {
        return NextResponse.json({ error: "itemId is required" }, { status: 400 });
      }
      await prisma.payrollItem.delete({ where: { id: itemId } }).catch(() => {});
      const updated = await syncRunTotals();
      return NextResponse.json({ run: updated });
    }

    if (action === "update_item" || action === "update_split") {
      if (!scope.isHr && !scope.isManagement) {
        return NextResponse.json({ error: "Only HR or Management can edit draft payroll items." }, { status: 403 });
      }
      if (run.status !== "DRAFT" && run.status !== "REJECTED") {
        return NextResponse.json({ error: "Only DRAFT or REJECTED payroll runs can be edited." }, { status: 400 });
      }

      let currentSplit: GrossSplitConfig = normalizeGrossSplit(
        run.splitConfigJson ? JSON.parse(run.splitConfigJson) : undefined
      );
      if (action === "update_split" && rawSplit) {
        currentSplit = normalizeGrossSplit(rawSplit);
      }

      const itemsToRecalc =
        action === "update_item" && itemId
          ? run.items.filter((i) => i.id === itemId)
          : run.items;

      for (const item of itemsToRecalc) {
        const emp = await prisma.employeeProfile.findUnique({ where: { id: item.employeeId } });
        const baseMonthlyGross =
          (emp?.monthlyGross ?? 0) > 0
            ? emp!.monthlyGross
            : (emp?.baseSalary || 0) + (emp?.allowances || 0) || item.baseSalary + item.allowances;
        const patch = action === "update_item" ? itemPatch || {} : {};
        const unpaidDays =
          patch.unpaidDays !== undefined ? Number(patch.unpaidDays) : item.unpaidDays;
        const calc = calculateNta2025PayrollItem({
          monthlyGross:
            patch.monthlyGross !== undefined ? Number(patch.monthlyGross) : baseMonthlyGross,
          employmentCategory:
            patch.employmentCategory ?? emp?.employmentCategory ?? item.employmentCategory,
          bonuses: patch.bonuses !== undefined ? Number(patch.bonuses) : item.bonuses,
          salaryAdjustment:
            patch.salaryAdjustment !== undefined ? Number(patch.salaryAdjustment) : item.salaryAdjustment,
          prorationFactor:
            patch.prorationFactor !== undefined ? Number(patch.prorationFactor) : item.prorationFactor,
          unpaidDays,
          leaveDeduction:
            patch.leaveDeduction !== undefined ? Number(patch.leaveDeduction) : undefined,
          loanDeduction:
            patch.loanDeduction !== undefined ? Number(patch.loanDeduction) : item.loanDeduction,
          otherDeductions:
            patch.otherDeductions !== undefined ? Number(patch.otherDeductions) : item.otherDeductions,
          annualRentPaid: emp?.annualRentPaid || 0,
          nhfEnabled: Boolean(emp?.nhfEnabled),
          whtEnabled: Boolean(emp?.whtEnabled),
          pensionExempt: Boolean(emp?.pensionExempt),
          splitConfig: currentSplit,
        });

        if (patch.monthlyGross !== undefined || patch.employmentCategory !== undefined) {
          await prisma.employeeProfile
            .update({
              where: { id: item.employeeId },
              data: {
                ...(patch.monthlyGross !== undefined
                  ? {
                      monthlyGross: Math.max(0, Number(patch.monthlyGross) || 0),
                      baseSalary: round2((Number(patch.monthlyGross) || 0) * 0.4),
                      allowances: round2((Number(patch.monthlyGross) || 0) * 0.6),
                    }
                  : {}),
                ...(patch.employmentCategory !== undefined
                  ? { employmentCategory: String(patch.employmentCategory) }
                  : {}),
              },
            })
            .catch(() => {});
        }
        await prisma.payrollItem.update({
          where: { id: item.id },
          data: {
            employmentCategory: calc.employmentCategory,
            baseSalary: calc.basicSalary,
            allowances: calc.allowancesTotal,
            basicSalary: calc.basicSalary,
            housingAllowance: calc.housingAllowance,
            transportAllowance: calc.transportAllowance,
            feedingAllowance: calc.feedingAllowance,
            clothingAllowance: calc.clothingAllowance,
            otherAllowance: calc.otherAllowance,
            bonuses: calc.bonuses,
            salaryAdjustment: calc.salaryAdjustment,
            prorationFactor: calc.prorationFactor,
            grossPay: calc.grossPay,
            employeePension: calc.employeePension,
            employerPension: calc.employerPension,
            payeTax: calc.payeTax,
            nsitf: calc.nsitf,
            nhfDeduction: calc.nhfDeduction,
            whtDeduction: calc.whtDeduction,
            rentReliefAnnual: calc.rentReliefAnnual,
            leaveDeduction: calc.leaveDeduction,
            loanDeduction: calc.loanDeduction,
            unpaidDays: calc.unpaidDays,
            otherDeductions: calc.otherDeductions,
            totalDeductions: calc.totalDeductions,
            netPay: calc.netPay,
          },
        });
      }

      const refreshedItems = await prisma.payrollItem.findMany({ where: { payrollRunId: run.id } });
      const totals = refreshedItems.reduce(
        (acc, it) => {
          acc.totalGross += it.grossPay;
          acc.totalDeductions += it.totalDeductions;
          acc.totalNet += it.netPay;
          acc.totalPension += it.employeePension + it.employerPension;
          acc.totalEmployerPension += it.employerPension;
          acc.totalPaye += it.payeTax;
          acc.totalNsitf += it.nsitf;
          acc.totalNhf += it.nhfDeduction;
          acc.totalWht += it.whtDeduction;
          return acc;
        },
        {
          totalGross: 0,
          totalDeductions: 0,
          totalNet: 0,
          totalPension: 0,
          totalEmployerPension: 0,
          totalPaye: 0,
          totalNsitf: 0,
          totalNhf: 0,
          totalWht: 0,
        }
      );

      const updated = await prisma.payrollRun.update({
        where: { id: run.id },
        data: {
          splitConfigJson: JSON.stringify(currentSplit),
          totalGross: round2(totals.totalGross),
          totalDeductions: round2(totals.totalDeductions),
          totalNet: round2(totals.totalNet),
          totalPension: round2(totals.totalPension),
          totalEmployerPension: round2(totals.totalEmployerPension),
          totalPaye: round2(totals.totalPaye),
          totalNsitf: round2(totals.totalNsitf),
          totalNhf: round2(totals.totalNhf),
          totalWht: round2(totals.totalWht),
        },
        include: { items: true },
      });

      return NextResponse.json({ run: updated });
    }

    let data: any = {};
    if (action === "resend_payslip") {
      if (!scope.canRunPayroll && !scope.isFinance && !scope.isManagement && !scope.isHr) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const targetItem = run.items.find((i) => i.id === itemId);
      if (!targetItem) {
        return NextResponse.json({ error: "Payroll item not found." }, { status: 404 });
      }
      const res = await dispatchPayslipEmailForItem(
        { id: run.id, period: run.period, title: run.title },
        targetItem
      );
      const refreshed = await prisma.payrollRun.findUnique({ where: { id }, include: { items: true } });
      return NextResponse.json({ run: refreshed, emailResult: res });
    } else if (action === "submit_for_finance") {
      if (!scope.isHr) return NextResponse.json({ error: "Only HR can submit payroll." }, { status: 403 });
      if (scope.isHrAssistant) {
        const approvalRequest = await prisma.hrApprovalRequest.create({
          data: {
            requestType: "PAYROLL_SUBMIT",
            entityId: run.id,
            entityTable: "PayrollRun",
            title: `Submit Payroll ${run.period} to Finance`,
            summary: `${user.fullName} (HR Assistant) prepared ${run.title} (Net: ₦${Number(run.totalNet).toLocaleString()}) and requests HR Manager approval to submit to Finance.`,
            payloadJson: JSON.stringify({ notes: notes || run.notes }),
            requestedById: user.id,
            requestedByName: user.fullName,
            requestedByEmail: user.email,
          },
        });
        await dispatchHrNotification({
          department: "HR",
          title: `HR Manager Approval Needed: Payroll ${run.period}`,
          message: `${user.fullName} prepared ${run.title} and queued it for your sign-off before Finance review.`,
          type: "APPROVAL_REQUEST",
          link: "/hr?tab=approvals",
        });
        return NextResponse.json({ queuedForHrApproval: true, approvalRequest, run });
      }
      if (run.status !== "DRAFT" && run.status !== "REJECTED") {
        return NextResponse.json(
          { error: "Only DRAFT or REJECTED payroll runs can be submitted to Finance." },
          { status: 400 }
        );
      }
      data = { status: "PENDING_FINANCE_REVIEW", notes: notes || run.notes };
    } else if (action === "finance_approve") {
      if (!scope.isFinance && !scope.isManagement) {
        return NextResponse.json({ error: "Only Finance can endorse payroll for MD approval." }, { status: 403 });
      }
      if (run.status !== "PENDING_FINANCE_REVIEW") {
        return NextResponse.json(
          { error: "Payroll must be in PENDING_FINANCE_REVIEW before Finance endorsement." },
          { status: 400 }
        );
      }
      data = {
        status: "PENDING_MANAGEMENT_APPROVAL",
        financeReviewedBy: user.email,
        financeReviewedAt: new Date(),
        notes: notes || run.notes,
      };
    } else if (action === "submit_for_approval") {
      if (!scope.isHr) return NextResponse.json({ error: "Only HR can submit payroll." }, { status: 403 });
      if (run.status !== "DRAFT" && run.status !== "REJECTED") {
        return NextResponse.json(
          { error: "Only DRAFT or REJECTED payroll runs can be submitted for approval." },
          { status: 400 }
        );
      }
      data = { status: "PENDING_MANAGEMENT_APPROVAL", notes: notes || run.notes };
    } else if (action === "management_approve") {
      if (!scope.isManagement) {
        return NextResponse.json({ error: "Only Management (GM/MD) can approve payroll." }, { status: 403 });
      }
      if (run.status !== "PENDING_MANAGEMENT_APPROVAL") {
        return NextResponse.json(
          { error: "Payroll must be endorsed for Management approval before final sign-off." },
          { status: 400 }
        );
      }
      if (run.preparedBy && run.preparedBy.toLowerCase() === user.email.toLowerCase() && !scope.isSuperAdmin) {
        return NextResponse.json(
          { error: "Segregation of duties violation: preparer cannot self-approve payroll." },
          { status: 403 }
        );
      }
      data = { status: "APPROVED_FOR_PAYMENT", approvedBy: user.email, approvedAt: new Date(), notes: notes || run.notes };
    } else if (action === "finance_mark_paid") {
      if (!scope.isFinance && !scope.isManagement) {
        return NextResponse.json({ error: "Only Finance/Accounts can mark payroll paid." }, { status: 403 });
      }
      if (run.status !== "APPROVED_FOR_PAYMENT") {
        return NextResponse.json({ error: "Payroll must be approved by Management before payment." }, { status: 400 });
      }
      data = { status: "PAID", paidBy: user.email, paidAt: new Date() };
    } else if (action === "reject") {
      if (!scope.isManagement && !scope.isFinance) {
        return NextResponse.json({ error: "Only Finance or Management can reject payroll." }, { status: 403 });
      }
      if (run.status === "PAID") {
        return NextResponse.json(
          { error: "Paid payroll runs are immutable and cannot be rejected." },
          { status: 400 }
        );
      }
      data = { status: "REJECTED", notes: notes || run.notes };
    } else {
      return NextResponse.json({ error: "Invalid payroll action." }, { status: 400 });
    }

    const updated = await prisma.payrollRun.update({
      where: { id },
      data,
      include: { items: true },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: `HR_PAYROLL_${action.toUpperCase()}`,
      entity: "PayrollRun",
      entityId: id,
      metadata: { period: updated.period, status: updated.status },
    });

    // Workflow Steps 48-50: Route notifications across HR -> Management -> Finance
    if (action === "submit_for_approval") {
      await dispatchHrNotification({
        department: "EXECUTIVE",
        title: `Payroll Awaiting Approval (${updated.period})`,
        message: `${updated.title} (Net: ₦${Number(updated.totalNet).toLocaleString()}) has been submitted by HR for Management approval.`,
        type: "APPROVAL_REQUEST",
        link: "/hr?tab=payroll",
      });
    } else if (action === "management_approve") {
      await dispatchHrDepartmentNotifications(["FINANCE", "HR"], {
        title: `Payroll Approved for Payment (${updated.period})`,
        message: `${updated.title} (Net: ₦${Number(updated.totalNet).toLocaleString()}) was approved by Management and is ready for Finance disbursement.`,
        type: "APPROVAL_GRANTED",
        link: "/hr?tab=payroll",
      });
    }
    let emailSummary: { sentCount: number; failedCount: number; total: number } | undefined;
    if (action === "finance_mark_paid") {
      let sentCount = 0;
      let failedCount = 0;
      for (const item of updated.items) {
        const r = await dispatchPayslipEmailForItem(
          { id: updated.id, period: updated.period, title: updated.title },
          item
        );
        if (r.success) sentCount += 1;
        else failedCount += 1;
      }
      emailSummary = { sentCount, failedCount, total: updated.items.length };
      const refreshedWithEmail = await prisma.payrollRun.findUnique({
        where: { id },
        include: { items: true },
      });
      await dispatchHrNotification({
        department: "HR",
        title: `Payroll Paid (${updated.period})`,
        message: `${updated.title} has been marked Paid by Finance. ${sentCount}/${updated.items.length} payslip emails dispatched.`,
        type: "TRANSACTION",
        link: "/hr?tab=payroll_compliance",
      });
      return NextResponse.json({ run: refreshedWithEmail || updated, emailSummary });
    }

    return NextResponse.json({ run: updated });
  } catch (err: unknown) {
    console.error("Payroll PATCH error:", err);
    return NextResponse.json(
      { error: "Payroll update failed" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor || (!scope.canRunPayroll && !scope.isManagement)) {
      return NextResponse.json({ error: "Only HR Manager or Management can delete draft payroll runs." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Payroll run ID is required" }, { status: 400 });

    const existing = await prisma.payrollRun.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Payroll run not found" }, { status: 404 });

    if (existing.status === "PAID" || existing.status === "APPROVED_FOR_PAYMENT") {
      return NextResponse.json(
        { error: "Approved or Paid payroll runs cannot be deleted for financial audit integrity." },
        { status: 400 }
      );
    }

    await prisma.payrollRun.delete({ where: { id } });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "HR_PAYROLL_DELETED",
      entity: "PayrollRun",
      entityId: id,
      metadata: { period: existing.period, title: existing.title },
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("Payroll DELETE error:", err);
    return NextResponse.json(
      { error: "Failed to delete payroll run" },
      { status: 500 }
    );
  }
}
