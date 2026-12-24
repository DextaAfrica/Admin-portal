import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

const db = prisma as any;

const VALID_TRIGGERS = new Set([
  "APPROVAL_CREATED",
  "APPROVAL_GRANTED",
  "APPROVAL_REJECTED",
  "EMAIL_RECEIVED",
  "TRANSACTION_SETTLED",
]);

const VALID_ACTIONS = new Set([
  "EMAIL_NOTIFICATION",
  "DASHBOARD_ALERT",
  "TREASURY_LEDGER_POST",
  "MULTI_NOTIFY",
]);

function canManageAutomations(user: { role?: string | null; department?: string | null; seniorityLevel?: string | null }) {
  const role = (user.role || "").toUpperCase();
  const dept = (user.department || "").toUpperCase();
  const seniority = (user.seniorityLevel || "").toUpperCase();
  return (
    role === "SUPER_ADMIN" ||
    role === "ADMIN" ||
    dept === "EXECUTIVE" ||
    dept === "IT" ||
    seniority === "EXECUTIVE" ||
    seniority === "SENIOR"
  );
}

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!canManageAutomations(user)) {
      return NextResponse.json({ error: "Forbidden: Senior or IT/Executive clearance required" }, { status: 403 });
    }

    const rules = await db.workflowAutomationRule.findMany({
      orderBy: [{ isEnabled: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ rules });
  } catch (error) {
    console.error("GET /api/automations error:", error);
    return NextResponse.json({ error: "Failed to load automation rules" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!canManageAutomations(user)) {
      return NextResponse.json({ error: "Forbidden: Senior or IT/Executive clearance required" }, { status: 403 });
    }

    const body = await req.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const triggerEvent = typeof body?.triggerEvent === "string" ? body.triggerEvent.trim().toUpperCase() : "";
    const actionType = typeof body?.actionType === "string" ? body.actionType.trim().toUpperCase() : "";
    const conditions = typeof body?.conditions === "string" ? body.conditions.trim() : null;

    if (!name || name.length > 120 || !VALID_TRIGGERS.has(triggerEvent) || !VALID_ACTIONS.has(actionType)) {
      return NextResponse.json(
        { error: "Valid rule name (max 120 chars), triggerEvent, and actionType are required" },
        { status: 400 }
      );
    }

    if (conditions && conditions.length > 4096) {
      return NextResponse.json(
        { error: "Conditions payload exceeds maximum allowed size (4096 chars)" },
        { status: 400 }
      );
    }

    const rule = await db.workflowAutomationRule.create({
      data: {
        name,
        triggerEvent,
        actionType,
        conditions: conditions || null,
        isEnabled: true,
      },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "AUTOMATION_RULE_CREATED",
      entity: "WorkflowAutomationRule",
      entityId: rule.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { name, triggerEvent, actionType },
    });

    return NextResponse.json({ success: true, rule }, { status: 201 });
  } catch (error) {
    console.error("POST /api/automations error:", error);
    return NextResponse.json({ error: "Failed to create automation rule" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!canManageAutomations(user)) {
      return NextResponse.json({ error: "Forbidden: Senior or IT/Executive clearance required" }, { status: 403 });
    }

    const body = await req.json();
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    const isEnabled = typeof body?.isEnabled === "boolean" ? body.isEnabled : null;

    if (!id || id.length > 100 || isEnabled === null) {
      return NextResponse.json({ error: "Valid rule id and isEnabled boolean are required" }, { status: 400 });
    }

    const rule = await db.workflowAutomationRule.update({
      where: { id },
      data: { isEnabled },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: isEnabled ? "AUTOMATION_RULE_ENABLED" : "AUTOMATION_RULE_DISABLED",
      entity: "WorkflowAutomationRule",
      entityId: rule.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { name: rule.name, isEnabled },
    });

    return NextResponse.json({ success: true, rule });
  } catch (error) {
    console.error("PATCH /api/automations error:", error);
    return NextResponse.json({ error: "Failed to update automation rule" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!canManageAutomations(user)) {
      return NextResponse.json({ error: "Forbidden: Senior or IT/Executive clearance required" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id")?.trim() || "";
    if (!id || id.length > 100) {
      return NextResponse.json({ error: "Valid rule id is required" }, { status: 400 });
    }

    await db.workflowAutomationRule.delete({ where: { id } });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "AUTOMATION_RULE_DELETED",
      entity: "WorkflowAutomationRule",
      entityId: id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/automations error:", error);
    return NextResponse.json({ error: "Failed to delete automation rule" }, { status: 500 });
  }
}
