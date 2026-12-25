import { prisma } from "@/lib/prisma";

export type GlAccountType = "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";

export interface DefaultAccountSpec {
  code: string;
  name: string;
  type: GlAccountType;
  subType: string;
  description: string;
}

export const DEFAULT_CHART_OF_ACCOUNTS: DefaultAccountSpec[] = [
  { code: "1010", name: "Petty Cash & Till", type: "ASSET", subType: "CURRENT_ASSET", description: "Physical cash and petty cash float" },
  { code: "1020", name: "Operating Bank Account", type: "ASSET", subType: "BANK", description: "Primary corporate bank settlement account" },
  { code: "1100", name: "Accounts Receivable (AR)", type: "ASSET", subType: "RECEIVABLE", description: "Customer invoices awaiting settlement" },
  { code: "1200", name: "Inventory & Store Stock", type: "ASSET", subType: "INVENTORY", description: "Materials, equipment, and resale stock" },
  { code: "1500", name: "Fixed Assets (PPE)", type: "ASSET", subType: "FIXED_ASSET", description: "Property, plant, vehicles, and IT hardware" },
  { code: "1590", name: "Accumulated Depreciation", type: "ASSET", subType: "CONTRA_ASSET", description: "Cumulative depreciation on fixed assets" },
  { code: "2000", name: "Accounts Payable (AP)", type: "LIABILITY", subType: "PAYABLE", description: "Vendor bills awaiting payment" },
  { code: "2100", name: "VAT Output / Payable (7.5%)", type: "LIABILITY", subType: "TAX_PAYABLE", description: "Value Added Tax collected for FIRS" },
  { code: "2110", name: "WHT Payable", type: "LIABILITY", subType: "TAX_PAYABLE", description: "Withholding Tax deducted from vendors" },
  { code: "2120", name: "PAYE, Pension & NSITF Payable", type: "LIABILITY", subType: "STATUTORY_PAYABLE", description: "Payroll statutory remittances" },
  { code: "3000", name: "Share Capital & Owner Equity", type: "EQUITY", subType: "EQUITY", description: "Issued capital and owner investments" },
  { code: "3100", name: "Retained Earnings", type: "EQUITY", subType: "EQUITY", description: "Accumulated net income retained in business" },
  { code: "4000", name: "Project & Operations Revenue", type: "REVENUE", subType: "OPERATING_REVENUE", description: "Core real estate, infrastructure, and project billings" },
  { code: "4100", name: "Advisory & Service Revenue", type: "REVENUE", subType: "SERVICE_REVENUE", description: "Consulting, academy, and management fees" },
  { code: "5000", name: "Cost of Goods Sold (COGS)", type: "EXPENSE", subType: "COGS", description: "Direct materials, inventory, and project costs" },
  { code: "6000", name: "General & Operating Expenses", type: "EXPENSE", subType: "OPERATING_EXPENSE", description: "Utilities, rent, travel, software, and admin" },
  { code: "6100", name: "Payroll & Staff Salaries", type: "EXPENSE", subType: "PAYROLL_EXPENSE", description: "Gross salaries, allowances, and employer pension/NSITF" },
  { code: "6200", name: "Depreciation Expense", type: "EXPENSE", subType: "DEPRECIATION", description: "Periodic fixed asset depreciation charge" },
  { code: "6300", name: "Bank Charges & Transaction Fees", type: "EXPENSE", subType: "FINANCE_COST", description: "Bank transfer fees and account maintenance" },
];

export function round2(val: number): number {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
}

export function isDebitNormal(type: string): boolean {
  const t = type.toUpperCase();
  return t === "ASSET" || t === "EXPENSE";
}

export async function ensureDefaultChartOfAccounts() {
  if (!prisma.glAccount) {
    throw new Error(
      "Accounting models are not loaded in Prisma Client yet. Run `npx prisma generate && npx prisma db push` and restart the app container."
    );
  }
  const existingCount = await prisma.glAccount.count();
  if (existingCount === 0) {
    for (const acc of DEFAULT_CHART_OF_ACCOUNTS) {
      await prisma.glAccount.upsert({
        where: { code: acc.code },
        create: {
          code: acc.code,
          name: acc.name,
          type: acc.type,
          subType: acc.subType,
          description: acc.description,
          isSystem: true,
          currency: "NGN",
        },
        update: {},
      });
    }
  }

  // Ensure at least one default BankAccount exists linked to 1020
  const bankCount = await prisma.bankAccount.count();
  if (bankCount === 0) {
    const glBank = await prisma.glAccount.findUnique({ where: { code: "1020" } });
    await prisma.bankAccount.create({
      data: {
        accountName: "Dexta Africa Operating Account",
        bankName: "Zenith Bank Plc",
        accountNumber: "1010000001",
        currency: "NGN",
        glAccountId: glBank?.id || null,
        openingBalance: 0,
        currentBalance: 0,
        isPrimary: true,
        isActive: true,
      },
    });
  }
}

