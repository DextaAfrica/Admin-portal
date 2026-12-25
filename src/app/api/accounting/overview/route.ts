import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAccountingAccess } from "@/lib/accounting/auth-guard";
import { computeFinancialStatements, ensureDefaultChartOfAccounts } from "@/lib/accounting/ledger-engine";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user, canApprove, denied } = await requireAccountingAccess(true);
    if (denied || !user) return denied!;

    const { searchParams } = new URL(req.url);
    const period = searchParams.get("period") || "annual";
    const year = searchParams.get("year") ? Number(searchParams.get("year")) : undefined;
    const month = searchParams.get("month") ? Number(searchParams.get("month")) : undefined;
    const quarter = searchParams.get("quarter") ? Number(searchParams.get("quarter")) : undefined;

    await ensureDefaultChartOfAccounts();

    const [
      statements,
      bankAccounts,
      invoices,
      expenses,
      vendorBills,
      budgets,
      assets,
      items,
      storeReqs,
      procurementReqs,
      unmatchedStatements,
      draftJournalsCount,
      pendingInterDeptCount,
    ] = await Promise.all([
      computeFinancialStatements({ period, year, month, quarter }),
      prisma.bankAccount.findMany({ where: { isActive: true }, orderBy: { isPrimary: "desc" } }),
      prisma.erpInvoice.findMany({ orderBy: { issueDate: "desc" }, take: 100 }),
      prisma.erpExpense.findMany({ orderBy: { expenseDate: "desc" }, take: 100 }),
      prisma.vendorBill.findMany({ orderBy: { issueDate: "desc" }, take: 100 }),
      prisma.erpBudget.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.fixedAsset.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.inventoryItem.findMany({ orderBy: { name: "asc" } }),
      prisma.storeRequisition.count({ where: { status: "PENDING" } }),
      prisma.procurementRequisition.count({ where: { status: "PENDING" } }),
      prisma.bankStatementLine.count({ where: { status: "UNMATCHED" } }),
      prisma.journalEntry.count({ where: { status: "DRAFT" } }),
      prisma.interDeptApproval.count({ where: { toDepartment: "FINANCE", status: "PENDING" } }),
    ]);

    const totalCashBalance = bankAccounts.reduce((s, b) => s + Number(b.currentBalance || 0), 0);
    const accountsReceivable = invoices
      .filter((i) => i.status !== "VOID" && i.status !== "PAID")
      .reduce((s, i) => s + Number(i.balanceDue || 0), 0);
    const accountsPayable = vendorBills
      .filter((b) => b.status !== "PAID")
      .reduce((s, b) => s + Number(b.balanceDue || 0), 0);

    // Aging buckets
    const now = Date.now();
    const arAging = { current: 0, days30: 0, days60: 0, days90Plus: 0 };
    for (const inv of invoices) {
      if (inv.balanceDue <= 0 || inv.status === "VOID") continue;
      const daysOver = Math.floor((now - new Date(inv.dueDate).getTime()) / (1000 * 60 * 60 * 24));
      if (daysOver <= 0) arAging.current += inv.balanceDue;
      else if (daysOver <= 30) arAging.days30 += inv.balanceDue;
      else if (daysOver <= 60) arAging.days60 += inv.balanceDue;
      else arAging.days90Plus += inv.balanceDue;
    }

    const apAging = { current: 0, days30: 0, days60: 0, days90Plus: 0 };
    for (const bill of vendorBills) {
      if (bill.balanceDue <= 0) continue;
      const daysOver = Math.floor((now - new Date(bill.dueDate).getTime()) / (1000 * 60 * 60 * 24));
      if (daysOver <= 0) apAging.current += bill.balanceDue;
      else if (daysOver <= 30) apAging.days30 += bill.balanceDue;
      else if (daysOver <= 60) apAging.days60 += bill.balanceDue;
      else apAging.days90Plus += bill.balanceDue;
    }

    // Expense breakdown by category
    const categoryTotals = new Map<string, number>();
    for (const exp of expenses) {
      if (exp.status === "REJECTED") continue;
      categoryTotals.set(exp.category, (categoryTotals.get(exp.category) || 0) + exp.amount);
    }
    const expenseByCategory = Array.from(categoryTotals.entries()).map(([category, amount]) => ({
      category,
      amount: Math.round(amount * 100) / 100,
    }));

    const lowStockItems = items.filter((i) => i.type !== "SERVICE" && i.stockQty <= i.reorderLevel).length;
    const totalFixedAssetsNbv = assets
      .filter((a) => a.status === "ACTIVE")
      .reduce((s, a) => s + Number(a.netBookValue || 0), 0);

    return NextResponse.json({
      viewer: {
        fullName: user.fullName,
        roleBlueprint: (user as any).roleBlueprint || user.role,
        canApprove,
      },
      kpis: {
        totalCashBalance,
        accountsReceivable,
        accountsPayable,
        totalRevenue: statements.profitAndLoss.totalRevenue,
        totalExpenses: statements.profitAndLoss.totalExpenses,
        netIncome: statements.profitAndLoss.netIncome,
        totalAssets: statements.balanceSheet.totalAssets,
        totalFixedAssetsNbv,
        isBooksBalanced: statements.trialBalance.isBalanced,
        trialBalanceVariance: statements.trialBalance.variance,
        pendingExpenses: expenses.filter((e) => e.status === "PENDING").length,
        pendingDraftJournals: draftJournalsCount,
        pendingInterDeptApprovals: pendingInterDeptCount,
        pendingStoreReqs: storeReqs,
        pendingProcurementReqs: procurementReqs,
        unmatchedBankLines: unmatchedStatements,
        lowStockItems,
        totalBudgets: budgets.reduce((s, b) => s + b.allocatedAmount, 0),
      },
      charts: {
        monthlySeries: statements.monthlySeries,
        arAging,
        apAging,
        expenseByCategory,
      },
      bankAccounts,
      statements,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load accounting overview" },
      { status: 500 }
    );
  }
}
