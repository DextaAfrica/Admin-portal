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

    const unlocked = isOnboardingVaultUnlocked(req, token);
    const registeredEmail = emp.workEmail || emp.personalEmail || "";

    if (!unlocked) {
      return NextResponse.json({
        locked: true,
        employee: {
          fullName: emp.fullName,
          department: emp.department,
          jobTitle: emp.jobTitle,
          maskedEmail: maskEmail(registeredEmail),
        },
      });
    }

    return NextResponse.json({
      locked: false,
      employee: {
        id: emp.id,
        employeeNumber: emp.employeeNumber,
        fullName: emp.fullName,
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

        await sendEmail({
          to: registeredEmail,
          subject: `${otp} is your Encrypted Onboarding Vault Access Code`,
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 28px; border: 1px solid #e4e4e7; border-radius: 14px; background: #ffffff; color: #18181b;">
              <p style="margin: 0; font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: #ed2618; font-weight: 800;">DEXTA AFRICA • ENCRYPTED DOCUMENT VAULT</p>
              <h2 style="margin: 8px 0 12px; font-size: 20px; font-weight: 800;">One-Time Vault Access Code</h2>
              <p style="font-size: 14px; color: #3f3f46; line-height: 1.6;">
                Hello <strong>${emp.fullName}</strong>,<br/>
                Enter this one-time encrypted access code to unlock your Dexta Africa Onboarding Document Vault:
              </p>
              <div style="margin: 20px 0; padding: 18px; background: #fafafa; border: 1px solid #e4e4e7; border-radius: 10px; text-align: center;">
                <span style="font-family: ui-monospace, monospace; font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #ed2618;">${otp}</span>
                <p style="margin: 8px 0 0; font-size: 11px; color: #71717a;">Valid for 10 minutes • AES-256 Encrypted Session</p>
              </div>
              <p style="font-size: 12px; color: #71717a; margin: 0;">IT Security &amp; HR have logged this access request.</p>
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

    const existingRejected = await prisma.employeeDocument.findFirst({
      where: { employeeId: emp.id, category, verificationStatus: "REJECTED_REUPLOAD" },
    });

    const doc = existingRejected
      ? await prisma.employeeDocument.update({
          where: { id: existingRejected.id },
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
