import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAccountingAccess } from "@/lib/accounting/auth-guard";
import { getAccountIdByCode, postBalancedJournalEntry } from "@/lib/accounting/ledger-engine";
import { sendEmail } from "@/lib/email/dispatcher";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { denied } = await requireAccountingAccess(false);
    if (denied) return denied;

    const [expenses, vendors, vendorBills, vendorPayments] = await Promise.all([
      prisma.erpExpense.findMany({ orderBy: { expenseDate: "desc" }, take: 100 }),
      prisma.erpVendor.findMany({ orderBy: { name: "asc" } }),
      prisma.vendorBill.findMany({
        orderBy: { issueDate: "desc" },
        include: { vendor: { select: { name: true, email: true, whtRate: true } } },
        take: 100,
      }),
      prisma.vendorPayment.findMany({ orderBy: { paymentDate: "desc" }, take: 100 }),
    ]);

    return NextResponse.json({ expenses, vendors, vendorBills, vendorPayments });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load expenses and vendors" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, canApprove, denied } = await requireAccountingAccess(false);
    if (denied || !user) return denied!;

    const body = await req.json();
    const action = String(body.action || "");

    if (action === "create_expense") {
      const title = String(body.title || "").trim();
      const amount = Math.max(0.01, Number(body.amount || 0));
      const category = String(body.category || "OPERATIONS").toUpperCase();
      const department = String(body.department || user.department || "OPERATIONS").toUpperCase();
      const bankAccountId = body.bankAccountId ? String(body.bankAccountId) : null;
      const autoPost = canApprove && Boolean(body.autoPost);

      if (!title || amount <= 0) {
        return NextResponse.json({ error: "Expense title and positive amount are required." }, { status: 400 });
      }

      const expenseNumber = `EXP-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
      let journalEntryId: string | null = null;

      if (autoPost) {
        const glExpId = await getAccountIdByCode("6000");
        const glBankId = await getAccountIdByCode("1020");
        const journal = await postBalancedJournalEntry({
          memo: `Expense ${expenseNumber}: ${title}`,
          reference: expenseNumber,
          sourceType: "EXPENSE",
          createdBy: user.fullName,
          lines: [
            { accountId: glExpId, description: title, debit: amount, credit: 0, department },
            { accountId: glBankId, description: `Paid ${expenseNumber}`, debit: 0, credit: amount, department },
          ],
        });
        journalEntryId = journal.id;

        if (bankAccountId) {
          await prisma.bankAccount.update({
            where: { id: bankAccountId },
            data: { currentBalance: { decrement: amount } },
          });
        }
      }

      const expense = await prisma.erpExpense.create({
        data: {
          expenseNumber,
          title,
          category,
          department,
          bankAccountId,
          amount,
          vatAmount: Number(body.vatAmount || 0),
          expenseDate: body.expenseDate ? new Date(body.expenseDate) : new Date(),
          vendorName: body.vendorName ? String(body.vendorName) : null,
          notes: body.notes ? String(body.notes) : null,
          status: autoPost ? "PAID" : "PENDING",
          submittedBy: user.fullName,
          approvedBy: autoPost ? user.fullName : null,
          journalEntryId,
        },
      });

      return NextResponse.json({ expense }, { status: 201 });
    }

    if (action === "approve_pay_expense") {
      if (!canApprove) {
        return NextResponse.json(
          { error: "Forbidden: Only the Account Manager can approve and disburse expenses." },
          { status: 403 }
        );
      }
      const expense = await prisma.erpExpense.findUnique({ where: { id: String(body.expenseId || "") } });
      if (!expense) return NextResponse.json({ error: "Expense not found." }, { status: 404 });
      if (expense.status === "PAID") return NextResponse.json({ expense });

      const glExpId = await getAccountIdByCode("6000");
      const glBankId = await getAccountIdByCode("1020");
      const journal = await postBalancedJournalEntry({
        memo: `Approved Expense ${expense.expenseNumber}: ${expense.title}`,
        reference: expense.expenseNumber,
        sourceType: "EXPENSE",
        sourceId: expense.id,
        createdBy: user.fullName,
        lines: [
          { accountId: glExpId, description: expense.title, debit: expense.amount, credit: 0, department: expense.department },
          { accountId: glBankId, description: `Disbursement ${expense.expenseNumber}`, debit: 0, credit: expense.amount, department: expense.department },
        ],
      });

      const updated = await prisma.erpExpense.update({
        where: { id: expense.id },
        data: { status: "PAID", approvedBy: user.fullName, journalEntryId: journal.id },
      });
      if (expense.bankAccountId) {
        await prisma.bankAccount.update({
          where: { id: expense.bankAccountId },
          data: { currentBalance: { decrement: expense.amount } },
        });
      }
      return NextResponse.json({ expense: updated });
    }

    if (action === "create_vendor") {
      const name = String(body.name || "").trim();
      if (!name) return NextResponse.json({ error: "Vendor name is required." }, { status: 400 });
      const vendorCode = `VND-${Math.floor(1000 + Math.random() * 9000)}`;
      const vendor = await prisma.erpVendor.create({
        data: {
          vendorCode,
          name,
          email: body.email ? String(body.email).trim() : null,
          phone: body.phone ? String(body.phone).trim() : null,
          tin: body.tin ? String(body.tin).trim() : null,
          whtRate: Number(body.whtRate ?? 5),
          bankName: body.bankName ? String(body.bankName).trim() : null,
          bankAccountNumber: body.bankAccountNumber ? String(body.bankAccountNumber).trim() : null,
        },
      });
      return NextResponse.json({ vendor }, { status: 201 });
    }

    if (action === "create_vendor_bill") {
      const vendorId = String(body.vendorId || "");
      const description = String(body.description || "").trim();
      const subtotal = Math.max(0.01, Number(body.subtotal || 0));
      const vatAmount = Math.max(0, Number(body.vatAmount || 0));

      const vendor = await prisma.erpVendor.findUnique({ where: { id: vendorId } });
      if (!vendor || !description) {
        return NextResponse.json({ error: "Vendor and bill description are required." }, { status: 400 });
      }

      const whtDeducted = Math.round(subtotal * ((vendor.whtRate || 0) / 100) * 100) / 100;
      const totalAmount = Math.round((subtotal + vatAmount - whtDeducted) * 100) / 100;
      const billNumber = `BILL-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

      let journalId: string | null = null;
      if (canApprove) {
        const glExpId = await getAccountIdByCode("5000");
        const glApId = await getAccountIdByCode("2000");
        const glWhtId = await getAccountIdByCode("2110");

        const lines = [
          { accountId: glExpId, description: `${billNumber}: ${description}`, debit: subtotal + vatAmount, credit: 0 },
          { accountId: glApId, description: `Payable to ${vendor.name}`, debit: 0, credit: totalAmount },
        ];
        if (whtDeducted > 0) {
          lines.push({ accountId: glWhtId, description: `WHT (${vendor.whtRate}%) on ${billNumber}`, debit: 0, credit: whtDeducted });
        }

        const journal = await postBalancedJournalEntry({
          memo: `Vendor Bill ${billNumber} — ${vendor.name}`,
          reference: billNumber,
          sourceType: "VENDOR_BILL",
          createdBy: user.fullName,
          lines,
        });
        journalId = journal.id;
      }

      const bill = await prisma.vendorBill.create({
        data: {
          billNumber,
          vendorId: vendor.id,
          dueDate: body.dueDate ? new Date(body.dueDate) : new Date(Date.now() + 30 * 86400000),
          description,
          subtotal,
          vatAmount,
          whtDeducted,
          totalAmount,
          amountPaid: 0,
          balanceDue: totalAmount,
          status: canApprove ? "APPROVED" : "DRAFT",
          journalEntryId: journalId,
        },
      });

      return NextResponse.json({ bill }, { status: 201 });
    }

    if (action === "pay_vendor_bill") {
      if (!canApprove) {
        return NextResponse.json(
          { error: "Forbidden: Only the Account Manager can approve vendor payouts." },
          { status: 403 }
        );
      }
      const billId = String(body.billId || "");
      const amount = Math.max(0.01, Number(body.amount || 0));
      const bankAccountId = body.bankAccountId ? String(body.bankAccountId) : null;

      const bill = await prisma.vendorBill.findUnique({
        where: { id: billId },
        include: { vendor: true },
      });
      if (!bill) return NextResponse.json({ error: "Vendor bill not found." }, { status: 404 });

      const payAmt = Math.min(amount, bill.balanceDue);
      const paymentNumber = `VPAY-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

      const glApId = await getAccountIdByCode("2000");
      const glBankId = await getAccountIdByCode("1020");

      const journal = await postBalancedJournalEntry({
        memo: `Vendor Payment ${paymentNumber} for ${bill.billNumber}`,
        reference: paymentNumber,
        sourceType: "VENDOR_PAYMENT",
        sourceId: bill.id,
        createdBy: user.fullName,
        lines: [
          { accountId: glApId, description: `Settle AP ${bill.billNumber}`, debit: payAmt, credit: 0 },
          { accountId: glBankId, description: `Bank payout ${paymentNumber}`, debit: 0, credit: payAmt },
        ],
      });

      const newPaid = Math.round((bill.amountPaid + payAmt) * 100) / 100;
      const newBalance = Math.max(0, Math.round((bill.totalAmount - newPaid) * 100) / 100);

      const [payment] = await prisma.$transaction([
        prisma.vendorPayment.create({
          data: {
            paymentNumber,
            vendorBillId: bill.id,
            bankAccountId,
            amount: payAmt,
            reference: paymentNumber,
            journalEntryId: journal.id,
            createdBy: user.fullName,
          },
        }),
        prisma.vendorBill.update({
          where: { id: bill.id },
          data: { amountPaid: newPaid, balanceDue: newBalance, status: newBalance <= 0.01 ? "PAID" : "PARTIAL" },
        }),
        ...(bankAccountId
          ? [
              prisma.bankAccount.update({
                where: { id: bankAccountId },
                data: { currentBalance: { decrement: payAmt } },
              }),
            ]
          : []),
      ]);

      if (bill.vendor?.email) {
        await sendEmail({
          to: bill.vendor.email,
          subject: `Remittance Advice ${paymentNumber} — Dexta Africa Limited`,
          html: `<p>Dear <strong>${bill.vendor.name}</strong>,</p><p>Payment <strong>${paymentNumber}</strong> of <strong>NGN ${payAmt.toLocaleString()}</strong> has been remitted for Bill <strong>${bill.billNumber}</strong>.</p>`,
        }).catch(() => {});
      }

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "VENDOR_BILL_PAYMENT",
        entity: "VendorBill",
        entityId: bill.id,
        metadata: { paymentNumber, payAmt },
      });

      return NextResponse.json({ payment }, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Operation failed" },
      { status: 500 }
    );
  }
}
