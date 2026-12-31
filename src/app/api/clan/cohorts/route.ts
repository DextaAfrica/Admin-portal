import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { CLAN_NO_STORE, ensureClanSchema, requireClanAccess } from "@/lib/clan/auth-guard";

export const dynamic = "force-dynamic";

const DEFAULT_NDPR_NOTICE =
  "In compliance with the Nigeria Data Protection Act (NDPA / NDPR), Dexta Africa Limited collects and processes your registration details, professional credentials, and uploaded documents strictly for Dexta Clan Academy admissions, live class delivery, certificate verification, and—where you opt in—receiving class materials and executive updates. You may request access, correction, or deletion at any time.";

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function GET() {
  try {
    const { denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureClanSchema();

    const cohorts = await prisma.dextaClanCohort.findMany({
      orderBy: { cohortNumber: "desc" },
      include: {
        members: { select: { status: true } },
      },
    });

    const formatted = cohorts.map((c) => {
      const m = c.members || [];
      return {
        ...c,
        members: undefined,
        totalMembers: m.length,
        appliedCount: m.filter((x) => x.status === "applied").length,
        selectedCount: m.filter((x) => x.status === "selected").length,
        enrolledCount: m.filter((x) => x.status === "enrolled").length,
        attendedCount: m.filter((x) => x.status === "attended").length,
        certifiedCount: m.filter((x) => x.status === "certified").length,
      };
    });

    return NextResponse.json({ success: true, cohorts: formatted }, { headers: CLAN_NO_STORE });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch cohorts" },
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
    const cohortNumber = Number(body.cohortNumber);
    const name = body.name?.trim();

    if (!cohortNumber || !name) {
      return NextResponse.json(
        { error: "Cohort Number and Name are required" },
        { status: 400 }
      );
    }

    const id = body.id || `clan-cohort-${cohortNumber}`;
    const slug = sanitizeSlug(
      String(body.registrationSlug || body.formId || `dexta-clan-cohort-${cohortNumber}`)
    );
    const theme =
      body.theme?.trim() || `Real Estate Certification Masterclass ${cohortNumber}.0`;
    const description = body.description?.trim() || "";
    const status = body.status || "open";
    const startDate = body.startDate ? new Date(body.startDate) : null;
    const endDate = body.endDate ? new Date(body.endDate) : null;
    const certificationDate = body.certificationDate
      ? new Date(body.certificationDate)
      : null;
    const targetCapacity = Number(body.targetCapacity) || 100;
    const eflierUrl = String(body.eflierUrl || "").trim();
    const adCampaignTag = String(body.adCampaignTag || "").trim();
    const ndprNotice = String(body.ndprNotice || DEFAULT_NDPR_NOTICE).trim();
    const assignedStaffName =
      body.assignedStaffName?.trim() || user.fullName || "Dexta Admin";
    const assignedStaffEmail =
      body.assignedStaffEmail?.trim() || user.email || "clan@dextaafrica.com";

    const cohort = await prisma.dextaClanCohort.upsert({
      where: { id },
      create: {
        id,
        cohortNumber,
        name,
        theme,
        description,
        status,
        startDate,
        endDate,
        certificationDate,
        targetCapacity,
        formId: slug,
        registrationSlug: slug,
        eflierUrl,
        adCampaignTag,
        ndprNotice,
        assignedStaffName,
        assignedStaffEmail,
      },
      update: {
        cohortNumber,
        name,
        theme,
        description,
        status,
        startDate,
        endDate,
        certificationDate,
        targetCapacity,
        formId: slug,
        registrationSlug: slug,
        eflierUrl,
        adCampaignTag,
        ndprNotice,
        assignedStaffName,
        assignedStaffEmail,
      },
    });

    // Automatically create or update the attached NDPR public registration form + E-Flier hero
    const existingForm = await prisma.customForm.findUnique({ where: { slug } });
    const defaultFields = [
      {
        id: "specialization",
        label: "Real Estate Specialization",
        type: "select",
        required: true,
        options: [
          "Luxury Residential & Waterfront",
          "Commercial Properties & Office Complexes",
          "Land Banking & Syndication",
          "Diaspora Investment Portfolios",
        ],
      },
      {
        id: "brokerage",
        label: "Agency / Firm / Independent Practice",
        type: "text",
        required: true,
        placeholder: "e.g. Adeleke Prime Realty",
      },
      {
        id: "marketingConsent",
        label:
          "I consent to receive Dexta Clan class materials, live session invites, and Dexta Africa Academy updates via email (NDPR Opt-In).",
        type: "checkbox",
        required: false,
      },
    ];

    const formPayload = {
      title: name,
      description:
        description ||
        `Official NDPR-compliant registration portal for ${name}.`,
      formType: "event",
      status: status === "completed" ? "closed" : "active",
      routePrefix: "/events",
      coverImageUrl: eflierUrl || existingForm?.coverImageUrl || null,
      eventDate: startDate,
      eventLocation:
        body.eventLocation?.trim() ||
        "Dexta Africa Executive Gallery, Lagos & Live Hybrid Stream",
      requireConsent: true,
      consentNotice: ndprNotice,
      sendConfirmationEmail: true,
      confirmationSubject: `Welcome to ${name} — Registration Confirmed`,
      confirmationMessage: `Thank you for registering for ${name}. Our Academy Desk will send your live class schedule and preparation materials shortly.`,
      metadata: JSON.stringify({
        bannerTitle: "Dexta Clan Executive Academy",
        cohort: `Cohort ${cohortNumber}`,
        cohortId: cohort.id,
        adCampaignTag,
        eflierUrl,
        primaryColor: "#DC2626",
      }),
    };

    if (existingForm) {
      await prisma.customForm.update({
        where: { slug },
        data: formPayload,
      });
    } else {
      await prisma.customForm.create({
        data: {
          slug,
          ...formPayload,
          fields: JSON.stringify(defaultFields),
        },
      });
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CLAN_COHORT_SAVED",
      entity: "DextaClanCohort",
      entityId: cohort.id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { cohortNumber, name, registrationSlug: slug },
    }).catch(() => {});

    return NextResponse.json(
      {
        success: true,
        message: "Cohort and registration portal saved successfully",
        id: cohort.id,
        registrationSlug: slug,
        publicPath: `/events/${slug}`,
      },
      { headers: CLAN_NO_STORE }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save cohort" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user, denied } = await requireClanAccess();
    if (denied) return denied;

    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json(
        { error: "Cohort id is required" },
        { status: 400, headers: CLAN_NO_STORE }
      );
    }

    await prisma.dextaClanCohort.delete({ where: { id } });

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CLAN_COHORT_DELETED",
      entity: "DextaClanCohort",
      entityId: id,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { id },
    }).catch(() => {});

    return NextResponse.json({ success: true }, { headers: CLAN_NO_STORE });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete cohort" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}
