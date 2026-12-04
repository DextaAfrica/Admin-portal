"use client";

import * as React from "react";
import Link from "next/link";
import {
  Scale,
  FileCheck,
  ShieldCheck,
  FileText,
  FolderOpen,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export default function LegalCompliancePage() {
  const [complianceItems, setComplianceItems] = React.useState<any[]>([]);
  const [documents, setDocuments] = React.useState<any[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  const loadLegalData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [compRes, docsRes] = await Promise.all([
        fetch("/api/hr/payroll"),
        fetch("/api/storage/assets?folder=legal"),
      ]);
      if (compRes.ok) {
        const d = await compRes.json();
        setComplianceItems(d.complianceRecords || []);
      }
      if (docsRes.ok) {
        const d = await docsRes.json();
        setDocuments(d.assets || []);
      }
    } catch {
      // non-blocking
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadLegalData();
  }, [loadLegalData]);

  return (
    <div className="w-full min-w-0 space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-white/10 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-red-200/80 dark:border-red-500/25 bg-red-50/80 dark:bg-red-500/10 px-3 py-1 mb-2">
            <Scale className="h-3.5 w-3.5 text-[#ED2618]" />
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#ED2618]">
              Legal &amp; Compliance Directorate
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Legal, Regulatory Compliance &amp; Contracts
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Centralized workspace for the Chief Legal Officer (CLO), Head of Legal, Legal Officers, Compliance, and Contract &amp; Documentation Officers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={loadLegalData}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />}
          >
            Refresh
          </Button>
          <Link
            href="/storage"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ED2618] hover:bg-[#d02013] text-white text-xs font-bold shadow-sm"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Open Contract Vault</span>
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Statutory Compliance Records</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {complianceItems.length}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Regulatory &amp; statutory filings tracked</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Legal &amp; Contract Documents</span>
            <FileText className="h-4 w-4 text-[#ED2618]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {documents.length}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Stored in Legal Document Vault</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Audit &amp; Governance Trail</span>
            <FileCheck className="h-4 w-4 text-blue-600" />
          </div>
          <Link
            href="/audit-logs"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#ED2618] hover:underline"
          >
            <span>Inspect Activity Logs</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Statutory Compliance Table */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Regulatory &amp; Statutory Compliance Tracker
          </h2>
          <Link href="/hr" className="text-xs font-bold text-[#ED2618] hover:underline">
            Manage Filings &rarr;
          </Link>
        </div>

        {complianceItems.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            No statutory compliance records logged yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-white/[0.03] text-slate-500 uppercase text-[10px] font-bold">
                <tr>
                  <th className="px-4 py-3">Filing / Obligation</th>
                  <th className="px-4 py-3">Authority</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {complianceItems.map((c: any) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">{c.title}</td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{c.authority}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{c.period}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={c.status === "FILED" ? "success" : "warning"}>
                        {c.status === "FILED" ? (
                          <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Filed</span>
                        ) : (
                          <span className="inline-flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> {c.status}</span>
                        )}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