export async function getAccountIdByCode(code: string): Promise<string> {
  await ensureDefaultChartOfAccounts();
  const acc = await prisma.glAccount.findUnique({ where: { code } });
  if (!acc) {
    throw new Error(`GL Account ${code} not found in Chart of Accounts`);
  }
  return acc.id;
}

export interface JournalLineInput {
  accountId: string;
  description?: string;
  debit: number;
  credit: number;
  department?: string;
}

export async function postBalancedJournalEntry(params: {
  memo: string;
  reference?: string;
  sourceType?: string;
  sourceId?: string;
  entryDate?: Date;
  createdBy?: string;
  approvedBy?: string;
  asDraft?: boolean;
  lines: JournalLineInput[];
}) {
  const {
    memo,
    reference,
    sourceType = "MANUAL",
    sourceId,
    entryDate = new Date(),
    createdBy,
    approvedBy,
    asDraft = false,
    lines,
  } = params;

  if (!lines || lines.length < 2) {
    throw new Error("A double-entry journal requires at least two lines (debit and credit).");
  }

  const normalizedLines = lines.map((l) => ({
    accountId: l.accountId,
    description: l.description || memo,
    debit: round2(Number(l.debit || 0)),
    credit: round2(Number(l.credit || 0)),
    department: l.department || "GENERAL",
  }));

  for (const line of normalizedLines) {
    if (line.debit < 0 || line.credit < 0) {
      throw new Error("Debit and credit amounts cannot be negative.");
    }
    if (line.debit === 0 && line.credit === 0) {
      throw new Error("Each journal line must have a non-zero debit or credit.");
    }
    if (line.debit > 0 && line.credit > 0) {
      throw new Error("A single journal line cannot have both debit and credit.");
    }
  }

  const totalDebit = round2(normalizedLines.reduce((s, l) => s + l.debit, 0));
  const totalCredit = round2(normalizedLines.reduce((s, l) => s + l.credit, 0));

  if (totalDebit <= 0) {
    throw new Error("Total journal amount must be greater than zero.");
  }
  if (Math.abs(totalDebit - totalCredit) >= 0.01) {
    throw new Error(
      `Unbalanced Journal Entry: Debits (${totalDebit.toFixed(2)}) must equal Credits (${totalCredit.toFixed(2)}).`
    );
  }

  const year = entryDate.getFullYear();
  const suffix = String(Math.floor(10000 + Math.random() * 90000));
  const entryNumber = `JE-${year}-${suffix}`;

  return prisma.$transaction(async (tx) => {
    const entry = await tx.journalEntry.create({
      data: {
        entryNumber,
        entryDate,
        reference: reference || entryNumber,
        memo,
        sourceType,
        sourceId: sourceId || null,
        status: asDraft ? "DRAFT" : "POSTED",
        totalDebit,
        totalCredit,
        createdBy: createdBy || "System",
        approvedBy: asDraft ? null : approvedBy || createdBy || "System",
        lines: {
          create: normalizedLines,
        },
      },
      include: {
        lines: {
          include: { account: true },
        },
      },
    });

    if (!asDraft) {
      for (const line of normalizedLines) {
        const account = await tx.glAccount.findUnique({ where: { id: line.accountId } });
        if (!account) {
          throw new Error(`Invalid GL Account ID: ${line.accountId}`);
        }
        const delta = isDebitNormal(account.type)
          ? line.debit - line.credit
          : line.credit - line.debit;

        await tx.glAccount.update({
          where: { id: account.id },
          data: {
            currentBalance: round2(account.currentBalance + delta),
          },
        });
      }
    }

    return entry;
  });
}

export async function approveDraftJournalEntry(entryId: string, approver: string) {
  const entry = await prisma.journalEntry.findUnique({
    where: { id: entryId },
    include: { lines: true },
  });
  if (!entry) throw new Error("Journal entry not found.");
  if (entry.status !== "DRAFT") {
    throw new Error("Only DRAFT / pending journal entries can be approved.");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.journalEntry.update({
      where: { id: entry.id },
      data: { status: "POSTED", approvedBy: approver },
      include: { lines: { include: { account: true } } },
    });

    for (const line of entry.lines) {
      const account = await tx.glAccount.findUnique({ where: { id: line.accountId } });
      if (!account) continue;
      const delta = isDebitNormal(account.type)
        ? line.debit - line.credit
        : line.credit - line.debit;
      await tx.glAccount.update({
        where: { id: account.id },
        data: { currentBalance: round2(account.currentBalance + delta) },
      });
    }

    return updated;
  });
}

