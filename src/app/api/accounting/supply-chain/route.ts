import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAccountingAccess } from "@/lib/accounting/auth-guard";
import { getAccountIdByCode, postBalancedJournalEntry } from "@/lib/accounting/ledger-engine";
import { sendEmail } from "@/lib/email/dispatcher";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { denied } = await requireAccountingAccess(true);
    if (denied) return denied;

    const [items, storeRequisitions, procurementRequisitions, grns, vendors] = await Promise.all([
      prisma.inventoryItem.findMany({ orderBy: { name: "asc" } }),
      prisma.storeRequisition.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
      prisma.procurementRequisition.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
      prisma.goodsReceiptNote.findMany({ orderBy: { receivedDate: "desc" }, take: 100 }),
      prisma.erpVendor.findMany({ orderBy: { name: "asc" } }),
    ]);

    return NextResponse.json({ items, storeRequisitions, procurementRequisitions, grns, vendors });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load supply chain data" },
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

    if (action === "create_item") {
      const name = String(body.name || "").trim();
      const sku = String(body.sku || `SKU-${Math.floor(10000 + Math.random() * 90000)}`).trim().toUpperCase();
      if (!name) return NextResponse.json({ error: "Item name is required." }, { status: 400 });

      const item = await prisma.inventoryItem.create({
        data: {
          sku,
          name,
          type: String(body.type || "PRODUCT").toUpperCase(),
          unit: String(body.unit || "pcs"),
          costPrice: Math.max(0, Number(body.costPrice || 0)),
          sellingPrice: Math.max(0, Number(body.sellingPrice || 0)),
          stockQty: Math.max(0, Number(body.stockQty || 0)),
          reorderLevel: Math.max(0, Number(body.reorderLevel ?? 5)),
          description: body.description ? String(body.description) : null,
        },
      });
      return NextResponse.json({ item }, { status: 201 });
    }

    if (action === "create_store_req") {
      const itemId = String(body.itemId || "");
      const quantity = Math.max(0.01, Number(body.quantity || 0));
      const purpose = String(body.purpose || "").trim();
      const item = await prisma.inventoryItem.findUnique({ where: { id: itemId } });
      if (!item || !purpose) {
        return NextResponse.json({ error: "Valid item, quantity, and purpose are required." }, { status: 400 });
      }
      const reqNumber = `SRQ-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const sreq = await prisma.storeRequisition.create({
        data: {
          reqNumber,
          department: String(body.department || user.department || "OPERATIONS").toUpperCase(),
          requestedBy: user.fullName,
          itemId: item.id,
          itemName: item.name,
          quantity,
          purpose,
          status: "PENDING",
        },
      });
      return NextResponse.json({ storeRequisition: sreq }, { status: 201 });
    }

    if (action === "issue_store_req") {
      const sreq = await prisma.storeRequisition.findUnique({ where: { id: String(body.id || "") } });
      if (!sreq) return NextResponse.json({ error: "Store requisition not found." }, { status: 404 });
      if (sreq.status === "ISSUED") return NextResponse.json({ storeRequisition: sreq });

      const item = await prisma.inventoryItem.findUnique({ where: { id: sreq.itemId } });
      if (!item || item.stockQty < sreq.quantity) {
        return NextResponse.json(
          { error: `Insufficient stock for ${sreq.itemName}. Available: ${item?.stockQty ?? 0}` },
          { status: 400 }
        );
      }

      const [updated] = await prisma.$transaction([
        prisma.storeRequisition.update({
          where: { id: sreq.id },
          data: { status: "ISSUED", approvedBy: user.fullName, issuedAt: new Date() },
        }),
        prisma.inventoryItem.update({
          where: { id: item.id },
          data: { stockQty: Math.max(0, item.stockQty - sreq.quantity) },
        }),
      ]);

      const issueCost = Math.round(sreq.quantity * item.costPrice * 100) / 100;
      if (issueCost > 0) {
        const glCogsId = await getAccountIdByCode("5000");
        const glInvId = await getAccountIdByCode("1200");
        await postBalancedJournalEntry({
          memo: `Store Issue ${sreq.reqNumber}: ${sreq.quantity} ${item.unit} of ${item.name}`,
          reference: sreq.reqNumber,
          sourceType: "GRN",
          sourceId: sreq.id,
          createdBy: user.fullName,
          lines: [
            { accountId: glCogsId, description: `Material issue (${sreq.department})`, debit: issueCost, credit: 0, department: sreq.department },
            { accountId: glInvId, description: `Inventory reduction ${item.sku}`, debit: 0, credit: issueCost, department: sreq.department },
          ],
        });
      }

      return NextResponse.json({ storeRequisition: updated });
    }

    if (action === "create_procurement_req") {
      const itemName = String(body.itemName || "").trim();
      const quantity = Math.max(0.01, Number(body.quantity || 1));
      const unitCost = Math.max(0, Number(body.unitCost || 0));
      const justification = String(body.justification || "").trim();
      if (!itemName || !justification) {
        return NextResponse.json({ error: "Item name and justification are required." }, { status: 400 });
      }

      let vendorName = body.vendorName ? String(body.vendorName) : null;
      if (body.vendorId) {
        const v = await prisma.erpVendor.findUnique({ where: { id: String(body.vendorId) } });
        if (v) vendorName = v.name;
      }

      const prNumber = `PRQ-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const pr = await prisma.procurementRequisition.create({
        data: {
          prNumber,
          department: String(body.department || user.department || "OPERATIONS").toUpperCase(),
          requestedBy: user.fullName,
          vendorId: body.vendorId ? String(body.vendorId) : null,
          vendorName,
          itemId: body.itemId ? String(body.itemId) : null,
          itemName,
          quantity,
          unitCost,
          estimatedCost: Math.round(quantity * unitCost * 100) / 100,
          justification,
          status: "PENDING",
        },
      });
      return NextResponse.json({ procurementRequisition: pr }, { status: 201 });
    }

    if (action === "approve_issue_po") {
      const pr = await prisma.procurementRequisition.findUnique({ where: { id: String(body.id || "") } });
      if (!pr) return NextResponse.json({ error: "Procurement requisition not found." }, { status: 404 });
      const poNumber = pr.poNumber || `PO-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
      const updated = await prisma.procurementRequisition.update({
        where: { id: pr.id },
        data: { status: "CONVERTED_TO_PO", poNumber, approvedBy: user.fullName },
      });

      if (pr.vendorId) {
        const vendor = await prisma.erpVendor.findUnique({ where: { id: pr.vendorId } });
        if (vendor?.email) {
          await sendEmail({
            to: vendor.email,
            subject: `Purchase Order ${poNumber} — Dexta Africa Limited`,
            html: `<p>Dear <strong>${vendor.name}</strong>,</p><p>Please find Purchase Order <strong>${poNumber}</strong> for <strong>${pr.quantity} × ${pr.itemName}</strong> (Estimated Total: NGN ${pr.estimatedCost.toLocaleString()}).</p>`,
          }).catch(() => {});
        }
      }
      return NextResponse.json({ procurementRequisition: updated });
    }

    if (action === "record_grn") {
      const itemId = String(body.itemId || "");
      const receivedQty = Math.max(0.01, Number(body.receivedQty || 0));
      const unitCost = Math.max(0, Number(body.unitCost || 0));
      const item = await prisma.inventoryItem.findUnique({ where: { id: itemId } });
      if (!item) return NextResponse.json({ error: "Inventory item not found." }, { status: 404 });

      const totalCost = Math.round(receivedQty * unitCost * 100) / 100;
      const grnNumber = `GRN-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

      let journalEntryId: string | null = null;
      if (totalCost > 0) {
        const glInvId = await getAccountIdByCode("1200");
        const glApId = await getAccountIdByCode("2000");
        const journal = await postBalancedJournalEntry({
          memo: `Goods Received ${grnNumber}: ${receivedQty} ${item.unit} of ${item.name}`,
          reference: grnNumber,
          sourceType: "GRN",
          createdBy: user.fullName,
          lines: [
            { accountId: glInvId, description: `Stock received (${item.sku})`, debit: totalCost, credit: 0 },
            { accountId: glApId, description: `GRN Accrual / Payable ${grnNumber}`, debit: 0, credit: totalCost },
          ],
        });
        journalEntryId = journal.id;
      }

      // Weighted Average Cost update
      const prevValue = item.stockQty * item.costPrice;
      const newQty = item.stockQty + receivedQty;
      const weightedCost = newQty > 0 ? Math.round(((prevValue + totalCost) / newQty) * 100) / 100 : unitCost;

      const [grn] = await prisma.$transaction([
        prisma.goodsReceiptNote.create({
          data: {
            grnNumber,
            prId: body.prId ? String(body.prId) : null,
            poNumber: body.poNumber ? String(body.poNumber) : null,
            vendorId: body.vendorId ? String(body.vendorId) : null,
            vendorName: body.vendorName ? String(body.vendorName) : null,
            itemId: item.id,
            itemName: item.name,
            receivedQty,
            unitCost,
            totalCost,
            receivedBy: user.fullName,
            notes: body.notes ? String(body.notes) : null,
            journalEntryId,
          },
        }),
        prisma.inventoryItem.update({
          where: { id: item.id },
          data: { stockQty: newQty, costPrice: weightedCost },
        }),
      ]);

      return NextResponse.json({ grn }, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported supply chain action" }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Supply chain operation failed" },
      { status: 500 }
    );
  }
}
