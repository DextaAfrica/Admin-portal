import Link from "next/link";
import { Award, CheckCircle2, XCircle, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { ensureCertificateSchema } from "@/lib/certificates/schema";
import { DextaLogo } from "@/components/ui/DextaLogo";

export const dynamic = "force-dynamic";

export default async function VerifyCertificatePage({
  params,
}: {
  params: { code: string };
}) {
  await ensureCertificateSchema();

  const record = await prisma.certificateRecipient.findUnique({
    where: { certificateCode: params.code },
    include: {
      batch: {
        include: {
          template: { select: { name: true } },
        },
      },
    },
  });

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#070A0F] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0c0d12] p-8 shadow-xl space-y-6 text-center">
        <div className="flex justify-center">
          <DextaLogo className="h-9 w-auto" />
        </div>

        {record ? (
          <>
            <div className="mx-auto h-14 w-14 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-8 w-8" />
            </div>

            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold uppercase tracking-wider">
                <ShieldCheck className="h-3.5 w-3.5" /> Verified Authentic Credential
              </span>
              <h1 className="text-2xl font-black text-slate-900 dark:text-white pt-2">
                {record.fullName}
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {record.batch.programName || record.batch.title}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 p-4 text-left space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Certificate ID</span>
                <span className="font-mono font-bold text-[#ED2618]">{record.certificateCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Template</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{record.batch.template.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Issued Date</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {new Date(record.sentAt || record.createdAt).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })}
                </span>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <XCircle className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Certificate Not Found
              </h1>
              <p className="text-xs text-slate-500">
                No verified credential matches code <span className="font-mono font-bold">{params.code}</span>.
              </p>
            </div>
          </>
        )}

        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#ED2618] hover:underline"
          >
            <Award className="h-3.5 w-3.5" />
            <span>Dexta Africa Credential Registry</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
