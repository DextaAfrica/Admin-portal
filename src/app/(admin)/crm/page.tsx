"use client";

import * as React from "react";
import {
  Briefcase,
  Users,
  PhoneCall,
  Mail,
  TrendingUp,
  Award,
  AlertTriangle,
  Plus,
  RefreshCw,
  Download,
  Send,
  Eye,
  EyeOff,
  Lock,
  Sparkles,
  CheckCircle2,
  Repeat,
  Target,
  MessageSquare,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";

type CrmView = "overview" | "pipeline" | "follow_ups" | "retainers_reports";

function fmtMoney(amount: number, currency = "NGN"): string {
  const sym = currency === "USD" ? "$" : currency === "GBP" ? "£" : "₦";
  return `${sym}${Number(amount || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export default function SalesCrmPortalPage() {
  const { success: toastSuccess, error: toastError } = useToast();

  const now = new Date();
  const [activeView, setActiveView] = React.useState<CrmView>("overview");
  const [isLoading, setIsLoading] = React.useState(true);
  const [isBusy, setIsBusy] = React.useState(false);
  const [hideFigures, setHideFigures] = React.useState(false);
  const [liveSync, setLiveSync] = React.useState(true);

  // Period filter for Monthly Sales Report
  const [reportYear, setReportYear] = React.useState(now.getFullYear());
  const [reportMonth, setReportMonth] = React.useState(now.getMonth() + 1);

  // Data States
  const [isHeadOfSales, setIsHeadOfSales] = React.useState(false);
  const [salesTeam, setSalesTeam] = React.useState<any[]>([]);
  const [clients, setClients] = React.useState<any[]>([]);
  const [followUps, setFollowUps] = React.useState<any[]>([]);
  const [fliers, setFliers] = React.useState<any[]>([]);
  const [channels, setChannels] = React.useState<any[]>([]);
  const [retainers, setRetainers] = React.useState<any[]>([]);
  const [report, setReport] = React.useState<any>(null);

  // Filters
  const [stageFilter, setStageFilter] = React.useState("ALL");
  const [searchTerm, setSearchTerm] = React.useState("");

  // Modals
  const [isOnboardModalOpen, setIsOnboardModalOpen] = React.useState(false);
  const [newProspect, setNewProspect] = React.useState({
    name: "",
    company: "",
    email: "",
    phone: "",
    sector: "",
    lifecycleStage: "PROSPECT",
    estimatedValue: "",
    currency: "NGN",
    leadSource: "DIRECT",
    notes: "",
    assignedToUserId: "",
  });

  const [followUpModalClient, setFollowUpModalClient] = React.useState<any>(null);
  const [newFollowUp, setNewFollowUp] = React.useState({
    channel: "CALL",
    subject: "",
    dueDate: "",
    priority: "NORMAL",
    notes: "",
  });

  const [flierModalClient, setFlierModalClient] = React.useState<any>(null);
  const [flierSubject, setFlierSubject] = React.useState("Dexta Africa Product Features & Investment Brief");
  const [flierMessage, setFlierMessage] = React.useState("");
  const [selectedFlierUrl, setSelectedFlierUrl] = React.useState("");

  const [investorModalClient, setInvestorModalClient] = React.useState<any>(null);
  const [investAmount, setInvestAmount] = React.useState("");

  const [isRetainerModalOpen, setIsRetainerModalOpen] = React.useState(false);
  const [newRetainer, setNewRetainer] = React.useState({
    clientId: "",
    title: "",
    billingCycle: "MONTHLY",
    feeAmount: "",
    currency: "NGN",
  });

  const [targetModalExec, setTargetModalExec] = React.useState<any>(null);
  const [targetForm, setTargetForm] = React.useState({
    revenueTarget: "",
    leadsTarget: "10",
    dealsTarget: "3",
    retainerTarget: "1",
  });

  const [msgChannelId, setMsgChannelId] = React.useState("");
  const [msgBody, setMsgBody] = React.useState("");

  const loadAll = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [cliRes, fuRes, retRes, rptRes] = await Promise.all([
        fetch("/api/crm/clients"),
        fetch("/api/crm/follow-ups"),
        fetch("/api/crm/retainers"),
        fetch(`/api/crm/reports?year=${reportYear}&month=${reportMonth}`),
      ]);

      if (cliRes.ok) {
        const d = await cliRes.json();
        setIsHeadOfSales(Boolean(d.isHeadOfSales));
        setSalesTeam(d.salesTeam || []);
        setClients(d.clients || []);
      }
      if (fuRes.ok) {
        const d = await fuRes.json();
        setFollowUps(d.followUps || []);
        setFliers(d.fliers || []);
        setChannels(d.channels || []);
        setMsgChannelId((prev) => prev || d.channels?.[0]?.id || "");
        setSelectedFlierUrl((prev) => prev || d.fliers?.[0]?.url || "");
      }
      if (retRes.ok) {
        setRetainers((await retRes.json()).retainers || []);
      }
      if (rptRes.ok) {
        const d = await rptRes.json();
        setReport(d.report || null);
      }
    } catch {
      toastError("Load Error", "Could not load Sales Portal data.");
    } finally {
      setIsLoading(false);
    }
  }, [reportMonth, reportYear, toastError]);

  React.useEffect(() => {
    loadAll();
  }, [loadAll]);

  React.useEffect(() => {
    if (!liveSync) return;
    const t = setInterval(loadAll, 30000);
    return () => clearInterval(t);
  }, [liveSync, loadAll]);

  const runAction = async (
    url: string,
    method: "POST" | "PATCH",
    payload: Record<string, unknown>,
    successTitle: string
  ) => {
    setIsBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Operation failed");
      toastSuccess(successTitle, "Sales CRM & Revenue ledger updated.");
      await loadAll();
      return data;
    } catch (err: unknown) {
      toastError("Action Failed", err instanceof Error ? err.message : "Could not complete request");
      return null;
    } finally {
      setIsBusy(false);
    }
  };

  const figCls = hideFigures ? "blur-md select-none transition-all duration-200" : "transition-all duration-200";
  const summary = report?.summary || {
    totalExecutives: 0,
    underperformingCount: 0,
    totalRevenue: 0,
    totalPipeline: 0,
    totalRetainerMrr: 0,
    totalInvestorConversions: 0,
  };
  const scorecards: any[] = report?.scorecards || [];
  const underperformingExecs = scorecards.filter((s) => s.performanceStatus === "UNDERPERFORMING");

  const filteredClients = clients.filter((c) => {
    const matchesStage = stageFilter === "ALL" || c.lifecycleStage === stageFilter;
    const q = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !q ||
      c.name?.toLowerCase().includes(q) ||
      c.company?.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q);
    return matchesStage && matchesSearch;
  });

  const pendingFollowUps = followUps.filter((f) => f.status === "PENDING");
  const overdueFollowUps = pendingFollowUps.filter((f) => new Date(f.dueDate) < new Date());

  return (
    <div className="p-3 sm:p-5 lg:p-6 max-w-[1560px] mx-auto space-y-4">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="crimson">Dexta Commercial ERP</Badge>
              <Badge variant={isHeadOfSales ? "success" : "outline"}>
                {isHeadOfSales ? "Head of Sales Command" : "Sales Executive Desk"}
              </Badge>
              <Badge variant="success">
                <Lock className="h-3 w-3 mr-1" />
                AES-256 Encrypted
              </Badge>
              {underperformingExecs.length > 0 && isHeadOfSales && (
                <Badge variant="danger">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  {underperformingExecs.length} Underperforming
                </Badge>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {isHeadOfSales ? "Sales Command, Team Performance & Revenue ERP" : "My Sales Pipeline, Follow-Ups & Conversions"}
            </h1>
            <p className="text-xs text-slate-500 max-w-2xl">
              Onboard prospects, log potential sales, automate product flier follow-ups, convert clients into investors, and track real-time revenue.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLiveSync((v) => !v)}
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold ${
                liveSync
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "border-slate-200 dark:border-white/10 text-slate-500"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${liveSync ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`} />
              {liveSync ? "Live Sync" : "Paused"}
            </button>
            <Button
              size="sm"
              variant={hideFigures ? "primary" : "outline"}
              onClick={() => setHideFigures((v) => !v)}
              leftIcon={hideFigures ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            >
              {hideFigures ? "Show" : "Hide"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              isLoading={isBusy}
              onClick={() => runAction("/api/crm/follow-ups", "POST", { action: "run_due_drips" }, "Auto-Drip Dispatched")}
              leftIcon={<Sparkles className="h-3.5 w-3.5 text-[#ED2618]" />}
            >
              Run Flier Drip
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => setIsOnboardModalOpen(true)}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Log Potential Sale
            </Button>
          </div>
        </div>

        {/* 4-View Navigation */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { id: "overview" as CrmView, label: isHeadOfSales ? "Team Command & Alerts" : "My Sales Overview", icon: TrendingUp },
            { id: "pipeline" as CrmView, label: `Prospects & Investors (${clients.length})`, icon: Users },
            { id: "follow_ups" as CrmView, label: `Follow-Ups & Fliers (${pendingFollowUps.length})`, icon: PhoneCall },
            { id: "retainers_reports" as CrmView, label: "Retainers & Monthly Report", icon: Award },
          ].map((v) => {
            const Icon = v.icon;
            const active = activeView === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setActiveView(v.id)}
                className={`flex items-center justify-center sm:justify-start gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold border transition ${
                  active
                    ? "bg-[#ED2618] text-white border-[#ED2618]"
                    : "bg-slate-50/80 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-200/70 dark:border-white/10"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{v.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW 1: OVERVIEW & UNDERPERFORMING EXECUTIVES */}
      {activeView === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "Potential Sales Pipeline", val: fmtMoney(summary.totalPipeline), sub: `${clients.filter((c) => ["PROSPECT", "LEAD"].includes(c.lifecycleStage)).length} active prospects/leads`, icon: Briefcase, tone: "text-sky-600" },
              { label: "Value-Added Revenue (GL)", val: fmtMoney(summary.totalRevenue), sub: `${report?.periodLabel || "This Month"} closed revenue`, icon: TrendingUp, tone: "text-emerald-600" },
              { label: "Retainer MRR", val: fmtMoney(summary.totalRetainerMrr), sub: `${retainers.filter((r) => r.status === "ACTIVE").length} active retainers`, icon: Repeat, tone: "text-amber-600" },
              { label: "Investor Conversions", val: String(summary.totalInvestorConversions), sub: `${overdueFollowUps.length} overdue follow-ups`, icon: Award, tone: "text-[#ED2618]" },
            ].map((k) => {
              const Icon = k.icon;
              return (
                <div key={k.label} className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>{k.label}</span>
                    <Icon className={`h-4 w-4 ${k.tone}`} />
                  </div>
                  <div className={`text-2xl font-extrabold text-slate-900 dark:text-white ${figCls}`}>{k.val}</div>
                  <div className="text-[11px] text-slate-500">{k.sub}</div>
                </div>
              );
            })}
          </div>

          {/* Underperforming Sales Executives Alert (Head of Sales) */}
          {isHeadOfSales && underperformingExecs.length > 0 && (
            <div className="rounded-2xl border border-red-200 dark:border-red-500/30 bg-red-50/60 dark:bg-red-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#ED2618]">
                <AlertTriangle className="h-4 w-4" />
                UNDERPERFORMING SALES EXECUTIVES DETECTED ({underperformingExecs.length}) — &lt;60% Target Attainment or &gt;3 Overdue Follow-Ups
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {underperformingExecs.map((ex) => (
                  <div key={ex.executiveId} className="flex items-center justify-between rounded-xl bg-white dark:bg-[#121318] border border-red-200/70 dark:border-red-500/20 p-3 text-xs">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{ex.executiveName}</div>
                      <div className="text-[11px] text-slate-500">
                        Attainment: {ex.attainmentPct}% &bull; Overdue Follow-Ups: {ex.overdueFollowUps}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setActiveView("follow_ups");
                        setMsgBody(`@${ex.executiveName} Commercial Review: Attainment is ${ex.attainmentPct}% with ${ex.overdueFollowUps} overdue follow-ups. Please update your pipeline today.`);
                      }}
                    >
                      Coach via Messenger
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sales Executive Performance Scorecard */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 sm:p-5 space-y-3 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isHeadOfSales ? "Sales Executive Performance Scorecard" : "My Monthly Performance Scorecard"} ({report?.periodLabel})
                </h2>
                <p className="text-xs text-slate-500">Live tracking against monthly revenue, lead, and follow-up quotas</p>
              </div>
              <Button size="sm" variant="outline" onClick={loadAll} isLoading={isLoading} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
                Refresh
              </Button>
            </div>
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 dark:border-white/10 text-slate-500">
                <tr>
                  <th className="py-2 text-left">Executive</th>
                  <th className="py-2 text-right">Prospects</th>
                  <th className="py-2 text-right">Potential Pipeline</th>
                  <th className="py-2 text-right">Completed Revenue</th>
                  <th className="py-2 text-right">Investors</th>
                  <th className="py-2 text-right">Overdue FU</th>
                  <th className="py-2 text-right">Attainment</th>
                  <th className="py-2 text-left pl-3">Status</th>
                  {isHeadOfSales && <th className="py-2 text-right">Target</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {scorecards.length === 0 ? (
                  <tr><td colSpan={9} className="py-6 text-center text-slate-400">No sales executive records for this period yet.</td></tr>
                ) : (
                  scorecards.map((row) => (
                    <tr key={row.executiveId}>
                      <td className="py-2.5 font-bold text-slate-900 dark:text-white">{row.executiveName}</td>
                      <td className="py-2.5 text-right">{row.prospectsOnboarded}</td>
                      <td className={`py-2.5 text-right font-mono ${figCls}`}>{fmtMoney(row.potentialPipelineValue)}</td>
                      <td className={`py-2.5 text-right font-mono font-bold text-emerald-600 ${figCls}`}>{fmtMoney(row.completedRevenue)}</td>
                      <td className="py-2.5 text-right font-bold">{row.investorConversions}</td>
                      <td className={`py-2.5 text-right font-bold ${row.overdueFollowUps > 3 ? "text-[#ED2618]" : ""}`}>{row.overdueFollowUps}</td>
                      <td className="py-2.5 text-right font-mono font-bold">{row.attainmentPct}%</td>
                      <td className="py-2.5 pl-3">
                        <Badge
                          variant={
                            row.performanceStatus === "UNDERPERFORMING"
                              ? "danger"
                              : row.performanceStatus === "AT_RISK"
                              ? "warning"
                              : "success"
                          }
                        >
                          {row.performanceStatus}
                        </Badge>
                      </td>
                      {isHeadOfSales && (
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setTargetModalExec(row);
                              setTargetForm({
                                revenueTarget: String(row.revenueTarget || ""),
                                leadsTarget: String(row.leadsTarget || 10),
                                dealsTarget: "3",
                                retainerTarget: "1",
                              });
                            }}
                            className="text-sky-600 font-semibold hover:underline"
                          >
                            Set Target
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 2: PROSPECTS, LEADS, COMPLETED & INVESTORS */}
      {activeView === "pipeline" && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {["ALL", "PROSPECT", "LEAD", "COMPLETED", "RETAINER", "INVESTOR"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStageFilter(st)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                    stageFilter === st
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <input
              placeholder="Search prospect, company, email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full sm:w-64 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-1.5 text-xs"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 dark:border-white/10 text-slate-500">
                <tr>
                  <th className="py-2 text-left">Prospect / Client</th>
                  <th className="py-2 text-left">Stage</th>
                  <th className="py-2 text-left">Owner</th>
                  <th className="py-2 text-right">Est. Value</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filteredClients.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-slate-400">No records match your filter. Click &quot;Log Potential Sale&quot; to onboard a prospect.</td></tr>
                ) : (
                  filteredClients.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3">
                        <div className="font-bold text-slate-900 dark:text-white">{c.company || c.name}</div>
                        <div className="text-[11px] text-slate-500">{c.name} &bull; {c.email}</div>
                      </td>
                      <td className="py-3">
                        <Badge variant={c.lifecycleStage === "INVESTOR" ? "success" : c.lifecycleStage === "COMPLETED" ? "crimson" : "outline"}>
                          {c.lifecycleStage}
                        </Badge>
                      </td>
                      <td className="py-3">
                        {isHeadOfSales && salesTeam.length > 0 ? (
                          <select
                            value={c.assignedToUserId || ""}
                            onChange={(e) => {
                              if (e.target.value) {
                                runAction("/api/crm/clients", "PATCH", { id: c.id, action: "reassign_lead", assignedToUserId: e.target.value }, "Lead Reassigned");
                              }
                            }}
                            className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2 py-1 text-[11px]"
                          >
                            <option value="">{c.assignedTo || "Unassigned"}</option>
                            {salesTeam.map((m) => <option key={m.id} value={m.id}>{m.fullName}</option>)}
                          </select>
                        ) : (
                          <span>{c.assignedTo || "Me"}</span>
                        )}
                      </td>
                      <td className={`py-3 text-right font-mono font-bold ${figCls}`}>{fmtMoney(c.estimatedValue, c.currency)}</td>
                      <td className="py-3 text-right space-x-2">
                        <button type="button" onClick={() => setFollowUpModalClient(c)} className="text-sky-600 hover:underline font-semibold">Follow Up</button>
                        <button type="button" onClick={() => setFlierModalClient(c)} className="text-amber-600 hover:underline font-semibold">Send Flier</button>
                        {c.lifecycleStage !== "INVESTOR" && (
                          <button
                            type="button"
                            onClick={() => {
                              setInvestorModalClient(c);
                              setInvestAmount(String(c.estimatedValue || ""));
                            }}
                            className="text-emerald-600 hover:underline font-bold"
                          >
                            Convert &rarr; Investor
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: FOLLOW-UPS, PRODUCT FLIERS & MESSENGER */}
      {activeView === "follow_ups" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Follow-Up Cadence Queue ({pendingFollowUps.length} Pending)</h2>
              <Badge variant={overdueFollowUps.length > 0 ? "danger" : "success"}>{overdueFollowUps.length} Overdue</Badge>
            </div>
            <div className="space-y-2 max-h-[460px] overflow-y-auto">
              {followUps.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">No follow-ups scheduled yet.</div>
              ) : (
                followUps.map((f) => {
                  const isOverdue = f.status === "PENDING" && new Date(f.dueDate) < new Date();
                  return (
                    <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 p-3 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge variant={f.status === "COMPLETED" ? "success" : isOverdue ? "danger" : "warning"}>{f.channel}</Badge>
                          <span className="font-bold text-slate-900 dark:text-white">{f.subject}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {f.client?.company || f.client?.name} &bull; Due {new Date(f.dueDate).toLocaleDateString()} &bull; {f.assignedToName}
                        </div>
                      </div>
                      {f.status === "PENDING" ? (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => runAction("/api/crm/follow-ups", "PATCH", { id: f.id, status: "COMPLETED", outcome: "Completed by Executive" }, "Follow-Up Completed")}
                        >
                          Mark Done
                        </Button>
                      ) : (
                        <Badge variant="success">{f.outcome || "Completed"}</Badge>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 sm:p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#ED2618]" />
              <h3 className="text-sm font-bold">Commercial Messenger</h3>
            </div>
            <p className="text-[11px] text-slate-500">Coordinate deal closures, investor onboarding, or coaching directly with your team.</p>
            <select value={msgChannelId} onChange={(e) => setMsgChannelId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2">
              {channels.map((ch) => <option key={ch.id} value={ch.id}>#{ch.name}</option>)}
            </select>
            <textarea rows={4} placeholder="Write team update or coaching message..." value={msgBody} onChange={(e) => setMsgBody(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
            <Button
              size="sm"
              variant="primary"
              className="w-full"
              disabled={!msgChannelId || !msgBody.trim()}
              isLoading={isBusy}
              leftIcon={<Send className="h-3.5 w-3.5" />}
              onClick={async () => {
                if (await runAction("/api/crm/follow-ups", "POST", { action: "send_messenger_ping", channelId: msgChannelId, message: msgBody }, "Sent to Messenger")) {
                  setMsgBody("");
                }
              }}
            >
              Send to Dexta Messenger
            </Button>
          </div>
        </div>
      )}

      {/* VIEW 4: RETAINERS & MONTHLY SALES REPORT */}
      {activeView === "retainers_reports" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Monthly Sales Report &mdash; {report?.periodLabel}</h2>
              <p className="text-xs text-slate-500">Per-executive revenue, investor conversions, and retainer MRR</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select value={reportMonth} onChange={(e) => setReportMonth(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2 font-semibold">
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>{new Date(2026, m - 1, 1).toLocaleDateString("en-US", { month: "long" })}</option>
                ))}
              </select>
              <select value={reportYear} onChange={(e) => setReportYear(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2 font-semibold">
                {[2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <Button size="sm" variant="outline" onClick={() => window.open(`/api/crm/reports?year=${reportYear}&month=${reportMonth}&format=xlsx`, "_blank")} leftIcon={<Download className="h-3.5 w-3.5" />}>
                Excel
              </Button>
              <Button size="sm" variant="primary" onClick={() => window.open(`/api/crm/reports?year=${reportYear}&month=${reportMonth}&format=pdf`, "_blank")} leftIcon={<Download className="h-3.5 w-3.5" />}>
                Branded PDF
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Active Retainer Contracts ({retainers.length})</h3>
              <Button size="sm" variant="primary" onClick={() => setIsRetainerModalOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                New Retainer
              </Button>
            </div>
            <div className="space-y-2">
              {retainers.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">No active retainers yet.</div>
              ) : (
                retainers.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 p-3 text-xs">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{r.title} ({r.retainerCode})</div>
                      <div className="text-[11px] text-slate-500">{r.client?.company || r.client?.name} &bull; {r.billingCycle} &bull; Owner: {r.ownerName}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`font-mono font-bold text-emerald-600 ${figCls}`}>{fmtMoney(r.feeAmount, r.currency)}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={isBusy}
                        onClick={() => runAction("/api/crm/retainers", "POST", { action: "bill_retainer", id: r.id }, "Retainer Invoice Posted to GL")}
                      >
                        Bill &rarr; GL Invoice
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      <Modal isOpen={isOnboardModalOpen} onClose={() => setIsOnboardModalOpen(false)} title="Onboard Prospect / Log Potential Sale" maxWidth="lg">
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input placeholder="Contact Full Name *" value={newProspect.name} onChange={(e) => setNewProspect({ ...newProspect, name: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
            <input placeholder="Company / Organization" value={newProspect.company} onChange={(e) => setNewProspect({ ...newProspect, company: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
            <input placeholder="Email Address *" value={newProspect.email} onChange={(e) => setNewProspect({ ...newProspect, email: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
            <input placeholder="Phone Number" value={newProspect.phone} onChange={(e) => setNewProspect({ ...newProspect, phone: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
            <input type="number" placeholder="Potential Sale Value (NGN)" value={newProspect.estimatedValue} onChange={(e) => setNewProspect({ ...newProspect, estimatedValue: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
            <select value={newProspect.lifecycleStage} onChange={(e) => setNewProspect({ ...newProspect, lifecycleStage: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2">
              <option value="PROSPECT">Prospect (Day 0 Auto-Drip)</option>
              <option value="LEAD">Qualified Lead</option>
              <option value="COMPLETED">Completed Sale</option>
            </select>
          </div>
          {isHeadOfSales && salesTeam.length > 0 && (
            <select value={newProspect.assignedToUserId} onChange={(e) => setNewProspect({ ...newProspect, assignedToUserId: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2">
              <option value="">Assign to Sales Executive (default: Me)...</option>
              {salesTeam.map((m) => <option key={m.id} value={m.id}>{m.fullName}</option>)}
            </select>
          )}
          <textarea rows={3} placeholder="Encrypted Commercial Notes (stored AES-256-GCM)" value={newProspect.notes} onChange={(e) => setNewProspect({ ...newProspect, notes: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsOnboardModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/crm/clients", "POST", { ...newProspect, estimatedValue: Number(newProspect.estimatedValue || 0) }, "Prospect Onboarded & Encrypted")) setIsOnboardModalOpen(false); }}>Onboard &amp; Start Drip</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={Boolean(followUpModalClient)} onClose={() => setFollowUpModalClient(null)} title={`Schedule Follow-Up (${followUpModalClient?.name || ""})`}>
        <div className="space-y-3 text-xs">
          <select value={newFollowUp.channel} onChange={(e) => setNewFollowUp({ ...newFollowUp, channel: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2">
            <option value="CALL">Phone Call</option>
            <option value="MEETING">Executive Meeting</option>
            <option value="EMAIL">Email Follow-Up</option>
            <option value="SITE_VISIT">Site Visit</option>
          </select>
          <input placeholder="Follow-Up Subject *" value={newFollowUp.subject} onChange={(e) => setNewFollowUp({ ...newFollowUp, subject: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
          <input type="datetime-local" value={newFollowUp.dueDate} onChange={(e) => setNewFollowUp({ ...newFollowUp, dueDate: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setFollowUpModalClient(null)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/crm/follow-ups", "POST", { action: "schedule", clientId: followUpModalClient.id, ...newFollowUp }, "Follow-Up Scheduled")) setFollowUpModalClient(null); }}>Schedule</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={Boolean(flierModalClient)} onClose={() => setFlierModalClient(null)} title={`Send Product Flier & Features (${flierModalClient?.name || ""})`}>
        <div className="space-y-3 text-xs">
          <input placeholder="Email Subject" value={flierSubject} onChange={(e) => setFlierSubject(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
          {fliers.length > 0 && (
            <select value={selectedFlierUrl} onChange={(e) => setSelectedFlierUrl(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2">
              <option value="">Attach Marketing Flier from Storage (optional)...</option>
              {fliers.map((fl) => <option key={fl.id} value={fl.url}>{fl.fileName}</option>)}
            </select>
          )}
          <textarea rows={4} placeholder="Highlight product features, ROI & investment benefits..." value={flierMessage} onChange={(e) => setFlierMessage(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setFlierModalClient(null)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/crm/follow-ups", "POST", { action: "send_flier_email", clientId: flierModalClient.id, subject: flierSubject, message: flierMessage, flierUrl: selectedFlierUrl }, "Product Flier Sent")) setFlierModalClient(null); }}>Send Flier Email</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={Boolean(investorModalClient)} onClose={() => setInvestorModalClient(null)} title={`Convert to Investor (${investorModalClient?.company || investorModalClient?.name || ""})`}>
        <div className="space-y-3 text-xs">
          <p className="text-slate-500">Upgrades this client to <strong>INVESTOR</strong> status, sends a welcome email, and posts real-time Value-Added Revenue to the Accounting General Ledger.</p>
          <input type="number" placeholder="Investment / Deal Value (NGN)" value={investAmount} onChange={(e) => setInvestAmount(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setInvestorModalClient(null)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/crm/clients", "PATCH", { id: investorModalClient.id, action: "convert_to_investor", investmentAmount: Number(investAmount || 0) }, "Converted to Investor & Posted to GL")) setInvestorModalClient(null); }}>Convert &amp; Recognize Revenue</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isRetainerModalOpen} onClose={() => setIsRetainerModalOpen(false)} title="Create Recurring Sales Retainer">
        <div className="space-y-3 text-xs">
          <select value={newRetainer.clientId} onChange={(e) => setNewRetainer({ ...newRetainer, clientId: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2">
            <option value="">Select Client / Investor...</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.company || c.name}</option>)}
          </select>
          <input placeholder="Retainer Title *" value={newRetainer.title} onChange={(e) => setNewRetainer({ ...newRetainer, title: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
          <div className="grid grid-cols-2 gap-2">
            <select value={newRetainer.billingCycle} onChange={(e) => setNewRetainer({ ...newRetainer, billingCycle: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2">
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="ANNUAL">Annual</option>
            </select>
            <input type="number" placeholder="Fee Amount (NGN)" value={newRetainer.feeAmount} onChange={(e) => setNewRetainer({ ...newRetainer, feeAmount: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsRetainerModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/crm/retainers", "POST", newRetainer, "Retainer Activated")) setIsRetainerModalOpen(false); }}>Activate Retainer</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={Boolean(targetModalExec)} onClose={() => setTargetModalExec(null)} title={`Set Monthly Target (${targetModalExec?.executiveName || ""})`}>
        <div className="space-y-3 text-xs">
          <input type="number" placeholder="Monthly Revenue Target (NGN)" value={targetForm.revenueTarget} onChange={(e) => setTargetForm({ ...targetForm, revenueTarget: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
          <input type="number" placeholder="Monthly Leads Target" value={targetForm.leadsTarget} onChange={(e) => setTargetForm({ ...targetForm, leadsTarget: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setTargetModalExec(null)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/crm/reports", "POST", { executiveUserId: targetModalExec.executiveId, year: reportYear, month: reportMonth, ...targetForm }, "Monthly Target Saved")) setTargetModalExec(null); }}>Save Target</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
