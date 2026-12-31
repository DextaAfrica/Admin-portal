import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { CLAN_NO_STORE, ensureClanSchema, requireClanAccess } from "@/lib/clan/auth-guard";
import { parseParticipantRoster } from "@/lib/certificates/roster-parser";
import { decryptVaultBuffer, encryptVaultBuffer } from "@/lib/hr/vault-crypto";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user, denied } = await requireClanAccess();
    if (denied) return denied;

    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action");
    const id = String(searchParams.get("id") || "");

    if (action === "download" && id) {
      const doc = await prisma.dextaClanDocument.findUnique({ where: { id } });
      if (!doc) {
        return NextResponse.json({ error: "Vault document not found" }, { status: 404, headers: CLAN_NO_STORE });
      }
      const decrypted = decryptVaultBuffer(Buffer.from(doc.encryptedData, "base64"));
      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "CLAN_VAULT_DOC_DOWNLOADED",
        entity: "DextaClanDocument",
        entityId: doc.id,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
        userAgent: req.headers.get("user-agent"),
        metadata: { fileName: doc.fileName, sha256: doc.sha256 },
      }).catch(() => {});

      const safeFileName = String(doc.fileName || "roster").replace(/[^a-zA-Z0-9._-]/g, "_");
      return new NextResponse(new Uint8Array(decrypted), {
        headers: {
          ...CLAN_NO_STORE,
          "X-Content-Type-Options": "nosniff",
          "Content-Type": doc.mimeType || "application/octet-stream",
          "Content-Disposition": `attachment; filename="${safeFileName}"`,
        },
      });
    }

    const documents = await prisma.dextaClanDocument.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        cohortId: true,
        fileName: true,
        mimeType: true,
        fileSize: true,
        sha256: true,
        rowCount: true,
        uploadedBy: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ success: true, documents }, { headers: CLAN_NO_STORE });
  } catch (err: unknown) {
    console.error("GET /api/clan/ingest error:", err);
    return NextResponse.json(
      { error: "Failed to load cohort vault documents" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureClanSchema();

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const cohortId = String(formData.get("cohortId") || "").trim();
      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: "Please upload an Excel (.xlsx/.xls), CSV, or PDF roster file." },
          { status: 400, headers: CLAN_NO_STORE }
        );
      }

      const MAX_ROSTER_BYTES = 10 * 1024 * 1024; // 10 MiB cap
      if (!/\.(xlsx|xls|csv|pdf)$/i.test(file.name || "")) {
        return NextResponse.json(
          { error: "Unsupported file type. Upload .xlsx, .xls, .csv, or .pdf only." },
          { status: 400, headers: CLAN_NO_STORE }
        );
      }
      if (file.size === 0 || file.size > MAX_ROSTER_BYTES) {
        return NextResponse.json(
          { error: "Roster file must be between 1 byte and 10 MB." },
          { status: 413, headers: CLAN_NO_STORE }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const parsed = await parseParticipantRoster(buffer, file.name);
      const rows = (parsed.validRecipients || []).map((p) => ({
        fullName: p.fullName,
        email: p.email,
        phone: p.extra?.["Phone Number"] || p.extra?.phone || p.extra?.Phone || "",
        batchName: p.extra?.Batch || p.extra?.batch || "",
        company: p.extra?.company || p.extra?.Company || p.extra?.brokerage || "",
        jobTitle: p.extra?.jobTitle || p.extra?.role || p.extra?.Role || "",
        specialization: p.extra?.specialization || p.extra?.track || "",
      }));

      // Encrypt and archive the uploaded roster in the Clan Document Vault
      let vaultDocId: string | null = null;
      if (cohortId) {
        const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
        const encryptedData = encryptVaultBuffer(buffer).toString("base64");
        const doc = await prisma.dextaClanDocument.create({
          data: {
            cohortId,
            fileName: file.name,
            mimeType: file.type || "application/octet-stream",
            fileSize: file.size,
            sha256,
            encryptedData,
            rowCount: rows.length,
            uploadedBy: user.fullName || user.email,
          },
        });
        vaultDocId = doc.id;
      }

      return NextResponse.json(
        {
          success: true,
          fileName: file.name,
          vaultDocId,
          rows,
          invalidRows: parsed.invalidRows || [],
          duplicatesSkipped: parsed.duplicatesSkipped || 0,
        },
        { headers: CLAN_NO_STORE }
      );
    }

    const body = await req.json();
    let cohortId = String(body.cohortId || "").trim();
    const createCohort = body.createCohort as
      | { cohortNumber?: number; name?: string; status?: string }
      | undefined;
    const defaultStatus = String(body.defaultStatus || "attended").trim();
    const syncAudience = Boolean(body.syncAudience ?? true);
    const rows: Array<{
      fullName: string;
      email: string;
      phone?: string;
      batchName?: string;
      company?: string;
      jobTitle?: string;
      specialization?: string;
      status?: string;
    }> = Array.isArray(body.rows) ? body.rows : [];

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "At least one parsed participant row is required." },
        { status: 400, headers: CLAN_NO_STORE }
      );
    }

    if ((!cohortId || cohortId === "__NEW__") && createCohort?.name?.trim()) {
      const cNum = Number(createCohort.cohortNumber) || 1;
      const cName = createCohort.name.trim();
      const cSlug = cName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const created = await prisma.dextaClanCohort.create({
        data: {
          id: `clan-cohort-${cNum}-${Date.now().toString(36)}`,
          cohortNumber: cNum,
          name: cName,
          theme: `Dexta Clan Masterclass ${cNum}.0`,
          status: createCohort.status || "completed",
          targetCapacity: Math.max(100, rows.length),
          registrationSlug: cSlug || `dexta-clan-cohort-${cNum}`,
          formId: cSlug || `dexta-clan-cohort-${cNum}`,
          assignedStaffName: user.fullName || "Dexta Academy Desk",
          assignedStaffEmail: user.email,
        },
      });
      cohortId = created.id;

      const formSlug = created.registrationSlug || `dexta-clan-cohort-${cNum}`;
      const existingForm = await prisma.customForm.findUnique({ where: { slug: formSlug } });
      if (!existingForm) {
        await prisma.customForm
          .create({
            data: {
              slug: formSlug,
              title: cName,
              description: `Official NDPR-compliant registration portal for ${cName}.`,
              formType: "event",
              status: created.status === "completed" ? "closed" : "active",
              routePrefix: "/events",
              requireConsent: true,
              consentNotice:
                "In compliance with the Nigeria Data Protection Act (NDPA / NDPR), Dexta Africa Limited collects and processes your registration details strictly for Dexta Clan Academy admissions, live classes, and certification.",
              sendConfirmationEmail: true,
              confirmationSubject: `Welcome to ${cName} — Registration Confirmed`,
              confirmationMessage: `Thank you for registering for ${cName}.`,
              fields: JSON.stringify([
                {
                  id: "brokerage",
                  label: "Agency / Firm / Independent Practice",
                  type: "text",
                  required: false,
                },
                {
                  id: "marketingConsent",
                  label:
                    "I consent to receive Dexta Clan class materials and Academy updates via email (NDPR Opt-In).",
                  type: "checkbox",
                  required: false,
                },
              ]),
              metadata: JSON.stringify({
                bannerTitle: "Dexta Clan Executive Academy",
                cohort: `Cohort ${cNum}`,
                cohortId: created.id,
                primaryColor: "#DC2618",
              }),
            },
          })
          .catch(() => {});
      }
    }

    if (!cohortId) {
      return NextResponse.json(
        { error: "Please select or create a target cohort." },
        { status: 400, headers: CLAN_NO_STORE }
      );
    }

    const targetCohort = await prisma.dextaClanCohort.findUnique({
      where: { id: cohortId },
      select: { id: true },
    });
    if (!targetCohort) {
      return NextResponse.json(
        { error: "Selected cohort was not found. Please refresh and select or create a cohort." },
        { status: 400, headers: CLAN_NO_STORE }
      );
    }

    let added = 0;
    let updated = 0;

    for (const r of rows) {
      const fullName = String(r.fullName || "").trim();
      const email = String(r.email || "").toLowerCase().trim();
      if (!fullName || !email || !email.includes("@")) continue;

      const status = String(r.status || defaultStatus || "attended").trim();
      const batchName = String(r.batchName || "").trim();
      const existing = await prisma.dextaClanMember.findFirst({
        where: { cohortId, email },
      });

      if (existing) {
        await prisma.dextaClanMember.update({
          where: { id: existing.id },
          data: {
            fullName,
            phone: String(r.phone || "").trim() || existing.phone,
            batchName: batchName || existing.batchName,
            company: String(r.company || "").trim() || existing.company,
            jobTitle: String(r.jobTitle || "").trim() || existing.jobTitle,
            specialization:
              String(r.specialization || "").trim() || existing.specialization,
            status,
          },
        });
        updated++;
      } else {
        await prisma.dextaClanMember.create({
          data: {
            cohortId,
            fullName,
            email,
            phone: String(r.phone || "").trim(),
            batchName,
            company: String(r.company || "").trim(),
            jobTitle: String(r.jobTitle || "").trim(),
            specialization: String(r.specialization || "").trim(),
            status,
            attendanceScore: 100,
            ndprConsent: true,
            marketingConsent: syncAudience,
            consentTimestamp: new Date(),
            onboardingStatus: "ONBOARDED",
            notes: batchName ? `Imported (${batchName})` : "Imported from Cohort Roster",
          },
        });
        added++;
      }

      if (syncAudience) {
        const parts = fullName.split(/\s+/);
        await prisma.audienceSubscriber
          .upsert({
            where: { email },
            create: {
              email,
              firstName: parts[0] || fullName,
              lastName: parts.slice(1).join(" "),
              phone: String(r.phone || "").trim() || null,
              company: String(r.company || "").trim() || null,
              category: "ACADEMY",
              tags: JSON.stringify(["dexta-clan", cohortId, ...(batchName ? [batchName] : [])]),
              notes: `Imported from Dexta Clan Cohort (${cohortId})`,
            },
            update: {
              firstName: parts[0] || fullName,
              lastName: parts.slice(1).join(" ") || undefined,
              phone: String(r.phone || "").trim() || undefined,
              company: String(r.company || "").trim() || undefined,
            },
          })
          .catch(() => {});
      }
    }

    await logAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "CLAN_ROSTER_INGESTED",
      entity: "DextaClanMember",
      entityId: cohortId,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      userAgent: req.headers.get("user-agent"),
      metadata: { cohortId, added, updated, syncAudience },
    }).catch(() => {});

    return NextResponse.json({ success: true, added, updated }, { headers: CLAN_NO_STORE });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to ingest cohort roster" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}
