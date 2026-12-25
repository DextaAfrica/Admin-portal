import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { resolveHrScope } from "@/lib/hr/access";

export const dynamic = "force-dynamic";

export const DEFAULT_OFFICE_ADDRESS =
  "Flat 6a, Block 28, Road 14, Lekki Peninsula Scheme II, Ajah, Lagos State";

export async function GET() {
  try {
    const setting = await prisma.systemSetting
      .findUnique({ where: { key: "COMPANY_OFFICE_ADDRESS" } })
      .catch(() => null);
    return NextResponse.json({
      address: setting?.value?.trim() || DEFAULT_OFFICE_ADDRESS,
    });
  } catch {
    return NextResponse.json({ address: DEFAULT_OFFICE_ADDRESS });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isIt && !scope.isManagement && !scope.isSuperAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { address } = await req.json();
    const cleaned = String(address || "").trim();
    if (!cleaned) {
      return NextResponse.json({ error: "Office address cannot be empty." }, { status: 400 });
    }

    await prisma.systemSetting.upsert({
      where: { key: "COMPANY_OFFICE_ADDRESS" },
      create: {
        key: "COMPANY_OFFICE_ADDRESS",
        value: cleaned,
        description: "Official Dexta Africa Office Address",
      },
      update: { value: cleaned },
    });

    return NextResponse.json({ success: true, address: cleaned });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update office address" },
      { status: 500 }
    );
  }
}