export async function reverseJournalEntry(entryId: string, actor: string) {
  const original = await prisma.journalEntry.findUnique({
    where: { id: entryId },
    include: { lines: true },
  });
  if (!original) {
    throw new Error("Journal entry not found.");
  }
  if (original.status === "REVERSED") {
    throw new Error("Journal entry has already been reversed.");
  }

  const reversal = await postBalancedJournalEntry({
    memo: `REVERSAL of ${original.entryNumber}: ${original.memo}`,
    reference: `REV-${original.entryNumber}`,
    sourceType: original.sourceType,
    sourceId: original.id,
    createdBy: actor,
    approvedBy: actor,
    lines: original.lines.map((l) => ({
      accountId: l.accountId,
      description: `Reversal: ${l.description || original.memo}`,
      debit: l.credit,
      credit: l.debit,
      department: l.department || "GENERAL",
    })),
  });

  await prisma.journalEntry.update({
    where: { id: original.id },
    data: { status: "REVERSED" },
  });

  return reversal;
}

export function resolveReportPeriod(params?: {
  period?: string | null;
  year?: number;
  month?: number;
  quarter?: number;
}) {
  const now = new Date();
  const year = Number(params?.year || now.getFullYear());
  const mode = (params?.period || "annual").toLowerCase();

  if (mode === "monthly") {
    const month = Math.min(12, Math.max(1, Number(params?.month || now.getMonth() + 1)));
    const startDate = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const endDate = new Date(year, month, 0, 23, 59, 59, 999);
    const label = `${startDate.toLocaleDateString("en-US", { month: "long" })} ${year}`;
    return { period: "monthly" as const, year, month, quarter: Math.ceil(month / 3), startDate, endDate, label };
  }

  if (mode === "quarterly") {
    const quarter = Math.min(4, Math.max(1, Number(params?.quarter || Math.ceil((now.getMonth() + 1) / 3))));
    const startMonth = (quarter - 1) * 3;
    const startDate = new Date(year, startMonth, 1, 0, 0, 0, 0);
    const endDate = new Date(year, startMonth + 3, 0, 23, 59, 59, 999);
    return { period: "quarterly" as const, year, month: startMonth + 1, quarter, startDate, endDate, label: `Q${quarter} ${year}` };
  }

  const startDate = new Date(year, 0, 1, 0, 0, 0, 0);
  const endDate = new Date(year, 11, 31, 23, 59, 59, 999);
  return { period: "annual" as const, year, month: now.getMonth() + 1, quarter: Math.ceil((now.getMonth() + 1) / 3), startDate, endDate, label: `FY ${year} (Annual)` };
}

