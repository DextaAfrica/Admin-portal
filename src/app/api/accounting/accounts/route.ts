import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAccountingAccess } from "@/lib/accounting/auth-guard";
import { computeFinancialStatements, ensureDefaultChartOfAccounts } from "@/lib/accounting/ledger-engine";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { denied } = await requireAccountingAccess(false);
    if (denied) return denied;

    await ensureDefaultChartOfAccounts();
    const [accounts, statements] = await Promise.all([
      prisma.glAccount.findMany({ orderBy: { code: "asc" } }),
      computeFinancialStatements(),
    ]);

    return NextResponse.json({ accounts, statements });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Chart of Accounts" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = await requireAccountingAccess(false);
    if (denied || !user) return denied!;

    const body = await req.json();
    const code = String(body.code || "").trim();
    const name = String(body.name || "").trim();
    const type = String(body.type || "").trim().toUpperCase();
    const subType = String(body.subType || "GENERAL").trim().toUpperCase();
    const currency = String(body.currency || "NGN").trim().toUpperCase();
    const description = body.description ? String(body.description).trim() : null;

    if (!code || !name || !["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"].includes(type)) {
      return NextResponse.json(
        { error: "Valid GL code, account name, and type (ASSET, LIABILITY, EQUITY, REVENUE, EXPENSE) are required." },
        { status: 400 }
      );
    }

    const account = await prisma.glAccount.create({
      data: { code, name, type, subType, currency, description, isSystem: false },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CREATE_GL_ACCOUNT",
      entity: "GlAccount",
      entityId: account.id,
      metadata: { code, name, type },
    });

    return NextResponse.json({ account }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create GL account" },
      { status: 500 }
    );
  }
}
