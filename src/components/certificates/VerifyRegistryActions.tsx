"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Printer, Search } from "lucide-react";

export function VerifyActions({ certificateCode }: { certificateCode: string }) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div className="flex flex-wrap items-center justify-center gap-2.5 print:hidden">
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#ED2618] transition-colors cursor-pointer"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
        <span>{copied ? "Link Copied" : `Copy Link (${certificateCode})`}</span>
      </button>

      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3.5 py-2 text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
      >
        <Printer className="h-3.5 w-3.5" />
        <span>Print Verification Record</span>
      </button>
    </div>
  );
}

export function VerifyLookupForm({ initialCode = "" }: { initialCode?: string }) {
  const router = useRouter();
  const [code, setCode] = React.useState(initialCode);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return;
    router.push(`/verify/${encodeURIComponent(trimmed)}`);
  };

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full print:hidden">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Enter Certificate ID (e.g. DXT-CERT-2026-7CE91D)"
          className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#12141C] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
        />
      </div>
      <button
        type="submit"
        className="rounded-xl bg-[#ED2618] hover:bg-[#d01f12] text-white px-4 py-2 text-xs font-bold transition-colors cursor-pointer shrink-0"
      >
        Verify
      </button>
    </form>
  );
}
