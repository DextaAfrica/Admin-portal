import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email/dispatcher";

export interface ScreeningQuestion {
  id: string;
  question: string;
  requiredKeywords?: string;
}

export function computeApplicantMatchScore(params: {
  requirements: string[];
  screeningQuestions: ScreeningQuestion[];
  yearsExperience: number;
  coverLetter?: string;
  screeningAnswers: Record<string, string>;
}): number {
  const haystack = `${params.coverLetter || ""} ${Object.values(params.screeningAnswers || {}).join(" ")}`.toLowerCase();

  // 1. Requirements keyword overlap (up to 45 points)
  let reqScore = 25;
  const reqWords = params.requirements
    .join(" ")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);
  const uniqueReq = Array.from(new Set(reqWords));
  if (uniqueReq.length > 0) {
    const matched = uniqueReq.filter((w) => haystack.includes(w)).length;
    reqScore = Math.round((matched / Math.min(uniqueReq.length, 10)) * 45);
    reqScore = Math.min(45, Math.max(10, reqScore));
  }

  // 2. Screening questions completion & keyword match (up to 35 points)
  let screenScore = 25;
  if (params.screeningQuestions.length > 0) {
    let earned = 0;
    const perQ = 35 / params.screeningQuestions.length;
    for (const q of params.screeningQuestions) {
      const ans = String(params.screeningAnswers?.[q.id] || "").trim();
      if (!ans) continue;
      const kws = String(q.requiredKeywords || "")
        .toLowerCase()
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
      if (kws.length === 0) {
        earned += perQ;
      } else {
        const hit = kws.some((kw) => ans.toLowerCase().includes(kw));
        earned += hit ? perQ : perQ * 0.4;
      }
    }
    screenScore = Math.round(earned);
  }

  // 3. Experience points (up to 20 points)
  const expScore = Math.min(20, Math.max(0, Math.round((params.yearsExperience || 0) * 4)));

  return Math.min(100, Math.max(0, reqScore + screenScore + expScore));
}

export async function sendApplicantAutoAckEmail(params: {
  opening: {
    title: string;
    department: string;
    autoAckSubject?: string | null;
    autoAckBody?: string | null;
  };
  inquiry: {
    id: string;
    applicantName: string;
    applicantEmail: string;
  };
}): Promise<{ success: boolean; error?: string }> {
  const subject =
    params.opening.autoAckSubject?.trim() ||
    `Application Received: ${params.opening.title} — Dexta Africa Limited`;

  const bodyText =
    params.opening.autoAckBody?.trim() ||
    `Thank you for applying for the ${params.opening.title} (${params.opening.department}) position at Dexta Africa Limited. Our Talent & People team has received your application and is currently reviewing your profile against the role requirements. Shortlisted candidates will receive an interview invitation directly via email.`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden; color: #18181b;">
      <div style="background: #18181b; color: #ffffff; padding: 22px 26px; border-bottom: 4px solid #ed2618;">
        <p style="margin: 0; font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: #f87171; font-weight: 800;">DEXTA AFRICA CAREERS</p>
        <h1 style="margin: 6px 0 0; font-size: 20px; font-weight: 800;">Application Confirmed</h1>
        <p style="margin: 4px 0 0; font-size: 13px; color: #d4d4d8;">${params.opening.title} • ${params.opening.department}</p>
      </div>
      <div style="padding: 24px 26px; font-size: 14px; line-height: 1.7; color: #3f3f46;">
        <p style="margin: 0 0 12px;">Dear <strong>${params.inquiry.applicantName}</strong>,</p>
        <p style="margin: 0 0 18px; white-space: pre-line;">${bodyText}</p>
        <div style="background: #fafafa; border: 1px solid #e4e4e7; border-radius: 10px; padding: 12px 16px; font-size: 12px; color: #52525b;">
          <strong>Reference ID:</strong> ${params.inquiry.id.slice(0, 8).toUpperCase()}
        </div>
      </div>
    </div>
  `;

  const res = await sendEmail({
    to: params.inquiry.applicantEmail,
    subject,
    html,
    includeBulkHeaders: false,
  });

  await prisma.careerInquiry.update({
    where: { id: params.inquiry.id },
    data: {
      autoAckStatus: res.success ? "SENT" : "FAILED",
      ...(res.success ? { autoAckSentAt: new Date() } : {}),
    },
  });

  return res;
}

export async function sendInterviewInviteEmail(params: {
  opening: { title: string; department: string };
  inquiry: { id: string; applicantName: string; applicantEmail: string };
  interviewDate: string;
  interviewMode: string;
  interviewVenue: string;
  notes?: string;
}): Promise<{ success: boolean; error?: string }> {
  const dt = new Date(params.interviewDate);
  const formattedDate = Number.isNaN(dt.getTime())
    ? params.interviewDate
    : dt.toLocaleString("en-NG", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden; color: #18181b;">
      <div style="background: #18181b; color: #ffffff; padding: 22px 26px; border-bottom: 4px solid #ed2618;">
        <p style="margin: 0; font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: #f87171; font-weight: 800;">DEXTA AFRICA TALENT TEAM</p>
        <h1 style="margin: 6px 0 0; font-size: 20px; font-weight: 800;">Interview Invitation</h1>
        <p style="margin: 4px 0 0; font-size: 13px; color: #d4d4d8;">${params.opening.title} • ${params.opening.department}</p>
      </div>
      <div style="padding: 24px 26px; font-size: 14px; line-height: 1.7; color: #3f3f46;">
        <p style="margin: 0 0 12px;">Dear <strong>${params.inquiry.applicantName}</strong>,</p>
        <p style="margin: 0 0 16px;">
          Congratulations! Following our review of your application for <strong>${params.opening.title}</strong>, we would like to invite you for an interview.
        </p>
        <div style="background: #fafafa; border: 1px solid #e4e4e7; border-radius: 10px; padding: 16px; margin-bottom: 16px; font-size: 13px;">
          <p style="margin: 0 0 6px;"><strong>Date &amp; Time:</strong> ${formattedDate}</p>
          <p style="margin: 0 0 6px;"><strong>Interview Format:</strong> ${params.interviewMode}</p>
          <p style="margin: 0;"><strong>Venue / Meeting Link:</strong> ${params.interviewVenue}</p>
        </div>
        ${
          params.notes
            ? `<p style="margin: 0 0 16px; font-size: 13px; color: #52525b;"><strong>Additional Notes:</strong> ${params.notes}</p>`
            : ""
        }
        <p style="margin: 0; font-size: 13px; color: #52525b;">
          Please reply to this email to confirm your availability. We look forward to speaking with you.
        </p>
      </div>
    </div>
  `;

  const res = await sendEmail({
    to: params.inquiry.applicantEmail,
    subject: `Interview Invitation: ${params.opening.title} — Dexta Africa Limited`,
    html,
    includeBulkHeaders: false,
  });

  if (res.success) {
    await prisma.careerInquiry.update({
      where: { id: params.inquiry.id },
      data: {
        stage: "INTERVIEW_INVITED",
        interviewDate: Number.isNaN(dt.getTime()) ? null : dt,
        interviewMode: params.interviewMode,
        interviewVenue: params.interviewVenue,
        interviewInvitedAt: new Date(),
      },
    });
  }

  return res;
}

