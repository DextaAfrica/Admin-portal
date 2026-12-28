"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from "lucide-react";

type RequisitionStatus =
  | "SUBMITTED"
  | "OPS_APPROVED"
  | "PAID_AWAITING_CONFIRMATION"
  | "COMPLETED"
  | "REJECTED";

interface RequisitionItem {
  id: string;
  reqNumber: string;
  title: string;
  category: string;
  department: string;
  priority: string;
  amount: number;
  currency: string;
  description: string | null;
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  status: RequisitionStatus;
  opsApprovedBy: string | null;
  opsApprovedAt: string | null;
  opsNotes: string | null;
  paidBy: string | null;
  paidAt: string | null;
  bankAccountId: string | null;
  paymentReference: string | null;
  receiptFileName: string | null;
  receiptMimeType: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
  confirmationNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

interface BankAccountOption {
  id: string;
  accountName: string;
  bankName: string;
  currency: string;
}

interface ViewerInfo {
  fullName: string;
  canOpsApprove: boolean;
  canAccountPay: boolean;
  isFinanceViewer: boolean;
}

interface SummaryMetrics {
  submittedCount: number;
  opsApprovedCount: number;
  awaitingConfirmationCount: number;
  completedCount: number;
  totalCompletedAmount: number;
}

interface OperationsRequisitionCommandProps {
  mode?: "operations" | "finance";
}

const CATEGORIES = [
  "Office Supplies & Equipment",
  "Facility Maintenance & Utilities",
  "Logistics & Transport",
  "IT & Software Subscriptions",
  "Vendor & Contractor Services",
  "Staff Welfare & Travel",
  "General Operations",
];

const PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;

const STATUS_META: Record<
  RequisitionStatus,
  { label: string; badgeClass: string; step: number }
> = {
  SUBMITTED: {
    label: "Awaiting Operations Review",
    badgeClass:
      "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
    step: 1,
  },
  OPS_APPROVED: {
    label: "Approved • Awaiting Payment",
    badgeClass:
      "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
    step: 2,
  },
  PAID_AWAITING_CONFIRMATION: {
    label: "Receipt Uploaded • Confirm Payment",
    badgeClass:
      "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
    step: 3,
  },
  COMPLETED: {
    label: "Completed & Confirmed",
    badgeClass:
      "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    step: 4,
  },
  REJECTED: {
    label: "Returned / Declined",
    badgeClass:
      "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
    step: 0,
  },
};

function formatCurrency(amount: number, currency = "NGN") {
  const symbol = currency === "USD" ? "$" : currency === "EUR" ? "€" : "₦";
  return `${symbol}${Number(amount || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function OperationsRequisitionCommand({
  mode = "operations",
}: OperationsRequisitionCommandProps) {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [viewer, setViewer] = useState<ViewerInfo>({
    fullName: "",
    canOpsApprove: false,
    canAccountPay: false,
    isFinanceViewer: false,
  });
  const [summary, setSummary] = useState<SummaryMetrics>({
    submittedCount: 0,
    opsApprovedCount: 0,
    awaitingConfirmationCount: 0,
    completedCount: 0,
    totalCompletedAmount: 0,
  });
  const [requisitions, setRequisitions] = useState<RequisitionItem[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccountOption[]>([]);

  const [statusFilter, setStatusFilter] = useState<string>(
    mode === "finance" ? "OPS_APPROVED" : "ALL"
  );
  const [searchQuery, setSearchQuery] = useState("");

  // Modal states
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<RequisitionItem | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<RequisitionItem | null>(
    null
  );
  const [confirmTarget, setConfirmTarget] = useState<RequisitionItem | null>(
    null
  );
  const [resubmitTarget, setResubmitTarget] = useState<RequisitionItem | null>(
    null
  );
  const [detailTarget, setDetailTarget] = useState<RequisitionItem | null>(null);

  // Submit form state
  const [formTitle, setFormTitle] = useState("");
  const [formCategory, setFormCategory] = useState(CATEGORIES[0]);
  const [formPriority, setFormPriority] =
    useState<(typeof PRIORITIES)[number]>("NORMAL");
  const [formAmount, setFormAmount] = useState("");
  const [formCurrency, setFormCurrency] = useState("NGN");
  const [formDescription, setFormDescription] = useState("");

  // Review / Confirm notes
  const [actionNotes, setActionNotes] = useState("");

  // Payment upload state
  const [paymentRef, setPaymentRef] = useState("");
  const [selectedBankId, setSelectedBankId] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const fetchRequisitions = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        setError(null);
        const res = await fetch("/api/operations/requisitions", {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Unable to load requests right now.");
        }
        setViewer(data.viewer);
        setSummary(data.summary);
        setRequisitions(data.requisitions || []);
        setBankAccounts(data.bankAccounts || []);
        if (data.bankAccounts?.length && !selectedBankId) {
          setSelectedBankId(data.bankAccounts[0].id);
        }
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error ? err.message : "Unable to load requests."
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [selectedBankId]
  );

  useEffect(() => {
    fetchRequisitions();
  }, [fetchRequisitions]);

  // Silent real-time background sync every 20s when no modal is open
  useEffect(() => {
    const anyModalOpen = Boolean(
      showSubmitModal ||
        reviewTarget ||
        paymentTarget ||
        confirmTarget ||
        resubmitTarget ||
        detailTarget
    );
    if (anyModalOpen) return;
    const timer = setInterval(() => {
      fetchRequisitions(true);
    }, 20000);
    return () => clearInterval(timer);
  }, [
    fetchRequisitions,
    showSubmitModal,
    reviewTarget,
    paymentTarget,
    confirmTarget,
    resubmitTarget,
    detailTarget,
  ]);

  const filteredRequisitions = useMemo(() => {
    return requisitions.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.reqNumber.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.requesterName.toLowerCase().includes(q) ||
          item.department.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [requisitions, statusFilter, searchQuery]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || Number(formAmount) <= 0) {
      setError("Please enter a request title and a valid amount.");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      const res = await fetch("/api/operations/requisitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          title: formTitle.trim(),
          category: formCategory,
          priority: formPriority,
          amount: Number(formAmount),
          currency: formCurrency,
          description: formDescription.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not submit request.");
      setShowSubmitModal(false);
      setFormTitle("");
      setFormAmount("");
      setFormDescription("");
      showToast(
        `Request ${data.requisition?.reqNumber || ""} sent to Operations for review.`
      );
      await fetchRequisitions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit request.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpsDecision = async (decision: "ops_approve" | "ops_reject") => {
    if (!reviewTarget) return;
    try {
      setSubmitting(true);
      setError(null);
      const res = await fetch("/api/operations/requisitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: decision,
          id: reviewTarget.id,
          notes: actionNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action could not be saved.");
      setReviewTarget(null);
      setActionNotes("");
      showToast(
        decision === "ops_approve"
          ? `${reviewTarget.reqNumber} approved and sent to Accounts for payment.`
          : `${reviewTarget.reqNumber} returned to requester.`
      );
      await fetchRequisitions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaymentUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget || !receiptFile) {
      setError("Please attach the payment receipt before submitting.");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      const fd = new FormData();
      fd.append("id", paymentTarget.id);
      fd.append("paymentReference", paymentRef.trim());
      if (selectedBankId) fd.append("bankAccountId", selectedBankId);
      fd.append("receipt", receiptFile);

      const res = await fetch("/api/operations/requisitions", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not record payment.");
      setPaymentTarget(null);
      setPaymentRef("");
      setReceiptFile(null);
      showToast(
        `Payment receipt uploaded for ${paymentTarget.reqNumber}. Sent to Operations for final confirmation.`
      );
      await fetchRequisitions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record payment.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCompleted = async () => {
    if (!confirmTarget) return;
    try {
      setSubmitting(true);
      setError(null);
      const res = await fetch("/api/operations/requisitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ops_confirm",
          id: confirmTarget.id,
          notes: actionNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error || "Could not confirm completion.");
      setConfirmTarget(null);
      setActionNotes("");
      showToast(`${confirmTarget.reqNumber} confirmed and marked Completed.`);
      await fetchRequisitions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Confirmation failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnReceipt = async () => {
    if (!confirmTarget) return;
    try {
      setSubmitting(true);
      setError(null);
      const res = await fetch("/api/operations/requisitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ops_return_receipt",
          id: confirmTarget.id,
          notes:
            actionNotes.trim() ||
            "Please re-upload a clearer or matching payment receipt.",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not return receipt.");
      setConfirmTarget(null);
      setActionNotes("");
      showToast(
        `${confirmTarget.reqNumber} returned to Accounts for a new receipt.`
      );
      await fetchRequisitions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not return receipt.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resubmitTarget || !formTitle.trim() || Number(formAmount) <= 0) {
      setError("Please enter a valid title and amount.");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      const res = await fetch("/api/operations/requisitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resubmit",
          id: resubmitTarget.id,
          title: formTitle.trim(),
          category: formCategory,
          priority: formPriority,
          amount: Number(formAmount),
          description: formDescription.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not resubmit request.");
      setResubmitTarget(null);
      showToast(`${resubmitTarget.reqNumber} updated and sent back to Operations.`);
      await fetchRequisitions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resubmit failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const receiptPreviewUrl = (id: string) =>
    `/api/operations/requisitions?action=receipt&id=${encodeURIComponent(id)}`;

  return (
    <div className="space-y-6">
      {/* Notification Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-950/90 px-4 py-3 text-sm font-medium text-emerald-100 shadow-2xl backdrop-blur-md">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header & Primary Actions */}
      <div className="flex flex-col gap-4 rounded-2xl border border-zinc-200/80 bg-white/80 p-5 shadow-sm backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/70 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            {mode === "finance"
              ? "Accounts Payment & Receipt Desk"
              : "Operations & Admin Request Desk"}
          </div>
          <h2 className="mt-2 text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
            {mode === "finance"
              ? "Approved Requests Ready for Payment"
              : "Requisitions, Approvals & Payment Confirmation"}
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            {mode === "finance"
              ? "Pay Operations-approved requests, upload the payment receipt, and send back for final confirmation."
              : "Submit staff requests, approve for Accounts payment, and confirm uploaded receipts to close the loop."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/operations/requisitions?format=pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <FileText className="h-3.5 w-3.5 text-red-500" />
            Download PDF Report
          </a>
          <a
            href="/api/operations/requisitions?format=xlsx"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
            Download Excel Report
          </a>
          <button
            type="button"
            onClick={() => fetchRequisitions()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            title="Refresh list"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setShowSubmitModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-red-700"
          >
            <Plus className="h-4 w-4" />
            New Request
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => setStatusFilter("SUBMITTED")}
          className="rounded-2xl border border-zinc-200/80 bg-white/80 p-4 text-left transition hover:border-amber-500/40 dark:border-zinc-800 dark:bg-zinc-900/70"
        >
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>Awaiting Review</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
            {summary.submittedCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("OPS_APPROVED")}
          className="rounded-2xl border border-zinc-200/80 bg-white/80 p-4 text-left transition hover:border-sky-500/40 dark:border-zinc-800 dark:bg-zinc-900/70"
        >
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>Ready for Payment</span>
            <CreditCard className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
            {summary.opsApprovedCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("PAID_AWAITING_CONFIRMATION")}
          className="rounded-2xl border border-zinc-200/80 bg-white/80 p-4 text-left transition hover:border-indigo-500/40 dark:border-zinc-800 dark:bg-zinc-900/70"
        >
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>Confirm Receipt</span>
            <Receipt className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
            {summary.awaitingConfirmationCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("COMPLETED")}
          className="rounded-2xl border border-zinc-200/80 bg-white/80 p-4 text-left transition hover:border-emerald-500/40 dark:border-zinc-800 dark:bg-zinc-900/70"
        >
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
            {summary.completedCount}
          </div>
        </button>

        <div className="col-span-2 rounded-2xl border border-zinc-200/80 bg-white/80 p-4 dark:border-zinc-800 dark:bg-zinc-900/70 lg:col-span-1">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>Confirmed Paid Total</span>
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-xl font-bold text-zinc-900 dark:text-white">
            {formatCurrency(summary.totalCompletedAmount)}
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "ALL", label: "All Requests" },
            { id: "SUBMITTED", label: "Awaiting Review" },
            { id: "OPS_APPROVED", label: "Ready for Payment" },
            { id: "PAID_AWAITING_CONFIRMATION", label: "Confirm Receipt" },
            { id: "COMPLETED", label: "Completed" },
            { id: "REJECTED", label: "Returned" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === tab.id
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                  : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search request #, title, staff..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs text-zinc-900 outline-none focus:border-red-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-600 dark:text-rose-400">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Requisition Table / List */}
      <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white/80 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading requests...
          </div>
        ) : filteredRequisitions.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
            <Filter className="h-8 w-8 text-zinc-400" />
            <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">
              No requests match this view
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Click &ldquo;New Request&rdquo; to submit a requisition or switch
              filter tabs above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
            {filteredRequisitions.map((item) => {
              const meta = STATUS_META[item.status] || STATUS_META.SUBMITTED;
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-4 p-4 transition hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                        {item.reqNumber}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="rounded-md border border-zinc-200 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                        {item.priority}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      {item.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                      <span>
                        Requested by{" "}
                        <strong className="text-zinc-700 dark:text-zinc-200">
                          {item.requesterName}
                        </strong>{" "}
                        ({item.department})
                      </span>
                      <span>Category: {item.category}</span>
                      <span>Submitted: {formatDateTime(item.createdAt)}</span>
                    </div>

                    {item.description && (
                      <p className="max-w-3xl text-xs text-zinc-600 dark:text-zinc-400">
                        {item.description}
                      </p>
                    )}

                    {/* 4-Stage Visual Progress Stepper */}
                    {item.status !== "REJECTED" && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                        {[
                          { step: 1, label: "Submitted" },
                          { step: 2, label: "Ops Approved" },
                          { step: 3, label: "Paid & Receipt" },
                          { step: 4, label: "Completed" },
                        ].map((s, idx) => {
                          const done = meta.step >= s.step;
                          return (
                            <React.Fragment key={s.step}>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${
                                  done
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : "bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500"
                                }`}
                              >
                                {done ? "✓" : s.step} {s.label}
                              </span>
                              {idx < 3 && (
                                <span className="text-zinc-300 dark:text-zinc-700">
                                  →
                                </span>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    )}

