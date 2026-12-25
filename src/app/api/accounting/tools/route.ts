import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAccountingAccess } from "@/lib/accounting/auth-guard";
import { FINANCIAL_TOOLS_CATALOG } from "@/lib/accounting/tools-catalog";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

const LICENSE_KEY = "FINANCE_PACKAGE_LICENSE";

async function getUnlockedToolIds(): Promise<{ packageName: string; unlockedIds: string[] }> {
  const row = await prisma.systemSetting.findUnique({ where: { key: LICENSE_KEY } });
  if (!row) {
    return { packageName: "Dexta Core Accounting Package", unlockedIds: [] };
  }
  try {
    const parsed = JSON.parse(row.value);
    return {
      packageName: String(parsed.packageName || "Dexta Core Accounting Package"),
      unlockedIds: Array.isArray(parsed.unlockedIds) ? parsed.unlockedIds : [],
    };
  } catch {
    return { packageName: "Dexta Core Accounting Package", unlockedIds: [] };
  }
}

export async function GET() {
  try {
    const { denied } = await requireAccountingAccess(true);
    if (denied) return denied;

    const license = await getUnlockedToolIds();
    const unlockedSet = new Set(license.unlockedIds);

    const tools = FINANCIAL_TOOLS_CATALOG.map((t) => {
      const isUnlocked = t.isCoreIncluded || unlockedSet.has(t.id);
      return {
        ...t,
        status: isUnlocked ? ("ACTIVE" as const) : ("LOCKED" as const),
        lockReason: isUnlocked ? null : "Not available on this package yet",
      };
    });

    return NextResponse.json({
      packageName: license.packageName,
      activeCount: tools.filter((t) => t.status === "ACTIVE").length,
      lockedCount: tools.filter((t) => t.status === "LOCKED").length,
      tools,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load financial tools catalog" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = await requireAccountingAccess(false);
    if (denied || !user) return denied!;

    const body = await req.json();
    const action = String(body.action || "");

    if (action === "request_upgrade") {
      const toolId = String(body.toolId || "");
      const tool = FINANCIAL_TOOLS_CATALOG.find((t) => t.id === toolId);
      if (!tool) {
        return NextResponse.json({ error: "Tool not found in catalog." }, { status: 404 });
      }

      await prisma.dashboardNotification
        .create({
          data: {
            title: `Package Upgrade Request: ${tool.name}`,
            message: `${user.fullName} (${user.department}) requested to unlock "${tool.name}" (₦${tool.monthlyPriceNgn.toLocaleString()}/mo • ${tool.tierLabel}).`,
            type: "SYSTEM_ALERT",
            department: "EXECUTIVE",
            link: "/accounting?view=overview",
          },
        })
        .catch(() => {});

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "FINANCE_TOOL_UPGRADE_REQUEST",
        entity: "SystemSetting",
        entityId: tool.id,
        metadata: {
          toolName: tool.name,
          monthlyPriceNgn: tool.monthlyPriceNgn,
          annualPriceNgn: tool.annualPriceNgn,
        },
      });

      return NextResponse.json({
        requested: true,
        message: `Upgrade quote request for "${tool.name}" (₦${tool.monthlyPriceNgn.toLocaleString()}/mo) sent to Executive & Licensing.`,
      });
    }

    if (action === "toggle_license") {
      if (String(user.role || "").toUpperCase() !== "SUPER_ADMIN") {
        return NextResponse.json(
          { error: "Only Platform Super Admin can activate or lock commercial add-on licenses." },
          { status: 403 }
        );
      }

      const toolId = String(body.toolId || "");
      const enable = Boolean(body.enable);
      const current = await getUnlockedToolIds();
      const nextSet = new Set(current.unlockedIds);
      if (enable) nextSet.add(toolId);
      else nextSet.delete(toolId);

      await prisma.systemSetting.upsert({
        where: { key: LICENSE_KEY },
        create: {
          key: LICENSE_KEY,
          value: JSON.stringify({
            packageName: current.packageName,
            unlockedIds: Array.from(nextSet),
            updatedBy: user.email,
          }),
          description: "Active Dexta Finance ERP commercial module licenses",
        },
        update: {
          value: JSON.stringify({
            packageName: current.packageName,
            unlockedIds: Array.from(nextSet),
            updatedBy: user.email,
          }),
        },
      });

      return NextResponse.json({ unlockedIds: Array.from(nextSet) });
    }

    return NextResponse.json({ error: "Unsupported tool marketplace action" }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Tool marketplace operation failed" },
      { status: 500 }
    );
  }
}
