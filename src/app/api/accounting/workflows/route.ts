import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAccountingAccess } from "@/lib/accounting/auth-guard";
import { getAccountIdByCode, postBalancedJournalEntry } from "@/lib/accounting/ledger-engine";
import { sendEmail } from "@/lib/email/dispatcher";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { denied } = await requireAccountingAccess(true);
    if (denied) return denied;

    const [approvals, crmDeals, payrollRuns, syncedSettings, channels] = await Promise.all([
      prisma.interDeptApproval.findMany({
        where: {
          OR: [{ toDepartment: "FINANCE" }, { fromDepartment: "FINANCE" }],
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.crmDeal.findMany({
        where: { stage: { in: ["WON", "CLOSING", "DUE_DILIGENCE", "PROPOSAL"] } },
        include: { client: { select: { id: true, name: true, email: true, company: true } } },
        orderBy: { updatedAt: "desc" },
        take: 50,
      }),
      prisma.payrollRun.findMany({
        where: { status: { in: ["APPROVED_FOR_PAYMENT", "PAID", "PENDING_FINANCE_REVIEW"] } },
        orderBy: { createdAt: "desc" },
        take: 24,
      }),
      prisma.systemSetting.findMany({
        where: { key: { startsWith: "PAYROLL_GL_SYNC:" } },
        select: { key: true, value: true },
      }),
      prisma.internalChannel.findMany({
        where: { type: { in: ["GENERAL", "DEPARTMENT", "EXECUTIVE"] } },
        orderBy: { name: "asc" },
      }),
    ]);

    const syncedSet = new Set(syncedSettings.map((s) => s.key.replace(/^PAYROLL_GL_SYNC:/, "")));
    const payrollRunsWithSync = payrollRuns.map((r) => ({
      ...r,
      isSyncedToGl: syncedSet.has(r.id),
    }));

    return NextResponse.json({
      approvals,
      crmDeals,
      payrollRuns: payrollRunsWithSync,
      channels,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load accountant workflows" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = await requireAccountingAccess(true);
    if (denied || !user) return denied!;

    const body = await req.json();
    const action = String(body.action || "");

    if (action === "submit_payment_request") {
      const title = String(body.title || "").trim();
      const description = String(body.description || "").trim();
      const category = String(body.category || "BUDGET_DISBURSEMENT").toUpperCase();
      const amount = Math.max(0, Number(body.amount || 0));
      const priority = String(body.priority || "NORMAL").toUpperCase();

      if (!title || !description) {
        return NextResponse.json({ error: "Title and description are required." }, { status: 400 });
      }

      const ticketNumber = `APR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const approval = await prisma.interDeptApproval.create({
        data: {
          ticketNumber,
          title,
          description,
          category,
          fromDepartment: String(user.department || "OPERATIONS").toUpperCase(),
          toDepartment: "FINANCE",
          requesterId: user.id,
          requesterName: user.fullName,
          requesterEmail: user.email,
          priority,
          status: "PENDING",
          amount: amount > 0 ? amount : null,
          currency: String(body.currency || "NGN").toUpperCase(),
        },
      });

      await prisma.dashboardNotification
        .create({
          data: {
            title: `Payment Request ${ticketNumber}`,
            message: `${user.fullName} (${user.department}) requested ${amount > 0 ? `NGN ${amount.toLocaleString()}` : "approval"}: ${title}`,
            type: "APPROVAL",
            department: "FINANCE",
            link: "/accounting?tab=workflows",
          },
        })
        .catch(() => {});

      return NextResponse.json({ approval }, { status: 201 });
    }

    if (action === "decide_approval") {
      const id = String(body.id || "");
      const decision = String(body.decision || "").toUpperCase(); // APPROVE_AND_PAY | ESCALATE_MD | RETURN_QUERY
      const decisionNotes = body.decisionNotes ? String(body.decisionNotes).trim() : null;
      const bankAccountId = body.bankAccountId ? String(body.bankAccountId) : null;

      const approval = await prisma.interDeptApproval.findUnique({ where: { id } });
      if (!approval) {
        return NextResponse.json({ error: "Approval request not found." }, { status: 404 });
      }

      if (decision === "ESCALATE_MD") {
        const updated = await prisma.interDeptApproval.update({
          where: { id },
          data: {
            toDepartment: "EXECUTIVE",
            decisionNotes: decisionNotes || `Escalated to Executive/MD by ${user.fullName}`,
          },
        });
        await prisma.dashboardNotification
          .create({
            data: {
              title: `Escalated Request ${approval.ticketNumber}`,
              message: `${user.fullName} (Finance) escalated "${approval.title}" for Executive clearance.`,
              type: "APPROVAL",
              department: "EXECUTIVE",
              link: "/dashboard?tab=approvals",
            },
          })
          .catch(() => {});
        return NextResponse.json({ approval: updated });
      }

      if (decision === "RETURN_QUERY") {
        const updated = await prisma.interDeptApproval.update({
          where: { id },
          data: {
            status: "REJECTED",
            approvedById: user.id,
            approvedByName: user.fullName,
            decisionNotes: decisionNotes || "Returned by Accounts for clarification.",
            decidedAt: new Date(),
          },
        });
        if (approval.requesterEmail) {
          await sendEmail({
            to: approval.requesterEmail,
            subject: `Query on Request ${approval.ticketNumber} — Dexta Accounts`,
            html: `<p>Hello <strong>${approval.requesterName}</strong>,</p><p>Accounts has returned request <strong>${approval.ticketNumber} (${approval.title})</strong> with the following note:</p><p><em>${updated.decisionNotes}</em></p>`,
          }).catch(() => {});
        }
        return NextResponse.json({ approval: updated });
      }

      if (decision === "APPROVE_AND_PAY") {
        const payAmount = Number(approval.amount || 0);
        if (payAmount > 0) {
          const glExpId = await getAccountIdByCode("6000");
          const glBankId = await getAccountIdByCode("1020");
          await postBalancedJournalEntry({
            memo: `Approved Disbursement ${approval.ticketNumber}: ${approval.title}`,
            reference: approval.ticketNumber,
            sourceType: "EXPENSE",
            sourceId: approval.id,
            createdBy: user.fullName,
            lines: [
              { accountId: glExpId, description: approval.title, debit: payAmount, credit: 0, department: approval.fromDepartment },
              { accountId: glBankId, description: `Bank payout ${approval.ticketNumber}`, debit: 0, credit: payAmount, department: approval.fromDepartment },
            ],
          });
          if (bankAccountId) {
            await prisma.bankAccount
              .update({
                where: { id: bankAccountId },
                data: { currentBalance: { decrement: payAmount } },
              })
              .catch(() => {});
          }
        }

        const updated = await prisma.interDeptApproval.update({
          where: { id },
          data: {
            status: "APPROVED",
            approvedById: user.id,
            approvedByName: user.fullName,
            decisionNotes: decisionNotes || `Approved & posted to GL by ${user.fullName}`,
            decidedAt: new Date(),
          },
        });

        if (approval.requesterEmail) {
          await sendEmail({
            to: approval.requesterEmail,
            subject: `Approved & Disbursed: ${approval.ticketNumber}`,
            html: `<p>Hello <strong>${approval.requesterName}</strong>,</p><p>Your request <strong>${approval.ticketNumber} (${approval.title})</strong>${payAmount > 0 ? ` for <strong>${approval.currency} ${payAmount.toLocaleString()}</strong>` : ""} has been approved and posted to the General Ledger by ${user.fullName}.</p>`,
          }).catch(() => {});
        }

        await logAuditEvent({
          actorId: user.id,
          actorEmail: user.email,
          action: "FINANCE_APPROVE_DISBURSEMENT",
          entity: "InterDeptApproval",
          entityId: approval.id,
          metadata: { ticketNumber: approval.ticketNumber, payAmount },
        });

        return NextResponse.json({ approval: updated });
      }

      return NextResponse.json({ error: "Unsupported approval decision" }, { status: 400 });
    }

    if (action === "sync_payroll_to_gl") {
      const payrollRunId = String(body.payrollRunId || "");
      const bankAccountId = body.bankAccountId ? String(body.bankAccountId) : null;

      const existingSync = await prisma.systemSetting.findUnique({
        where: { key: `PAYROLL_GL_SYNC:${payrollRunId}` },
      });
      if (existingSync) {
        return NextResponse.json({ error: "This payroll run has already been posted to the General Ledger." }, { status: 400 });
      }

      const run = await prisma.payrollRun.findUnique({ where: { id: payrollRunId } });
      if (!run) return NextResponse.json({ error: "Payroll run not found." }, { status: 404 });

      const totalExpense = Math.round((run.totalGross + run.totalEmployerPension + run.totalNsitf) * 100) / 100;
      const statutoryPayable = Math.round((totalExpense - run.totalNet) * 100) / 100;

      if (totalExpense <= 0) {
        return NextResponse.json({ error: "Payroll run has zero total gross/cost." }, { status: 400 });
      }

      const glPayrollId = await getAccountIdByCode("6100");
      const glBankId = await getAccountIdByCode("1020");
      const glStatId = await getAccountIdByCode("2120");

      const lines = [
        { accountId: glPayrollId, description: `Payroll Cost (${run.title})`, debit: totalExpense, credit: 0, department: "HR" },
        { accountId: glBankId, description: `Net Salaries (${run.period})`, debit: 0, credit: Math.round(run.totalNet * 100) / 100, department: "HR" },
      ];
      if (statutoryPayable > 0) {
        lines.push({
          accountId: glStatId,
          description: `PAYE, Pension, NSITF, NHF & WHT (${run.period})`,
          debit: 0,
          credit: statutoryPayable,
          department: "HR",
        });
      }

      const journal = await postBalancedJournalEntry({
        memo: `HR Payroll GL Sync: ${run.title} (${run.period})`,
        reference: `PAY-${run.period}`,
        sourceType: "PAYROLL",
        sourceId: run.id,
        createdBy: user.fullName,
        lines,
      });

      if (bankAccountId && run.totalNet > 0) {
        await prisma.bankAccount
          .update({
            where: { id: bankAccountId },
            data: { currentBalance: { decrement: run.totalNet } },
          })
          .catch(() => {});
      }

      await prisma.systemSetting.create({
        data: {
          key: `PAYROLL_GL_SYNC:${run.id}`,
          value: JSON.stringify({ journalEntryId: journal.id, entryNumber: journal.entryNumber, syncedBy: user.email }),
          description: `Payroll Run ${run.period} posted to GL`,
        },
      });

      return NextResponse.json({ journal });
    }

    if (action === "convert_deal_to_invoice") {
      const dealId = String(body.dealId || "");
      const deal = await prisma.crmDeal.findUnique({
        where: { id: dealId },
        include: { client: true },
      });
      if (!deal) return NextResponse.json({ error: "CRM deal not found." }, { status: 404 });

      const vatRate = Number(body.vatRate ?? 7.5);
      const subtotal = Math.round(deal.value * 100) / 100;
      const vatAmount = Math.round(subtotal * (vatRate / 100) * 100) / 100;
      const totalAmount = Math.round((subtotal + vatAmount) * 100) / 100;
      const invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

      const glArId = await getAccountIdByCode("1100");
      const glRevId = await getAccountIdByCode("4000");
      const glVatId = await getAccountIdByCode("2100");

      const lines = [
        { accountId: glArId, description: `CRM Deal Invoice ${invoiceNumber}`, debit: totalAmount, credit: 0, department: "SALES" },
        { accountId: glRevId, description: deal.title, debit: 0, credit: subtotal, department: "SALES" },
      ];
      if (vatAmount > 0) {
        lines.push({ accountId: glVatId, description: `VAT ${vatRate}% on ${invoiceNumber}`, debit: 0, credit: vatAmount, department: "SALES" });
      }

      const journal = await postBalancedJournalEntry({
        memo: `CRM Deal Billing: ${deal.title} (${deal.client.name})`,
        reference: invoiceNumber,
        sourceType: "INVOICE",
        sourceId: deal.id,
        createdBy: user.fullName,
        lines,
      });

      const invoice = await prisma.erpInvoice.create({
        data: {
          invoiceNumber,
          crmClientId: deal.client.id,
          customerName: deal.client.company || deal.client.name,
          customerEmail: deal.client.email,
          dueDate: new Date(Date.now() + 14 * 86400000),
          currency: deal.currency || "NGN",
          subtotal,
          vatRate,
          vatAmount,
          whtRate: 0,
          whtAmount: 0,
          totalAmount,
          amountPaid: 0,
          balanceDue: totalAmount,
          status: "SENT",
          notes: `Converted from CRM Deal: ${deal.title}`,
          journalEntryId: journal.id,
          createdBy: user.fullName,
          lines: {
            create: [{ description: deal.title, quantity: 1, unitPrice: subtotal, lineTotal: subtotal }],
          },
        },
      });

      return NextResponse.json({ invoice }, { status: 201 });
    }

    if (action === "send_payment_reminder") {
      const invoice = await prisma.erpInvoice.findUnique({ where: { id: String(body.invoiceId || "") } });
      if (!invoice || !invoice.customerEmail) {
        return NextResponse.json({ error: "Invoice or customer email not found." }, { status: 400 });
      }
      const res = await sendEmail({
        to: invoice.customerEmail,
        subject: `Payment Reminder: Invoice ${invoice.invoiceNumber} (${invoice.currency} ${invoice.balanceDue.toLocaleString()})`,
        html: `<p>Dear <strong>${invoice.customerName}</strong>,</p><p>This is a friendly reminder that Invoice <strong>${invoice.invoiceNumber}</strong> has an outstanding balance of <strong>${invoice.currency} ${invoice.balanceDue.toLocaleString()}</strong> (Due Date: ${new Date(invoice.dueDate).toLocaleDateString()}).</p><p>Please let us know once remittance is completed.</p>`,
      });
      return NextResponse.json({ sent: res.success, error: res.error });
    }

    if (action === "dispatch_channel_message") {
      const channelId = String(body.channelId || "");
      const messageBody = String(body.message || "").trim();
      const priority = body.priority === "URGENT" ? "URGENT" : "NORMAL";
      if (!channelId || !messageBody) {
        return NextResponse.json({ error: "Channel and message are required." }, { status: 400 });
      }
      const msg = await prisma.internalMessage.create({
        data: {
          channelId,
          senderId: user.id,
          senderName: user.fullName,
          senderDepartment: String(user.department || "FINANCE").toUpperCase(),
          senderRole: String(user.role || "ADMIN").toUpperCase(),
          body: messageBody,
          priority,
        },
      });
      return NextResponse.json({ message: msg }, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported workflow action" }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Workflow operation failed" },
      { status: 500 }
    );
  }
}
