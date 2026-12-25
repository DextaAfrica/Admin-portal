import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import {
  EMPLOYEE_DATA_PRIVACY_POLICY,
  NDPA_PRIVACY_POLICY_VERSION,
  REQUIRED_ONBOARDING_DOCUMENTS,
} from "@/lib/hr/privacy-policy";
import {
  dispatchHrDepartmentNotifications,
  dispatchHrNotification,
} from "@/lib/hr/notifications";
import {
  renderDextaEmailFooter,
  renderDextaEmailHeader,
  resolveEmailAssetOrigin,
} from "@/lib/hr/email-brand";
import { sendEmail } from "@/lib/email/dispatcher";
import { logAuditEvent } from "@/lib/auth/audit";
import {
  HR_VAULT_COOKIE_NAME,
  encryptVaultBuffer,
  isOnboardingVaultUnlocked,
  signVaultSessionCookie,
} from "@/lib/hr/vault-crypto";

export const dynamic = "force-dynamic";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  const prefix = local.slice(0, 2);
  return `${prefix}***@${domain}`;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    await ensureHrSchema();
    const { token } = await context.params;
    const emp = await prisma.employeeProfile.findUnique({
      where: { onboardingToken: token },
      include: { documents: { orderBy: { createdAt: "desc" } } },
    });

    if (!emp) {
      return NextResponse.json({ error: "Invalid or expired onboarding link." }, { status: 404 });
    }

    if (emp.onboardingExpiresAt && Date.now() > new Date(emp.onboardingExpiresAt).getTime()) {
      return NextResponse.json(
        { error: "This 5-day onboarding link has expired. Please request a fresh link from HR." },
        { status: 410 }
      );
    }

    const unlocked = isOnboardingVaultUnlocked(req, token);
    const registeredEmail = emp.workEmail || emp.personalEmail || "";
    const daysRemaining = emp.onboardingExpiresAt
      ? Math.max(0, Math.ceil((new Date(emp.onboardingExpiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
      : 5;

    if (!unlocked) {
      return NextResponse.json({
        locked: true,
        daysRemaining,
        employee: {
          fullName: emp.fullName,
          department: emp.department,
          jobTitle: emp.jobTitle,
          maskedEmail: maskEmail(registeredEmail),
        },
      });
    }

    const hasPolicy = Boolean(emp.privacyPolicyAcceptedAt);
    const hasBiodata = Boolean(emp.phone && emp.nextOfKinName && emp.nextOfKinPhone);
    const hasBank = Boolean(emp.bankName && emp.bankAccountNumber);
    const uploadedCats = new Set(emp.documents.map((d) => d.category));
    const docHits = ["IDENTIFICATION", "QUALIFICATIONS", "GUARANTOR", "CONTRACT"].filter((c) =>
      uploadedCats.has(c)
    ).length;
    const completionPct = Math.round(
      (((hasPolicy ? 1 : 0) + (hasBiodata ? 1 : 0) + (hasBank ? 1 : 0) + docHits) / 7) * 100
    );

    return NextResponse.json({
      locked: false,
      daysRemaining,
      onboardingExpiresAt: emp.onboardingExpiresAt,
      completionPct,
      employee: {
        id: emp.id,
        employeeNumber: emp.employeeNumber,
        fullName: emp.fullName,
        workEmail: emp.workEmail,
        personalEmail: emp.personalEmail || "",
        phone: emp.phone || "",
        dateOfBirth: emp.dateOfBirth ? emp.dateOfBirth.toISOString().slice(0, 10) : "",
        maritalStatus: emp.maritalStatus || "",
        weddingAnniversary: emp.weddingAnniversary ? emp.weddingAnniversary.toISOString().slice(0, 10) : "",
        location: emp.location || "",
        nextOfKinName: emp.nextOfKinName || "",
        nextOfKinPhone: emp.nextOfKinPhone || "",
        emergencyContact: emp.emergencyContact || "",
        bankName: emp.bankName || "",
        bankAccountNumber: emp.bankAccountNumber || "",
        pfaName: emp.pfaName || "",
        pensionPin: emp.pensionPin || "",
        taxId: emp.taxId || "",
        annualRentPaid: emp.annualRentPaid || 0,
        department: emp.department,
        jobTitle: emp.jobTitle,
        privacyPolicyAcceptedAt: emp.privacyPolicyAcceptedAt,
        privacyPolicyVersion: emp.privacyPolicyVersion,
      },
      policy: EMPLOYEE_DATA_PRIVACY_POLICY,
      checklist: REQUIRED_ONBOARDING_DOCUMENTS,
      documents: emp.documents.map((d) => ({
        id: d.id,
        title: d.title,
        category: d.category,
        fileUrl: `/api/hr/documents/${d.id}/download?token=${encodeURIComponent(token)}`,
        verificationStatus: d.verificationStatus,
        scanNotes: d.scanNotes,
        sha256Hash: d.sha256Hash,
        updatedAt: d.updatedAt,
      })),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load onboarding portal" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    await ensureHrSchema();
    const { token } = await context.params;
    const emp = await prisma.employeeProfile.findUnique({
      where: { onboardingToken: token },
    });

    if (!emp) {
      return NextResponse.json({ error: "Invalid or expired onboarding link." }, { status: 404 });
    }

    const contentType = req.headers.get("content-type") || "";
    const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";
    const registeredEmail = emp.workEmail || emp.personalEmail || "";

    if (contentType.includes("application/json")) {
      const body = await req.json();

      // 1. Request 6-digit One-Time Access Code to registered email
      if (body.action === "request_otp") {
        if (!registeredEmail) {
          return NextResponse.json({ error: "No registered email found on staff profile." }, { status: 400 });
        }
        const otp = String(crypto.randomInt(100000, 999999));
        const otpHash = crypto.createHash("sha256").update(otp).digest("hex");
        const expiresAt = Date.now() + 10 * 60 * 1000;

        await prisma.systemSetting.upsert({
          where: { key: `VAULT_OTP_${emp.id}` },
          create: {
            key: `VAULT_OTP_${emp.id}`,
            value: `${otpHash}:${expiresAt}`,
            description: "Encrypted HR Onboarding Vault OTP",
          },
          update: {
            value: `${otpHash}:${expiresAt}`,
          },
        });

        const emailOrigin = resolveEmailAssetOrigin(req.headers.get("origin"));
        await sendEmail({
          to: registeredEmail,
          subject: `${otp} is your Encrypted Onboarding Vault Access Code`,
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden; background: #ffffff; color: #18181b;">
              ${renderDextaEmailHeader({
                origin: emailOrigin,
                eyebrow: "DEXTA AFRICA LIMITED • ENCRYPTED DOCUMENT VAULT",
                title: "One-Time Vault Access Code",
              })}
              <div style="padding: 24px 26px;">
                <p style="font-size: 14px; color: #3f3f46; line-height: 1.6; margin: 0 0 16px;">
                  Hello <strong>${emp.fullName}</strong>,<br/>
                  Enter this one-time encrypted access code to unlock your Dexta Africa Onboarding Document Vault:
                </p>
                <div style="margin: 20px 0; padding: 18px; background: #fafafa; border: 1px solid #e4e4e7; border-radius: 10px; text-align: center;">
                  <span style="font-family: ui-monospace, monospace; font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #ed2618;">${otp}</span>
                  <p style="margin: 8px 0 0; font-size: 11px; color: #71717a;">Valid for 10 minutes • AES-256 Encrypted Session</p>
                </div>
                <p style="font-size: 12px; color: #71717a; margin: 0;">IT Security &amp; HR have logged this access request.</p>
              </div>
              ${renderDextaEmailFooter()}
            </div>
          `,
          includeBulkHeaders: false,
        });

        await Promise.all([
          dispatchHrDepartmentNotifications(["IT"], {
            title: `Vault OTP Requested: ${emp.fullName}`,
            message: `One-time encrypted vault code sent to ${maskEmail(registeredEmail)} from IP ${clientIp}.`,
            type: "SYSTEM_ALERT",
            link: "/hr?tab=documents",
          }).catch(() => {}),
          logAuditEvent({
            actorId: emp.id,
            actorEmail: registeredEmail,
            action: "HR_VAULT_OTP_REQUESTED",
            entity: "EmployeeProfile",
            entityId: emp.id,
            ipAddress: clientIp,
          }).catch(() => {}),
        ]);

        return NextResponse.json({
          success: true,
          maskedEmail: maskEmail(registeredEmail),
        });
      }

      // 2. Verify 6-digit OTP and unlock vault
      if (body.action === "verify_otp") {
        const code = String(body.code || "").trim();
        if (!code) {
          return NextResponse.json({ error: "Access code is required." }, { status: 400 });
        }
        const record = await prisma.systemSetting.findUnique({
          where: { key: `VAULT_OTP_${emp.id}` },
        });
        if (!record?.value) {
          return NextResponse.json({ error: "No active code found. Please request a new code." }, { status: 400 });
        }
        const [storedHash, expStr] = record.value.split(":");
        if (Date.now() > Number(expStr)) {
          return NextResponse.json({ error: "Access code expired. Please request a new code." }, { status: 400 });
        }
        const providedHash = crypto.createHash("sha256").update(code).digest("hex");
        if (providedHash !== storedHash) {
          return NextResponse.json({ error: "Invalid access code. Please check your email." }, { status: 403 });
        }

        await prisma.systemSetting.delete({ where: { key: `VAULT_OTP_${emp.id}` } }).catch(() => {});

        await Promise.all([
          dispatchHrDepartmentNotifications(["IT"], {
            title: `Encrypted Vault Unlocked: ${emp.fullName}`,
            message: `${emp.fullName} unlocked their onboarding document vault via OTP (${clientIp}).`,
            type: "SYSTEM_ALERT",
            link: "/hr?tab=documents",
          }).catch(() => {}),
          logAuditEvent({
            actorId: emp.id,
            actorEmail: registeredEmail,
            action: "HR_VAULT_UNLOCKED",
            entity: "EmployeeProfile",
            entityId: emp.id,
            ipAddress: clientIp,
          }).catch(() => {}),
        ]);

        const sessionCookie = signVaultSessionCookie(token, 30 * 60 * 1000);
        const res = NextResponse.json({ success: true, unlocked: true });
        res.cookies.set(HR_VAULT_COOKIE_NAME, sessionCookie, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 1800,
          path: "/",
        });
        return res;
      }

      // 3. Accept NDPA Data Privacy & 3-Month Retention Policy
      if (body.action === "accept_privacy_policy") {
        if (!isOnboardingVaultUnlocked(req, token)) {
          return NextResponse.json({ error: "Vault session locked. Verify OTP first." }, { status: 403 });
        }
        const updated = await prisma.employeeProfile.update({
          where: { id: emp.id },
          data: {
            privacyPolicyAcceptedAt: new Date(),
            privacyPolicyVersion: NDPA_PRIVACY_POLICY_VERSION,
            privacyConsentIp: clientIp,
          },
        });
        return NextResponse.json({
          success: true,
          privacyPolicyAcceptedAt: updated.privacyPolicyAcceptedAt,
        });
      }

      // 4. Save Interactive Biodata, Next-of-Kin, Birthday & Salary Bank/PFA/TIN Details
      if (body.action === "save_profile_details") {
        if (!isOnboardingVaultUnlocked(req, token)) {
          return NextResponse.json({ error: "Vault session locked. Verify OTP first." }, { status: 403 });
        }
        if (!emp.privacyPolicyAcceptedAt) {
          return NextResponse.json({ error: "Accept the Data Privacy Policy first." }, { status: 400 });
        }
        const d = body.details || {};
        const parsedDob = d.dateOfBirth ? new Date(String(d.dateOfBirth)) : null;
        const validDob = parsedDob && !Number.isNaN(parsedDob.getTime()) ? parsedDob : undefined;
        const parsedWedding = d.weddingAnniversary ? new Date(String(d.weddingAnniversary)) : null;
        const validWedding =
          parsedWedding && !Number.isNaN(parsedWedding.getTime()) ? parsedWedding : undefined;

        await prisma.employeeProfile.update({
          where: { id: emp.id },
          data: {
            ...(d.personalEmail !== undefined && { personalEmail: String(d.personalEmail || "").trim() || null }),
            ...(d.phone && { phone: String(d.phone).trim() }),
            ...(validDob && { dateOfBirth: validDob }),
            ...(d.maritalStatus !== undefined && { maritalStatus: String(d.maritalStatus || "").trim() || null }),
            ...(d.weddingAnniversary !== undefined && {
              weddingAnniversary: validWedding || null,
            }),
            ...(d.location && { location: String(d.location).trim() }),
            ...(d.nextOfKinName !== undefined && { nextOfKinName: String(d.nextOfKinName || "").trim() || null }),
            ...(d.nextOfKinPhone !== undefined && { nextOfKinPhone: String(d.nextOfKinPhone || "").trim() || null }),
            ...(d.emergencyContact !== undefined && { emergencyContact: String(d.emergencyContact || "").trim() || null }),
            ...(d.bankName !== undefined && { bankName: String(d.bankName || "").trim() || null }),
            ...(d.bankAccountNumber !== undefined && { bankAccountNumber: String(d.bankAccountNumber || "").trim() || null }),
            ...(d.pfaName !== undefined && { pfaName: String(d.pfaName || "").trim() || null }),
            ...(d.pensionPin !== undefined && { pensionPin: String(d.pensionPin || "").trim() || null }),
            ...(d.taxId !== undefined && { taxId: String(d.taxId || "").trim() || null }),
            ...(d.annualRentPaid !== undefined && { annualRentPaid: Math.max(0, Number(d.annualRentPaid) || 0) }),
          },
        });

        await Promise.all([
          dispatchHrNotification({
            department: "HR",
            title: `Onboarding Details Updated: ${emp.fullName}`,
            message: `${emp.fullName} saved their Biodata, Next-of-Kin, and Salary Bank/PFA/TIN details.`,
            type: "APPROVAL_GRANTED",
            link: "/hr?tab=directory",
          }).catch(() => {}),
          logAuditEvent({
            actorId: emp.id,
            actorEmail: registeredEmail,
            action: "HR_ONBOARDING_DETAILS_SAVED",
            entity: "EmployeeProfile",
            entityId: emp.id,
            ipAddress: clientIp,
          }).catch(() => {}),
        ]);

        return NextResponse.json({ success: true });
      }

      return NextResponse.json({ error: "Unsupported JSON action" }, { status: 400 });
    }

    // 4. Multipart Encrypted File Upload
    if (!isOnboardingVaultUnlocked(req, token)) {
      return NextResponse.json(
        { error: "Encrypted vault session locked. Please verify your one-time email code." },
        { status: 403 }
      );
    }

    if (!emp.privacyPolicyAcceptedAt) {
      return NextResponse.json(
        { error: "Please accept the Employee Data Privacy & Retention Policy before uploading documents." },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const category = String(formData.get("category") || "").trim().toUpperCase();
    const title = String(formData.get("title") || category).trim();
    const replaceDocId = String(formData.get("replaceDocId") || "").trim();

    if (!file || !(file instanceof File) || !category) {
      return NextResponse.json({ error: "File and document category are required." }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Invalid file type. Only PDF, PNG, JPG, and WebP files are accepted." },
        { status: 400 }
      );
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File exceeds 10MB limit. Please upload a compressed PDF or image." },
        { status: 400 }
      );
    }

    const plainBuffer = Buffer.from(await file.arrayBuffer());
    const sha256Hash = crypto.createHash("sha256").update(plainBuffer).digest("hex");
    const encryptedBuffer = encryptVaultBuffer(plainBuffer);

    // Store encrypted payload in private persistent vault (NOT public/)
    const vaultDir = path.join(process.cwd(), "data", "hr-vault", emp.id);
    fs.mkdirSync(vaultDir, { recursive: true });
    const encFileName = `${crypto.randomUUID()}.enc`;
    fs.writeFileSync(path.join(vaultDir, encFileName), encryptedBuffer);
    const vaultUri = `vault://${emp.id}/${encFileName}`;

    const existingToReplace = replaceDocId
      ? await prisma.employeeDocument.findFirst({
          where: { id: replaceDocId, employeeId: emp.id },
        })
      : null;

    const doc = existingToReplace
      ? await prisma.employeeDocument.update({
          where: { id: existingToReplace.id },
          data: {
            title,
            fileUrl: vaultUri,
            fileSize: file.size,
            mimeType: file.type,
            verified: false,
            verificationStatus: "PENDING_HR_REVIEW",
            scanNotes: null,
            sha256Hash,
          },
        })
      : await prisma.employeeDocument.create({
          data: {
            employeeId: emp.id,
            title,
            category,
            fileUrl: vaultUri,
            fileSize: file.size,
            mimeType: file.type,
            verified: false,
            verificationStatus: "PENDING_HR_REVIEW",
            sha256Hash,
          },
        });

    await Promise.all([
      dispatchHrNotification({
        department: "HR",
        title: `Encrypted Onboarding Document Uploaded: ${emp.fullName}`,
        message: `${emp.fullName} uploaded ${title} (${category}) with AES-256 encryption for HR verification.`,
        type: "APPROVAL_REQUEST",
        link: "/hr?tab=documents",
      }).catch(() => {}),
      dispatchHrDepartmentNotifications(["IT"], {
        title: `Encrypted Vault Write: ${emp.fullName}`,
        message: `AES-256 encrypted file stored for ${emp.fullName} (${category}) • SHA256: ${sha256Hash.slice(0, 12)}...`,
        type: "SYSTEM_ALERT",
        link: "/hr?tab=documents",
      }).catch(() => {}),
      logAuditEvent({
        actorId: emp.id,
        actorEmail: registeredEmail,
        action: "HR_VAULT_DOCUMENT_ENCRYPTED_UPLOAD",
        entity: "EmployeeDocument",
        entityId: doc.id,
        ipAddress: clientIp,
        metadata: { category, sha256Hash },
      }).catch(() => {}),
    ]);

    return NextResponse.json({ success: true, document: doc }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Document upload failed" },
      { status: 500 }
    );
  }
}
