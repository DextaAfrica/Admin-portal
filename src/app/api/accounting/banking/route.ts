import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAccountingAccess } from "@/lib/accounting/auth-guard";
import {
  ensureDefaultChartOfAccounts,
  getAccountIdByCode,
  postBalancedJournalEntry,
} from "@/lib/accounting/ledger-engine";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { denied } = await requireAccountingAccess(false);
    if (denied) return denied;

    await ensureDefaultChartOfAccounts();
    const { searchParams } = new URL(req.url);
    const bankAccountId = searchParams.get("bankAccountId");

    const [bankAccounts, statementLines, recentJournals] = await Promise.all([
      prisma.bankAccount.findMany({ orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] }),
      prisma.bankStatementLine.findMany({
        where: bankAccountId ? { bankAccountId } : undefined,
        orderBy: { statementDate: "desc" },
        take: 150,
      }),
      prisma.journalEntry.findMany({
        where: { status: "POSTED" },
        orderBy: { entryDate: "desc" },
        take: 60,
        select: {
          id: true,
          entryNumber: true,
          entryDate: true,
          reference: true,
          memo: true,
          totalDebit: true,
        },
      }),
    ]);

    return NextResponse.json({ bankAccounts, statementLines, recentJournals });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load banking & reconciliation data" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = await requireAccountingAccess(false);
    if (denied || !user) return denied!;

    const body = await req.json();
    const action = String(body.action || "create_account");

    if (action === "create_account") {
      const accountName = String(body.accountName || "").trim();
      const bankName = String(body.bankName || "").trim();
      const accountNumber = String(body.accountNumber || "").trim();
      const currency = String(body.currency || "NGN").trim().toUpperCase();
      const openingBalance = Math.max(0, Number(body.openingBalance || 0));

      if (!accountName || !bankName || !accountNumber) {
        return NextResponse.json(
          { error: "Account name, bank name, and account number are required." },
          { status: 400 }
        );
      }

      const glBankId = await getAccountIdByCode("1020");
      const glEquityId = await getAccountIdByCode("3000");

      const account = await prisma.bankAccount.create({
        data: {
          accountName,
          bankName,
          accountNumber,
          currency,
          glAccountId: glBankId,
          openingBalance,
          currentBalance: openingBalance,
          isPrimary: Boolean(body.isPrimary),
        },
      });

      if (openingBalance > 0) {
        await postBalancedJournalEntry({
          memo: `Opening balance for ${accountName} (${bankName})`,
          reference: `OPEN-${accountNumber}`,
          sourceType: "BANK_TRANSFER",
          sourceId: account.id,
          createdBy: user.fullName,
          lines: [
            { accountId: glBankId, description: `Opening balance: ${accountName}`, debit: openingBalance, credit: 0 },
            { accountId: glEquityId, description: `Opening equity offset: ${accountName}`, debit: 0, credit: openingBalance },
          ],
        });
      }

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "CREATE_BANK_ACCOUNT",
        entity: "BankAccount",
        entityId: account.id,
        metadata: { accountName, bankName, openingBalance },
      });

      return NextResponse.json({ account }, { status: 201 });
    }

    if (action === "import_statement") {
      const bankAccountId = String(body.bankAccountId || "");
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (!bankAccountId || rows.length === 0) {
        return NextResponse.json(
          { error: "Bank account and at least one statement line are required." },
          { status: 400 }
        );
      }

      const created = [];
      for (const r of rows) {
        const amount = Math.abs(Number(r.amount || 0));
        if (!amount) continue;
        const line = await prisma.bankStatementLine.create({
          data: {
            bankAccountId,
            statementDate: r.statementDate ? new Date(r.statementDate) : new Date(),
            description: String(r.description || "Bank Statement Entry").trim(),
            reference: r.reference ? String(r.reference).trim() : null,
            amount,
            type: String(r.type || "CREDIT").toUpperCase() === "DEBIT" ? "DEBIT" : "CREDIT",
            status: "UNMATCHED",
          },
        });
        created.push(line);
      }

      return NextResponse.json({ imported: created.length, statementLines: created }, { status: 201 });
    }

    if (action === "auto_reconcile") {
      const bankAccountId = String(body.bankAccountId || "");
      const unmatched = await prisma.bankStatementLine.findMany({
        where: { ...(bankAccountId ? { bankAccountId } : {}), status: "UNMATCHED" },
      });
      const journals = await prisma.journalEntry.findMany({
        where: { status: "POSTED" },
        orderBy: { entryDate: "desc" },
        take: 200,
      });

      let matchedCount = 0;
      for (const line of unmatched) {
        const match = journals.find(
          (j) =>
            Math.abs(j.totalDebit - line.amount) < 0.01 &&
            (line.reference
              ? (j.reference || "").toLowerCase().includes(line.reference.toLowerCase()) ||
                j.entryNumber.toLowerCase().includes(line.reference.toLowerCase())
              : true)
        );
        if (match) {
          await prisma.bankStatementLine.update({
            where: { id: line.id },
            data: { status: "MATCHED", matchedJournalId: match.id, matchedAt: new Date() },
          });
          matchedCount++;
        }
      }

      return NextResponse.json({ matchedCount });
    }

    if (action === "match_line") {
      const lineId = String(body.lineId || "");
      const journalId = String(body.journalId || "");
      if (!lineId || !journalId) {
        return NextResponse.json({ error: "Statement line ID and Journal ID are required." }, { status: 400 });
      }
      const updated = await prisma.bankStatementLine.update({
        where: { id: lineId },
        data: { status: "MATCHED", matchedJournalId: journalId, matchedAt: new Date() },
      });
      return NextResponse.json({ line: updated });
    }

    return NextResponse.json({ error: "Unsupported banking action" }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Banking operation failed" },
      { status: 500 }
    );
  }
}
