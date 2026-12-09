"use client";

import * as React from "react";
import { Award, Building2, Calendar, ShieldCheck, Sparkles, ThumbsUp } from "lucide-react";

interface VerifiedCredentialAnimationProps {
  fullName: string;
  programName: string;
  templateName: string;
  issuedDate: string;
}

export function VerifiedCredentialAnimation({
  fullName,
  programName,
  templateName,
  issuedDate,
}: VerifiedCredentialAnimationProps) {
  const [stage, setStage] = React.useState<"ring" | "badge" | "settled">("ring");

  React.useEffect(() => {
    const t1 = window.setTimeout(() => setStage("badge"), 140);
    const t2 = window.setTimeout(() => setStage("settled"), 620);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  return (
    <div className="relative rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0D1017] overflow-hidden shadow-2xl select-none print:hidden">
      {/* Subtle top accent bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-500" />

      <div className="p-7 sm:p-10 space-y-7 text-center">
        {/* Orchestrated Thumbs-Up Verified Seal */}
        <div className="relative mx-auto flex h-32 w-32 items-center justify-center">
          {/* Outer expanding pulse ring */}
          <span
            className={`absolute inset-0 rounded-full bg-emerald-500/15 transition-all duration-700 ease-out ${
              stage === "ring"
                ? "scale-50 opacity-0"
                : stage === "badge"
                  ? "scale-110 opacity-100"
                  : "scale-100 opacity-70"
            }`}
          />
          {/* Middle halo ring */}
          <span
            className={`absolute inset-3 rounded-full border-2 border-emerald-500/30 transition-all duration-700 delay-75 ease-out ${
              stage === "ring" ? "scale-75 opacity-0" : "scale-100 opacity-100"
            }`}
          />

          {/* Accent sparkles */}
          <Sparkles
            className={`absolute -top-1 right-1 h-5 w-5 text-emerald-500 transition-all duration-500 delay-300 ${
              stage === "settled"
                ? "opacity-100 scale-100 rotate-0"
                : "opacity-0 scale-50 -rotate-12"
            }`}
          />
          <ShieldCheck
            className={`absolute bottom-1 -left-1 h-5 w-5 text-emerald-600 dark:text-emerald-400 transition-all duration-500 delay-300 ${
              stage === "settled"
                ? "opacity-100 scale-100 translate-y-0"
                : "opacity-0 scale-75 translate-y-2"
            }`}
          />

          {/* Main Thumbs-Up Seal */}
          <div
            className={`relative z-10 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-xl shadow-emerald-600/30 ring-4 ring-white dark:ring-[#0D1017] transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
              stage === "ring"
                ? "scale-50 -rotate-12 opacity-0"
                : stage === "badge"
                  ? "scale-110 rotate-3 opacity-100"
                  : "scale-100 rotate-0 opacity-100"
            }`}
          >
            <ThumbsUp className="h-9 w-9 stroke-[2.25]" />
          </div>
        </div>

        {/* Status Pill & Recipient */}
        <div
          className={`space-y-2.5 transition-all duration-500 delay-200 ${
            stage === "ring" ? "opacity-0 translate-y-3" : "opacity-100 translate-y-0"
          }`}
        >
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 border border-emerald-500/25 px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-widest text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Credential Verified
          </div>

          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 pt-2">
            Awarded To
          </p>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-950 dark:text-white">
            {fullName}
          </h1>
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            {programName}
          </p>
        </div>

        {/* Minimal Non-Printable Verification Summary */}
        <div
          className={`grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 p-4 text-left text-xs transition-all duration-500 delay-300 ${
            stage === "settled" ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
          }`}
        >
          <div className="flex items-start gap-2.5 p-1.5">
            <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-[11px] text-slate-400">Issuing Authority</p>
              <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                Dexta Africa Limited
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-1.5">
            <Award className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-[11px] text-slate-400">Program</p>
              <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                {templateName}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-1.5">
            <Calendar className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-[11px] text-slate-400">Date Issued</p>
              <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                {issuedDate}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
