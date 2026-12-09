import Link from "next/link";
import { Award, CheckCircle2, XCircle, ShieldCheck, Building2, Calendar, Hash } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { ensureCertificateSchema } from "@/lib/certificates/schema";
import { backendApi } from "@/lib/backend-api";
import { DextaLogo } from "@/components/ui/DextaLogo";
import { VerifyActions, VerifyLookupForm } from "@/components/certificates/VerifyRegistryActions";

export const dynamic = "force-dynamic";

export default async function VerifyCertificatePage({
  params,
}: {
  params: { code: string };
}) {
  await ensureCertificateSchema();

  const decodedCode = decodeURIComponent(params.code || "").trim();
  const localRecord = await prisma.certificateRecipient.findUnique({
    where: { certificateCode: decodedCode },
    include: {
      batch: {
        include: {
          template: { select: { name: true } },
        },
      },
    },
  });

  // Fallback to Go Core Backend if not found in local SQLite
  const goRes = !localRecord
    ? await backendApi.certificates.verify(decodedCode).catch(() => null)
    : null;
  const goRecord = goRes?.data as
    | {
        certificateCode?: string;
        fullName?: string;
        programName?: string;
        templateName?: string;
        issuedAt?: string;
      }
    | undefined;

  const verifiedData = localRecord
    ? {
        certificateCode: localRecord.certificateCode,
        fullName: localRecord.fullName,
        programName: localRecord.batch.programName || localRecord.batch.title,
        templateName: localRecord.batch.template.name,
        issuedAt: localRecord.sentAt || localRecord.createdAt,
      }
    : goRecord?.fullName
      ? {
          certificateCode: goRecord.certificateCode || decodedCode,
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
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070A0F] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Standalone Public Verifier Header */}
      <header className="border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#0B0E14]/90 backdrop-blur-md print:hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/verify" className="flex items-center gap-3">
            <DextaLogo className="h-7 w-auto" />
            <span className="hidden sm:inline-block h-4 w-px bg-slate-200 dark:bg-white/15" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Credential Verifier
            </span>
          </Link>
          <Link
            href="/verify"
            className="text-xs font-bold text-[#ED2618] hover:underline"
          >
            Verify Another ID &rarr;
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-2xl space-y-5">
          {verifiedData ? (
            <div className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1017] overflow-hidden shadow-xl">
              {/* Top Verified Seal Banner */}
              <div className="bg-gradient-to-r from-emerald-600/15 via-emerald-500/10 to-transparent border-b border-emerald-500/20 px-6 py-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  {/* Official Visual Verified Stamp Graphic */}
                  <div className="relative h-14 w-14 shrink-0 rounded-2xl bg-emerald-600 text-white flex flex-col items-center justify-center shadow-lg shadow-emerald-600/25 ring-4 ring-emerald-500/20">
                    <CheckCircle2 className="h-6 w-6" />
                    <span className="text-[8px] font-black tracking-widest uppercase mt-0.5">
                      VERIFIED
                    </span>
                  </div>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Official Verified Credential
                    </p>
                    <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 mt-0.5">
                      Authenticated by the Dexta Africa Limited Credential Registry
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 text-white px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider shadow-xs">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Authentic &amp; Active
                </span>
              </div>

              {/* Credential Body */}
              <div className="p-6 sm:p-8 space-y-6">
                <div className="text-center space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    This Credential Is Awarded To
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-950 dark:text-white">
                    {verifiedData.fullName}
                  </h1>
                  <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {verifiedData.programName}
                  </p>
                </div>

                {/* Structured Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 p-4 text-xs">
                  <div className="flex items-start gap-2.5 p-2">
                    <Hash className="h-4 w-4 text-[#ED2618] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[11px] text-slate-400">Certificate ID</p>
                      <p className="font-mono font-bold text-[#ED2618] mt-0.5">{verifiedData.certificateCode}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 p-2">
                    <Building2 className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[11px] text-slate-400">Issuing Authority</p>
                      <p className="font-bold text-slate-900 dark:text-white mt-0.5">Dexta Africa Limited</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 p-2">
                    <Award className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[11px] text-slate-400">Certificate Program</p>
                      <p className="font-semibold text-slate-900 dark:text-white mt-0.5">{verifiedData.templateName}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 p-2">
                    <Calendar className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[11px] text-slate-400">Date Issued</p>
                      <p className="font-semibold text-slate-900 dark:text-white mt-0.5">{issuedDate}</p>
                    </div>
                  </div>
                </div>

                <VerifyActions certificateCode={verifiedData.certificateCode} />
              </div>
            </div>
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
                  No verified certificate matches ID <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{decodedCode}</span>. Please double-check the Certificate ID and try again.
                </p>
              </div>
              <VerifyLookupForm initialCode={decodedCode} />
            </div>
          )}

          {/* Lookup Bar Below Valid Card */}
          {verifiedData && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0D1017] p-4 space-y-2 print:hidden">
              <p className="text-[11px] font-bold text-slate-500">Verify another Certificate ID</p>
              <VerifyLookupForm />
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200/80 dark:border-white/10 py-5 text-center text-[11px] text-slate-400 print:hidden">
        &copy; {new Date().getFullYear()} Dexta Africa Limited &bull; Independent Credential Verification Portal
      </footer>
    </div>
  );
}
