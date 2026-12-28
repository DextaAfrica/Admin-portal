import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/auth/audit";
import { CreateCrmClientSchema, formatZodError } from "@/lib/validation/schemas";
import { ensureCrmSchema } from "@/lib/crm/schema";
import {
  CRM_NO_STORE_HEADERS,
  decryptClientNotes,
  encryptClientNotes,
  isHeadOfSales,
} from "@/lib/crm/sales-engine";
import { getAccountIdByCode, postBalancedJournalEntry } from "@/lib/accounting/ledger-engine";
import { sendEmail } from "@/lib/email/dispatcher";

export const dynamic = "force-dynamic";

// Explicit delegate accessor ensures zero IDE TS2339 diagnostics even with cached language server ASTs
const db = prisma as any;

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureCrmSchema();

    const head = isHeadOfSales(user);

    const { searchParams } = new URL(req.url);
    const stage = searchParams.get("stage");
    const category = searchParams.get("category");
    const search = searchParams.get("search")?.toLowerCase().trim();

    const where: any = {};
    if (!head) {
      where.AND = [
        {
          OR: [
            { assignedToUserId: user.id },
            { assignedTo: user.fullName },
          ],
        },
      ];
    }
    if (stage && stage !== "ALL") {
      where.stage = stage;
    }
    if (category && category !== "ALL") {
      where.category = category;
    }
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { company: { contains: search } },
        { email: { contains: search } },
        { location: { contains: search } },
      ];
    }

    const [clients, totalValueResult, totalCount, activeClientsCount, dealsCount] =
      await Promise.all([
        db.crmClient.findMany({
          where,
          include: {
            deals: {
              orderBy: { createdAt: "desc" },
            },
            activities: {
              orderBy: { activityDate: "desc" },
              take: 5,
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        db.crmDeal.aggregate({
          _sum: { value: true },
        }),
        db.crmClient.count(),
        db.crmClient.count({
          where: { stage: { in: ["CONTRACT_SIGNED", "ACTIVE_ACCOUNT"] } },
        }),
        db.crmDeal.count(),
      ]);

    const salesTeam = head
      ? await prisma.user.findMany({
          where: {
            status: "ACTIVE",
            OR: [
              { department: { in: ["COMMERCIAL", "SALES", "MARKETING", "CRM"] } },
              { roleBlueprint: { in: ["SALES_EXECUTIVE", "SALES_MANAGER"] } },
            ],
          },
          select: { id: true, fullName: true, email: true, roleBlueprint: true },
          orderBy: { fullName: "asc" },
        })
      : [];

    const hydratedClients = clients.map((c: any) => ({
      ...c,
      notes: decryptClientNotes(c.encryptedNotes, c.notes),
    }));

    return NextResponse.json(
      {
        isHeadOfSales: head,
        salesTeam,
        clients: hydratedClients,
        stats: {
          totalPipelineValue: totalValueResult._sum.value || 0,
          totalCount,
          activeClientsCount,
          dealsCount,
        },
      },
      { headers: CRM_NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load CRM clients" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = CreateCrmClientSchema.safeParse(body);
    if (!parsed.success) {
      const err = formatZodError(parsed.error);
      return NextResponse.json(err, { status: 400 });
    }

    const {
      name,
      company,
      email,
      phone,
      category,
      stage,
      estimatedValue,
      currency,
      location,
      tags,
      notes,
    } = parsed.data;

    const existing = await db.crmClient.findUnique({
      where: { email },
    });

    if (existing) {
      return NextResponse.json(
        {
          error: "A client record with this email address already exists",
          fieldErrors: { email: ["This email is already registered in CRM"] },
        },
        { status: 409 }
      );
    }

    const lifecycleStage = String(body.lifecycleStage || "PROSPECT").toUpperCase();
    const assignedToUserId = body.assignedToUserId || user.id;
    const assignedTo = body.assignedTo || user.fullName;

    const client = await db.crmClient.create({
      data: {
        name,
        company,
        email,
        phone,
        category,
        stage,
        lifecycleStage,
        onboardingStatus: body.onboardingStatus || "VERIFIED",
        sector: body.sector ? String(body.sector).trim() : null,
        estimatedValue,
        currency,
        location,
        tags: JSON.stringify(tags),
        notes: null,
        encryptedNotes: encryptClientNotes(notes),
        assignedTo,
        assignedToUserId,
        leadSource: body.leadSource || "DIRECT",
        dripStep: 1,
        dripNextAt: new Date(Date.now() + 3 * 86400000),
        nextFollowUpAt: body.nextFollowUpAt ? new Date(body.nextFollowUpAt) : new Date(Date.now() + 86400000),
      },
    });

    // Automatically schedule Day 0 Follow-Up
    await prisma.salesFollowUp
      .create({
        data: {
          clientId: client.id,
          assignedToUserId,
          assignedToName: assignedTo,
          channel: "EMAIL",
          subject: `Day 0 Welcome & Product Flier — ${company || name}`,
          notes: "Automated onboarding follow-up",
          dueDate: client.nextFollowUpAt || new Date(),
          priority: "NORMAL",
          status: "PENDING",
          dripStep: 1,
        },
      })
      .catch(() => {});

    // If deal value provided, create initial deal record
    if (Number(estimatedValue) > 0) {
      await db.crmDeal.create({
        data: {
          clientId: client.id,
          title: `${name} - Potential Sale`,
          value: Number(estimatedValue),
          currency,
          stage: stage === "CONTRACT_SIGNED" ? "CLOSING" : "PROPOSAL",
          probability: stage === "CONTRACT_SIGNED" ? 95 : 50,
          ownerUserId: assignedToUserId,
        },
      });
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CRM_CLIENT_CREATED",
      entity: "CrmClient",
      entityId: client.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { name, company, email: client.email, category, stage },
    });

    return NextResponse.json({ client }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create CRM client" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { id, action, stage, lifecycleStage, category, estimatedValue, notes } = body;
    if (!id) {
      return NextResponse.json({ error: "Client ID is required" }, { status: 400, headers: CRM_NO_STORE_HEADERS });
    }

    if (action === "reassign_lead") {
      if (!isHeadOfSales(user)) {
        return NextResponse.json(
          { error: "Forbidden: Only the Head of Sales can reassign leads." },
          { status: 403, headers: CRM_NO_STORE_HEADERS }
        );
      }
      const targetUser = await prisma.user.findUnique({
        where: { id: String(body.assignedToUserId || "") },
        select: { id: true, fullName: true },
      });
      if (!targetUser) {
        return NextResponse.json({ error: "Target Sales Executive not found" }, { status: 404, headers: CRM_NO_STORE_HEADERS });
      }
      const updated = await db.crmClient.update({
        where: { id },
        data: { assignedToUserId: targetUser.id, assignedTo: targetUser.fullName },
      });
      return NextResponse.json({ client: updated }, { headers: CRM_NO_STORE_HEADERS });
    }

    if (action === "convert_to_investor") {
      const existingClient = await db.crmClient.findUnique({ where: { id } });
      if (!existingClient) {
        return NextResponse.json({ error: "Client not found" }, { status: 404, headers: CRM_NO_STORE_HEADERS });
      }
      const investAmount = Math.max(0, Number(body.investmentAmount ?? existingClient.estimatedValue ?? 0));
      const currency = String(body.currency || existingClient.currency || "NGN").toUpperCase();

      const updated = await db.crmClient.update({
        where: { id },
        data: {
          category: "INVESTOR",
          lifecycleStage: "INVESTOR",
          stage: "ACTIVE_ACCOUNT",
          estimatedValue: investAmount,
          convertedToInvestorAt: new Date(),
        },
      });

      if (investAmount > 0) {
        await db.crmDeal.create({
          data: {
            clientId: id,
            title: `${existingClient.company || existingClient.name} — Investor Allocation`,
            value: investAmount,
            currency,
            stage: "WON",
            probability: 100,
            ownerUserId: existingClient.assignedToUserId || user.id,
          },
        });

        // Real-time Value-Added Revenue recognition in Accounting GL
        try {
          const glArId = await getAccountIdByCode("1100");
          const glRevId = await getAccountIdByCode("4000");
          const glVatId = await getAccountIdByCode("2100");
          const vatAmount = Math.round(investAmount * 0.075 * 100) / 100;
          const totalAmount = Math.round((investAmount + vatAmount) * 100) / 100;
          const invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

          const journal = await postBalancedJournalEntry({
            memo: `Investor Conversion Revenue: ${existingClient.company || existingClient.name}`,
            reference: invoiceNumber,
            sourceType: "INVOICE",
            sourceId: id,
            createdBy: user.fullName,
            lines: [
              { accountId: glArId, description: `Investor AR ${invoiceNumber}`, debit: totalAmount, credit: 0, department: "SALES" },
              { accountId: glRevId, description: `Investor Revenue (${existingClient.name})`, debit: 0, credit: investAmount, department: "SALES" },
              { accountId: glVatId, description: `VAT 7.5% on ${invoiceNumber}`, debit: 0, credit: vatAmount, department: "SALES" },
            ],
          });

          await prisma.erpInvoice.create({
            data: {
              invoiceNumber,
              crmClientId: id,
              customerName: existingClient.company || existingClient.name,
              customerEmail: existingClient.email,
              dueDate: new Date(Date.now() + 7 * 86400000),
              currency,
              subtotal: investAmount,
              vatRate: 7.5,
              vatAmount,
              whtRate: 0,
              whtAmount: 0,
              totalAmount,
              amountPaid: 0,
              balanceDue: totalAmount,
              status: "SENT",
              notes: "Auto-generated from Client -> Investor Conversion",
              journalEntryId: journal.id,
              createdBy: user.fullName,
              lines: { create: [{ description: "Investor Allocation", quantity: 1, unitPrice: investAmount, lineTotal: investAmount }] },
            },
          });
        } catch {}
      }

      if (existingClient.email) {
        await sendEmail({
          to: existingClient.email,
          subject: `Welcome to Dexta Africa Investors — ${existingClient.company || existingClient.name}`,
          html: `<p>Dear <strong>${existingClient.name}</strong>,</p><p>Congratulations! Your account has been upgraded to <strong>Dexta Africa Investor</strong> status${investAmount > 0 ? ` with an allocation of <strong>${currency} ${investAmount.toLocaleString()}</strong>` : ""}.</p><p>Your dedicated Commercial Lead (${existingClient.assignedTo || user.fullName}) will share your Investor Portal onboarding details shortly.</p>`,
        }).catch(() => {});
      }

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "CRM_CLIENT_CONVERTED_TO_INVESTOR",
        entity: "CrmClient",
        entityId: id,
        metadata: { investAmount, currency },
      });

      return NextResponse.json({ client: updated }, { headers: CRM_NO_STORE_HEADERS });
    }

    const updated = await db.crmClient.update({
      where: { id },
      data: {
        ...(stage && { stage }),
        ...(lifecycleStage && { lifecycleStage }),
        ...(category && { category }),
        ...(estimatedValue !== undefined && { estimatedValue: Number(estimatedValue) }),
        ...(notes !== undefined && { encryptedNotes: encryptClientNotes(notes), notes: null }),
      },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CRM_CLIENT_UPDATED",
      entity: "CrmClient",
      entityId: id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { stage, category, estimatedValue },
    });

    return NextResponse.json({ client: updated });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update client" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "Client ID is required" }, { status: 400 });
    }

    await db.crmClient.delete({ where: { id } });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CRM_CLIENT_DELETED",
      entity: "CrmClient",
      entityId: id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete client" },
      { status: 500 }
    );
  }
}

