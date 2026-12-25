import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { requireAccountingAccess } from "@/lib/accounting/auth-guard";
import { computeFinancialStatements } from "@/lib/accounting/ledger-engine";
import { generateFinancialPackPdfBuffer, generateInvoicePdfBuffer } from "@/lib/accounting/pdf-documents";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { denied } = await requireAccountingAccess(false);
    if (denied) return denied;

    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type") || "pack";
    const format = searchParams.get("format") || "pdf";

    const safeCell = (val: unknown): string => {
      const s = String(val ?? "").trim();
      return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    };

    if (type === "invoice") {
      const invoiceId = searchParams.get("id") || "";
      const invoice = await prisma.erpInvoice.findUnique({
        where: { id: invoiceId },
        include: { lines: true },
      });
      if (!invoice) {
        return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
      }
      const pdf = await generateInvoicePdfBuffer(invoice);
      const safeInvNo = String(invoice.invoiceNumber || "invoice").replace(/[^a-zA-Z0-9._-]/g, "_");
      return new NextResponse(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${safeInvNo}.pdf"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
          "Pragma": "no-cache",
        },
      });
    }

    const period = searchParams.get("period") || "annual";
    const year = searchParams.get("year") ? Number(searchParams.get("year")) : undefined;
    const month = searchParams.get("month") ? Number(searchParams.get("month")) : undefined;
    const quarter = searchParams.get("quarter") ? Number(searchParams.get("quarter")) : undefined;

    const statements = await computeFinancialStatements({ period, year, month, quarter });

    if (format === "xlsx") {
      const wb = XLSX.utils.book_new();
      const tbSheet = XLSX.utils.json_to_sheet(
        statements.trialBalance.rows.map((r) => ({
          Code: safeCell(r.code),
          Account: safeCell(r.name),
          Type: safeCell(r.type),
          Debit: r.debitBalance,
          Credit: r.creditBalance,
          NormalBalance: r.normalBalance,
        }))
      );
      XLSX.utils.book_append_sheet(wb, tbSheet, "Trial Balance");

      const plSheet = XLSX.utils.json_to_sheet([
        ...statements.profitAndLoss.revenueItems.map((r) => ({ Section: "Revenue", Code: safeCell(r.code), Account: safeCell(r.name), Amount: r.normalBalance })),
        ...statements.profitAndLoss.expenseItems.map((r) => ({ Section: "Expense", Code: safeCell(r.code), Account: safeCell(r.name), Amount: r.normalBalance })),
        { Section: "Summary", Code: "", Account: "Net Income", Amount: statements.profitAndLoss.netIncome },
      ]);
      XLSX.utils.book_append_sheet(wb, plSheet, "Profit & Loss");

      const bsSheet = XLSX.utils.json_to_sheet([
        ...statements.balanceSheet.assetItems.map((r) => ({ Section: "Asset", Code: safeCell(r.code), Account: safeCell(r.name), Amount: r.normalBalance })),
        ...statements.balanceSheet.liabilityItems.map((r) => ({ Section: "Liability", Code: safeCell(r.code), Account: safeCell(r.name), Amount: r.normalBalance })),
        ...statements.balanceSheet.equityItems.map((r) => ({ Section: "Equity", Code: safeCell(r.code), Account: safeCell(r.name), Amount: r.normalBalance })),
        { Section: "Equity", Code: "", Account: "Current Year Earnings", Amount: statements.balanceSheet.currentEarnings },
      ]);
      XLSX.utils.book_append_sheet(wb, bsSheet, "Balance Sheet");

      const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="Dexta_Financial_Statements_${new Date().toISOString().slice(0, 10)}.xlsx"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
          "Pragma": "no-cache",
        },
      });
    }

    const pdf = await generateFinancialPackPdfBuffer(statements);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Dexta_Financial_Pack_${new Date().toISOString().slice(0, 10)}.pdf"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "Pragma": "no-cache",
      },
    });
  } catch (err: unknown) {
    console.error("GET /api/accounting/reports/export error:", err);
    return NextResponse.json(
      { error: "Export failed" },
      { status: 500 }
    );
  }
}