export async function computeFinancialStatements(periodOpts?: {
  period?: string | null;
  year?: number;
  month?: number;
  quarter?: number;
}) {
  await ensureDefaultChartOfAccounts();
  const resolved = resolveReportPeriod(periodOpts);

  const [accounts, postedLines] = await Promise.all([
    prisma.glAccount.findMany({ orderBy: { code: "asc" } }),
    prisma.journalLine.findMany({
      where: {
        journalEntry: {
          status: "POSTED",
          entryDate: { lte: resolved.endDate },
        },
      },
      include: {
        account: true,
        journalEntry: {
          select: { entryDate: true },
        },
      },
    }),
  ]);

  const cumulativeByAccount = new Map<string, { debit: number; credit: number }>();
  const periodByAccount = new Map<string, { debit: number; credit: number }>();

  for (const l of postedLines) {
    const cum = cumulativeByAccount.get(l.accountId) || { debit: 0, credit: 0 };
    cum.debit += l.debit;
    cum.credit += l.credit;
    cumulativeByAccount.set(l.accountId, cum);

    const entryTime = new Date(l.journalEntry.entryDate).getTime();
    if (entryTime >= resolved.startDate.getTime() && entryTime <= resolved.endDate.getTime()) {
      const per = periodByAccount.get(l.accountId) || { debit: 0, credit: 0 };
      per.debit += l.debit;
      per.credit += l.credit;
      periodByAccount.set(l.accountId, per);
    }
  }

  const trialBalanceRows = accounts.map((acc) => {
    const cumSums = cumulativeByAccount.get(acc.id) || { debit: 0, credit: 0 };
    const perSums = periodByAccount.get(acc.id) || { debit: 0, credit: 0 };
    const net = cumSums.debit - cumSums.credit;
    const debitBalance = net > 0 ? round2(net) : 0;
    const creditBalance = net < 0 ? round2(Math.abs(net)) : 0;

    const normalBalance = isDebitNormal(acc.type)
      ? round2(cumSums.debit - cumSums.credit)
      : round2(cumSums.credit - cumSums.debit);

    const periodBalance = isDebitNormal(acc.type)
      ? round2(perSums.debit - perSums.credit)
      : round2(perSums.credit - perSums.debit);

    return {
      id: acc.id,
      code: acc.code,
      name: acc.name,
      type: acc.type,
      subType: acc.subType,
      totalDebits: round2(cumSums.debit),
      totalCredits: round2(cumSums.credit),
      debitBalance,
      creditBalance,
      normalBalance,
      periodBalance,
    };
  });

  const tbTotalDebits = round2(trialBalanceRows.reduce((s, r) => s + r.debitBalance, 0));
  const tbTotalCredits = round2(trialBalanceRows.reduce((s, r) => s + r.creditBalance, 0));
  const tbVariance = round2(Math.abs(tbTotalDebits - tbTotalCredits));

  // P&L uses periodBalance for the selected Monthly / Quarterly / Annual window
  const revenueItems = trialBalanceRows.filter((r) => r.type === "REVENUE").map((r) => ({ ...r, normalBalance: r.periodBalance }));
  const expenseItems = trialBalanceRows.filter((r) => r.type === "EXPENSE").map((r) => ({ ...r, normalBalance: r.periodBalance }));
  const totalRevenue = round2(revenueItems.reduce((s, r) => s + r.normalBalance, 0));
  const totalExpenses = round2(expenseItems.reduce((s, r) => s + r.normalBalance, 0));
  const netIncome = round2(totalRevenue - totalExpenses);

  // Balance Sheet uses cumulative normalBalance as of endDate
  const cumulativeRevenue = round2(trialBalanceRows.filter((r) => r.type === "REVENUE").reduce((s, r) => s + r.normalBalance, 0));
  const cumulativeExpenses = round2(trialBalanceRows.filter((r) => r.type === "EXPENSE").reduce((s, r) => s + r.normalBalance, 0));
  const cumulativeEarnings = round2(cumulativeRevenue - cumulativeExpenses);

  const assetItems = trialBalanceRows.filter((r) => r.type === "ASSET");
  const liabilityItems = trialBalanceRows.filter((r) => r.type === "LIABILITY");
  const equityItems = trialBalanceRows.filter((r) => r.type === "EQUITY");

  const totalAssets = round2(assetItems.reduce((s, r) => s + r.normalBalance, 0));
  const totalLiabilities = round2(liabilityItems.reduce((s, r) => s + r.normalBalance, 0));
  const baseEquity = round2(equityItems.reduce((s, r) => s + r.normalBalance, 0));
  const totalEquity = round2(baseEquity + cumulativeEarnings);
  const totalLiabilitiesAndEquity = round2(totalLiabilities + totalEquity);

  // Build 12-month Revenue vs Expense series
  const now = new Date();
  const monthBuckets = new Map<string, { label: string; revenue: number; expense: number }>();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short" });
    monthBuckets.set(key, { label, revenue: 0, expense: 0 });
  }

  for (const l of postedLines) {
    const d = new Date(l.journalEntry.entryDate);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthBuckets.get(key);
    if (!bucket) continue;
    if (l.account.type === "REVENUE") {
      bucket.revenue += l.credit - l.debit;
    } else if (l.account.type === "EXPENSE") {
      bucket.expense += l.debit - l.credit;
    }
  }

  return {
    periodMeta: resolved,
    trialBalance: {
      rows: trialBalanceRows,
      totalDebits: tbTotalDebits,
      totalCredits: tbTotalCredits,
      variance: tbVariance,
      isBalanced: tbVariance < 0.01,
    },
    profitAndLoss: {
      revenueItems,
      expenseItems,
      totalRevenue,
      totalExpenses,
      netIncome,
    },
    balanceSheet: {
      assetItems,
      liabilityItems,
      equityItems,
      currentEarnings: cumulativeEarnings,
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalLiabilitiesAndEquity,
      isBalanced: Math.abs(totalAssets - totalLiabilitiesAndEquity) < 0.01,
    },
    monthlySeries: Array.from(monthBuckets.values()).map((m) => ({
      label: m.label,
      revenue: Math.round(m.revenue * 100) / 100,
      expense: Math.round(m.expense * 100) / 100,
    })),
  };
}
