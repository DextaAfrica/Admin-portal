import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { resolveHrScope } from "@/lib/hr/access";
import { decryptVaultBuffer, isOnboardingVaultUnlocked } from "@/lib/hr/vault-crypto";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const onboardingToken = searchParams.get("token") || "";

    const doc = await prisma.employeeDocument.findUnique({
      where: { id },
      include: { employee: true },
    });

    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const { user } = await getCurrentSession();
    const isInternalAuthorized =
      user &&
      (() => {
        const s = resolveHrScope(user);
        return s.isHr || s.isManagement || s.isSuperAdmin || s.isIt || doc.employee.userId === user.id;
      })();

    const isTokenAuthorized =
      Boolean(onboardingToken) &&
      doc.employee.onboardingToken === onboardingToken &&
      isOnboardingVaultUnlocked(req, onboardingToken);

    if (!isInternalAuthorized && !isTokenAuthorized) {
      return NextResponse.json(
        { error: "Unauthorized: Encrypted vault access requires authentication or OTP unlock." },
        { status: 403 }
      );
    }

    // Encrypted vault files live under data/hr-vault/<employeeId>/<file>.enc
    if (doc.fileUrl.startsWith("vault://")) {
      const rel = doc.fileUrl.replace(/^vault:\/\//, "");
      const fullPath = path.join(process.cwd(), "data", "hr-vault", rel);
      if (!fs.existsSync(fullPath)) {
        return NextResponse.json({ error: "Encrypted vault file missing on disk." }, { status: 404 });
      }
      const encryptedBuf = fs.readFileSync(fullPath);
      const plainBuf = decryptVaultBuffer(encryptedBuf);

      await logAuditEvent({
        actorId: user?.id || doc.employee.id,
        actorEmail: user?.email || doc.employee.workEmail,
        action: "HR_VAULT_DOCUMENT_DECRYPTED",
        entity: "EmployeeDocument",
        entityId: doc.id,
        metadata: { category: doc.category, employeeId: doc.employeeId },
      }).catch(() => {});

      return new NextResponse(new Uint8Array(plainBuf), {
        status: 200,
        headers: {
          "Content-Type": doc.mimeType || "application/pdf",
          "Content-Disposition": `inline; filename="${doc.title.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
        },
      });
    }

    // Legacy public file redirect fallback
    return NextResponse.redirect(new URL(doc.fileUrl, req.url));
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to decrypt vault document" },
      { status: 500 }
    );
  }
}
