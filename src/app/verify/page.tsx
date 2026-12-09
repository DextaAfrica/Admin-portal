import { Lock, ShieldCheck } from "lucide-react";
import { DextaLogo } from "@/components/ui/DextaLogo";

export const dynamic = "force-dynamic";

export default function PublicVerifyGatePage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070A0F] text-slate-900 dark:text-slate-100 flex flex-col select-none">
      <header className="border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#0B0E14]/90 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <DextaLogo className="h-7 w-auto" />
            <span className="hidden sm:inline-block h-4 w-px bg-slate-200 dark:bg-white/15" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Protected Credential Verification
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            Signed Token Gate
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0D1017] p-8 shadow-xl space-y-5 text-center">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 flex items-center justify-center">
            <Lock className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-extrabold tracking-tight text-slate-950 dark:text-white">
              Gated Credential Verification
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Direct Certificate ID lookup is disabled to protect recipient privacy. Please scan the QR code on your official certificate or open the signed link from your Dexta Africa email.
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
