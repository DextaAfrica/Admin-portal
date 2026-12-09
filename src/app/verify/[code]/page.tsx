import Link from "next/link";
import { Award, CheckCircle2, XCircle, ShieldCheck, Building2, Calendar, Hash } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { ensureCertificateSchema } from "@/lib/certificates/schema";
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
  const record = await prisma.certificateRecipient.findUnique({
    where: { certificateCode: decodedCode },
    include: {
      batch: {
        include: {
          template: { select: { name: true } },
        },
      },
    },
  });

  const issuedDate = record
    ? new Date(record.sentAt || record.createdAt).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "";

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070A0F] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Standalone Public Header (Zero Admin Portal Links) */}
      <header className="border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#0B0E14]/90 backdrop-blur-md print:hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/verify" className="flex items-center gap-3">
            <DextaLogo className="h-7 w-auto" />
            <span className="hidden sm:inline-block h-4 w-px bg-slate-200 dark:bg-white/15" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Official Credential Registry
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
          {record ? (
            <div className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1017] overflow-hidden shadow-xl">
              {/* Top Verified Banner */}
              <div className="bg-emerald-600/10 dark:bg-emerald-500/10 border-b border-emerald-500/20 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Verified Authentic Credential
                    </p>
                    <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                      Confirmed against the Dexta Africa Limited official ledger
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
                  <ShieldCheck className="h-3 w-3" />
                  Valid &amp; Active
                </span>
              </div>

              {/* Credential Body */}
              <div className="p-6 sm:p-8 space-y-6">
                <div className="text-center space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    Awarded To
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-950 dark:text-white">
                    {record.fullName}
                  </h1>
                  <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {record.batch.programName || record.batch.title}
                  </p>
                </div>

                {/* Structured Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 p-4 text-xs">
                  <div className="flex items-start gap-2.5 p-2">
                    <Hash className="h-4 w-4 text-[#ED2618] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[11px] text-slate-400">Certificate ID</p>
                      <p className="font-mono font-bold text-[#ED2618] mt-0.5">{record.certificateCode}</p>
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
                      <p className="font-semibold text-slate-900 dark:text-white mt-0.5">{record.batch.template.name}</p>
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

                <VerifyActions certificateCode={record.certificateCode} />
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
          {record && (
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
