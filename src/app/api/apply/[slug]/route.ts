import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureCareersSchema } from "@/lib/careers/schema";
import {
  computeApplicantMatchScore,
  sendApplicantAutoAckEmail,
  type ScreeningQuestion,
} from "@/lib/careers/ats-engine";

export const dynamic = "force-dynamic";

function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    await ensureCareersSchema();
    const { slug } = await context.params;
    const opening = await prisma.careerOpening.findUnique({
      where: { slug },
      include: { _count: { select: { inquiries: true } } },
    });

    if (!opening) {
      return NextResponse.json({ error: "Job opening not found." }, { status: 404 });
    }

    const currentCount = opening._count.inquiries;
    const maxApplicants = opening.maxApplicants || 0;
    const capReached = maxApplicants > 0 && currentCount >= maxApplicants;
    const isClosed =
      opening.status === "CLOSED" ||
      opening.status === "FILLED_PENDING_TAKEDOWN" ||
      capReached;

    return NextResponse.json({
      opening: {
        id: opening.id,
        slug: opening.slug,
        title: opening.title,
        department: opening.department,
        location: opening.location,
        type: opening.type,
        summary: opening.summary,
        flierUrl: opening.flierUrl,
        requirements: parseJsonArray<string>(opening.requirements),
        benefits: parseJsonArray<string>(opening.benefits),
        screeningQuestions: parseJsonArray<ScreeningQuestion>(opening.screeningQuestions),
        maxApplicants,
        currentApplicantsCount: currentCount,
        remainingSlots: maxApplicants > 0 ? Math.max(0, maxApplicants - currentCount) : null,
        isClosed,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load job opening" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    await ensureCareersSchema();
    const { slug } = await context.params;

    const opening = await prisma.careerOpening.findUnique({
      where: { slug },
      include: { _count: { select: { inquiries: true } } },
    });

    if (!opening) {
      return NextResponse.json({ error: "Job opening not found." }, { status: 404 });
    }

    const currentCount = opening._count.inquiries;
    const maxApplicants = opening.maxApplicants || 0;

    if (
      opening.status === "CLOSED" ||
      opening.status === "FILLED_PENDING_TAKEDOWN" ||
      (maxApplicants > 0 && currentCount >= maxApplicants)
    ) {
      if (opening.status !== "CLOSED") {
        await prisma.careerOpening.update({
          where: { id: opening.id },
          data: { status: "CLOSED", published: false },
        });
      }
      return NextResponse.json(
        { error: "Applications are closed. This role has reached its maximum applicant limit." },
        { status: 409 }
      );
    }

    const body = await req.json();
    const applicantName = String(body.applicantName || "").trim();
    const applicantEmail = String(body.applicantEmail || "").trim().toLowerCase();
    const applicantPhone = String(body.applicantPhone || "").trim() || null;
    const resumeUrl = String(body.resumeUrl || "").trim() || null;
    const portfolioUrl = String(body.portfolioUrl || "").trim() || null;
    const coverLetter = String(body.coverLetter || "").trim() || null;
    const yearsExperience = Math.max(0, Math.round(Number(body.yearsExperience) || 0));
    const screeningAnswers: Record<string, string> =
      body.screeningAnswers && typeof body.screeningAnswers === "object"
        ? body.screeningAnswers
        : {};

    if (!applicantName || !applicantEmail) {
      return NextResponse.json(
        { error: "Full name and email address are required." },
        { status: 400 }
      );
    }

    const duplicate = await prisma.careerInquiry.findFirst({
      where: { careerOpeningId: opening.id, applicantEmail },
    });
    if (duplicate) {
      return NextResponse.json(
        { error: "An application with this email address has already been submitted for this role." },
        { status: 409 }
      );
    }

    const requirements = parseJsonArray<string>(opening.requirements);
    const screeningQuestions = parseJsonArray<ScreeningQuestion>(opening.screeningQuestions);
    const matchScore = computeApplicantMatchScore({
      requirements,
      screeningQuestions,
      yearsExperience,
      coverLetter: coverLetter || "",
      screeningAnswers,
    });

    const inquiry = await prisma.careerInquiry.create({
      data: {
        careerOpeningId: opening.id,
        applicantName,
        applicantEmail,
        applicantPhone,
        resumeUrl,
        portfolioUrl,
        yearsExperience,
        coverLetter,
        screeningAnswers: JSON.stringify(screeningAnswers),
        matchScore,
        stage: matchScore >= 70 ? "SHORTLISTED" : "APPLIED",
        source: "APPLICATION_FORM",
      },
    });

    // Enforce hard applicant cap — auto-close if limit reached
    if (maxApplicants > 0 && currentCount + 1 >= maxApplicants) {
      await prisma.careerOpening.update({
        where: { id: opening.id },
        data: { status: "CLOSED", published: false },
      });
    }

    // Dispatch automatic confirmation email
    await sendApplicantAutoAckEmail({
      opening,
      inquiry,
    }).catch((err) => console.warn("Auto-ack email warning:", err));

    return NextResponse.json(
      {
        success: true,
        referenceId: inquiry.id.slice(0, 8).toUpperCase(),
        matchScore,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Application submission failed" },
      { status: 500 }
    );
  }
}
