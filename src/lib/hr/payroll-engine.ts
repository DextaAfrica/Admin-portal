/**
 * Dexta Africa Limited — Nigeria Tax Act 2025 (NTA 2025) Payroll Engine
 *
 * Implements:
 * - Editable Gross Pay split (default: Basic 40%, Housing 20%, Transport 15%, Feeding 10%, Clothing 5%, Other 10%)
 * - PRA Pension (Employee 8%, Employer 10% on Basic + Housing + Transport)
 * - NSITF (1% Employer on Gross Pay, not deducted from staff Net Pay)
 * - Optional NHF (2.5% of Basic)
 * - Contract Staff WHT (5% of Gross Pay, exempt from PAYE/Pension/NSITF when enabled)
 * - NTA 2025 Rent Relief (20% of Annual Rent Paid, capped at ₦500,000/yr)
 * - NTA 2025 6-band PAYE (0%, 15%, 18%, 21%, 23%, 25%)
 * - Marginal-rate taxation for one-off bonuses & salary adjustments in the month paid
 * - Working-day leave/unpaid deduction at Monthly Gross ÷ 22
 */

export const WORKING_DAYS_PER_MONTH = 22;

export interface GrossSplitConfig {
  basicPct: number;
  housingPct: number;
  transportPct: number;
  feedingPct: number;
  clothingPct: number;
  otherPct: number;
}

export const DEFAULT_GROSS_SPLIT: GrossSplitConfig = {
  basicPct: 40,
  housingPct: 20,
  transportPct: 15,
  feedingPct: 10,
  clothingPct: 5,
  otherPct: 10,
};

export const NTA_2025_PAYE_BANDS: ReadonlyArray<{
  label: string;
  limit: number;
  rate: number;
}> = [
  { label: "First ₦800,000", limit: 800_000, rate: 0 },
  { label: "Next ₦2,200,000 (₦800k–₦3M)", limit: 2_200_000, rate: 0.15 },
  { label: "Next ₦9,000,000 (₦3M–₦12M)", limit: 9_000_000, rate: 0.18 },
  { label: "Next ₦13,000,000 (₦12M–₦25M)", limit: 13_000_000, rate: 0.21 },
  { label: "Next ₦25,000,000 (₦25M–₦50M)", limit: 25_000_000, rate: 0.23 },
  { label: "Above ₦50,000,000", limit: Infinity, rate: 0.25 },
];

export interface Nta2025PayrollInput {
  monthlyGross: number;
  employmentCategory?: "STAFF" | "CONTRACT" | string;
  prorationFactor?: number;
  bonuses?: number;
  salaryAdjustment?: number;
  unpaidDays?: number;
  leaveDeduction?: number;
  loanDeduction?: number;
  otherDeductions?: number;
  annualRentPaid?: number;
  nhfEnabled?: boolean;
  whtEnabled?: boolean;
  pensionExempt?: boolean;
  pensionRate?: number;
  employerPensionRate?: number;
  nsitfRate?: number;
  payeOverride?: number;
  splitConfig?: Partial<GrossSplitConfig>;
}

export interface Nta2025PayrollResult {
  monthlyGross: number;
  prorationFactor: number;
  employmentCategory: "STAFF" | "CONTRACT";
  basicSalary: number;
  housingAllowance: number;
  transportAllowance: number;
  feedingAllowance: number;
  clothingAllowance: number;
  otherAllowance: number;
  allowancesTotal: number;
  regularGross: number;
  bonuses: number;
  salaryAdjustment: number;
  grossPay: number;
  pensionableBase: number;
  employeePension: number;
  employerPension: number;
  nsitf: number;
  nhfDeduction: number;
  whtDeduction: number;
  rentReliefAnnual: number;
  annualRegularTaxable: number;
  payeTax: number;
  dailyRate: number;
  unpaidDays: number;
  leaveDeduction: number;
  loanDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netPay: number;
  effectiveTaxRatePct: number;
}

