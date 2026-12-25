import { prisma } from "@/lib/prisma";
import { calculateWorkingDayRate, round2 } from "@/lib/hr/payroll-engine";

const UNPAID_LEAVE_TYPES = new Set(["UNPAID"]);

/**
 * Calculates working days (Monday–Friday) between two dates inclusive.
 */
export function calculateWorkingDays(start: Date | string, end: Date | string): number {
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0;

  const cursor = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()));
  const limit = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate()));

  let count = 0;
  while (cursor <= limit) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

export interface LeaveDeductionCalculation {
  unpaidDays: number;
  dailyRate: number;
  payrollDeductionAmount: number;
  excessDays: number;
}

/**
 * Computes unpaid/excess leave days and the corresponding NGN payroll deduction
 * using the standard Dexta Africa 22-working-day monthly rate (Monthly Gross ÷ 22).
 */
export function calculateLeaveDeductionBreakdown(params: {
  leaveType: string;
  daysCount: number;
  availableBalance: number;
  additionalDaysTaken?: number;
  monthlyGross: number;
}): LeaveDeductionCalculation {
  const daysCount = Math.max(0, Math.round(params.daysCount || 0));
  const available = Math.max(0, Math.round(params.availableBalance || 0));
  const additional = Math.max(0, Math.round(params.additionalDaysTaken || 0));
  const isExplicitUnpaid = UNPAID_LEAVE_TYPES.has(String(params.leaveType || "").toUpperCase());

  const excessDays = isExplicitUnpaid ? daysCount : Math.max(0, daysCount - available);
  const unpaidDays = excessDays + additional;
  const dailyRate = calculateWorkingDayRate(params.monthlyGross);
  const payrollDeductionAmount = round2(dailyRate * unpaidDays);

  return {
    unpaidDays,
    dailyRate,
    payrollDeductionAmount,
    excessDays,
  };
}

/**
 * Aggregates approved unpaid/excess/overstay leave deductions for a given YYYY-MM payroll period,
 * keyed by userId.
 */
export async function getPeriodLeaveDeductionsByUser(period: string): Promise<
  Record<
    string,
    {
      unpaidDays: number;
      leaveDeduction: number;
      leaveIds: string[];
    }
  >
> {
  const [yearStr, monthStr] = period.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!year || !month) return {};

  const periodStart = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
  const periodEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

  const leaves = await prisma.leaveRequest.findMany({
    where: {
      status: "APPROVED",
      unpaidDays: { gt: 0 },
      OR: [
        { payrollPeriodSynced: period },
        {
          startDate: {
            gte: periodStart,
            lte: periodEnd,
          },
        },
        {
          actualResumptionDate: {
            gte: periodStart,
            lte: periodEnd,
          },
        },
      ],
    },
    select: {
      id: true,
      userId: true,
      unpaidDays: true,
      payrollDeductionAmount: true,
    },
  });

  const map: Record<string, { unpaidDays: number; leaveDeduction: number; leaveIds: string[] }> = {};
  for (const lv of leaves) {
    if (!map[lv.userId]) {
      map[lv.userId] = { unpaidDays: 0, leaveDeduction: 0, leaveIds: [] };
    }
    map[lv.userId].unpaidDays += lv.unpaidDays || 0;
    map[lv.userId].leaveDeduction = round2(
      map[lv.userId].leaveDeduction + (lv.payrollDeductionAmount || 0)
    );
    map[lv.userId].leaveIds.push(lv.id);
  }
  return map;
}
