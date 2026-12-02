import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureCertificateSchema } from "@/lib/certificates/schema";
import { DEFAULT_CERTIFICATE_FIELDS } from "@/lib/certificates/pdf-generator";
import { backendApi } from "@/lib/backend-api";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureCertificateSchema();

    const templates = await prisma.certificateTemplate.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { batches: true } },
      },
    });

    return NextResponse.json({ templates });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load certificate templates" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureCertificateSchema();

    const body = await req.json();
    const {
      id,
      name,
      description = "",
      backgroundUrl,
      backgroundType = "IMAGE",
      canvasWidth = 1200,
      canvasHeight = 850,
      fields = DEFAULT_CERTIFICATE_FIELDS,
    } = body;

    if (!name?.trim() || !backgroundUrl?.trim()) {
      return NextResponse.json(
        { error: "Template name and background image/PDF are required" },
        { status: 400 }
      );
    }

    const fieldsJson = typeof fields === "string" ? fields : JSON.stringify(fields);

    const template = id
      ? await prisma.certificateTemplate.update({
          where: { id },
          data: {
            name: name.trim(),
            description: description.trim(),
            backgroundUrl: backgroundUrl.trim(),
            backgroundType,
            canvasWidth: Number(canvasWidth) || 1200,
            canvasHeight: Number(canvasHeight) || 850,
            fieldsJson,
          },
        })
      : await prisma.certificateTemplate.create({
          data: {
            name: name.trim(),
            description: description.trim(),
            backgroundUrl: backgroundUrl.trim(),
            backgroundType,
            canvasWidth: Number(canvasWidth) || 1200,
            canvasHeight: Number(canvasHeight) || 850,
            fieldsJson,
            createdBy: user.email,
          },
        });

    backendApi.certificates
      .upsertTemplate(
        {
          id: template.id,
          name: template.name,
          description: template.description || "",
          backgroundUrl: template.backgroundUrl,
          backgroundType: template.backgroundType,
          canvasWidth: template.canvasWidth,
          canvasHeight: template.canvasHeight,
          fieldsJson: JSON.parse(template.fieldsJson || "[]"),
          createdBy: user.email,
        },
        user.email
      )
      .catch((err) => console.warn("Certificate template Go sync skipped:", err?.message || err));

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: id ? "CERTIFICATE_TEMPLATE_UPDATED" : "CERTIFICATE_TEMPLATE_CREATED",
      entity: "CertificateTemplate",
      entityId: template.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { name: template.name },
    }).catch(() => {});

    return NextResponse.json({ template }, { status: id ? 200 : 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save template" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureCertificateSchema();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Template id is required" }, { status: 400 });

    await prisma.certificateTemplate.delete({ where: { id } });

    backendApi.certificates
      .deleteTemplate(id, user.email)
      .catch(() => {});

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete template" },
      { status: 500 }
    );
  }
}
