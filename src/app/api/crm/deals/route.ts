import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureCrmSchema } from "@/lib/crm/schema";
import { requireDepartmentAccess } from "@/lib/auth/api-guard";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const denied = requireDepartmentAccess(
      user,
      ["CRM", "SALES", "MARKETING", "FINANCE"],
      "Forbidden: CRM deals are restricted to Commercial, Marketing, and Finance."
    );
    if (denied) return denied;

    await ensureCrmSchema();

    const body = await req.json();
    const { clientId, title, value, currency, stage, probability, expectedCloseDate, notes } = body;

    if (!clientId || !title) {
      return NextResponse.json({ error: "Client ID and Deal Title are required" }, { status: 400 });
    }

    const deal = await prisma.crmDeal.create({
      data: {
        clientId,
        title: String(title).trim(),
        value: Number(value) || 0,
        currency: currency || "USD",
        stage: stage || "PROPOSAL",
        probability: Number(probability) || 60,
        ownerUserId: user.id,
        expectedCloseDate: expectedCloseDate ? new Date(expectedCloseDate) : null,
        notes: notes || "",
      },
    });

    await prisma.dashboardNotification
      .create({
        data: {
          title: `New Sales Deal: ${deal.title}`,
          message: `${user.fullName} logged a ${deal.currency} ${deal.value.toLocaleString()} deal (${deal.stage}).`,
          type: "APPROVAL_REQUEST",
          department: "SALES",
          link: "/crm",
        },
      })
      .catch(() => {});

    return NextResponse.json({ success: true, deal });
  } catch (err: any) {
    console.error("[CRM Deals POST Error]:", err);
    return NextResponse.json({ error: err?.message || "Failed to create deal" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const denied = requireDepartmentAccess(
      user,
      ["CRM", "SALES", "MARKETING", "FINANCE"],
      "Forbidden: CRM deals are restricted to Commercial, Marketing, and Finance."
    );
    if (denied) return denied;

    await ensureCrmSchema();

    const { dealId, stage, probability } = await req.json();
    if (!dealId || !stage) {
      return NextResponse.json({ error: "dealId and stage are required" }, { status: 400 });
    }

    const stageProbMap: Record<string, number> = {
      PROPOSAL: 40,
      DUE_DILIGENCE: 65,
      CLOSING: 85,
      WON: 100,
      LOST: 0,
    };

    const updated = await prisma.crmDeal.update({
      where: { id: dealId },
      data: {
        stage,
        probability: probability !== undefined ? Number(probability) : stageProbMap[stage] ?? 50,
      },
    });

    if (String(stage).toUpperCase() === "WON") {
      const client = await prisma.crmClient.findUnique({
        where: { id: updated.clientId },
        select: { id: true, name: true, company: true, email: true, stage: true },
      });

      if (client) {
        await prisma.crmClient
          .update({
            where: { id: client.id },
            data: { stage: "WON" },
          })
          .catch(() => {});

        const dealInvoiceNo = `INV-DEAL-${updated.id.slice(0, 8).toUpperCase()}`;
        const existingInv = await prisma.erpInvoice.findUnique({
          where: { invoiceNumber: dealInvoiceNo },
        });
        if (!existingInv && updated.value > 0) {
          await prisma.erpInvoice
            .create({
              data: {
                invoiceNumber: dealInvoiceNo,
                crmClientId: client.id,
                customerName: client.company || client.name || "CRM Client",
                customerEmail: client.email,
                dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
                currency: updated.currency || "NGN",
                subtotal: updated.value,
                vatRate: 0,
                vatAmount: 0,
                whtRate: 0,
                whtAmount: 0,
                totalAmount: updated.value,
                amountPaid: 0,
                balanceDue: updated.value,
                status: "DRAFT",
                notes: `Auto-generated from Won CRM Deal: ${updated.title}`,
                createdBy: user.fullName,
              },
            })
            .catch(() => {});
        }
      }

      await prisma.dashboardNotification
        .create({
          data: {
            title: `Deal Won & Invoice Drafted: ${updated.title}`,
            message: `${user.fullName} closed "${updated.title}" (${updated.currency} ${updated.value.toLocaleString()}). Draft invoice created in Accounting.`,
            type: "APPROVAL_GRANTED",
            department: "FINANCE",
            link: "/accounting?tab=invoices",
          },
        })
        .catch(() => {});
    }

    return NextResponse.json({ success: true, deal: updated });
  } catch (err: any) {
    console.error("[CRM Deals PATCH Error]:", err);
    return NextResponse.json({ error: err?.message || "Failed to update deal stage" }, { status: 500 });
  }
}
