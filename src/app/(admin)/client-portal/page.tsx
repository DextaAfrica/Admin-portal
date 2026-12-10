import { redirect } from "next/navigation";
import { Building2, CheckCircle2, FileText, Mail, ShieldCheck } from "lucide-react";
import { getCurrentSession } from "@/lib/auth/session";
import { resolveUserCapabilities } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";

export default async function ClientPortalPage() {
  const { user } = await getCurrentSession();
  if (!user) {
    redirect("/login");
  }

  const caps = resolveUserCapabilities(user);
  const dept = (user.department || "").toUpperCase();
  const isClientOrInvestor =
    dept === "CLIENT" ||
    dept === "INVESTOR" ||
    caps.blueprint.division === "CLIENT_PORTAL" ||
    caps.blueprint.positionTier === "CLIENT";

  if (!isClientOrInvestor && user.role !== "SUPER_ADMIN" && user.role !== "ADMIN") {
    redirect(caps.homeRoute || "/dashboard");
  }

  const isInvestor = dept === "INVESTOR" || caps.blueprint.id === "INVESTOR_PORTAL";

  return (
    <div className="space-y-6 pb-12">
      {/* Client / Investor Hero Banner */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/10 border border-red-500/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#ED2618]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {isInvestor ? "Investor & Capital Partner Portal" : "Client Property & Project Portal"}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
              Welcome, {user.fullName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
              Your dedicated Dexta Africa portal for project delivery updates, verified documentation, and direct client relations support.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-4 py-3 text-xs space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Verified Account
            </p>
            <p className="font-mono font-bold text-slate-900 dark:text-white">{user.email}</p>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
              {caps.blueprint.label}
            </p>
          </div>
        </div>
      </div>

      {/* RBAC-Scoped Client Modules */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Active Portfolio
            </span>
            <div className="h-8 w-8 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
              <Building2 className="h-4 w-4" />
            </div>
          </div>
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Dexta Africa Developments
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Your assigned project milestones, allocation status, and site progress updates appear here as they are published by Operations.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Documents &amp; Agreements
            </span>
            <div className="h-8 w-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Verified Record Access
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Your official allocation letters, payment receipts, and executed agreements are protected under strict client-level access control.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Client Relations Desk
            </span>
            <div className="h-8 w-8 rounded-xl bg-red-500/10 text-[#ED2618] flex items-center justify-center">
              <Mail className="h-4 w-4" />
            </div>
          </div>
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Dedicated Concierge Support
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Need an inspection or document update? Contact{" "}
            <a
              href="mailto:communications@dextaafrica.com"
              className="text-[#ED2618] font-semibold hover:underline"
            >
              communications@dextaafrica.com
            </a>
            .
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 px-5 py-4 flex items-center gap-3 text-xs text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>
          Your account is isolated to the <strong>Client &amp; Investor Portal</strong> workspace. Internal staff, HR, finance, and system administration modules are strictly restricted.
        </span>
      </div>
    </div>
  );
}