export function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function normalizeGrossSplit(partial?: Partial<GrossSplitConfig>): GrossSplitConfig {
  const merged: GrossSplitConfig = {
    basicPct: Number(partial?.basicPct ?? DEFAULT_GROSS_SPLIT.basicPct),
    housingPct: Number(partial?.housingPct ?? DEFAULT_GROSS_SPLIT.housingPct),
    transportPct: Number(partial?.transportPct ?? DEFAULT_GROSS_SPLIT.transportPct),
    feedingPct: Number(partial?.feedingPct ?? DEFAULT_GROSS_SPLIT.feedingPct),
    clothingPct: Number(partial?.clothingPct ?? DEFAULT_GROSS_SPLIT.clothingPct),
    otherPct: Number(partial?.otherPct ?? DEFAULT_GROSS_SPLIT.otherPct),
  };
  const sum =
    merged.basicPct +
    merged.housingPct +
    merged.transportPct +
    merged.feedingPct +
    merged.clothingPct +
    merged.otherPct;
  if (sum <= 0) return { ...DEFAULT_GROSS_SPLIT };
  if (Math.abs(sum - 100) < 0.01) return merged;
  const factor = 100 / sum;
  return {
    basicPct: round2(merged.basicPct * factor),
    housingPct: round2(merged.housingPct * factor),
    transportPct: round2(merged.transportPct * factor),
    feedingPct: round2(merged.feedingPct * factor),
    clothingPct: round2(merged.clothingPct * factor),
    otherPct: round2(merged.otherPct * factor),
  };
}

export function calculateNigeriaTax2025AnnualPaye(annualTaxableIncome: number): number {
  let remaining = Math.max(0, annualTaxableIncome);
  let annualTax = 0;
  for (const band of NTA_2025_PAYE_BANDS) {
    if (remaining <= 0) break;
    const slice = Math.min(remaining, band.limit);
    annualTax += slice * band.rate;
    remaining -= slice;
  }
  return round2(annualTax);
}

export function calculateWorkingDayRate(monthlyGross: number): number {
  return round2(Math.max(0, monthlyGross) / WORKING_DAYS_PER_MONTH);
}

