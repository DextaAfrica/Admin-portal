import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { logAuditEvent } from "@/lib/auth/audit";
import { ensureHrSchema } from "@/lib/hr/schema";
import { ensureCareersSchema } from "@/lib/careers/schema";
import { resolveHrScope } from "@/lib/hr/access";
import { dispatchHrDepartmentNotifications } from "@/lib/hr/notifications";
import { sendOfferCongratulationsEmail } from "@/lib/careers/ats-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureHrSchema();
    await ensureCareersSchema();
    const scope = resolveHrScope(user);

    const [requisitions, candidates, interviewedInquiries] = await Promise.all([
      prisma.manpowerRequisition.findMany({
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { candidates: true } } },
      }),
      scope.isHr || scope.isManagement || scope.isManager || scope.isFinance
        ? prisma.jobCandidate.findMany({
            orderBy: { createdAt: "desc" },
            include: { requisition: { select: { reference: true, jobTitle: true } } },
          })
        : [],
      scope.isHr || scope.isManagement || scope.isManager || scope.isFinance
        ? prisma.careerInquiry.findMany({
            where: { stage: { in: ["SHORTLISTED", "INTERVIEW_INVITED", "INTERVIEW_SCHEDULED", "INTERVIEWED"] } },
            include: { careerOpening: { select: { id: true, title: true, department: true, slug: true } } },
            orderBy: [{ matchScore: "desc" }, { createdAt: "desc" }],
            take: 50,
          })
        : [],
    ]);

    return NextResponse.json({ requisitions, candidates, interviewedInquiries });
  } catch (err: unknown) {
    console.error("Recruitment GET error:", err);
    return NextResponse.json({ error: "Failed to load recruitment records" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor) {
      return NextResponse.json({ error: "Read-only role cannot mutate recruitment." }, { status: 403 });
    }

    await ensureHrSchema();
    const body = await req.json();
    const kind = String(body.kind || "requisition");

    if (kind === "requisition") {
      if (!body.department || !body.jobTitle || !body.justification) {
        return NextResponse.json(
          { error: "Department, job title, and justification are required." },
          { status: 400 }
        );
      }

      const ref = `REQ-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const created = await prisma.manpowerRequisition.create({
        data: {
          reference: ref,
          department: String(body.department).trim(),
          jobTitle: String(body.jobTitle).trim(),
          headcount: Math.max(1, Number(body.headcount) || 1),
          employmentType: String(body.employmentType || "FULL_TIME"),
          justification: String(body.justification).trim(),
          jobDescription: String(body.jobDescription || "").trim(),
          salaryRange: String(body.salaryRange || "").trim(),
          requestedById: user.id,
          requestedBy: user.fullName || user.email,
          status: "PENDING_HR_REVIEW",
        },
      });

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "HR_REQUISITION_CREATED",
        entity: "ManpowerRequisition",
        entityId: created.id,
        metadata: { reference: created.reference, jobTitle: created.jobTitle },
      });

      return NextResponse.json({ requisition: created }, { status: 201 });
    }

    if (kind === "candidate") {
      if (!scope.isHr && !scope.isManagement && !scope.isManager) {
        return NextResponse.json({ error: "Only HR or Managers can add candidates." }, { status: 403 });
      }
      if (!body.fullName || !body.email || !body.roleApplied) {
        return NextResponse.json(
          { error: "Candidate name, email, and role applied are required." },
          { status: 400 }
        );
      }

      const candidate = await prisma.jobCandidate.create({
        data: {
          requisitionId: body.requisitionId || null,
          fullName: String(body.fullName).trim(),
          email: String(body.email).trim().toLowerCase(),
          phone: String(body.phone || "").trim(),
          department: String(body.department || "Operations").trim(),
          roleApplied: String(body.roleApplied).trim(),
          cvUrl: String(body.cvUrl || "").trim(),
          stage: "APPLIED",
        },
      });

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: "HR_CANDIDATE_ADDED",
        entity: "JobCandidate",
        entityId: candidate.id,
        metadata: { fullName: candidate.fullName, roleApplied: candidate.roleApplied },
      });

      return NextResponse.json({ candidate }, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported recruitment entity kind." }, { status: 400 });
  } catch (err: unknown) {
    console.error("Recruitment POST error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save recruitment record" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (scope.isAuditor) {
      return NextResponse.json({ error: "Read-only role cannot update recruitment." }, { status: 403 });
    }

    await ensureHrSchema();
    const body = await req.json();
    const kind = String(body.kind || "requisition");

    if (kind === "requisition") {
      const { id, action, notes } = body;
      if (!id || !action) {
        return NextResponse.json({ error: "Requisition id and action are required." }, { status: 400 });
      }

      let nextStatus = "";
      const updateData: any = {};

      if (action === "hr_forward") {
        if (!scope.isHr) return NextResponse.json({ error: "Only HR can forward requisitions." }, { status: 403 });
        nextStatus = "PENDING_MANAGEMENT_APPROVAL";
        updateData.hrNotes = notes || "";
      } else if (action === "mgmt_approve") {
        if (!scope.isManagement) {
          return NextResponse.json({ error: "Only Management (GM/MD) can approve requisitions." }, { status: 403 });
        }
        nextStatus = "APPROVED_OPEN";
        updateData.managementNotes = notes || "";
        updateData.approvedBy = user.email;
        updateData.approvedAt = new Date();
      } else if (action === "reject") {
        if (!scope.isHr && !scope.isManagement) {
          return NextResponse.json({ error: "Unauthorized to reject requisition." }, { status: 403 });
        }
        nextStatus = "REJECTED";
        updateData.managementNotes = notes || "";
      } else {
        return NextResponse.json({ error: "Invalid requisition action." }, { status: 400 });
      }

      updateData.status = nextStatus;
      const updated = await prisma.manpowerRequisition.update({
        where: { id },
        data: updateData,
      });

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: `HR_REQUISITION_${action.toUpperCase()}`,
        entity: "ManpowerRequisition",
        entityId: id,
        metadata: { status: nextStatus },
      });

      return NextResponse.json({ requisition: updated });
    }

    if (kind === "candidate") {
      if (!scope.isHr && !scope.isManagement && !scope.isManager && !scope.isFinance) {
        return NextResponse.json({ error: "Unauthorized to update candidate." }, { status: 403 });
      }
      const {
        id,
        action,
        stage,
        interviewDate,
        interviewScore,
        interviewNotes,
        offerSalary,
        offerResumption,
        offerStatus,
      } = body;
      if (!id) return NextResponse.json({ error: "Candidate id required." }, { status: 400 });

      const existing = await prisma.jobCandidate.findUnique({ where: { id } });
      if (!existing) return NextResponse.json({ error: "Candidate not found." }, { status: 404 });

      let nextStage = stage || existing.stage;
      let nextOfferStatus = offerStatus || existing.offerStatus;
      let emailSent = false;

      if (action === "propose_offer") {
        nextStage = "PENDING_ACCOUNTS_APPROVAL";
        nextOfferStatus = "PENDING_ACCOUNTS";
        await dispatchHrDepartmentNotifications(["FINANCE", "EXECUTIVE"], {
          title: `Salary Proposition: ${existing.fullName}`,
          message: `HR proposed ₦${Number(offerSalary || 0).toLocaleString()}/mo for ${existing.fullName} (${existing.roleApplied}). Awaiting Accounts budget sign-off.`,
          type: "APPROVAL_REQUEST",
          link: "/hr?tab=recruitment",
        });
      } else if (action === "accounts_approve_salary") {
        if (!scope.isFinance && !scope.isManagement) {
          return NextResponse.json(
            { error: "Only Accounts / Finance or Management can approve salary propositions." },
            { status: 403 }
          );
        }
        nextStage = "PENDING_MD_OFFER_APPROVAL";
        nextOfferStatus = "ACCOUNTS_APPROVED";
        await dispatchHrDepartmentNotifications(["EXECUTIVE", "HR"], {
          title: `Accounts Approved Salary: ${existing.fullName}`,
          message: `Accounts cleared ₦${Number(existing.offerSalary || 0).toLocaleString()}/mo for ${existing.fullName} (${existing.roleApplied}). Ready for MD Final Offer Approval.`,
          type: "APPROVAL_REQUEST",
          link: "/hr?tab=recruitment",
        });
      } else if (action === "mgmt_approve_offer") {
        if (!scope.isManagement && !scope.isHrManager) {
          return NextResponse.json(
            { error: "Only Management / MD or HR Manager can issue final job offers." },
            { status: 403 }
          );
        }
        nextStage = "OFFER_ISSUED";
        nextOfferStatus = "ISSUED";
      }

      const updated = await prisma.jobCandidate.update({
        where: { id },
        data: {
          stage: nextStage,
          interviewDate: interviewDate ? new Date(interviewDate) : existing.interviewDate,
          interviewScore: interviewScore !== undefined ? Number(interviewScore) : existing.interviewScore,
          interviewNotes: interviewNotes !== undefined ? interviewNotes : existing.interviewNotes,
          offerSalary: offerSalary !== undefined ? Number(offerSalary) : existing.offerSalary,
          offerResumption: offerResumption ? new Date(offerResumption) : existing.offerResumption,
          offerStatus: nextOfferStatus,
        },
      });

      if (action === "mgmt_approve_offer") {
        const token = `HRF-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
        await prisma.hrFormSubmission.create({
          data: {
            formType: "GUARANTOR_FORM",
            token,
            employeeName: updated.fullName,
            employeeEmail: updated.email,
            status: "DRAFT",
            payloadJson: JSON.stringify({
              candidateName: updated.fullName,
              candidateRole: `${updated.roleApplied} (${updated.department})`,
            }),
          },
        });
        const origin = req.headers.get("origin") || process.env.NEXT_PUBLIC_APP_URL || "http://ops.localhost:3000";
        const mailRes = await sendOfferCongratulationsEmail({
          candidate: {
            fullName: updated.fullName,
            email: updated.email,
            roleApplied: updated.roleApplied,
            department: updated.department,
            offerSalary: updated.offerSalary || 0,
            offerResumption: updated.offerResumption,
          },
          guarantorFormUrl: `${origin}/hr/forms/${token}`,
        });
        emailSent = mailRes.success;
      }

      // Automatically create Onboarding EmployeeProfile when Candidate is HIRED
      if (nextStage === "HIRED") {
        const existingEmp = await prisma.employeeProfile.findUnique({
          where: { workEmail: updated.email },
        });
        if (!existingEmp) {
          const empNum = `DXT-${Math.floor(100 + Math.random() * 900)}`;
          const start = updated.offerResumption || new Date();
          const probationEnd = new Date(start.getTime() + 90 * 24 * 60 * 60 * 1000);
          const gross = updated.offerSalary || 0;
          const emp = await prisma.employeeProfile.create({
            data: {
              employeeNumber: empNum,
              fullName: updated.fullName,
              workEmail: updated.email,
              personalEmail: updated.email,
              phone: updated.phone || "Pending",
              department: updated.department,
              jobTitle: updated.roleApplied,
              status: "ONBOARDING",
              startDate: start,
              probationEndDate: probationEnd,
              confirmationStatus: "PENDING",
              monthlyGross: gross,
              baseSalary: Math.round(gross * 0.4 * 100) / 100,
              allowances: Math.round(gross * 0.6 * 100) / 100,
            },
          });

          if (updated.cvUrl) {
            await prisma.employeeDocument.create({
              data: {
                employeeId: emp.id,
                title: `${updated.fullName} — CV / Resume`,
                category: "CV",
                fileUrl: updated.cvUrl,
              },
            });
          }

          await prisma.employmentHistory.create({
            data: {
              employeeId: emp.id,
              changeType: "HIRED",
              newValue: `${updated.roleApplied} (${updated.department})`,
              approvedBy: user.email,
              notes: "Auto-created from accepted recruitment offer.",
            },
          });

          await dispatchHrDepartmentNotifications(["IT", "HR"], {
            title: `New Hire Onboarding: ${updated.fullName}`,
            message: `${updated.fullName} (${updated.roleApplied}, ${updated.department}) is HIRED and in ONBOARDING. Please provision system access and onboarding checklist.`,
            type: "APPROVAL_REQUEST",
            link: "/it",
          });
        }
      }

      await logAuditEvent({
        actorId: user.id,
        actorEmail: user.email,
        action: `HR_CANDIDATE_${String(action || nextStage).toUpperCase()}`,
        entity: "JobCandidate",
        entityId: id,
        metadata: { stage: nextStage, emailSent },
      });

      return NextResponse.json({ candidate: updated, emailSent });
    }

    return NextResponse.json({ error: "Unsupported recruitment entity kind." }, { status: 400 });
  } catch (err: unknown) {
    console.error("Recruitment PATCH error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update recruitment record" },
      { status: 500 }
    );
  }
}
