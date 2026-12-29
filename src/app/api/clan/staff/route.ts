import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { CLAN_NO_STORE, ensureClanSchema, requireClanAccess } from "@/lib/clan/auth-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureClanSchema();

    const staffMembers = await prisma.user.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        department: true,
        avatarUrl: true,
      },
      orderBy: { fullName: "asc" },
    });

    const activeCohort = await prisma.dextaClanCohort.findFirst({
      where: { status: { in: ["in_progress", "open"] } },
      orderBy: { cohortNumber: "desc" },
      select: {
        assignedStaffId: true,
        assignedStaffName: true,
        assignedStaffEmail: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        staffMembers,
        assignedLead: activeCohort || {
          assignedStaffName: "Dexta Academy Desk",
          assignedStaffEmail: "clan@dextaafrica.com",
        },
      },
      { headers: CLAN_NO_STORE }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch staff" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureClanSchema();

    const body = await req.json();
    const { staffId, staffName, staffEmail, cohortId } = body;

    if (!staffName || !staffEmail) {
      return NextResponse.json(
        { error: "Staff Name and Email are required" },
        { status: 400, headers: CLAN_NO_STORE }
      );
    }

    if (cohortId && cohortId !== "ALL") {
      await prisma.dextaClanCohort.update({
        where: { id: String(cohortId) },
        data: {
          assignedStaffId: String(staffId || ""),
          assignedStaffName: String(staffName),
          assignedStaffEmail: String(staffEmail),
        },
      });
    } else {
      await prisma.dextaClanCohort.updateMany({
        where: { status: { in: ["open", "in_progress"] } },
        data: {
          assignedStaffId: String(staffId || ""),
          assignedStaffName: String(staffName),
          assignedStaffEmail: String(staffEmail),
        },
      });
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CLAN_STAFF_DELEGATED",
      entity: "DextaClanCohort",
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { staffId, staffName, staffEmail, cohortId },
    }).catch(() => {});

    return NextResponse.json(
      {
        success: true,
        message: `Dexta Clan desk successfully delegated to ${staffName} (${staffEmail})`,
      },
      { headers: CLAN_NO_STORE }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delegate staff" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}