export function calculateNta2025PayrollItem(input: Nta2025PayrollInput): Nta2025PayrollResult {
  const monthlyGross = Math.max(0, Number(input.monthlyGross) || 0);
  const prorationFactor = Math.min(1, Math.max(0, Number(input.prorationFactor ?? 1)));
  const employmentCategory: "STAFF" | "CONTRACT" =
    String(input.employmentCategory || "STAFF").toUpperCase() === "CONTRACT" ? "CONTRACT" : "STAFF";
  const split = normalizeGrossSplit(input.splitConfig);

  const proratedGross = round2(monthlyGross * prorationFactor);
  const basicSalary = round2((proratedGross * split.basicPct) / 100);
  const housingAllowance = round2((proratedGross * split.housingPct) / 100);
  const transportAllowance = round2((proratedGross * split.transportPct) / 100);
  const feedingAllowance = round2((proratedGross * split.feedingPct) / 100);
  const clothingAllowance = round2((proratedGross * split.clothingPct) / 100);
  const otherAllowance = round2(
    proratedGross -
      (basicSalary + housingAllowance + transportAllowance + feedingAllowance + clothingAllowance)
  );
  const allowancesTotal = round2(
    housingAllowance + transportAllowance + feedingAllowance + clothingAllowance + otherAllowance
  );
  const regularGross = round2(basicSalary + allowancesTotal);

  const bonuses = Math.max(0, round2(Number(input.bonuses) || 0));
  const salaryAdjustment = round2(Number(input.salaryAdjustment) || 0);
  const grossPay = Math.max(0, round2(regularGross + bonuses + salaryAdjustment));

  const pensionRate = Number(input.pensionRate ?? 0.08);
  const employerPensionRate = Number(input.employerPensionRate ?? 0.1);
  const nsitfRate = Number(input.nsitfRate ?? 0.01);

  const dailyRate = calculateWorkingDayRate(monthlyGross);
  const unpaidDays = Math.max(0, Math.round(Number(input.unpaidDays) || 0));
  const leaveDeduction =
    typeof input.leaveDeduction === "number" && !Number.isNaN(input.leaveDeduction)
      ? Math.max(0, round2(input.leaveDeduction))
      : round2(dailyRate * unpaidDays);
  const loanDeduction = Math.max(0, round2(Number(input.loanDeduction) || 0));
  const otherDeductions = Math.max(0, round2(Number(input.otherDeductions) || 0));

  const isWhtContract = employmentCategory === "CONTRACT" && Boolean(input.whtEnabled);

  let pensionableBase = 0;
  let employeePension = 0;
  let employerPension = 0;
  let nsitf = 0;
  let nhfDeduction = 0;
  let whtDeduction = 0;
  let rentReliefAnnual = 0;
  let annualRegularTaxable = 0;
  let payeTax = 0;

  if (isWhtContract) {
    whtDeduction = round2(grossPay * 0.05);
  } else {
    pensionableBase = round2(basicSalary + housingAllowance + transportAllowance);
    if (!input.pensionExempt) {
      employeePension = round2(pensionableBase * pensionRate);
      employerPension = round2(pensionableBase * employerPensionRate);
    }
    nsitf = round2(grossPay * nsitfRate);
    nhfDeduction = input.nhfEnabled ? round2(basicSalary * 0.025) : 0;

    const annualRentPaid = Math.max(0, Number(input.annualRentPaid) || 0);
    rentReliefAnnual = Math.min(round2(annualRentPaid * 0.2), 500_000);

    const annualRegularGross = regularGross * 12;
    const annualEmployeePension = employeePension * 12;
    const annualNhf = nhfDeduction * 12;
    annualRegularTaxable = Math.max(
      0,
      round2(annualRegularGross - annualEmployeePension - annualNhf - rentReliefAnnual)
    );

    if (typeof input.payeOverride === "number" && !Number.isNaN(input.payeOverride)) {
      payeTax = Math.max(0, round2(input.payeOverride));
    } else {
      const annualRegularPaye = calculateNigeriaTax2025AnnualPaye(annualRegularTaxable);
      const variableTaxable = Math.max(0, bonuses + salaryAdjustment);
      const marginalVariableTax =
        variableTaxable > 0
          ? Math.max(
              0,
              calculateNigeriaTax2025AnnualPaye(annualRegularTaxable + variableTaxable) -
                annualRegularPaye
            )
          : 0;
      payeTax = round2(annualRegularPaye / 12 + marginalVariableTax);
    }
  }

  const totalDeductions = round2(
    employeePension +
      payeTax +
      nhfDeduction +
      whtDeduction +
      leaveDeduction +
      loanDeduction +
      otherDeductions
  );
  const netPay = Math.max(0, round2(grossPay - totalDeductions));
  const effectiveTaxRatePct = grossPay > 0 ? round2(((payeTax + whtDeduction) / grossPay) * 100) : 0;

  return {
    monthlyGross,
    prorationFactor,
    employmentCategory,
    basicSalary,
    housingAllowance,
    transportAllowance,
    feedingAllowance,
    clothingAllowance,
    otherAllowance,
    allowancesTotal,
    regularGross,
    bonuses,
    salaryAdjustment,
    grossPay,
    pensionableBase,
    employeePension,
    employerPension,
    nsitf,
    nhfDeduction,
    whtDeduction,
    rentReliefAnnual,
    annualRegularTaxable,
    payeTax,
    dailyRate,
    unpaidDays,
    leaveDeduction,
    loanDeduction,
    otherDeductions,
    totalDeductions,
    netPay,
    effectiveTaxRatePct,
  };
}
