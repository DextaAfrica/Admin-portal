import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/auth/audit";
import { deleteVisitorRecord } from "@/lib/visitors/service";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role === "AUDITOR") {
      return NextResponse.json(
        { error: "Reviewer (AUDITOR) role has read-only permissions." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const deleted = await deleteVisitorRecord(id, user.email);
    if (!deleted) {
      return NextResponse.json({ error: "Visitor record not found." }, { status: 404 });
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "VISITOR_RECORD_DELETED",
      entity: "VisitorLog",
      entityId: id,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("Delete visitor error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to delete visitor record." },
      { status: 500 }
    );
  }
}
