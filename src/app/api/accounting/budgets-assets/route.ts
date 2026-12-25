import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAccountingAccess } from "@/lib/accounting/auth-guard";
import { getAccountIdByCode, postBalancedJournalEntry } from "@/lib/accounting/ledger-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { denied } = await requireAccountingAccess(false);
    if (denied) return denied;

    const [budgets, assets, postedExpenseLines] = await Promise.all([
      prisma.erpBudget.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.fixedAsset.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.journalLine.findMany({
        where: {
          journalEntry: { status: "POSTED" },
          account: { type: "EXPENSE" },
        },
        select: { department: true, debit: true, credit: true },
      }),
    ]);

    const actualByDept = new Map<string, number>();
    for (const l of postedExpenseLines) {
      const dept = (l.department || "GENERAL").toUpperCase();
      actualByDept.set(dept, (actualByDept.get(dept) || 0) + (l.debit - l.credit));
    }

    const budgetsWithActuals = budgets.map((b) => {
      const actual = Math.round((actualByDept.get(b.department.toUpperCase()) || 0) * 100) / 100;
      const variance = Math.round((b.allocatedAmount - actual) * 100) / 100;
      const utilizationPct = b.allocatedAmount > 0 ? Math.round((actual / b.allocatedAmount) * 1000) / 10 : 0;
      return { ...b, actualSpent: actual, variance, utilizationPct };
    });

    return NextResponse.json({ budgets: budgetsWithActuals, assets });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load budgets & fixed assets" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = await requireAccountingAccess(false);
    if (denied || !user) return denied!;

    const body = await req.json();
    const action = String(body.action || "");

    if (action === "create_budget") {
      const name = String(body.name || "").trim();
      const allocatedAmount = Math.max(0, Number(body.allocatedAmount || 0));
      if (!name || allocatedAmount <= 0) {
        return NextResponse.json({ error: "Budget name and positive allocation are required." }, { status: 400 });
      }
      const budget = await prisma.erpBudget.create({
        data: {
          name,
          fiscalYear: Number(body.fiscalYear || new Date().getFullYear()),
          period: String(body.period || "ANNUAL").toUpperCase(),
          department: String(body.department || "GENERAL").toUpperCase(),
          allocatedAmount,
          notes: body.notes ? String(body.notes) : null,
        },
      });
      return NextResponse.json({ budget }, { status: 201 });
    }

    if (action === "create_asset") {
      const name = String(body.name || "").trim();
      const purchaseCost = Math.max(0.01, Number(body.purchaseCost || 0));
      const salvageValue = Math.max(0, Number(body.salvageValue || 0));
      const usefulLifeMonths = Math.max(1, Number(body.usefulLifeMonths || 60));
      if (!name) return NextResponse.json({ error: "Asset name is required." }, { status: 400 });

      const assetCode = `AST-${Math.floor(1000 + Math.random() * 9000)}`;
      const glAssetId = await getAccountIdByCode("1500");
      const glBankId = await getAccountIdByCode("1020");

      await postBalancedJournalEntry({
        memo: `Fixed Asset Acquisition: ${name} (${assetCode})`,
        reference: assetCode,
        sourceType: "MANUAL",
        createdBy: user.fullName,
        lines: [
          { accountId: glAssetId, description: `Capitalize ${name}`, debit: purchaseCost, credit: 0 },
          { accountId: glBankId, description: `Asset payment ${assetCode}`, debit: 0, credit: purchaseCost },
        ],
      });

      const asset = await prisma.fixedAsset.create({
        data: {
          assetCode,
          name,
          category: String(body.category || "EQUIPMENT").toUpperCase(),
          purchaseDate: body.purchaseDate ? new Date(body.purchaseDate) : new Date(),
          purchaseCost,
          salvageValue,
          usefulLifeMonths,
          depreciationMethod: String(body.depreciationMethod || "STRAIGHT_LINE").toUpperCase(),
          accumulatedDepreciation: 0,
          netBookValue: purchaseCost,
          glAssetAccountId: glAssetId,
        },
      });
      return NextResponse.json({ asset }, { status: 201 });
    }

    if (action === "run_depreciation") {
      const activeAssets = await prisma.fixedAsset.findMany({ where: { status: "ACTIVE" } });
      if (activeAssets.length === 0) {
        return NextResponse.json({ error: "No active fixed assets to depreciate." }, { status: 400 });
      }

      const glDepExpId = await getAccountIdByCode("6200");
      const glAccDepId = await getAccountIdByCode("1590");

      let totalDep = 0;
      for (const asset of activeAssets) {
        const remainingDepreciable = Math.max(0, asset.netBookValue - asset.salvageValue);
        if (remainingDepreciable <= 0.01) continue;

        let monthlyDep = 0;
        if (asset.depreciationMethod === "REDUCING_BALANCE") {
          const annualRate = 2 / (asset.usefulLifeMonths / 12);
          monthlyDep = (asset.netBookValue * annualRate) / 12;
        } else {
          monthlyDep = (asset.purchaseCost - asset.salvageValue) / asset.usefulLifeMonths;
        }
        monthlyDep = Math.min(remainingDepreciable, Math.round(monthlyDep * 100) / 100);
        if (monthlyDep <= 0) continue;

        totalDep += monthlyDep;
        await prisma.fixedAsset.update({
          where: { id: asset.id },
          data: {
            accumulatedDepreciation: Math.round((asset.accumulatedDepreciation + monthlyDep) * 100) / 100,
            netBookValue: Math.round((asset.netBookValue - monthlyDep) * 100) / 100,
            lastDepreciatedAt: new Date(),
          },
        });
      }

      totalDep = Math.round(totalDep * 100) / 100;
      if (totalDep <= 0) {
        return NextResponse.json({ message: "All assets are already fully depreciated.", totalDepreciation: 0 });
      }

      const journal = await postBalancedJournalEntry({
        memo: `Monthly Fixed Asset Depreciation Run`,
        reference: `DEP-${new Date().toISOString().slice(0, 7)}`,
        sourceType: "DEPRECIATION",
        createdBy: user.fullName,
        lines: [
          { accountId: glDepExpId, description: "Monthly depreciation expense", debit: totalDep, credit: 0 },
          { accountId: glAccDepId, description: "Accumulated depreciation", debit: 0, credit: totalDep },
        ],
      });

      return NextResponse.json({ totalDepreciation: totalDep, journalEntryNumber: journal.entryNumber });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Operation failed" },
      { status: 500 }
    );
  }
}
