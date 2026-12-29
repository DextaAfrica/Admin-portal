import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { CLAN_NO_STORE, ensureClanSchema, requireClanAccess } from "@/lib/clan/auth-guard";

export const dynamic = "force-dynamic";

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

const DEFAULT_NDPR_NOTICE =
  "In compliance with the Nigeria Data Protection Act (NDPA / NDPR), Dexta Africa Limited collects and processes your registration details, professional credentials, and uploaded documents strictly for Dexta Clan Academy admissions, live class delivery, certificate verification, and—where you opt in—receiving class materials and executive updates. You may request access, correction, or deletion at any time.";

export async function GET(req: NextRequest) {
  try {
    const { denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureClanSchema();

    const { searchParams } = new URL(req.url);
    const cohortId = searchParams.get("cohortId");

    if (cohortId) {
      const cohort = await prisma.dextaClanCohort.findUnique({ where: { id: cohortId } });
      if (!cohort) {
        return NextResponse.json({ error: "Cohort not found" }, { status: 404 });
      }
      const slug = cohort.registrationSlug || cohort.formId || `dexta-clan-cohort-${cohort.cohortNumber}`;
      const form = await prisma.customForm.findUnique({
        where: { slug },
        include: { _count: { select: { submissions: true } } },
      });
      return NextResponse.json({
        success: true,
        cohort,
        form: form
          ? {
              ...form,
              fields: typeof form.fields === "string" ? JSON.parse(form.fields || "[]") : form.fields,
              metadata: typeof form.metadata === "string" ? JSON.parse(form.metadata || "{}") : form.metadata,
            }
          : null,
      });
    }

    const forms = await prisma.customForm.findMany({
      where: {
        OR: [{ slug: { startsWith: "dexta-clan-" } }, { formType: "academy" }],
      },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { submissions: true } } },
    });

    return NextResponse.json({
      success: true,
      forms: forms.map((f) => ({
        ...f,
        fields: typeof f.fields === "string" ? JSON.parse(f.fields || "[]") : f.fields,
        metadata: typeof f.metadata === "string" ? JSON.parse(f.metadata || "{}") : f.metadata,
      })),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load academy forms" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureClanSchema();

    const body = await req.json();
    const cohortId = String(body.cohortId || "").trim();
    if (!cohortId) {
      return NextResponse.json({ error: "cohortId is required" }, { status: 400 });
    }

    const cohort = await prisma.dextaClanCohort.findUnique({ where: { id: cohortId } });
    if (!cohort) {
      return NextResponse.json({ error: "Cohort not found" }, { status: 404 });
    }

    const slug = sanitizeSlug(
      String(body.slug || cohort.registrationSlug || cohort.formId || `dexta-clan-cohort-${cohort.cohortNumber}`)
    );

    const title = String(body.title || cohort.name || `Dexta Clan Cohort ${cohort.cohortNumber}`).trim();
    const description = String(
      body.description ||
        cohort.description ||
        `Official NDPR-compliant registration portal for ${title}.`
    ).trim();
    const eventLocation = String(
      body.eventLocation || "Dexta Africa Executive Gallery, Victoria Island, Lagos & Live Hybrid Stream"
    ).trim();
    const confirmationSubject = String(
      body.confirmationSubject || `Welcome to ${title} — Registration Confirmed`
    ).trim();
    const confirmationMessage = String(
      body.confirmationMessage ||
        `Thank you for registering for ${title}. Our Academy Desk will share your live class schedule and preparation materials ahead of kickoff.`
    ).trim();
    const consentNotice = String(body.consentNotice || DEFAULT_NDPR_NOTICE).trim();
    const coverImageUrl = String(body.coverImageUrl || cohort.eflierUrl || "").trim() || null;
    const fields = Array.isArray(body.fields) ? body.fields : [];

    const existing = await prisma.customForm.findUnique({ where: { slug } });
    const formData = {
      title,
      description,
      formType: "event",
      status: body.status === "closed" ? "closed" : "active",
      routePrefix: "/events",
      coverImageUrl,
      eventLocation,
      eventDate: cohort.startDate ? new Date(cohort.startDate) : null,
      requireConsent: true,
      consentNotice,
      sendConfirmationEmail: true,
      confirmationSubject,
      confirmationMessage,
      fields: JSON.stringify(fields),
      metadata: JSON.stringify({
        bannerTitle: "Dexta Clan Executive Academy",
        cohort: `Cohort ${cohort.cohortNumber}`,
        cohortId: cohort.id,
        eflierUrl: coverImageUrl || "",
        primaryColor: "#DC2626",
      }),
    };

    const form = existing
      ? await prisma.customForm.update({ where: { slug }, data: formData })
      : await prisma.customForm.create({ data: { slug, ...formData } });

    await prisma.dextaClanCohort.update({
      where: { id: cohort.id },
      data: {
        formId: slug,
        registrationSlug: slug,
        ndprNotice: consentNotice,
        ...(coverImageUrl ? { eflierUrl: coverImageUrl } : {}),
      },
    });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CLAN_FORM_SAVED",
      entity: "CustomForm",
      entityId: form.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { cohortId: cohort.id, slug },
    }).catch(() => {});

    return NextResponse.json(
      {
        success: true,
        form: {
          ...form,
          fields,
        },
        publicPath: `/events/${slug}`,
      },
      { headers: CLAN_NO_STORE }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save cohort registration form" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}