export async function sendOfferCongratulationsEmail(params: {
  candidate: {
    fullName: string;
    email: string;
    roleApplied: string;
    department: string;
    offerSalary: number;
    offerResumption?: Date | string | null;
  };
  guarantorFormUrl?: string;
}): Promise<{ success: boolean; error?: string }> {
  const grossFormatted = `₦${Number(params.candidate.offerSalary || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  const resumptionStr = params.candidate.offerResumption
    ? new Date(params.candidate.offerResumption).toLocaleDateString("en-NG", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "To be confirmed with HR";

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; overflow: hidden; color: #18181b;">
      <div style="background: linear-gradient(135deg, #18181b 0%, #27272a 100%); color: #ffffff; padding: 26px 28px; border-bottom: 4px solid #ed2618;">
        <p style="margin: 0; font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: #f87171; font-weight: 800;">DEXTA AFRICA LIMITED • OFFICIAL OFFER</p>
        <h1 style="margin: 8px 0 0; font-size: 22px; font-weight: 800;">Congratulations, ${params.candidate.fullName}!</h1>
        <p style="margin: 4px 0 0; font-size: 13px; color: #d4d4d8;">Offer of Employment — ${params.candidate.roleApplied}</p>
      </div>
      <div style="padding: 26px 28px; font-size: 14px; line-height: 1.7; color: #3f3f46;">
        <p style="margin: 0 0 14px;">Dear <strong>${params.candidate.fullName}</strong>,</p>
        <p style="margin: 0 0 16px;">
          Following your successful interview with our panel, we are delighted to congratulate you and extend an official offer to join <strong>Dexta Africa Limited</strong> as <strong>${params.candidate.roleApplied}</strong> in our <strong>${params.candidate.department}</strong> department.
        </p>

        <div style="background: #fafafa; border: 1px solid #e4e4e7; border-radius: 12px; padding: 16px 18px; margin-bottom: 18px; font-size: 13px;">
          <p style="margin: 0 0 6px;"><strong>Position:</strong> ${params.candidate.roleApplied}</p>
          <p style="margin: 0 0 6px;"><strong>Department:</strong> ${params.candidate.department}</p>
          <p style="margin: 0 0 6px;"><strong>Proposed Monthly Gross:</strong> <span style="color: #059669; font-weight: 800;">${grossFormatted}</span></p>
          <p style="margin: 0;"><strong>Expected Resumption Date:</strong> ${resumptionStr}</p>
        </div>

        ${
          params.guarantorFormUrl
            ? `<div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 16px 18px; margin-bottom: 18px;">
                <p style="margin: 0 0 8px; font-size: 13px; font-weight: 700; color: #991b1b;">Next Step — Complete Onboarding Guarantor Form</p>
                <p style="margin: 0 0 12px; font-size: 12.5px; color: #7f1d1d;">
                  To finalize your onboarding file ahead of resumption, please have your guarantor complete our digital attestation form using the button below:
                </p>
                <a href="${params.guarantorFormUrl}" style="display: inline-block; background: #ed2618; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 10px 18px; border-radius: 8px;">
                  Open Guarantor Form
                </a>
              </div>`
            : ""
        }

        <p style="margin: 0; font-size: 13px; color: #52525b;">
          Please reply to this email to confirm your acceptance. Welcome to Dexta Africa!
        </p>
      </div>
    </div>
  `;

  return sendEmail({
    to: params.candidate.email,
    subject: `Congratulations & Official Offer: ${params.candidate.roleApplied} — Dexta Africa Limited`,
    html,
    includeBulkHeaders: false,
  });
}
