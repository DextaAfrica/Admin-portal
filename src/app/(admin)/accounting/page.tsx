"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  Landmark,
  BookOpen,
  FileText,
  Receipt,
  Building2,
  PieChart,
  Package,
  BarChart3,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Download,
  ArrowRightLeft,
  RotateCcw,
  Send,
  Layers,
  TrendingUp,
  Wallet,
  MessageSquare,
  Briefcase,
  Banknote,
  ShieldCheck,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Sparkles,
} from "lucide-react";
import { SpreadsheetStudio } from "@/components/accounting/SpreadsheetStudio";
import { ToolPickerModal, type CatalogToolItem } from "@/components/accounting/ToolPickerModal";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import {
  AgingBreakdownCard,
  ExpenseDonutChart,
  RevenueExpenseBarChart,
} from "@/components/accounting/AccountingCharts";
import OperationsRequisitionCommand from "@/components/dashboard/OperationsRequisitionCommand";

type PrimaryView = "overview" | "books" | "operations" | "reports";
type BooksSubTab = "coa" | "journals" | "banking" | "budgets_assets" | "vault";
type OpsSubTab = "invoices" | "expenses_vendors" | "supply_chain" | "requisitions" | "comms_sync";

function mapInitialRoute(tabParam: string | null): {
  view: PrimaryView;
  booksTab: BooksSubTab;
  opsTab: OpsSubTab;
} {
  switch (tabParam) {
    case "books":
    case "coa_journals":
      return { view: "books", booksTab: "journals", opsTab: "invoices" };
    case "banking":
      return { view: "books", booksTab: "banking", opsTab: "invoices" };
    case "budgets_assets":
      return { view: "books", booksTab: "budgets_assets", opsTab: "invoices" };
    case "vault":
      return { view: "books", booksTab: "vault", opsTab: "invoices" };
    case "operations":
    case "invoices":
      return { view: "operations", booksTab: "coa", opsTab: "invoices" };
    case "expenses_vendors":
      return { view: "operations", booksTab: "coa", opsTab: "expenses_vendors" };
    case "supply_chain":
      return { view: "operations", booksTab: "coa", opsTab: "supply_chain" };
    case "requisitions":
      return { view: "operations", booksTab: "coa", opsTab: "requisitions" };
    case "workflows":
      return { view: "operations", booksTab: "coa", opsTab: "comms_sync" };
    case "statements":
    case "reports":
      return { view: "reports", booksTab: "coa", opsTab: "invoices" };
    default:
      return { view: "overview", booksTab: "coa", opsTab: "invoices" };
  }
}

