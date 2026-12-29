import { NextResponse } from "next/server";
import { getCurrentSession, type SessionUser } from "@/lib/auth/session";
import { requireDepartmentAccess } from "@/lib/auth/api-guard";
import { prisma } from "@/lib/prisma";

const DEFAULT_NDPR_NOTICE =
  "In compliance with the Nigeria Data Protection Act (NDPA / NDPR), Dexta Africa Limited collects and processes your registration details, professional credentials, and uploaded documents strictly for Dexta Clan Academy admissions, live class delivery, certificate verification, and—where you opt in—receiving class materials and executive updates. You may request access, correction, or deletion at any time.";

let seededOnce = false;

export async function ensureClanSchema() {
  if (seededOnce) return;
  try {
    const count = await prisma.dextaClanCohort.count();
    if (count === 0) {
      await prisma.dextaClanCohort.createMany({
        data: [
          {
            id: "clan-cohort-1",
            cohortNumber: 1,
            name: "Cohort 1: Foundations of Real Estate Advisory",
            theme: "Real Estate Certification Masterclass 1.0",
            description:
              "Inaugural certification cohort establishing core Nigerian land title, legal due diligence, and capital structuring.",
            status: "completed",
            startDate: new Date("2025-03-01T09:00:00Z"),
            endDate: new Date("2025-03-29T17:00:00Z"),
            certificationDate: new Date("2025-04-05T12:00:00Z"),
            targetCapacity: 50,
            registrationSlug: "dexta-clan-cohort-1",
            formId: "dexta-clan-cohort-1",
            assignedStaffName: "Dexta Africa Executive Desk",
            assignedStaffEmail: "clan@dextaafrica.com",
          },
          {
            id: "clan-cohort-2",
            cohortNumber: 2,
            name: "Cohort 2: Commercial & High-Yield Asset Acquisition",
            theme: "Real Estate Certification Masterclass 2.0",
            description:
              "Advanced property modeling, feasibility analyses, and corporate client deal closing.",
            status: "completed",
            startDate: new Date("2025-08-01T09:00:00Z"),
            endDate: new Date("2025-08-30T17:00:00Z"),
            certificationDate: new Date("2025-09-06T12:00:00Z"),
            targetCapacity: 75,
            registrationSlug: "dexta-clan-cohort-2",
            formId: "dexta-clan-cohort-2",
            assignedStaffName: "Dexta Africa Executive Desk",
            assignedStaffEmail: "clan@dextaafrica.com",
          },
          {
            id: "clan-cohort-3",
            cohortNumber: 3,
            name: "Cohort 3: Syndication & Sovereign Developer Partnerships",
            theme: "Real Estate Certification Masterclass 3.0",
            description:
              "Cross-border investor relations, diaspora real estate portfolios, and high-value transactions.",
            status: "completed",
            startDate: new Date("2026-02-01T09:00:00Z"),
            endDate: new Date("2026-02-28T17:00:00Z"),
            certificationDate: new Date("2026-03-07T12:00:00Z"),
            targetCapacity: 85,
            registrationSlug: "dexta-clan-cohort-3",
            formId: "dexta-clan-cohort-3",
            assignedStaffName: "Dexta Africa Executive Desk",
            assignedStaffEmail: "clan@dextaafrica.com",
          },
          {
            id: "clan-cohort-4",
            cohortNumber: 4,
            name: "Cohort 4: The High-Performing Realtor",
            theme: "Real Estate Certification Masterclass 4.0",
            description:
              "Active flagship cohort focused on scaling enterprise brokerage, luxury listings, digital marketing automation, and institutional closing.",
            status: "in_progress",
            startDate: new Date("2026-11-25T19:00:00Z"),
            endDate: new Date("2026-12-15T21:00:00Z"),
            certificationDate: new Date("2026-12-20T14:00:00Z"),
            targetCapacity: 120,
            registrationSlug: "dexta-clan-cohort-4",
            formId: "dexta-clan-cohort-4",
            ndprNotice: DEFAULT_NDPR_NOTICE,
            assignedStaffName: "Dexta Academy Desk",
            assignedStaffEmail: "clan@dextaafrica.com",
          },
        ],
      });
    }

    const formCheck = await prisma.customForm.findUnique({
      where: { slug: "dexta-clan-cohort-4" },
    });
    if (!formCheck) {
      await prisma.customForm.create({
        data: {
          slug: "dexta-clan-cohort-4",
          title: "Dexta Clan: Real Estate Certification Masterclass 4.0",
          description:
            "Official cohort registration portal for Dexta Clan Cohort 4 — The High-Performing Realtor.",
          formType: "event",
          status: "active",
          routePrefix: "/events",
          eventLocation:
            "Dexta Africa Executive Gallery, Victoria Island, Lagos & Live Hybrid Stream",
          eventDate: new Date("2026-11-25T19:00:00Z"),
          requireConsent: true,
          consentNotice: DEFAULT_NDPR_NOTICE,
          confirmationSubject:
            "Congratulations! Application Received: Dexta Clan Cohort 4",
          confirmationMessage:
            "Thank you for applying to Dexta Clan Cohort 4. Our admissions committee will share your live class schedule and preparation materials shortly.",
          fields: JSON.stringify([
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
          ]),
          metadata: JSON.stringify({
            bannerTitle: "Dexta Clan Academy",
            cohort: "Cohort 4",
            cohortId: "clan-cohort-4",
            primaryColor: "#DC2626",
          }),
        },
      });
    }

    seededOnce = true;
  } catch (err) {
    console.warn("[ensureClanSchema warning]:", err);
  }
}

export const CLAN_NO_STORE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

const CLAN_ALLOWED_DEPARTMENTS = [
  "IT",
  "EXECUTIVE",
  "MARKETING",
  "CRM",
  "SALES",
  "HR",
];

/**
 * Enforces authenticated, non-client, department-scoped access for Dexta Clan Academy APIs.
 */
export async function requireClanAccess(): Promise<
  | { user: SessionUser; denied: null }
  | { user: null; denied: NextResponse }
> {
  const { user } = await getCurrentSession();
  if (!user) {
    return {
      user: null,
      denied: NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: CLAN_NO_STORE }
      ),
    };
  }

  if (String(user.role || "").toUpperCase() === "CLIENT") {
    return {
      user: null,
      denied: NextResponse.json(
        { error: "Forbidden: Academy governance is restricted to internal staff." },
        { status: 403, headers: CLAN_NO_STORE }
      ),
    };
  }

  const deptDenied = requireDepartmentAccess(
    user,
    CLAN_ALLOWED_DEPARTMENTS,
    "Forbidden: Dexta Clan Academy management is restricted to Executive, IT, Marketing, Commercial, and HR."
  );
  if (deptDenied) {
    return { user: null, denied: deptDenied };
  }

  return { user, denied: null };
}

/**
 * Verifies file magic bytes for PNG, JPEG, WebP, or PDF to prevent spoofed MIME uploads.
 */
export function detectSafeEflierExt(buf: Buffer): ".png" | ".jpg" | ".webp" | ".pdf" | null {
  if (buf.length < 4) return null;
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return ".png";
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return ".jpg";
  }
  // PDF: %PDF-
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return ".pdf";
  }
  // WebP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return ".webp";
  }
  return null;
}
