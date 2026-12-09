import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Lock, ShieldCheck, XCircle } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { ensureCertificateSchema } from "@/lib/certificates/schema";
import { verifyVerificationToken } from "@/lib/certificates/verification-token";
import { backendApi } from "@/lib/backend-api";
import { DextaLogo } from "@/components/ui/DextaLogo";
import { VerifiedCredentialAnimation } from "@/components/certificates/VerifiedCredentialAnimation";

export const dynamic = "force-dynamic";

export default async function VerifyCertificatePage({
  params,
}: {
  params: { code: string };
}) {
  const host = (headers().get("host") || "").split(":")[0].toLowerCase();
  if (host.startsWith("admin.")) {
    notFound();
  }

  const rawToken = decodeURIComponent(params.code || "").trim();
  const verifiedCode = verifyVerificationToken(rawToken);

  if (!verifiedCode) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070A0F] text-slate-900 dark:text-slate-100 flex flex-col select-none">
        <header className="border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#0B0E14]/90 backdrop-blur-md">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <DextaLogo className="h-7 w-auto" />
              <span className="hidden sm:inline-block h-4 w-px bg-slate-200 dark:bg-white/15" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Protected Credential Verification
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-500/10 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
              <Lock className="h-3.5 w-3.5" />
              Gated Access
            </span>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-md rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1017] p-8 shadow-xl space-y-5 text-center">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <Lock className="h-7 w-7" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Verification Link Invalid
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                This credential verification endpoint requires a valid cryptographically signed link. Raw certificate IDs are not accepted.
              </p>
            </div>
          </div>
        </main>

        <footer className="border-t border-slate-200/80 dark:border-white/10 py-5 text-center text-[11px] text-slate-400">
          &copy; {new Date().getFullYear()} Dexta Africa Limited &bull; Protected Credential Verification
        </footer>
      </div>
    );
  }

  await ensureCertificateSchema();

  const localRecord = await prisma.certificateRecipient.findUnique({
    where: { certificateCode: verifiedCode },
    include: {
      batch: {
        include: {
          template: { select: { name: true } },
        },
      },
    },
  });

  // Fallback to Go Core Backend only after cryptographic token validation
  const goRes = !localRecord
    ? await backendApi.certificates.verify(verifiedCode).catch(() => null)
    : null;
  const goRecord = goRes?.data as
    | {
        fullName?: string;
        programName?: string;
        templateName?: string;
        issuedAt?: string;
      }
    | undefined;

  const verifiedData = localRecord
    ? {
        fullName: localRecord.fullName,
        programName: localRecord.batch.programName || localRecord.batch.title,
        templateName: localRecord.batch.template.name,
        issuedAt: localRecord.sentAt || localRecord.createdAt,
      }
    : goRecord?.fullName
      ? {
          fullName: goRecord.fullName,
          programName: goRecord.programName || "Dexta Africa Program",
          templateName: goRecord.templateName || "Official Certificate",
          issuedAt: goRecord.issuedAt || new Date().toISOString(),
        }
      : null;

  const issuedDate = verifiedData
    ? new Date(verifiedData.issuedAt).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "";

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070A0F] text-slate-900 dark:text-slate-100 flex flex-col select-none">
      <header className="border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#0B0E14]/90 backdrop-blur-md print:hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <DextaLogo className="h-7 w-auto" />
            <span className="hidden sm:inline-block h-4 w-px bg-slate-200 dark:bg-white/15" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Official Credential Verification
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            Verified Registry
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl space-y-5">
          {verifiedData ? (
            <VerifiedCredentialAnimation
              fullName={verifiedData.fullName}
              programName={verifiedData.programName}
              templateName={verifiedData.templateName}
              issuedDate={issuedDate}
            />
          ) : (
            <div className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1017] p-8 shadow-xl space-y-5 text-center">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
                <XCircle className="h-8 w-8" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  Credential Record Not Found
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  No active credential matches this verification token. Please check the link from your official certificate email.
                </p>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200/80 dark:border-white/10 py-5 text-center text-[11px] text-slate-400 print:hidden">
        &copy; {new Date().getFullYear()} Dexta Africa Limited &bull; Protected Credential Verification
      </footer>
    </div>
  );
}