function fmtMoney(amount: number, currency = "NGN"): string {
  const sym = currency === "USD" ? "$" : currency === "GBP" ? "£" : "₦";
  return `${sym}${Number(amount || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function AccountingErpPage() {
  const searchParams = useSearchParams();
  const { success: toastSuccess, error: toastError } = useToast();

  const initial = React.useMemo(
    () => mapInitialRoute(searchParams.get("tab") || searchParams.get("view")),
    [searchParams]
  );

  const [primaryView, setPrimaryView] = React.useState<PrimaryView>(initial.view);
  const [booksSubTab, setBooksSubTab] = React.useState<BooksSubTab>(initial.booksTab);
  const [opsSubTab, setOpsSubTab] = React.useState<OpsSubTab>(initial.opsTab);

  React.useEffect(() => {
    setPrimaryView(initial.view);
    setBooksSubTab(initial.booksTab);
    setOpsSubTab(initial.opsTab);
  }, [initial]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isBusy, setIsBusy] = React.useState(false);
  const [hideFigures, setHideFigures] = React.useState(false);
  const [liveSync, setLiveSync] = React.useState(true);
  const [isToolPickerOpen, setIsToolPickerOpen] = React.useState(false);
  const [toolsCatalog, setToolsCatalog] = React.useState<{ packageName: string; tools: CatalogToolItem[] }>({
    packageName: "Dexta Core Accounting Package",
    tools: [],
  });

  React.useEffect(() => {
    try {
      if (sessionStorage.getItem("dexta_accounting_hide_figures") === "1") {
        setHideFigures(true);
      }
    } catch {}
  }, []);

  const toggleHideFigures = () => {
    setHideFigures((prev) => {
      const next = !prev;
      try {
        sessionStorage.setItem("dexta_accounting_hide_figures", next ? "1" : "0");
      } catch {}
      return next;
    });
  };
  const figCls = hideFigures ? "blur-md select-none transition-all duration-200" : "transition-all duration-200";

  // Management Report Period Filters
  const now = new Date();
  const [reportPeriod, setReportPeriod] = React.useState<"monthly" | "quarterly" | "annual">("annual");
  const [reportYear, setReportYear] = React.useState<number>(now.getFullYear());
  const [reportMonth, setReportMonth] = React.useState<number>(now.getMonth() + 1);
  const [reportQuarter, setReportQuarter] = React.useState<number>(Math.ceil((now.getMonth() + 1) / 3));

  // Core Data States
  const [overview, setOverview] = React.useState<any>(null);
  const [overviewError, setOverviewError] = React.useState<string | null>(null);
  const [accounts, setAccounts] = React.useState<any[]>([]);
  const [journals, setJournals] = React.useState<any[]>([]);
  const [bankData, setBankData] = React.useState<any>({ bankAccounts: [], statementLines: [], recentJournals: [] });
  const [invoiceData, setInvoiceData] = React.useState<any>({ invoices: [], payments: [], crmClients: [] });
  const [apData, setApData] = React.useState<any>({ expenses: [], vendors: [], vendorBills: [], vendorPayments: [] });
  const [budgetAssetData, setBudgetAssetData] = React.useState<any>({ budgets: [], assets: [] });
  const [supplyData, setSupplyData] = React.useState<any>({
    items: [],
    storeRequisitions: [],
    procurementRequisitions: [],
    grns: [],
    vendors: [],
  });
  const [workflowData, setWorkflowData] = React.useState<any>({
    approvals: [],
    crmDeals: [],
    payrollRuns: [],
    channels: [],
  });

  // Modals State
  const [isAccountModalOpen, setIsAccountModalOpen] = React.useState(false);
  const [newAcc, setNewAcc] = React.useState({ code: "", name: "", type: "EXPENSE", subType: "GENERAL" });

  const [isJournalModalOpen, setIsJournalModalOpen] = React.useState(false);
  const [journalMemo, setJournalMemo] = React.useState("");
  const [journalRef, setJournalRef] = React.useState("");
  const [journalLines, setJournalLines] = React.useState<Array<{ accountId: string; description: string; debit: string; credit: string }>>([
    { accountId: "", description: "", debit: "", credit: "" },
    { accountId: "", description: "", debit: "", credit: "" },
  ]);

  const [isBankModalOpen, setIsBankModalOpen] = React.useState(false);
  const [newBank, setNewBank] = React.useState({ accountName: "", bankName: "", accountNumber: "", openingBalance: "0" });

  const [isStatementModalOpen, setIsStatementModalOpen] = React.useState(false);
  const [stmtBankId, setStmtBankId] = React.useState("");
  const [stmtCsv, setStmtCsv] = React.useState("");

  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = React.useState(false);
  const [newInv, setNewInv] = React.useState({
    customerName: "",
    customerEmail: "",
    crmClientId: "",
    vatRate: "7.5",
    whtRate: "0",
    sendEmail: true,
    lines: [{ description: "", quantity: "1", unitPrice: "" }],
  });

  const [paymentModalInv, setPaymentModalInv] = React.useState<any>(null);
  const [payAmount, setPayAmount] = React.useState("");
  const [payBankId, setPayBankId] = React.useState("");
  const [payRef, setPayRef] = React.useState("");

  const [isExpenseModalOpen, setIsExpenseModalOpen] = React.useState(false);
  const [newExp, setNewExp] = React.useState({
    title: "",
    category: "OPERATIONS",
    department: "OPERATIONS",
    amount: "",
    vendorName: "",
    autoPost: true,
  });

  const [isVendorModalOpen, setIsVendorModalOpen] = React.useState(false);
  const [newVendor, setNewVendor] = React.useState({ name: "", email: "", phone: "", tin: "", whtRate: "5" });

  const [isBillModalOpen, setIsBillModalOpen] = React.useState(false);
  const [newBill, setNewBill] = React.useState({ vendorId: "", description: "", subtotal: "", vatAmount: "0" });

  const [isBudgetModalOpen, setIsBudgetModalOpen] = React.useState(false);
  const [newBudget, setNewBudget] = React.useState({ name: "", department: "OPERATIONS", period: "ANNUAL", allocatedAmount: "" });

  const [isAssetModalOpen, setIsAssetModalOpen] = React.useState(false);
  const [newAsset, setNewAsset] = React.useState({
    name: "",
    category: "EQUIPMENT",
    purchaseCost: "",
    salvageValue: "0",
    usefulLifeMonths: "60",
    depreciationMethod: "STRAIGHT_LINE",
  });

  const [isItemModalOpen, setIsItemModalOpen] = React.useState(false);
  const [newItem, setNewItem] = React.useState({ sku: "", name: "", type: "PRODUCT", unit: "pcs", costPrice: "", sellingPrice: "", stockQty: "0" });

  const [isStoreReqModalOpen, setIsStoreReqModalOpen] = React.useState(false);
  const [newStoreReq, setNewStoreReq] = React.useState({ itemId: "", quantity: "1", department: "OPERATIONS", purpose: "" });

  const [isPrModalOpen, setIsPrModalOpen] = React.useState(false);
  const [newPr, setNewPr] = React.useState({ itemName: "", vendorId: "", quantity: "1", unitCost: "", department: "OPERATIONS", justification: "" });

  const [isGrnModalOpen, setIsGrnModalOpen] = React.useState(false);
  const [newGrn, setNewGrn] = React.useState({ itemId: "", receivedQty: "1", unitCost: "", poNumber: "", notes: "" });

  const [isReqModalOpen, setIsReqModalOpen] = React.useState(false);
  const [newReq, setNewReq] = React.useState({
    title: "",
    amount: "",
    category: "BUDGET_DISBURSEMENT",
    priority: "NORMAL",
    description: "",
  });
  const [msgChannelId, setMsgChannelId] = React.useState("");
  const [msgBody, setMsgBody] = React.useState("");
  const [msgPriority, setMsgPriority] = React.useState<"NORMAL" | "URGENT">("NORMAL");

  const reportQuery = `period=${reportPeriod}&year=${reportYear}&month=${reportMonth}&quarter=${reportQuarter}`;

  const loadAll = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [ovRes, accRes, jeRes, bankRes, invRes, apRes, baRes, scRes, wfRes, toolsRes] = await Promise.all([
        fetch(`/api/accounting/overview?${reportQuery}`),
        fetch("/api/accounting/accounts"),
        fetch("/api/accounting/journals"),
        fetch("/api/accounting/banking"),
        fetch("/api/accounting/invoices"),
        fetch("/api/accounting/expenses-vendors"),
        fetch("/api/accounting/budgets-assets"),
        fetch("/api/accounting/supply-chain"),
        fetch("/api/accounting/workflows"),
        fetch("/api/accounting/tools"),
      ]);

      if (ovRes.ok) {
        setOverview(await ovRes.json());
        setOverviewError(null);
      } else {
        const errData = await ovRes.json().catch(() => ({}));
        setOverviewError(errData.error || `Failed to load financial statements (HTTP ${ovRes.status})`);
      }
      if (accRes.ok) setAccounts((await accRes.json()).accounts || []);
      if (jeRes.ok) setJournals((await jeRes.json()).entries || []);
      if (bankRes.ok) {
        const d = await bankRes.json();
        setBankData(d);
        setStmtBankId((prev) => prev || d.bankAccounts?.[0]?.id || "");
        setPayBankId((prev) => prev || d.bankAccounts?.[0]?.id || "");
      }
      if (invRes.ok) setInvoiceData(await invRes.json());
      if (apRes.ok) setApData(await apRes.json());
      if (baRes.ok) setBudgetAssetData(await baRes.json());
      if (scRes.ok) setSupplyData(await scRes.json());
      if (wfRes.ok) {
        const d = await wfRes.json();
        setWorkflowData(d);
        setMsgChannelId((prev) => prev || d.channels?.[0]?.id || "");
      }
      if (toolsRes.ok) {
        const td = await toolsRes.json();
        setToolsCatalog({ packageName: td.packageName || "Dexta Core Accounting Package", tools: td.tools || [] });
      }
    } catch {
      toastError("Load Error", "Failed to load Accounting & ERP workspace.");
    } finally {
      setIsLoading(false);
    }
  }, [reportQuery, toastError]);

  React.useEffect(() => {
    loadAll();
  }, [loadAll]);

  React.useEffect(() => {
    if (!liveSync) return;
    const timer = setInterval(() => {
      loadAll();
    }, 30000);
    return () => clearInterval(timer);
  }, [liveSync, loadAll]);

  const runAction = async (url: string, payload: Record<string, unknown>, successTitle: string) => {
    setIsBusy(true);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Operation failed");
      toastSuccess(successTitle, "Ledger & approval queues updated.");
      await loadAll();
      return data;
    } catch (err: unknown) {
      toastError("Action Failed", err instanceof Error ? err.message : "Could not complete operation");
      return null;
    } finally {
      setIsBusy(false);
    }
  };

  const canApprove = Boolean(overview?.viewer?.canApprove);
  const kpis = overview?.kpis || {};
  const charts = overview?.charts || {
    monthlySeries: [],
    arAging: { current: 0, days30: 0, days60: 0, days90Plus: 0 },
    apAging: { current: 0, days30: 0, days60: 0, days90Plus: 0 },
    expenseByCategory: [],
  };
  const statements = overview?.statements;

  const draftJournals = journals.filter((j) => j.status === "DRAFT");
  const pendingExpenses = (apData.expenses || []).filter((e: any) => e.status === "PENDING");
  const draftInvoices = (invoiceData.invoices || []).filter((i: any) => !i.journalEntryId && i.status === "DRAFT");
  const pendingInterDept = (workflowData.approvals || []).filter(
    (a: any) => a.status === "PENDING" && a.toDepartment === "FINANCE"
  );
  const totalApprovalQueue =
    draftJournals.length + pendingExpenses.length + draftInvoices.length + pendingInterDept.length;

  // Live Invoice Preview Math
  const invSubtotal = newInv.lines.reduce(
    (s, l) => s + Math.max(0, Number(l.quantity || 0)) * Math.max(0, Number(l.unitPrice || 0)),
    0
  );
  const invVat = invSubtotal * (Number(newInv.vatRate || 0) / 100);
  const invWht = invSubtotal * (Number(newInv.whtRate || 0) / 100);
  const invTotal = invSubtotal + invVat - invWht;

  // Live Journal Balance Math
  const journalDebitSum = journalLines.reduce((s, l) => s + Number(l.debit || 0), 0);
  const journalCreditSum = journalLines.reduce((s, l) => s + Number(l.credit || 0), 0);
  const isJournalBalanced = journalDebitSum > 0 && Math.abs(journalDebitSum - journalCreditSum) < 0.01;

  return (
    <div className="p-3 sm:p-5 lg:p-6 max-w-[1560px] mx-auto space-y-4">
      {/* Premium Header Shell */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="crimson">Dexta Finance ERP</Badge>
              <Badge variant={canApprove ? "success" : "warning"}>
                <ShieldCheck className="h-3 w-3 mr-1" />
                {canApprove ? "Account Manager (Approver)" : "Account Officer (Maker)"}
              </Badge>
              {!statements ? (
                <Badge variant="outline">Syncing Books...</Badge>
              ) : statements.trialBalance?.isBalanced ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Books Balanced
                </Badge>
              ) : (
                <Badge variant="danger">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  Variance {fmtMoney(kpis.trialBalanceVariance || 0)}
                </Badge>
              )}
              {totalApprovalQueue > 0 && (
                <Badge variant="warning">
                  <Clock className="h-3 w-3 mr-1" />
                  {totalApprovalQueue} Awaiting Approval
                </Badge>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Accounting, Treasury &amp; Financial Control
            </h1>
            <p className="text-xs text-slate-500 max-w-2xl">
              Maker-checker double-entry bookkeeping, encrypted Excel/PDF vault, receivables/payables, and monthly/quarterly executive reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLiveSync((v) => !v)}
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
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
              onClick={toggleHideFigures}
              leftIcon={hideFigures ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            >
              {hideFigures ? "Show" : "Hide"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setIsReqModalOpen(true)}
              leftIcon={<Send className="h-3.5 w-3.5" />}
            >
              Cash Request
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => setIsToolPickerOpen(true)}
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            >
              Tool Picker
            </Button>
          </div>
        </div>

        {/* Clean 4-View Top Navigation */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { id: "overview" as PrimaryView, label: "Command Overview", icon: BarChart3, count: totalApprovalQueue },
            { id: "books" as PrimaryView, label: "Books & Journals", icon: BookOpen },
            { id: "operations" as PrimaryView, label: "Payables & Receivables", icon: FileText },
            { id: "reports" as PrimaryView, label: "Management Reports", icon: Layers },
          ].map((v) => {
            const Icon = v.icon;
            const active = primaryView === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setPrimaryView(v.id)}
                className={`flex items-center justify-center sm:justify-start gap-2.5 rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold transition-all border ${
                  active
                    ? "bg-[#ED2618] text-white border-[#ED2618] shadow-sm"
                    : "bg-slate-50/80 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-200/70 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{v.label}</span>
                {typeof v.count === "number" && v.count > 0 && (
                  <span
                    className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      active ? "bg-white text-[#ED2618]" : "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {v.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW 1: COMMAND OVERVIEW & MAKER-CHECKER APPROVAL QUEUE */}
      {primaryView === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "Total Bank & Cash", val: fmtMoney(kpis.totalCashBalance), sub: `${bankData.bankAccounts?.length || 0} active accounts`, icon: Wallet, tone: "text-emerald-600" },
              { label: "Accounts Receivable (AR)", val: fmtMoney(kpis.accountsReceivable), sub: `${invoiceData.invoices?.filter((i: any) => i.balanceDue > 0).length || 0} open invoices`, icon: TrendingUp, tone: "text-sky-600" },
              { label: "Accounts Payable (AP)", val: fmtMoney(kpis.accountsPayable), sub: `${apData.vendorBills?.filter((b: any) => b.balanceDue > 0).length || 0} unpaid bills`, icon: Receipt, tone: "text-amber-600" },
              { label: `Net Income (${statements?.periodMeta?.label || "FY"})`, val: fmtMoney(kpis.netIncome), sub: `Rev ${fmtMoney(kpis.totalRevenue)} • Exp ${fmtMoney(kpis.totalExpenses)}`, icon: BarChart3, tone: kpis.netIncome >= 0 ? "text-emerald-600" : "text-[#ED2618]" },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.label} className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>{card.label}</span>
                    <Icon className={`h-4 w-4 ${card.tone}`} />
                  </div>
                  <div className={`text-2xl font-extrabold text-slate-900 dark:text-white ${figCls}`}>{card.val}</div>
                  <div className={`text-[11px] text-slate-500 truncate ${figCls}`}>{card.sub}</div>
                </div>
              );
            })}
          </div>

          {/* Maker-Checker Approval Queue */}
          <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Account Manager Approval Queue ({totalApprovalQueue})
                </h2>
                <p className="text-xs text-slate-500">
                  {canApprove
                    ? "Review Officer drafts & inter-departmental requests before posting to the General Ledger."
                    : "Your submitted drafts appear here until approved by the Account Manager."}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => { setPrimaryView("books"); setBooksSubTab("journals"); setIsJournalModalOpen(true); }} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                  New Journal
                </Button>
                <Button size="sm" variant="primary" onClick={() => { setPrimaryView("operations"); setOpsSubTab("invoices"); setIsInvoiceModalOpen(true); }} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                  New Invoice
                </Button>
              </div>
            </div>

            {totalApprovalQueue === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-white/10 py-8 text-center text-xs text-slate-500">
                All caught up — no pending Officer drafts or payment requests awaiting approval.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {draftJournals.map((je: any) => (
                  <div key={je.id} className="rounded-2xl border border-amber-200/80 dark:border-amber-500/20 bg-amber-50/40 dark:bg-amber-500/5 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="warning">Journal Draft &bull; {je.entryNumber}</Badge>
                      <span className="font-mono text-xs font-extrabold">{fmtMoney(je.totalDebit)}</span>
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{je.memo}</div>
                    <div className="text-[11px] text-slate-500">Submitted by {je.createdBy || "Account Officer"}</div>
                    {canApprove && (
                      <div className="flex gap-2 pt-1">
                        <Button size="sm" variant="primary" isLoading={isBusy} onClick={() => runAction("/api/accounting/journals", { action: "approve", entryId: je.id }, "Journal Approved & Posted")}>
                          Approve &amp; Post
                        </Button>
                        <Button size="sm" variant="ghost" isLoading={isBusy} onClick={() => runAction("/api/accounting/journals", { action: "reject", entryId: je.id }, "Draft Returned")}>
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                ))}

                {draftInvoices.map((inv: any) => (
                  <div key={inv.id} className="rounded-2xl border border-sky-200/80 dark:border-sky-500/20 bg-sky-50/40 dark:bg-sky-500/5 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline">Invoice Draft &bull; {inv.invoiceNumber}</Badge>
                      <span className="font-mono text-xs font-extrabold">{fmtMoney(inv.totalAmount, inv.currency)}</span>
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{inv.customerName}</div>
                    <div className="text-[11px] text-slate-500">Prepared by {inv.createdBy || "Account Officer"}</div>
                    {canApprove && (
                      <div className="flex gap-2 pt-1">
                        <Button size="sm" variant="primary" isLoading={isBusy} onClick={() => runAction("/api/accounting/invoices", { action: "approve_invoice", invoiceId: inv.id }, "Invoice Approved & Posted")}>
                          Approve, Post &amp; Email
                        </Button>
                      </div>
                    )}
                  </div>
                ))}

                {pendingExpenses.map((exp: any) => (
                  <div key={exp.id} className="rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="warning">Expense &bull; {exp.expenseNumber}</Badge>
                      <span className="font-mono text-xs font-extrabold">{fmtMoney(exp.amount)}</span>
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{exp.title}</div>
                    <div className="text-[11px] text-slate-500">{exp.category} &bull; By {exp.submittedBy || "Staff"}</div>
                    {canApprove && (
                      <div className="flex gap-2 pt-1">
                        <Button size="sm" variant="primary" isLoading={isBusy} onClick={() => runAction("/api/accounting/expenses-vendors", { action: "approve_pay_expense", expenseId: exp.id }, "Expense Approved & Paid")}>
                          Approve &amp; Pay
                        </Button>
                      </div>
                    )}
                  </div>
                ))}

                {pendingInterDept.map((apr: any) => {
                  let prepMeta: any = null;
                  try {
                    prepMeta = apr.metadata ? JSON.parse(apr.metadata) : null;
                  } catch {}
                  return (
                  <div key={apr.id} className="rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="crimson">{apr.fromDepartment} &bull; {apr.ticketNumber}</Badge>
                        {prepMeta?.officerPrepared && <Badge variant="success">Voucher {prepMeta.voucherRef}</Badge>}
                      </div>
                      {apr.amount && <span className={`font-mono text-xs font-extrabold ${figCls}`}>{fmtMoney(apr.amount, apr.currency)}</span>}
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{apr.title}</div>
                    <div className="text-[11px] text-slate-500">
                      From {apr.requesterName} {prepMeta?.preparedBy ? `• Prepared by ${prepMeta.preparedBy}` : ""}
                    </div>
                    {!canApprove && !prepMeta?.officerPrepared && (
                      <div className="flex gap-2 pt-1">
                        <Button size="sm" variant="outline" isLoading={isBusy} onClick={() => runAction("/api/accounting/workflows", { action: "officer_prepare_disbursement", id: apr.id, bankAccountId: payBankId }, "Cash Voucher Prepared for Manager")}>
                          Prepare Cash Voucher
                        </Button>
                      </div>
                    )}
                    {canApprove && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button size="sm" variant="primary" isLoading={isBusy} onClick={() => runAction("/api/accounting/workflows", { action: "decide_approval", id: apr.id, decision: "APPROVE_AND_PAY", bankAccountId: payBankId }, "Approved & Cash Disbursed")}>
                          Approve &amp; Disburse
                        </Button>
                        <Button size="sm" variant="outline" isLoading={isBusy} onClick={() => runAction("/api/accounting/workflows", { action: "decide_approval", id: apr.id, decision: "ESCALATE_MD" }, "Escalated to MD")}>
                          Escalate &rarr; MD
                        </Button>
                        <Button size="sm" variant="ghost" isLoading={isBusy} onClick={() => runAction("/api/accounting/workflows", { action: "decide_approval", id: apr.id, decision: "RETURN_QUERY" }, "Returned")}>
                          Return
                        </Button>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <RevenueExpenseBarChart data={charts.monthlySeries || []} hideFigures={hideFigures} />
            </div>
            <ExpenseDonutChart data={charts.expenseByCategory || []} hideFigures={hideFigures} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <AgingBreakdownCard title="Accounts Receivable Aging" subtitle="Customer invoices by overdue window" buckets={charts.arAging} accent="emerald" hideFigures={hideFigures} />
            <AgingBreakdownCard title="Accounts Payable Aging" subtitle="Vendor bills awaiting settlement" buckets={charts.apAging} accent="amber" hideFigures={hideFigures} />
          </div>
        </div>
      )}

      {/* VIEW 2: BOOKS, JOURNALS, BANKING & ASSETS */}
      {primaryView === "books" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "coa" as BooksSubTab, label: "Chart of Accounts", icon: BookOpen },
              { id: "journals" as BooksSubTab, label: `Journal Entries (${journals.length})`, icon: Layers },
              { id: "banking" as BooksSubTab, label: "Banking & Reconciliation", icon: Landmark },
              { id: "budgets_assets" as BooksSubTab, label: "Budgets & Fixed Assets", icon: PieChart },
              { id: "vault" as BooksSubTab, label: "Vault & Excel Studio", icon: Lock },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setBooksSubTab(t.id)}
                  className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    booksSubTab === t.id
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "bg-white dark:bg-[#121318] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {booksSubTab === "vault" && <SpreadsheetStudio />}

          {booksSubTab === "coa" && (
            <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Chart of Accounts ({accounts.length})</h2>
                  <p className="text-xs text-slate-500">Standardized double-entry General Ledger accounts</p>
                </div>
                <Button size="sm" variant="primary" onClick={() => setIsAccountModalOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                  New Account
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="border-b border-slate-100 dark:border-white/10 text-slate-500">
                    <tr>
                      <th className="py-2.5 text-left">Code</th>
                      <th className="py-2.5 text-left">Account Name</th>
                      <th className="py-2.5 text-left">Type</th>
                      <th className="py-2.5 text-right">Current Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {accounts.map((acc) => (
                      <tr key={acc.id}>
                        <td className="py-3 font-mono font-bold text-slate-700 dark:text-slate-300">{acc.code}</td>
                        <td className="py-3 font-semibold text-slate-900 dark:text-white">{acc.name}</td>
                        <td className="py-3"><Badge variant="outline">{acc.type}</Badge></td>
                        <td className={`py-3 text-right font-mono font-bold text-slate-900 dark:text-white ${figCls}`}>{fmtMoney(acc.currentBalance, acc.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {booksSubTab === "journals" && (
            <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">General Ledger Journal Entries</h2>
                  <p className="text-xs text-slate-500">Officers submit balanced drafts; Account Manager approves &amp; posts</p>
                </div>
                <Button size="sm" variant="primary" onClick={() => setIsJournalModalOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                  {canApprove ? "Post Journal" : "Submit Journal Draft"}
                </Button>
              </div>
              <div className="space-y-3">
                {journals.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">No journal entries yet.</div>
                ) : (
                  journals.map((je) => (
                    <div key={je.id} className="rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#ED2618]">{je.entryNumber}</span>
                          <Badge variant={je.status === "POSTED" ? "success" : je.status === "DRAFT" ? "warning" : "danger"}>{je.status}</Badge>
                          <Badge variant="outline">{je.sourceType}</Badge>
                        </div>
                        <div className="flex items-center gap-3">
                          {je.status === "DRAFT" && canApprove && (
                            <Button size="sm" variant="primary" onClick={() => runAction("/api/accounting/journals", { action: "approve", entryId: je.id }, "Journal Approved & Posted")}>
                              Approve &amp; Post
                            </Button>
                          )}
                          {je.status === "POSTED" && canApprove && (
                            <button
                              type="button"
                              onClick={() => runAction("/api/accounting/journals", { action: "reverse", entryId: je.id }, "Journal Reversed")}
                              className="text-xs text-slate-500 hover:text-[#ED2618] flex items-center gap-1"
                            >
                              <RotateCcw className="h-3 w-3" /> Reverse
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{je.memo}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 border-t border-slate-100 dark:border-white/5 pt-2">
                        {je.lines?.map((l: any) => (
                          <div key={l.id} className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
                            <span>{l.account?.code} &bull; {l.account?.name}</span>
                            <span className="font-mono font-semibold">{l.debit > 0 ? `DR ${fmtMoney(l.debit)}` : `CR ${fmtMoney(l.credit)}`}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {booksSubTab === "banking" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Bank Accounts &amp; Statement Reconciliation</h2>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setIsBankModalOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>Add Bank Account</Button>
                  <Button size="sm" variant="outline" onClick={() => setIsStatementModalOpen(true)} leftIcon={<ArrowRightLeft className="h-3.5 w-3.5" />}>Import CSV Statement</Button>
                  <Button size="sm" variant="primary" isLoading={isBusy} onClick={() => runAction("/api/accounting/banking", { action: "auto_reconcile", bankAccountId: stmtBankId }, "Auto-Reconcile Complete")} leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                    Auto-Reconcile
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {bankData.bankAccounts?.map((b: any) => (
                  <div key={b.id} className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500">{b.bankName}</span>
                      {b.isPrimary && <Badge variant="crimson">Primary</Badge>}
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{b.accountName}</div>
                    <div className="font-mono text-xs text-slate-500">Acct: {b.accountNumber}</div>
                    <div className={`text-xl font-extrabold text-emerald-600 ${figCls}`}>{fmtMoney(b.currentBalance, b.currency)}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="border-b border-slate-100 dark:border-white/10 text-slate-500">
                    <tr>
                      <th className="py-2 text-left">Date</th>
                      <th className="py-2 text-left">Description</th>
                      <th className="py-2 text-left">Type</th>
                      <th className="py-2 text-right">Amount</th>
                      <th className="py-2 text-left">Status</th>
                      <th className="py-2 text-right">Match GL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {(bankData.statementLines || []).length === 0 ? (
                      <tr><td colSpan={6} className="py-8 text-center text-slate-400">Import a CSV bank statement to begin reconciliation.</td></tr>
                    ) : (
                      bankData.statementLines.map((line: any) => (
                        <tr key={line.id}>
                          <td className="py-2.5">{new Date(line.statementDate).toLocaleDateString()}</td>
                          <td className="py-2.5 font-medium">{line.description}</td>
                          <td className="py-2.5"><Badge variant={line.type === "CREDIT" ? "success" : "warning"}>{line.type}</Badge></td>
                          <td className="py-2.5 text-right font-mono font-bold">{fmtMoney(line.amount)}</td>
                          <td className="py-2.5"><Badge variant={line.status === "MATCHED" ? "success" : "outline"}>{line.status}</Badge></td>
                          <td className="py-2.5 text-right">
                            {line.status === "UNMATCHED" && (
                              <select
                                defaultValue=""
                                onChange={(e) => { if (e.target.value) runAction("/api/accounting/banking", { action: "match_line", lineId: line.id, journalId: e.target.value }, "Matched"); }}
                                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2 py-1 text-[11px]"
                              >
                                <option value="">Match Journal...</option>
                                {(bankData.recentJournals || []).map((j: any) => <option key={j.id} value={j.id}>{j.entryNumber} ({fmtMoney(j.totalDebit)})</option>)}
                              </select>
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

          {booksSubTab === "budgets_assets" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">Budgets vs. Actuals</h2>
                    <p className="text-xs text-slate-500">Real-time departmental spending control</p>
                  </div>
                  <Button size="sm" variant="primary" onClick={() => setIsBudgetModalOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>New Budget</Button>
                </div>
                <div className="space-y-3">
                  {(budgetAssetData.budgets || []).map((b: any) => (
                    <div key={b.id} className="rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 space-y-2">
                      <div className="flex justify-between text-xs font-bold">
                        <span>{b.name} ({b.department})</span>
                        <span className="font-mono">{fmtMoney(b.actualSpent)} / {fmtMoney(b.allocatedAmount)}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                        <div style={{ width: `${Math.min(100, b.utilizationPct || 0)}%` }} className={`h-full rounded-full ${b.utilizationPct > 100 ? "bg-[#ED2618]" : "bg-emerald-500"}`} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">Fixed Asset Register</h2>
                    <p className="text-xs text-slate-500">Asset capitalization &amp; monthly depreciation</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setIsAssetModalOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>Add Asset</Button>
                    <Button size="sm" variant="primary" isLoading={isBusy} onClick={() => runAction("/api/accounting/budgets-assets", { action: "run_depreciation" }, "Depreciation Posted")}>Run Depreciation</Button>
                  </div>
                </div>
                <div className="space-y-2.5">
                  {(budgetAssetData.assets || []).map((a: any) => (
                    <div key={a.id} className="flex items-center justify-between rounded-2xl border border-slate-200/80 dark:border-white/10 p-3.5 text-xs">
                      <div>
                        <div className="font-bold">{a.name} ({a.assetCode})</div>
                        <div className="text-[11px] text-slate-500">{a.depreciationMethod} &bull; Cost {fmtMoney(a.purchaseCost)}</div>
                      </div>
                      <div className="text-right font-mono font-bold text-emerald-600">NBV {fmtMoney(a.netBookValue)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: PAYABLES, RECEIVABLES, SUPPLY CHAIN & COMMS */}
      {primaryView === "operations" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "invoices" as OpsSubTab, label: "Invoices & AR", icon: FileText },
              { id: "expenses_vendors" as OpsSubTab, label: "Expenses & Vendors (AP)", icon: Receipt },
              { id: "supply_chain" as OpsSubTab, label: "Supply Chain & Procurement", icon: Package },
              { id: "requisitions" as OpsSubTab, label: "Operations Requisitions", icon: ShieldCheck },
              { id: "comms_sync" as OpsSubTab, label: "Payroll Sync, CRM & Comms", icon: MessageSquare },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setOpsSubTab(t.id)}
                  className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    opsSubTab === t.id
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "bg-white dark:bg-[#121318] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {opsSubTab === "invoices" && (
            <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Customer Invoices &amp; Receivables</h2>
                  <p className="text-xs text-slate-500">VAT 7.5% &amp; WHT calculation with automated PDF email dispatch</p>
                </div>
                <Button size="sm" variant="primary" onClick={() => setIsInvoiceModalOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                  {canApprove ? "Create Invoice" : "Draft Invoice"}
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="border-b border-slate-100 dark:border-white/10 text-slate-500">
                    <tr>
                      <th className="py-2 text-left">Invoice #</th>
                      <th className="py-2 text-left">Customer</th>
                      <th className="py-2 text-right">Total</th>
                      <th className="py-2 text-right">Balance</th>
                      <th className="py-2 text-left">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {(invoiceData.invoices || []).map((inv: any) => (
                      <tr key={inv.id}>
                        <td className="py-3 font-mono font-bold text-[#ED2618]">{inv.invoiceNumber}</td>
                        <td className="py-3 font-semibold">{inv.customerName}</td>
                        <td className="py-3 text-right font-mono">{fmtMoney(inv.totalAmount, inv.currency)}</td>
                        <td className="py-3 text-right font-mono font-bold">{fmtMoney(inv.balanceDue, inv.currency)}</td>
                        <td className="py-3"><Badge variant={inv.status === "PAID" ? "success" : inv.status === "DRAFT" ? "warning" : "outline"}>{inv.status}</Badge></td>
                        <td className="py-3 text-right space-x-2">
                          <a href={`/api/accounting/reports/export?type=invoice&id=${inv.id}`} target="_blank" rel="noreferrer" className="underline text-slate-500">PDF</a>
                          {!inv.journalEntryId && canApprove && (
                            <button type="button" onClick={() => runAction("/api/accounting/invoices", { action: "approve_invoice", invoiceId: inv.id }, "Invoice Approved")} className="text-[#ED2618] font-bold hover:underline">Approve</button>
                          )}
                          {inv.journalEntryId && inv.balanceDue > 0 && canApprove && (
                            <button type="button" onClick={() => { setPaymentModalInv(inv); setPayAmount(String(inv.balanceDue)); }} className="text-emerald-600 font-bold hover:underline">Record Payment</button>
                          )}
                          {inv.journalEntryId && inv.balanceDue > 0 && inv.customerEmail && (
                            <button type="button" onClick={() => runAction("/api/accounting/workflows", { action: "send_payment_reminder", invoiceId: inv.id }, "Reminder Sent")} className="text-amber-600 hover:underline">Remind</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {opsSubTab === "expenses_vendors" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">Expenses</h2>
                  <Button size="sm" variant="primary" onClick={() => setIsExpenseModalOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>Log Expense</Button>
                </div>
                <div className="space-y-2.5">
                  {(apData.expenses || []).map((exp: any) => (
                    <div key={exp.id} className="flex items-center justify-between rounded-2xl border border-slate-200/80 dark:border-white/10 p-3.5 text-xs">
                      <div>
                        <div className="font-bold">{exp.title}</div>
                        <div className="text-[11px] text-slate-500">{exp.expenseNumber} &bull; {exp.category}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold">{fmtMoney(exp.amount)}</span>
                        <Badge variant={exp.status === "PAID" ? "success" : "warning"}>{exp.status}</Badge>
                        {exp.status === "PENDING" && canApprove && (
                          <Button size="sm" variant="outline" onClick={() => runAction("/api/accounting/expenses-vendors", { action: "approve_pay_expense", expenseId: exp.id }, "Paid")}>Pay</Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold">Vendors &amp; Bills (AP)</h2>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setIsVendorModalOpen(true)} leftIcon={<Building2 className="h-3.5 w-3.5" />}>Add Vendor</Button>
                    <Button size="sm" variant="primary" onClick={() => setIsBillModalOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>New Bill</Button>
                  </div>
                </div>
                <div className="space-y-2.5">
                  {(apData.vendorBills || []).map((bill: any) => (
                    <div key={bill.id} className="flex items-center justify-between rounded-2xl border border-slate-200/80 dark:border-white/10 p-3.5 text-xs">
                      <div>
                        <div className="font-bold">{bill.vendor?.name} &bull; {bill.billNumber}</div>
                        <div className="text-[11px] text-slate-500">{bill.description} (WHT: {fmtMoney(bill.whtDeducted)})</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold">{fmtMoney(bill.balanceDue)}</span>
                        <Badge variant={bill.status === "PAID" ? "success" : "warning"}>{bill.status}</Badge>
                        {bill.balanceDue > 0 && canApprove && (
                          <Button size="sm" variant="outline" onClick={() => runAction("/api/accounting/expenses-vendors", { action: "pay_vendor_bill", billId: bill.id, amount: bill.balanceDue, bankAccountId: payBankId }, "Vendor Paid")}>Pay</Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {opsSubTab === "supply_chain" && (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-2 justify-end">
                <Button size="sm" variant="outline" onClick={() => setIsItemModalOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>Add Item</Button>
                <Button size="sm" variant="outline" onClick={() => setIsStoreReqModalOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>Store Requisition</Button>
                <Button size="sm" variant="outline" onClick={() => setIsPrModalOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>Procurement Req</Button>
                <Button size="sm" variant="primary" onClick={() => setIsGrnModalOpen(true)} leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}>Record GRN</Button>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-2">
                  <h3 className="text-xs font-bold uppercase text-slate-500">Inventory Items ({supplyData.items?.length || 0})</h3>
                  {(supplyData.items || []).map((i: any) => (
                    <div key={i.id} className="flex justify-between rounded-xl border border-slate-100 dark:border-white/5 p-2.5 text-xs">
                      <span className="font-semibold">{i.name} ({i.sku})</span>
                      <Badge variant={i.stockQty <= i.reorderLevel ? "danger" : "success"}>{i.stockQty} {i.unit}</Badge>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-2">
                  <h3 className="text-xs font-bold uppercase text-slate-500">Store Requisitions</h3>
                  {(supplyData.storeRequisitions || []).map((sr: any) => (
                    <div key={sr.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-white/5 p-2.5 text-xs">
                      <span>{sr.itemName} (&times;{sr.quantity})</span>
                      {sr.status === "PENDING" ? (
                        <Button size="sm" variant="outline" onClick={() => runAction("/api/accounting/supply-chain", { action: "issue_store_req", id: sr.id }, "Issued")}>Issue</Button>
                      ) : <Badge variant="success">{sr.status}</Badge>}
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-2">
                  <h3 className="text-xs font-bold uppercase text-slate-500">Procurement &amp; POs</h3>
                  {(supplyData.procurementRequisitions || []).map((pr: any) => (
                    <div key={pr.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-white/5 p-2.5 text-xs">
                      <span>{pr.itemName} ({fmtMoney(pr.estimatedCost)})</span>
                      {pr.status === "PENDING" && canApprove ? (
                        <Button size="sm" variant="outline" onClick={() => runAction("/api/accounting/supply-chain", { action: "approve_issue_po", id: pr.id }, "PO Issued")}>Issue PO</Button>
                      ) : <Badge variant="success">{pr.poNumber || pr.status}</Badge>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {opsSubTab === "requisitions" && (
            <OperationsRequisitionCommand mode="finance" />
          )}

          {opsSubTab === "comms_sync" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Banknote className="h-4 w-4 text-emerald-600" />
                  <h3 className="text-sm font-bold">HR Payroll &rarr; GL Sync</h3>
                </div>
                {(workflowData.payrollRuns || []).map((run: any) => (
                  <div key={run.id} className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 p-3 text-xs">
                    <div>
                      <div className="font-bold">{run.title}</div>
                      <div className="text-[11px] text-slate-500">Net {fmtMoney(run.totalNet)}</div>
                    </div>
                    {run.isSyncedToGl ? <Badge variant="success">Paid &amp; Synced</Badge> : canApprove && (
                      <Button size="sm" variant="primary" onClick={() => runAction("/api/accounting/workflows", { action: "process_salary_payment", payrollRunId: run.id, bankAccountId: payBankId }, "Salaries Paid, GL Posted & Payslips Emailed")}>Pay Salaries &amp; Sync GL</Button>
                    )}
                  </div>
                ))}
              </div>

              <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-sky-600" />
                  <h3 className="text-sm font-bold">CRM Deals &rarr; Invoice</h3>
                </div>
                {(workflowData.crmDeals || []).map((deal: any) => (
                  <div key={deal.id} className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 p-3 text-xs">
                    <div>
                      <div className="font-bold">{deal.title}</div>
                      <div className="text-[11px] text-slate-500">{fmtMoney(deal.value, deal.currency)}</div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => runAction("/api/accounting/workflows", { action: "convert_deal_to_invoice", dealId: deal.id }, "Invoice Created")}>Invoice</Button>
                  </div>
                ))}
              </div>

              <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-3 text-xs">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-[#ED2618]" />
                  <h3 className="text-sm font-bold">Dexta Messenger Dispatch</h3>
                </div>
                <select value={msgChannelId} onChange={(e) => setMsgChannelId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2">
                  {(workflowData.channels || []).map((ch: any) => <option key={ch.id} value={ch.id}>#{ch.name}</option>)}
                </select>
                <textarea rows={3} placeholder="Message HR, Operations, or MD..." value={msgBody} onChange={(e) => setMsgBody(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2" />
                <Button size="sm" variant="primary" className="w-full" disabled={!msgChannelId || !msgBody.trim()} onClick={async () => { if (await runAction("/api/accounting/workflows", { action: "dispatch_channel_message", channelId: msgChannelId, message: msgBody, priority: msgPriority }, "Sent to Messenger")) setMsgBody(""); }}>
                  Send Message
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 4: MANAGEMENT FINANCIAL REPORTS (MONTHLY / QUARTERLY / ANNUAL) */}
      {primaryView === "reports" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <Badge variant="crimson">Executive Management Pack</Badge>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                Financial Statements &mdash; {statements?.periodMeta?.label || `${reportPeriod.toUpperCase()} ${reportYear}`}
              </h2>
              <p className="text-xs text-slate-500">Filter Profit &amp; Loss, Balance Sheet, and Trial Balance by Month, Quarter (Q1–Q4), or Fiscal Year</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select value={reportPeriod} onChange={(e) => setReportPeriod(e.target.value as any)} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2 font-semibold">
                <option value="monthly">Monthly Report</option>
                <option value="quarterly">Quarterly Report</option>
                <option value="annual">Annual Report</option>
              </select>

              {reportPeriod === "monthly" && (
                <select value={reportMonth} onChange={(e) => setReportMonth(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2 font-semibold">
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>{new Date(2026, m - 1, 1).toLocaleDateString("en-US", { month: "long" })}</option>
                  ))}
                </select>
              )}

              {reportPeriod === "quarterly" && (
                <select value={reportQuarter} onChange={(e) => setReportQuarter(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2 font-semibold">
                  <option value={1}>Q1 (Jan – Mar)</option>
                  <option value={2}>Q2 (Apr – Jun)</option>
                  <option value={3}>Q3 (Jul – Sep)</option>
                  <option value={4}>Q4 (Oct – Dec)</option>
                </select>
              )}

              <select value={reportYear} onChange={(e) => setReportYear(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2 font-semibold">
                {[2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}</option>)}
              </select>

              <Button size="sm" variant="outline" onClick={() => window.open(`/api/accounting/reports/export?type=pack&format=xlsx&${reportQuery}`, "_blank")} leftIcon={<Download className="h-3.5 w-3.5" />}>
                Excel Pack
              </Button>
              <Button size="sm" variant="primary" onClick={() => window.open(`/api/accounting/reports/export?type=pack&format=pdf&${reportQuery}`, "_blank")} leftIcon={<Download className="h-3.5 w-3.5" />}>
                Branded PDF
              </Button>
            </div>
          </div>

          {!statements ? (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-8 text-center space-y-3">
              {isLoading ? (
                <p className="text-xs text-slate-500">Computing Trial Balance, Profit &amp; Loss, and Balance Sheet...</p>
              ) : (
                <>
                  <p className="text-sm font-bold text-[#ED2618]">
                    {overviewError || "Financial statements could not be loaded."}
                  </p>
                  <Button size="sm" variant="outline" onClick={loadAll} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
                    Retry Sync
                  </Button>
                </>
              )}
            </div>
          ) : (
            <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 sm:p-6 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Profit &amp; Loss ({statements.periodMeta?.label})</h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between font-semibold"><span>Period Revenue</span><span className={`font-mono text-emerald-600 ${figCls}`}>{fmtMoney(statements.profitAndLoss.totalRevenue)}</span></div>
                <div className="flex justify-between font-semibold"><span>Period Expenses</span><span className={`font-mono text-[#ED2618] ${figCls}`}>{fmtMoney(statements.profitAndLoss.totalExpenses)}</span></div>
                <div className="flex justify-between border-t border-slate-200 dark:border-white/10 pt-2 text-sm font-extrabold">
                  <span>Net Income / (Loss)</span>
                  <span className={`font-mono ${figCls}`}>{fmtMoney(statements.profitAndLoss.netIncome)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 sm:p-6 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Balance Sheet (As of Period End)</h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between font-semibold"><span>Total Assets</span><span className={`font-mono ${figCls}`}>{fmtMoney(statements.balanceSheet.totalAssets)}</span></div>
                <div className="flex justify-between font-semibold"><span>Total Liabilities</span><span className={`font-mono ${figCls}`}>{fmtMoney(statements.balanceSheet.totalLiabilities)}</span></div>
                <div className="flex justify-between font-semibold"><span>Total Equity (incl. Earnings)</span><span className={`font-mono ${figCls}`}>{fmtMoney(statements.balanceSheet.totalEquity)}</span></div>
                <div className="flex justify-between border-t border-slate-200 dark:border-white/10 pt-2 text-sm font-extrabold">
                  <span>Liabilities + Equity</span>
                  <span className={`font-mono text-emerald-600 ${figCls}`}>{fmtMoney(statements.balanceSheet.totalLiabilitiesAndEquity)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 sm:p-6 space-y-3 overflow-x-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Trial Balance</h3>
              <Badge variant={statements.trialBalance.isBalanced ? "success" : "danger"}>{statements.trialBalance.isBalanced ? "BALANCED" : "UNBALANCED"}</Badge>
            </div>
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 dark:border-white/10 text-slate-500">
                <tr>
                  <th className="py-2 text-left">Code</th>
                  <th className="py-2 text-left">Account</th>
                  <th className="py-2 text-left">Type</th>
                  <th className="py-2 text-right">Debit</th>
                  <th className="py-2 text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {statements.trialBalance.rows.map((r: any) => (
                  <tr key={r.id}>
                    <td className="py-2 font-mono font-bold">{r.code}</td>
                    <td className="py-2 font-medium">{r.name}</td>
                    <td className="py-2 text-slate-500">{r.type}</td>
                    <td className={`py-2 text-right font-mono ${figCls}`}>{r.debitBalance > 0 ? fmtMoney(r.debitBalance) : "-"}</td>
                    <td className={`py-2 text-right font-mono ${figCls}`}>{r.creditBalance > 0 ? fmtMoney(r.creditBalance) : "-"}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-300 dark:border-white/20 font-extrabold">
                  <td colSpan={3} className="py-2.5">TOTAL TRIAL BALANCE</td>
                  <td className={`py-2.5 text-right font-mono ${figCls}`}>{fmtMoney(statements.trialBalance.totalDebits)}</td>
                  <td className={`py-2.5 text-right font-mono ${figCls}`}>{fmtMoney(statements.trialBalance.totalCredits)}</td>
                </tr>
              </tbody>
            </table>
          </div>
            </>
          )}
        </div>
      )}

      {/* SPACIOUS MODALS */}
      <Modal isOpen={isAccountModalOpen} onClose={() => setIsAccountModalOpen(false)} title="Create GL Account">
        <div className="space-y-3 text-xs">
          <input placeholder="Account Code (e.g. 6400)" value={newAcc.code} onChange={(e) => setNewAcc({ ...newAcc, code: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input placeholder="Account Name" value={newAcc.name} onChange={(e) => setNewAcc({ ...newAcc, name: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <select value={newAcc.type} onChange={(e) => setNewAcc({ ...newAcc, type: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5">
            <option value="ASSET">ASSET</option>
            <option value="LIABILITY">LIABILITY</option>
            <option value="EQUITY">EQUITY</option>
            <option value="REVENUE">REVENUE</option>
            <option value="EXPENSE">EXPENSE</option>
          </select>
          <div className="flex justify-end gap-2 pt-2">
            <Button size="sm" variant="ghost" onClick={() => setIsAccountModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/accounts", newAcc, "GL Account Created")) setIsAccountModalOpen(false); }}>Create Account</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isJournalModalOpen} onClose={() => setIsJournalModalOpen(false)} title={canApprove ? "Post Balanced Journal Entry" : "Submit Journal Draft for Manager Approval"} maxWidth="lg">
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input placeholder="Memo / Narration *" value={journalMemo} onChange={(e) => setJournalMemo(e.target.value)} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
            <input placeholder="Reference (optional)" value={journalRef} onChange={(e) => setJournalRef(e.target.value)} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          </div>
          {journalLines.map((line, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2">
              <select value={line.accountId} onChange={(e) => setJournalLines((prev) => prev.map((r, i) => (i === idx ? { ...r, accountId: e.target.value } : r)))} className="col-span-6 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2.5 py-2.5">
                <option value="">Select GL Account...</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.code} - {a.name}</option>)}
              </select>
              <input type="number" placeholder="Debit" value={line.debit} onChange={(e) => setJournalLines((prev) => prev.map((r, i) => (i === idx ? { ...r, debit: e.target.value, credit: "" } : r)))} className="col-span-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2.5 py-2.5" />
              <input type="number" placeholder="Credit" value={line.credit} onChange={(e) => setJournalLines((prev) => prev.map((r, i) => (i === idx ? { ...r, credit: e.target.value, debit: "" } : r)))} className="col-span-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2.5 py-2.5" />
            </div>
          ))}
          <div className="flex items-center justify-between pt-1">
            <Button size="sm" variant="outline" onClick={() => setJournalLines([...journalLines, { accountId: "", description: "", debit: "", credit: "" }])}>+ Add Line</Button>
            <span className={`font-mono font-bold ${isJournalBalanced ? "text-emerald-600" : "text-[#ED2618]"}`}>DR {fmtMoney(journalDebitSum)} | CR {fmtMoney(journalCreditSum)}</span>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button size="sm" variant="ghost" onClick={() => setIsJournalModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" disabled={!isJournalBalanced || !journalMemo.trim()} isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/journals", { memo: journalMemo, reference: journalRef, lines: journalLines }, canApprove ? "Journal Posted" : "Draft Submitted for Approval")) setIsJournalModalOpen(false); }}>
              {canApprove ? "Post Balanced Entry" : "Submit for Approval"}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isBankModalOpen} onClose={() => setIsBankModalOpen(false)} title="Add Bank Account">
        <div className="space-y-3 text-xs">
          <input placeholder="Account Name" value={newBank.accountName} onChange={(e) => setNewBank({ ...newBank, accountName: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input placeholder="Bank Name" value={newBank.bankName} onChange={(e) => setNewBank({ ...newBank, bankName: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input placeholder="Account Number" value={newBank.accountNumber} onChange={(e) => setNewBank({ ...newBank, accountNumber: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input type="number" placeholder="Opening Balance" value={newBank.openingBalance} onChange={(e) => setNewBank({ ...newBank, openingBalance: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsBankModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/banking", { action: "create_account", ...newBank }, "Bank Account Added")) setIsBankModalOpen(false); }}>Save</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isStatementModalOpen} onClose={() => setIsStatementModalOpen(false)} title="Import Bank Statement (CSV)">
        <div className="space-y-3 text-xs">
          <select value={stmtBankId} onChange={(e) => setStmtBankId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5">
            {(bankData.bankAccounts || []).map((b: any) => <option key={b.id} value={b.id}>{b.accountName} ({b.bankName})</option>)}
          </select>
          <input type="file" accept=".csv,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setStmtCsv(await f.text()); }} className="w-full text-[11px]" />
          <textarea rows={4} placeholder="Description, Amount, CREDIT/DEBIT, Reference" value={stmtCsv} onChange={(e) => setStmtCsv(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2 font-mono" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsStatementModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { const rows = stmtCsv.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [description, amount, type, reference] = l.split(",").map((s) => s.trim()); return { description, amount: Number(amount || 0), type: type || "CREDIT", reference }; }); if (await runAction("/api/accounting/banking", { action: "import_statement", bankAccountId: stmtBankId, rows }, "Statement Imported")) { setIsStatementModalOpen(false); setStmtCsv(""); } }}>Import Lines</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isInvoiceModalOpen} onClose={() => setIsInvoiceModalOpen(false)} title={canApprove ? "Create & Post Tax Invoice" : "Draft Tax Invoice for Manager Approval"} maxWidth="lg">
        <div className="space-y-3 text-xs">
          {(invoiceData.crmClients || []).length > 0 && (
            <select value={newInv.crmClientId} onChange={(e) => { const c = invoiceData.crmClients.find((x: any) => x.id === e.target.value); if (c) setNewInv({ ...newInv, crmClientId: c.id, customerName: c.company || c.name, customerEmail: c.email || "" }); }} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5">
              <option value="">Quick-pick from CRM Clients (optional)...</option>
              {invoiceData.crmClients.map((c: any) => <option key={c.id} value={c.id}>{c.company || c.name} ({c.email})</option>)}
            </select>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input placeholder="Customer Name *" value={newInv.customerName} onChange={(e) => setNewInv({ ...newInv, customerName: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
            <input placeholder="Customer Email" value={newInv.customerEmail} onChange={(e) => setNewInv({ ...newInv, customerEmail: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          </div>
          {newInv.lines.map((l, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2">
              <input placeholder="Description" value={l.description} onChange={(e) => setNewInv({ ...newInv, lines: newInv.lines.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)) })} className="col-span-6 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2.5 py-2.5" />
              <input type="number" placeholder="Qty" value={l.quantity} onChange={(e) => setNewInv({ ...newInv, lines: newInv.lines.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)) })} className="col-span-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2.5 py-2.5" />
              <input type="number" placeholder="Unit Price" value={l.unitPrice} onChange={(e) => setNewInv({ ...newInv, lines: newInv.lines.map((x, i) => (i === idx ? { ...x, unitPrice: e.target.value } : x)) })} className="col-span-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-2.5 py-2.5" />
            </div>
          ))}
          <div className="grid grid-cols-2 gap-2">
            <input type="number" placeholder="VAT %" value={newInv.vatRate} onChange={(e) => setNewInv({ ...newInv, vatRate: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
            <input type="number" placeholder="WHT %" value={newInv.whtRate} onChange={(e) => setNewInv({ ...newInv, whtRate: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-3 flex flex-wrap justify-between gap-2 font-mono">
            <span>Subtotal: {fmtMoney(invSubtotal)}</span>
            <span>VAT: {fmtMoney(invVat)}</span>
            <span>WHT: -{fmtMoney(invWht)}</span>
            <span className="font-extrabold text-[#ED2618]">Net Total: {fmtMoney(invTotal)}</span>
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsInvoiceModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/invoices", { action: "create_invoice", ...newInv }, canApprove ? "Invoice Posted" : "Invoice Draft Saved")) setIsInvoiceModalOpen(false); }}>
              {canApprove ? "Post Invoice" : "Submit Draft"}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={Boolean(paymentModalInv)} onClose={() => setPaymentModalInv(null)} title={`Record Payment (${paymentModalInv?.invoiceNumber || ""})`}>
        <div className="space-y-3 text-xs">
          <input type="number" placeholder="Amount" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <select value={payBankId} onChange={(e) => setPayBankId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5">
            {(bankData.bankAccounts || []).map((b: any) => <option key={b.id} value={b.id}>{b.accountName}</option>)}
          </select>
          <input placeholder="Bank Reference" value={payRef} onChange={(e) => setPayRef(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setPaymentModalInv(null)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/invoices", { action: "record_payment", invoiceId: paymentModalInv.id, amount: payAmount, bankAccountId: payBankId, reference: payRef }, "Payment Recorded")) setPaymentModalInv(null); }}>Record Receipt</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isExpenseModalOpen} onClose={() => setIsExpenseModalOpen(false)} title="Log Expense">
        <div className="space-y-3 text-xs">
          <input placeholder="Title" value={newExp.title} onChange={(e) => setNewExp({ ...newExp, title: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input type="number" placeholder="Amount" value={newExp.amount} onChange={(e) => setNewExp({ ...newExp, amount: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input placeholder="Category" value={newExp.category} onChange={(e) => setNewExp({ ...newExp, category: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsExpenseModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/expenses-vendors", { action: "create_expense", ...newExp, bankAccountId: payBankId }, "Expense Logged")) setIsExpenseModalOpen(false); }}>Save</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isVendorModalOpen} onClose={() => setIsVendorModalOpen(false)} title="Add Vendor">
        <div className="space-y-3 text-xs">
          <input placeholder="Vendor Name *" value={newVendor.name} onChange={(e) => setNewVendor({ ...newVendor, name: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input placeholder="Email" value={newVendor.email} onChange={(e) => setNewVendor({ ...newVendor, email: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input type="number" placeholder="WHT Rate %" value={newVendor.whtRate} onChange={(e) => setNewVendor({ ...newVendor, whtRate: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsVendorModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/expenses-vendors", { action: "create_vendor", ...newVendor }, "Vendor Added")) setIsVendorModalOpen(false); }}>Save</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isBillModalOpen} onClose={() => setIsBillModalOpen(false)} title="Record Vendor Bill">
        <div className="space-y-3 text-xs">
          <select value={newBill.vendorId} onChange={(e) => setNewBill({ ...newBill, vendorId: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5">
            <option value="">Select Vendor...</option>
            {(apData.vendors || []).map((v: any) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <input placeholder="Description" value={newBill.description} onChange={(e) => setNewBill({ ...newBill, description: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input type="number" placeholder="Subtotal" value={newBill.subtotal} onChange={(e) => setNewBill({ ...newBill, subtotal: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsBillModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/expenses-vendors", { action: "create_vendor_bill", ...newBill }, "Bill Posted")) setIsBillModalOpen(false); }}>Post Bill</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isBudgetModalOpen} onClose={() => setIsBudgetModalOpen(false)} title="Create Budget">
        <div className="space-y-3 text-xs">
          <input placeholder="Budget Name" value={newBudget.name} onChange={(e) => setNewBudget({ ...newBudget, name: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input placeholder="Department" value={newBudget.department} onChange={(e) => setNewBudget({ ...newBudget, department: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input type="number" placeholder="Allocated Amount" value={newBudget.allocatedAmount} onChange={(e) => setNewBudget({ ...newBudget, allocatedAmount: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsBudgetModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/budgets-assets", { action: "create_budget", ...newBudget }, "Budget Created")) setIsBudgetModalOpen(false); }}>Save</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isAssetModalOpen} onClose={() => setIsAssetModalOpen(false)} title="Capitalize Fixed Asset">
        <div className="space-y-3 text-xs">
          <input placeholder="Asset Name" value={newAsset.name} onChange={(e) => setNewAsset({ ...newAsset, name: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input type="number" placeholder="Purchase Cost" value={newAsset.purchaseCost} onChange={(e) => setNewAsset({ ...newAsset, purchaseCost: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input type="number" placeholder="Useful Life (Months)" value={newAsset.usefulLifeMonths} onChange={(e) => setNewAsset({ ...newAsset, usefulLifeMonths: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsAssetModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/budgets-assets", { action: "create_asset", ...newAsset }, "Asset Capitalized")) setIsAssetModalOpen(false); }}>Capitalize</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isItemModalOpen} onClose={() => setIsItemModalOpen(false)} title="Add Inventory Item">
        <div className="space-y-3 text-xs">
          <input placeholder="Item Name *" value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input placeholder="SKU" value={newItem.sku} onChange={(e) => setNewItem({ ...newItem, sku: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" placeholder="Cost Price" value={newItem.costPrice} onChange={(e) => setNewItem({ ...newItem, costPrice: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
            <input type="number" placeholder="Stock Qty" value={newItem.stockQty} onChange={(e) => setNewItem({ ...newItem, stockQty: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsItemModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/supply-chain", { action: "create_item", ...newItem }, "Item Saved")) setIsItemModalOpen(false); }}>Save</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isStoreReqModalOpen} onClose={() => setIsStoreReqModalOpen(false)} title="Store Requisition">
        <div className="space-y-3 text-xs">
          <select value={newStoreReq.itemId} onChange={(e) => setNewStoreReq({ ...newStoreReq, itemId: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5">
            <option value="">Select Item...</option>
            {(supplyData.items || []).map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
          <input type="number" placeholder="Qty" value={newStoreReq.quantity} onChange={(e) => setNewStoreReq({ ...newStoreReq, quantity: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input placeholder="Purpose" value={newStoreReq.purpose} onChange={(e) => setNewStoreReq({ ...newStoreReq, purpose: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsStoreReqModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/supply-chain", { action: "create_store_req", ...newStoreReq }, "Submitted")) setIsStoreReqModalOpen(false); }}>Submit</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isPrModalOpen} onClose={() => setIsPrModalOpen(false)} title="Procurement Requisition">
        <div className="space-y-3 text-xs">
          <input placeholder="Item Name *" value={newPr.itemName} onChange={(e) => setNewPr({ ...newPr, itemName: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" placeholder="Qty" value={newPr.quantity} onChange={(e) => setNewPr({ ...newPr, quantity: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
            <input type="number" placeholder="Unit Cost" value={newPr.unitCost} onChange={(e) => setNewPr({ ...newPr, unitCost: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          </div>
          <input placeholder="Justification *" value={newPr.justification} onChange={(e) => setNewPr({ ...newPr, justification: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsPrModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/supply-chain", { action: "create_procurement_req", ...newPr }, "Submitted")) setIsPrModalOpen(false); }}>Submit</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isGrnModalOpen} onClose={() => setIsGrnModalOpen(false)} title="Record GRN">
        <div className="space-y-3 text-xs">
          <select value={newGrn.itemId} onChange={(e) => setNewGrn({ ...newGrn, itemId: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5">
            <option value="">Select Item...</option>
            {(supplyData.items || []).map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" placeholder="Qty" value={newGrn.receivedQty} onChange={(e) => setNewGrn({ ...newGrn, receivedQty: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
            <input type="number" placeholder="Unit Cost" value={newGrn.unitCost} onChange={(e) => setNewGrn({ ...newGrn, unitCost: e.target.value })} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsGrnModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/supply-chain", { action: "record_grn", ...newGrn }, "GRN Posted")) setIsGrnModalOpen(false); }}>Post GRN</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isReqModalOpen} onClose={() => setIsReqModalOpen(false)} title="Submit Payment Request to Accounts">
        <div className="space-y-3 text-xs">
          <input placeholder="Title *" value={newReq.title} onChange={(e) => setNewReq({ ...newReq, title: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <input type="number" placeholder="Amount (NGN)" value={newReq.amount} onChange={(e) => setNewReq({ ...newReq, amount: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <textarea rows={3} placeholder="Justification *" value={newReq.description} onChange={(e) => setNewReq({ ...newReq, description: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 px-3 py-2.5" />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setIsReqModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="primary" isLoading={isBusy} onClick={async () => { if (await runAction("/api/accounting/workflows", { action: "submit_payment_request", ...newReq }, "Request Sent")) setIsReqModalOpen(false); }}>Send Request</Button>
          </div>
        </div>
      </Modal>
      <ToolPickerModal
        isOpen={isToolPickerOpen}
        onClose={() => setIsToolPickerOpen(false)}
        packageName={toolsCatalog.packageName}
        tools={toolsCatalog.tools}
        onLaunchTool={(tool) => {
          if (tool.targetView) setPrimaryView(tool.targetView);
          if (tool.targetView === "books" && tool.targetSubTab) setBooksSubTab(tool.targetSubTab as BooksSubTab);
          if (tool.targetView === "operations" && tool.targetSubTab) setOpsSubTab(tool.targetSubTab as OpsSubTab);
        }}
      />
    </div>
  );
}
