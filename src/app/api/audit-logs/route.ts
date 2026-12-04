import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { requireDepartmentAccess, getNormalizedUserContext } from "@/lib/auth/api-guard";

export async function GET(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const denied = requireDepartmentAccess(
      user,
      ["IT", "AUDITOR", "SECURITY"],
      "Forbidden: Audit logs are restricted to Systems IT, Executive, and Audit."
    );
    if (denied) return denied;

    const ctx = getNormalizedUserContext(user);

    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action");
    const entity = searchParams.get("entity");

    const where: Record<string, unknown> = {};
    if (action && action !== "all") where.action = action;
    if (entity && entity !== "all") where.entity = entity;
    if (!ctx.isSuperOrExec && ctx.role !== "AUDITOR") {
      // Non-Executive IT officers cannot read confidential HR or Payroll audit trails
      where.NOT = { action: { startsWith: "HR_" } };
    }

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ logs });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load audit logs" },
      { status: 500 }
    );
  }
}

