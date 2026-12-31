import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { CRM_NO_STORE_HEADERS, isHeadOfSales } from "@/lib/crm/sales-engine";
import { getAccountIdByCode, postBalancedJournalEntry } from "@/lib/accounting/ledger-engine";
import { sendEmail } from "@/lib/email/dispatcher";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: CRM_NO_STORE_HEADERS });
    }

    const head = isHeadOfSales(user);
    const retainers = await prisma.salesRetainer.findMany({
      where: head ? undefined : { ownerUserId: user.id },
      include: {
        client: { select: { id: true, name: true, company: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ retainers }, { headers: CRM_NO_STORE_HEADERS });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load retainers" },
      { status: 500, headers: CRM_NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: CRM_NO_STORE_HEADERS });
    }

    const body = await req.json();
    const action = String(body.action || "create");

    if (action === "bill_retainer") {
      const retainer = await prisma.salesRetainer.findUnique({
        where: { id: String(body.id || "") },
        include: { client: true },
      });
      if (!retainer) {
        return NextResponse.json({ error: "Retainer not found" }, { status: 404, headers: CRM_NO_STORE_HEADERS });
      }

      const subtotal = Math.round(retainer.feeAmount * 100) / 100;
      const vatAmount = Math.round(subtotal * 0.075 * 100) / 100;
      const totalAmount = Math.round((subtotal + vatAmount) * 100) / 100;
      const invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

      const glArId = await getAccountIdByCode("1100");
      const glRevId = await getAccountIdByCode("4100");
      const glVatId = await getAccountIdByCode("2100");

      const journal = await postBalancedJournalEntry({
        memo: `Retainer Billing ${retainer.retainerCode} — ${retainer.client.company || retainer.client.name}`,
        reference: invoiceNumber,
        sourceType: "INVOICE",
        sourceId: retainer.id,
        createdBy: user.fullName,
        lines: [
          { accountId: glArId, description: `Retainer AR ${invoiceNumber}`, debit: totalAmount, credit: 0, department: "SALES" },
          { accountId: glRevId, description: retainer.title, debit: 0, credit: subtotal, department: "SALES" },
          { accountId: glVatId, description: `VAT 7.5% on ${invoiceNumber}`, debit: 0, credit: vatAmount, department: "SALES" },
        ],
      });

      const invoice = await prisma.erpInvoice.create({
        data: {
          invoiceNumber,
          crmClientId: retainer.clientId,
          customerName: retainer.client.company || retainer.client.name,
          customerEmail: retainer.client.email,
          dueDate: new Date(Date.now() + 7 * 86400000),
          currency: retainer.currency,
          subtotal,
          vatRate: 7.5,
          vatAmount,
          whtRate: 0,
          whtAmount: 0,
          totalAmount,
          amountPaid: 0,
          balanceDue: totalAmount,
          status: "SENT",
          notes: `Recurring Retainer ${retainer.retainerCode} (${retainer.billingCycle})`,
          journalEntryId: journal.id,
          createdBy: user.fullName,
          lines: { create: [{ description: retainer.title, quantity: 1, unitPrice: subtotal, lineTotal: subtotal }] },
        },
      });

      const days = retainer.billingCycle === "ANNUAL" ? 365 : retainer.billingCycle === "QUARTERLY" ? 90 : 30;
      await prisma.salesRetainer.update({
        where: { id: retainer.id },
        data: {
          lastInvoicedAt: new Date(),
          nextBillingDate: new Date(Date.now() + days * 86400000),
        },
      });

      if (retainer.client.email) {
        await sendEmail({
          to: retainer.client.email,
          subject: `Retainer Invoice ${invoiceNumber} — Dexta Africa Limited`,
          html: `<p>Dear <strong>${retainer.client.name}</strong>,</p><p>Your ${retainer.billingCycle.toLowerCase()} retainer invoice <strong>${invoiceNumber}</strong> for <strong>${retainer.currency} ${totalAmount.toLocaleString()}</strong> has been generated.</p>`,
        }).catch(() => {});
      }

      return NextResponse.json({ invoice }, { status: 201, headers: CRM_NO_STORE_HEADERS });
    }

    const clientId = String(body.clientId || "");
    const title = String(body.title || "").trim();
    const feeAmount = Math.max(0.01, Number(body.feeAmount || 0));
    const billingCycle = String(body.billingCycle || "MONTHLY").toUpperCase();
    if (!clientId || !title) {
      return NextResponse.json({ error: "Client, title, and fee amount are required." }, { status: 400, headers: CRM_NO_STORE_HEADERS });
    }

    const retainerCode = `RET-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const retainer = await prisma.salesRetainer.create({
      data: {
        retainerCode,
        clientId,
        ownerUserId: user.id,
        ownerName: user.fullName,
        title,
        billingCycle,
        feeAmount,
        currency: String(body.currency || "NGN").toUpperCase(),
        status: "ACTIVE",
      },
    });

    await prisma.crmClient.update({
      where: { id: clientId },
      data: { lifecycleStage: "RETAINER", category: "ACTIVE_CLIENT" },
    }).catch(() => {});

    return NextResponse.json({ retainer }, { status: 201, headers: CRM_NO_STORE_HEADERS });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Retainer operation failed" },
      { status: 500, headers: CRM_NO_STORE_HEADERS }
    );
  }
}
