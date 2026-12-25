import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAccountingAccess } from "@/lib/accounting/auth-guard";
import {
  approveDraftJournalEntry,
  postBalancedJournalEntry,
  reverseJournalEntry,
} from "@/lib/accounting/ledger-engine";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { denied } = await requireAccountingAccess(false);
    if (denied) return denied;

    const entries = await prisma.journalEntry.findMany({
      orderBy: { entryDate: "desc" },
      take: 100,
      include: {
        lines: {
          include: {
            account: { select: { code: true, name: true, type: true } },
          },
        },
      },
    });

    return NextResponse.json({ entries });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load journal entries" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, canApprove, denied } = await requireAccountingAccess(false);
    if (denied || !user) return denied!;

    const body = await req.json();

    if (body.action === "approve" && body.entryId) {
      if (!canApprove) {
        return NextResponse.json(
          { error: "Forbidden: Only the Account Manager or Executive can approve and post journal entries." },
          { status: 403 }
        );
      }
      const posted = await approveDraftJournalEntry(String(body.entryId), user.fullName);
      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "APPROVE_POST_JOURNAL_ENTRY",
        entity: "JournalEntry",
        entityId: posted.id,
        metadata: { entryNumber: posted.entryNumber, totalDebit: posted.totalDebit },
      });
      return NextResponse.json({ entry: posted });
    }

    if (body.action === "reject" && body.entryId) {
      if (!canApprove) {
        return NextResponse.json(
          { error: "Forbidden: Only the Account Manager can return or reject draft entries." },
          { status: 403 }
        );
      }
      await prisma.journalEntry.deleteMany({
        where: { id: String(body.entryId), status: "DRAFT" },
      });
      return NextResponse.json({ rejected: true });
    }

    if (body.action === "reverse" && body.entryId) {
      if (!canApprove) {
        return NextResponse.json(
          { error: "Forbidden: Only the Account Manager can reverse posted journal entries." },
          { status: 403 }
        );
      }
      const reversal = await reverseJournalEntry(String(body.entryId), user.fullName);
      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "REVERSE_JOURNAL_ENTRY",
        entity: "JournalEntry",
        entityId: String(body.entryId),
        metadata: { reversalId: reversal.id, reversalNumber: reversal.entryNumber },
      });
      return NextResponse.json({ entry: reversal });
    }

    const asDraft = !canApprove;
    const entry = await postBalancedJournalEntry({
      memo: String(body.memo || "Manual Journal Entry").trim(),
      reference: body.reference ? String(body.reference).trim() : undefined,
      entryDate: body.entryDate ? new Date(body.entryDate) : new Date(),
      sourceType: "MANUAL",
      createdBy: user.fullName,
      approvedBy: canApprove ? user.fullName : undefined,
      asDraft,
      lines: Array.isArray(body.lines) ? body.lines : [],
    });

    if (asDraft) {
      await prisma.dashboardNotification
        .create({
          data: {
            title: `Journal Draft ${entry.entryNumber}`,
            message: `${user.fullName} submitted a journal entry (${entry.memo}) awaiting Account Manager approval.`,
            type: "APPROVAL_REQUEST",
            department: "FINANCE",
            link: "/accounting?view=overview",
          },
        })
        .catch(() => {});
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: asDraft ? "SUBMIT_DRAFT_JOURNAL_ENTRY" : "POST_JOURNAL_ENTRY",
      entity: "JournalEntry",
      entityId: entry.id,
      metadata: { entryNumber: entry.entryNumber, totalDebit: entry.totalDebit, status: entry.status },
    });

    return NextResponse.json({ entry }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to post journal entry" },
      { status: 400 }
    );
  }
}
