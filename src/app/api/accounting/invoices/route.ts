import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAccountingAccess } from "@/lib/accounting/auth-guard";
import { getAccountIdByCode, postBalancedJournalEntry } from "@/lib/accounting/ledger-engine";
import { generateInvoicePdfBuffer } from "@/lib/accounting/pdf-documents";
import { sendEmail } from "@/lib/email/dispatcher";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { denied } = await requireAccountingAccess(false);
    if (denied) return denied;

    const [invoices, payments, crmClients] = await Promise.all([
      prisma.erpInvoice.findMany({
        orderBy: { createdAt: "desc" },
        include: { lines: true, payments: true },
        take: 100,
      }),
      prisma.customerPayment.findMany({
        orderBy: { paymentDate: "desc" },
        take: 100,
      }),
      prisma.crmClient.findMany({
        select: { id: true, name: true, email: true, company: true, phone: true },
        orderBy: { name: "asc" },
        take: 200,
      }),
    ]);

    return NextResponse.json({ invoices, payments, crmClients });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load invoices & payments" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, canApprove, denied } = await requireAccountingAccess(false);
    if (denied || !user) return denied!;

    const body = await req.json();
    const action = String(body.action || "create_invoice");

    if (action === "approve_invoice") {
      if (!canApprove) {
        return NextResponse.json(
          { error: "Forbidden: Only the Account Manager can approve and post invoices." },
          { status: 403 }
        );
      }
      const invoice = await prisma.erpInvoice.findUnique({
        where: { id: String(body.invoiceId || "") },
        include: { lines: true },
      });
      if (!invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
      if (invoice.journalEntryId) return NextResponse.json({ invoice });

      const glArId = await getAccountIdByCode("1100");
      const glRevId = await getAccountIdByCode("4000");
      const glVatId = await getAccountIdByCode("2100");

      const journalLines = [
        { accountId: glArId, description: `Invoice ${invoice.invoiceNumber} (${invoice.customerName})`, debit: invoice.totalAmount + invoice.whtAmount, credit: 0 },
        { accountId: glRevId, description: `Revenue: ${invoice.invoiceNumber}`, debit: 0, credit: invoice.subtotal },
      ];
      if (invoice.vatAmount > 0) {
        journalLines.push({ accountId: glVatId, description: `VAT ${invoice.vatRate}% on ${invoice.invoiceNumber}`, debit: 0, credit: invoice.vatAmount });
      }
      if (invoice.whtAmount > 0) {
        const glWhtId = await getAccountIdByCode("2110");
        journalLines.push({ accountId: glWhtId, description: `WHT Credit on ${invoice.invoiceNumber}`, debit: 0, credit: invoice.whtAmount });
      }

      const journal = await postBalancedJournalEntry({
        memo: `Approved Invoice ${invoice.invoiceNumber} — ${invoice.customerName}`,
        reference: invoice.invoiceNumber,
        sourceType: "INVOICE",
        createdBy: invoice.createdBy || user.fullName,
        approvedBy: user.fullName,
        lines: journalLines,
      });

      const updated = await prisma.erpInvoice.update({
        where: { id: invoice.id },
        data: { status: invoice.customerEmail ? "SENT" : "APPROVED", journalEntryId: journal.id },
        include: { lines: true },
      });

      if (updated.customerEmail) {
        const pdfBuffer = await generateInvoicePdfBuffer(updated);
        await sendEmail({
          to: updated.customerEmail,
          subject: `Invoice ${updated.invoiceNumber} from Dexta Africa Limited`,
          html: `<p>Dear <strong>${updated.customerName}</strong>,</p><p>Please find attached Tax Invoice <strong>${updated.invoiceNumber}</strong> for <strong>${updated.currency} ${updated.totalAmount.toLocaleString()}</strong>.</p>`,
          attachments: [{ filename: `${updated.invoiceNumber}.pdf`, content: pdfBuffer, contentType: "application/pdf" }],
        }).catch(() => {});
      }

      return NextResponse.json({ invoice: updated });
    }

    if (action === "create_invoice") {
      const customerName = String(body.customerName || "").trim();
      const customerEmail = body.customerEmail ? String(body.customerEmail).trim() : null;
      const currency = String(body.currency || "NGN").trim().toUpperCase();
      const vatRate = Number(body.vatRate ?? 7.5);
      const whtRate = Number(body.whtRate ?? 0);
      const rawLines = Array.isArray(body.lines) ? body.lines : [];

      if (!customerName || rawLines.length === 0) {
        return NextResponse.json(
          { error: "Customer name and at least one invoice line item are required." },
          { status: 400 }
        );
      }

      const lines = rawLines.map((l: any) => {
        const quantity = Math.max(0.01, Number(l.quantity || 1));
        const unitPrice = Math.max(0, Number(l.unitPrice || 0));
        return {
          itemId: l.itemId ? String(l.itemId) : null,
          description: String(l.description || "Consulting / Project Services").trim(),
          quantity,
          unitPrice,
          lineTotal: Math.round(quantity * unitPrice * 100) / 100,
        };
      });

      const subtotal = Math.round(lines.reduce((s: number, l: any) => s + l.lineTotal, 0) * 100) / 100;
      const vatAmount = Math.round(subtotal * (vatRate / 100) * 100) / 100;
      const whtAmount = Math.round(subtotal * (whtRate / 100) * 100) / 100;
      const totalAmount = Math.round((subtotal + vatAmount - whtAmount) * 100) / 100;
      const invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

      let journalId: string | null = null;
      if (canApprove) {
        const glArId = await getAccountIdByCode("1100");
        const glRevId = await getAccountIdByCode("4000");
        const glVatId = await getAccountIdByCode("2100");

        const journalLines = [
          { accountId: glArId, description: `Invoice ${invoiceNumber} (${customerName})`, debit: totalAmount + whtAmount, credit: 0 },
          { accountId: glRevId, description: `Revenue: ${invoiceNumber}`, debit: 0, credit: subtotal },
        ];
        if (vatAmount > 0) {
          journalLines.push({ accountId: glVatId, description: `VAT ${vatRate}% on ${invoiceNumber}`, debit: 0, credit: vatAmount });
        }
        if (whtAmount > 0) {
          const glWhtId = await getAccountIdByCode("2110");
          journalLines.push({ accountId: glWhtId, description: `WHT Credit on ${invoiceNumber}`, debit: 0, credit: whtAmount });
        }

        const journal = await postBalancedJournalEntry({
          memo: `Customer Invoice ${invoiceNumber} — ${customerName}`,
          reference: invoiceNumber,
          sourceType: "INVOICE",
          createdBy: user.fullName,
          lines: journalLines,
        });
        journalId = journal.id;
      }

      const invoice = await prisma.erpInvoice.create({
        data: {
          invoiceNumber,
          crmClientId: body.crmClientId ? String(body.crmClientId) : null,
          customerName,
          customerEmail,
          dueDate: body.dueDate ? new Date(body.dueDate) : new Date(Date.now() + 14 * 86400000),
          currency,
          subtotal,
          vatRate,
          vatAmount,
          whtRate,
          whtAmount,
          totalAmount,
          amountPaid: 0,
          balanceDue: totalAmount,
          status: canApprove && body.sendEmail && customerEmail ? "SENT" : "DRAFT",
          notes: body.notes ? String(body.notes) : null,
          journalEntryId: journalId,
          createdBy: user.fullName,
          lines: { create: lines },
        },
        include: { lines: true },
      });

      if (canApprove && body.sendEmail && customerEmail) {
        const pdfBuffer = await generateInvoicePdfBuffer(invoice);
        await sendEmail({
          to: customerEmail,
          subject: `Invoice ${invoice.invoiceNumber} from Dexta Africa Limited`,
          html: `<p>Dear <strong>${customerName}</strong>,</p><p>Please find attached Tax Invoice <strong>${invoice.invoiceNumber}</strong> for <strong>${currency} ${totalAmount.toLocaleString()}</strong>, due on ${new Date(invoice.dueDate).toLocaleDateString()}.</p><p>Thank you for your business.</p>`,
          attachments: [{ filename: `${invoice.invoiceNumber}.pdf`, content: pdfBuffer, contentType: "application/pdf" }],
        }).catch(() => {});
      }

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "CREATE_ERP_INVOICE",
        entity: "ErpInvoice",
        entityId: invoice.id,
        metadata: { invoiceNumber, customerName, totalAmount },
      });

      return NextResponse.json({ invoice }, { status: 201 });
    }

    if (action === "record_payment") {
      if (!canApprove) {
        return NextResponse.json(
          { error: "Forbidden: Only the Account Manager can record and post customer payment receipts." },
          { status: 403 }
        );
      }
      const invoiceId = String(body.invoiceId || "");
      const amount = Math.max(0.01, Number(body.amount || 0));
      const bankAccountId = body.bankAccountId ? String(body.bankAccountId) : null;
      const method = String(body.method || "BANK_TRANSFER").toUpperCase();
      const reference = body.reference ? String(body.reference).trim() : null;

      const invoice = await prisma.erpInvoice.findUnique({ where: { id: invoiceId } });
      if (!invoice) {
        return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
      }

      const appliedAmount = Math.min(amount, invoice.balanceDue);
      const receiptNumber = `RCPT-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

      const glBankId = await getAccountIdByCode("1020");
      const glArId = await getAccountIdByCode("1100");

      const journal = await postBalancedJournalEntry({
        memo: `Customer Payment ${receiptNumber} for ${invoice.invoiceNumber}`,
        reference: reference || receiptNumber,
        sourceType: "CUSTOMER_PAYMENT",
        sourceId: invoice.id,
        createdBy: user.fullName,
        lines: [
          { accountId: glBankId, description: `Receipt ${receiptNumber} (${invoice.customerName})`, debit: appliedAmount, credit: 0 },
          { accountId: glArId, description: `Settle AR ${invoice.invoiceNumber}`, debit: 0, credit: appliedAmount },
        ],
      });

      const newPaid = Math.round((invoice.amountPaid + appliedAmount) * 100) / 100;
      const newBalance = Math.max(0, Math.round((invoice.totalAmount - newPaid) * 100) / 100);
      const newStatus = newBalance <= 0.01 ? "PAID" : "PARTIAL";

      const [payment] = await prisma.$transaction([
        prisma.customerPayment.create({
          data: {
            receiptNumber,
            invoiceId: invoice.id,
            bankAccountId,
            customerName: invoice.customerName,
            customerEmail: invoice.customerEmail,
            amount: appliedAmount,
            method,
            reference: reference || receiptNumber,
            journalEntryId: journal.id,
            createdBy: user.fullName,
          },
        }),
        prisma.erpInvoice.update({
          where: { id: invoice.id },
          data: { amountPaid: newPaid, balanceDue: newBalance, status: newStatus },
        }),
        ...(bankAccountId
          ? [
              prisma.bankAccount.update({
                where: { id: bankAccountId },
                data: { currentBalance: { increment: appliedAmount } },
              }),
            ]
          : []),
      ]);

      if (invoice.customerEmail) {
        await sendEmail({
          to: invoice.customerEmail,
          subject: `Payment Receipt ${receiptNumber} — Dexta Africa Limited`,
          html: `<p>Dear <strong>${invoice.customerName}</strong>,</p><p>We have received your payment of <strong>${invoice.currency} ${appliedAmount.toLocaleString()}</strong> against Invoice <strong>${invoice.invoiceNumber}</strong> (Receipt: ${receiptNumber}).</p><p>Remaining Balance: <strong>${invoice.currency} ${newBalance.toLocaleString()}</strong>.</p>`,
        }).catch(() => {});
      }

      return NextResponse.json({ payment }, { status: 201 });
    }

    if (action === "send_invoice_email") {
      const invoice = await prisma.erpInvoice.findUnique({
        where: { id: String(body.invoiceId || "") },
        include: { lines: true },
      });
      if (!invoice || !invoice.customerEmail) {
        return NextResponse.json({ error: "Invoice or customer email not found." }, { status: 400 });
      }
      const pdfBuffer = await generateInvoicePdfBuffer(invoice);
      const res = await sendEmail({
        to: invoice.customerEmail,
        subject: `Invoice ${invoice.invoiceNumber} from Dexta Africa Limited`,
        html: `<p>Dear <strong>${invoice.customerName}</strong>,</p><p>Please find attached Tax Invoice <strong>${invoice.invoiceNumber}</strong> for <strong>${invoice.currency} ${invoice.totalAmount.toLocaleString()}</strong>.</p>`,
        attachments: [{ filename: `${invoice.invoiceNumber}.pdf`, content: pdfBuffer, contentType: "application/pdf" }],
      });
      if (invoice.status === "DRAFT") {
        await prisma.erpInvoice.update({ where: { id: invoice.id }, data: { status: "SENT" } });
      }
      return NextResponse.json({ sent: res.success, error: res.error });
    }

    return NextResponse.json({ error: "Unsupported invoice action" }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invoice operation failed" },
      { status: 500 }
    );
  }
}