                    {/* Approval & Payment Trail */}
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {item.opsApprovedBy && (
                        <span>
                          ✓ Approved by{" "}
                          <strong className="text-zinc-700 dark:text-zinc-300">
                            {item.opsApprovedBy}
                          </strong>
                        </span>
                      )}
                      {item.paidBy && (
                        <span>
                          ✓ Paid by{" "}
                          <strong className="text-zinc-700 dark:text-zinc-300">
                            {item.paidBy}
                          </strong>{" "}
                          (Ref: {item.paymentReference || "—"})
                        </span>
                      )}
                      {item.confirmedBy && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          ✓ Confirmed Completed by{" "}
                          <strong>{item.confirmedBy}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center lg:flex-col lg:items-end">
                    <div className="text-lg font-bold text-zinc-900 dark:text-white">
                      {formatCurrency(item.amount, item.currency)}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailTarget(item)}
                        className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                      >
                        Timeline
                      </button>

                      {item.receiptFileName && (
                        <a
                          href={receiptPreviewUrl(item.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                        >
                          <Receipt className="h-3.5 w-3.5 text-indigo-500" />
                          View Receipt
                        </a>
                      )}

                      {item.status === "SUBMITTED" && viewer.canOpsApprove && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionNotes("");
                            setReviewTarget(item);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Review &amp; Approve
                        </button>
                      )}

                      {item.status === "OPS_APPROVED" &&
                        viewer.canAccountPay && (
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentRef("");
                              setReceiptFile(null);
                              setPaymentTarget(item);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Pay &amp; Upload Receipt
                          </button>
                        )}

                      {item.status === "PAID_AWAITING_CONFIRMATION" &&
                        viewer.canOpsApprove && (
                          <button
                            type="button"
                            onClick={() => {
                              setActionNotes("");
                              setConfirmTarget(item);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Inspect &amp; Confirm Completed
                          </button>
                        )}

                      {item.status === "REJECTED" && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormTitle(item.title);
                            setFormCategory(item.category);
                            setFormPriority(
                              (PRIORITIES.includes(
                                item.priority as (typeof PRIORITIES)[number]
                              )
                                ? item.priority
                                : "NORMAL") as (typeof PRIORITIES)[number]
                            );
                            setFormAmount(String(item.amount));
                            setFormDescription(item.description || "");
                            setResubmitTarget(item);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                        >
                          Edit &amp; Resubmit
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal 1: Submit New Request */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                  Submit New Requisition
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Your request goes straight to the Operations Manager for
                  approval before Accounts releases payment.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitRequest} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Request Title
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g., Office Printer Toner & A4 Paper Restock"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-red-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none focus:border-red-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Urgency
                  </label>
                  <select
                    value={formPriority}
                    onChange={(e) =>
                      setFormPriority(
                        e.target.value as (typeof PRIORITIES)[number]
                      )
                    }
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none focus:border-red-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Currency
                  </label>
                  <select
                    value={formCurrency}
                    onChange={(e) => setFormCurrency(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none focus:border-red-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                  >
                    <option value="NGN">NGN (₦)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Estimated Amount
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-red-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Purpose &amp; Vendor Details
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Briefly explain what is needed, quantities, or vendor details..."
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-red-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Submit to Operations
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Operations Review & Approve / Return */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-xs font-bold text-red-600">
                  {reviewTarget.reqNumber}
                </span>
                <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                  Operations Review
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs dark:border-zinc-800 dark:bg-zinc-800/60">
              <div className="flex justify-between">
                <span className="text-zinc-500">Request:</span>
                <span className="font-semibold text-zinc-900 dark:text-white">
                  {reviewTarget.title}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Requested By:</span>
                <span className="font-semibold text-zinc-900 dark:text-white">
                  {reviewTarget.requesterName} ({reviewTarget.department})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Amount:</span>
                <span className="text-sm font-bold text-zinc-900 dark:text-white">
                  {formatCurrency(reviewTarget.amount, reviewTarget.currency)}
                </span>
              </div>
              {reviewTarget.description && (
                <p className="pt-2 text-zinc-600 dark:text-zinc-300">
                  {reviewTarget.description}
                </p>
              )}
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Approval Note or Reason (optional)
              </label>
              <textarea
                rows={2}
                value={actionNotes}
                onChange={(e) => setActionNotes(e.target.value)}
                placeholder="Add instructions for Accounts or feedback for the requester..."
                className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none focus:border-red-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleOpsDecision("ops_reject")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
              >
                <XCircle className="h-3.5 w-3.5" />
                Return Request
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleOpsDecision("ops_approve")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve &amp; Send to Accounts
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Accounts Payment & Receipt Upload */}
      {paymentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-xs font-bold text-sky-600">
                  {paymentTarget.reqNumber}
                </span>
                <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                  Record Payment &amp; Upload Receipt
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Attach the bank transfer receipt so Operations can confirm
                  completion.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentTarget(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handlePaymentUpload} className="mt-4 space-y-4">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-800/60">
                <div className="flex justify-between font-semibold text-zinc-900 dark:text-white">
                  <span>{paymentTarget.title}</span>
                  <span>
                    {formatCurrency(
                      paymentTarget.amount,
                      paymentTarget.currency
                    )}
                  </span>
                </div>
                <p className="mt-1 text-zinc-500">
                  Approved by {paymentTarget.opsApprovedBy || "Operations"}
                </p>
              </div>

              {bankAccounts.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Paid From Bank Account
                  </label>
                  <select
                    value={selectedBankId}
                    onChange={(e) => setSelectedBankId(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none focus:border-sky-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                  >
                    {bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bankName} — {b.accountName} ({b.currency})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Bank Transfer / Payment Reference
                </label>
                <input
                  type="text"
                  required
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="e.g., NIP-20261228-88412"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-sky-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Payment Receipt (PDF, PNG, JPG, WebP — max 10MB)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50/60 p-5 text-center transition hover:border-sky-500 dark:border-zinc-700 dark:bg-zinc-800/40">
                  <Upload className="h-5 w-5 text-sky-500" />
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                    {receiptFile
                      ? receiptFile.name
                      : "Click to select payment receipt"}
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    Protected automatically once uploaded
                  </span>
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    required
                    className="hidden"
                    onChange={(e) =>
                      setReceiptFile(e.target.files?.[0] || null)
                    }
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentTarget(null)}
                  className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Upload Receipt &amp; Send to Operations
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Inspect Receipt & Confirm Completed */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-xs font-bold text-emerald-600">
                  {confirmTarget.reqNumber}
                </span>
                <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                  Inspect Receipt &amp; Confirm Payment
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Verify the payment receipt uploaded by Accounts before marking
                  this request Completed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs dark:border-zinc-800 dark:bg-zinc-800/60 sm:grid-cols-2">
              <div>
                <span className="text-zinc-500">Request:</span>{" "}
                <strong className="text-zinc-900 dark:text-white">
                  {confirmTarget.title}
                </strong>
              </div>
              <div>
                <span className="text-zinc-500">Amount Paid:</span>{" "}
                <strong className="text-zinc-900 dark:text-white">
                  {formatCurrency(confirmTarget.amount, confirmTarget.currency)}
                </strong>
              </div>
              <div>
                <span className="text-zinc-500">Paid By:</span>{" "}
                <strong className="text-zinc-900 dark:text-white">
                  {confirmTarget.paidBy || "Accounts"}
                </strong>
              </div>
              <div>
                <span className="text-zinc-500">Reference:</span>{" "}
                <strong className="text-zinc-900 dark:text-white">
                  {confirmTarget.paymentReference || "—"}
                </strong>
              </div>
            </div>

            {/* Inline Receipt Preview */}
            <div className="mt-4 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-center justify-between border-b border-zinc-200 bg-white px-3.5 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900">
                <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                  {confirmTarget.receiptFileName || "Payment Receipt"}
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={receiptPreviewUrl(confirmTarget.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Full Size
                  </a>
                  <a
                    href={receiptPreviewUrl(confirmTarget.id)}
                    download={confirmTarget.receiptFileName || "receipt"}
                    className="inline-flex items-center gap-1 font-semibold text-zinc-600 hover:underline dark:text-zinc-300"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                </div>
              </div>
              {confirmTarget.receiptMimeType?.startsWith("image/") ? (
                <div className="flex max-h-72 justify-center overflow-auto p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={receiptPreviewUrl(confirmTarget.id)}
                    alt="Uploaded payment receipt"
                    className="max-h-64 rounded-lg object-contain"
                  />
                </div>
              ) : (
                <iframe
                  src={receiptPreviewUrl(confirmTarget.id)}
                  title="Payment Receipt Preview"
                  className="h-72 w-full"
                />
              )}
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Confirmation Note (optional)
              </label>
              <input
                type="text"
                value={actionNotes}
                onChange={(e) => setActionNotes(e.target.value)}
                placeholder="e.g., Receipt verified and goods/service delivered."
                className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Close
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleReturnReceipt}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-400"
              >
                <XCircle className="h-3.5 w-3.5" />
                Return Receipt to Accounts
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmCompleted}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <CheckCircle2 className="h-3.5 w-3.5" />
                Confirm &amp; Mark Completed
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 5: Edit & Resubmit Returned Request */}
      {resubmitTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-xs font-bold text-amber-600">
                  {resubmitTarget.reqNumber}
                </span>
                <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                  Update &amp; Resubmit Request
                </h3>
                {resubmitTarget.opsNotes && (
                  <p className="mt-1 text-xs text-rose-500">
                    Operations note: {resubmitTarget.opsNotes}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setResubmitTarget(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleResubmitRequest} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Request Title
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-amber-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Amount ({resubmitTarget.currency})
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-amber-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Updated Details
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-amber-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                />
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setResubmitTarget(null)}
                  className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Resubmit to Operations
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 6: Request Full Timeline */}
      {detailTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-xs font-bold text-red-600">
                  {detailTarget.reqNumber}
                </span>
                <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                  {detailTarget.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <div className="font-semibold text-zinc-900 dark:text-white">
                  1. Submitted by {detailTarget.requesterName}
                </div>
                <div className="text-zinc-500">
                  {formatDateTime(detailTarget.createdAt)} •{" "}
                  {formatCurrency(detailTarget.amount, detailTarget.currency)}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <div className="font-semibold text-zinc-900 dark:text-white">
                  2. Operations Review
                </div>
                <div className="text-zinc-500">
                  {detailTarget.opsApprovedBy
                    ? `${detailTarget.status === "REJECTED" ? "Returned" : "Approved"} by ${detailTarget.opsApprovedBy} on ${formatDateTime(detailTarget.opsApprovedAt)}`
                    : "Pending Operations Manager review"}
                </div>
                {detailTarget.opsNotes && (
                  <p className="mt-1 text-zinc-600 dark:text-zinc-300">
                    Note: {detailTarget.opsNotes}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <div className="font-semibold text-zinc-900 dark:text-white">
                  3. Accounts Payment &amp; Receipt
                </div>
                <div className="text-zinc-500">
                  {detailTarget.paidBy
                    ? `Paid by ${detailTarget.paidBy} on ${formatDateTime(detailTarget.paidAt)} (Ref: ${detailTarget.paymentReference || "—"})`
                    : "Waiting for Accounts payment"}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <div className="font-semibold text-zinc-900 dark:text-white">
                  4. Final Receipt Confirmation
                </div>
                <div className="text-zinc-500">
                  {detailTarget.confirmedBy
                    ? `Confirmed Completed by ${detailTarget.confirmedBy} on ${formatDateTime(detailTarget.confirmedAt)}`
                    : "Waiting for Operations confirmation"}
                </div>
                {detailTarget.confirmationNotes && (
                  <p className="mt-1 text-zinc-600 dark:text-zinc-300">
                    Note: {detailTarget.confirmationNotes}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-zinc-900"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
