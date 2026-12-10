"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Mail,
  Plus,
  Send,
  Eye,
  RefreshCw,
  Clock,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Pencil,
  Trash2,
  Copy,
  Users,
  ChevronRight,
  ArrowRight,
  Sparkles,
  Layers,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";
import {
  EmailComposerStudio,
  EMAIL_OCCASION_PRESETS,
  type EmailOccasionId,
} from "@/components/marketing/EmailComposerStudio";

interface EmailCampaign {
  id: string;
  title: string;
  subject: string;
  contentHtml: string;
  status: "DRAFT" | "SCHEDULED" | "SENDING" | "PAUSED" | "PARTIAL" | "SENT" | "FAILED";
  recipientCount: number;
  totalBatches?: number;
  completedBatches?: number;
  sentCount?: number;
  failedCount?: number;
  openCount: number;
  clickCount: number;
  sentAt?: string | null;
  createdAt: string;
  creator?: { fullName: string; email: string };
}

interface CampaignBatchRecord {
  id: string;
  batchNumber: number;
  status: string;
  totalCount: number;
  sentCount: number;
  failedCount: number;
  scheduledFor: string | null;
  startedAt: string | null;
  completedAt: string | null;
  lastError: string | null;
}

// Production Safe JSON Parser to prevent Unexpected token '<' crashes on server error HTML
async function safeParseJson<T = any>(res: Response): Promise<{ ok: boolean; data?: T; error?: string }> {
  try {
    const text = await res.text();
    const parsed = JSON.parse(text);
    return {
      ok: res.ok,
      data: parsed,
      error: !res.ok ? (parsed.error || parsed.message || `Server error (${res.status})`) : undefined,
    };
  } catch {
    return {
      ok: false,
      error: `Server response error (${res.status}: ${res.statusText || "Unexpected response"})`,
    };
  }
}

function CampaignsPageContent() {
  const { success: toastSuccess, error: toastError } = useToast();
  const searchParams = useSearchParams();
  const [campaigns, setCampaigns] = React.useState<EmailCampaign[]>([]);
  const [subscribersCount, setSubscribersCount] = React.useState<number>(0);
  const [categoryCounts, setCategoryCounts] = React.useState<Record<string, number>>({});
  const [targetAudienceCategory, setTargetAudienceCategory] = React.useState<string>("ALL");
  const [isLoading, setIsLoading] = React.useState(true);

  // Views: "scheduled" | "drafts" | "sent" | "compose"
  const [activeTab, setActiveTab] = React.useState<"scheduled" | "drafts" | "sent" | "compose">("scheduled");
  const [selectedPreset, setSelectedPreset] = React.useState<EmailOccasionId>("project_update");
  const [editingCampaign, setEditingCampaign] = React.useState<EmailCampaign | null>(null);
  const [previewCampaign, setPreviewCampaign] = React.useState<EmailCampaign | null>(null);

  // Auto-load form parameters if accessed via "Design Studio Campaign" from custom forms
  React.useEffect(() => {
    const formSlug = searchParams?.get("formSlug");
    const formTitle = searchParams?.get("formTitle");
    if (formSlug) {
      setActiveTab("compose");
      setTargetAudienceCategory(`FORM:${formSlug}`);
      setSelectedPreset("project_update");
      if (formTitle) {
        setEditingCampaign({
          id: "",
          title: `${decodeURIComponent(formTitle)} - Registrant Dispatch`,
          subject: `Update regarding ${decodeURIComponent(formTitle)}`,
          contentHtml: "",
          status: "DRAFT",
          recipientCount: 0,
          openCount: 0,
          clickCount: 0,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }, [searchParams]);

  // Scheduling Modal State
  const [schedulingCampaign, setSchedulingCampaign] = React.useState<EmailCampaign | null>(null);
  const [scheduledDateTime, setScheduledDateTime] = React.useState<string>("");
  const [isScheduling, setIsScheduling] = React.useState(false);

  // Dispatch / Delete Modal State
  const [sendConfirmCampaign, setSendConfirmCampaign] = React.useState<EmailCampaign | null>(null);
  const [deleteConfirmCampaign, setDeleteConfirmCampaign] = React.useState<EmailCampaign | null>(null);
  const [dispatchingId, setDispatchingId] = React.useState<string | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  // Batch Delivery Config & Live Monitor State
  const [batchMode, setBatchMode] = React.useState<"count" | "size">("count");
  const [batchCount, setBatchCount] = React.useState<number>(3);
  const [batchSize, setBatchSize] = React.useState<number>(50);
  const [batchDelaySeconds, setBatchDelaySeconds] = React.useState<number>(30);
  const [batchManualStep, setBatchManualStep] = React.useState<boolean>(false);
  const [batchMonitorCampaign, setBatchMonitorCampaign] = React.useState<EmailCampaign | null>(null);
  const [batchRecords, setBatchRecords] = React.useState<CampaignBatchRecord[]>([]);
  const [batchActionLoading, setBatchActionLoading] = React.useState<string | null>(null);

  const fetchCampaigns = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [campRes, audRes] = await Promise.all([
        fetch("/api/marketing/campaigns"),
        fetch("/api/marketing/audience"),
      ]);

      const campParsed = await safeParseJson(campRes);
      if (campParsed.ok && campParsed.data) {
        setCampaigns(campParsed.data.campaigns || []);
      }

      const audParsed = await safeParseJson(audRes);
      if (audParsed.ok && audParsed.data) {
        setSubscribersCount((audParsed.data.subscribers || []).filter((s: any) => s.status === "SUBSCRIBED").length);
        if (audParsed.data.categoryCounts) {
          setCategoryCounts(audParsed.data.categoryCounts);
        }
      }
    } catch {
      toastError("Unable to Load", "Could not load your email campaigns.");
    } finally {
      setIsLoading(false);
    }
  }, [toastError]);

  React.useEffect(() => {
    fetchCampaigns();
  }, [fetchCampaigns]);

  // Derived Campaign Groups
  const scheduledCampaigns = campaigns.filter((c) => c.status === "SCHEDULED");
  const draftCampaigns = campaigns.filter((c) => c.status === "DRAFT");
  const sentCampaigns = campaigns.filter((c) =>
    ["SENT", "SENDING", "PAUSED", "PARTIAL", "FAILED"].includes(c.status)
  );

  const [isProcessingQueue, setIsProcessingQueue] = React.useState(false);

  const handleProcessScheduledQueue = React.useCallback(async (silent = false) => {
    setIsProcessingQueue(true);
    try {
      const res = await fetch("/api/marketing/campaigns/process-scheduled", { method: "POST" });
      const parsed = await safeParseJson(res);
      if (parsed.ok && parsed.data?.processedCount > 0) {
        if (!silent) {
          toastSuccess(
            "Scheduled Queue Processed",
            `Dispatched ${parsed.data.processedCount} due campaign(s).`
          );
        }
        await fetchCampaigns();
      } else if (!silent) {
        toastSuccess("Queue Checked", "No due scheduled campaigns ready for dispatch yet.");
      }
    } catch {
      if (!silent) {
        toastError("Queue Error", "Could not process scheduled queue.");
      }
    } finally {
      setIsProcessingQueue(false);
    }
  }, [fetchCampaigns, toastError, toastSuccess]);

  React.useEffect(() => {
    const hasSending = campaigns.some((c) => c.status === "SENDING");
    if (scheduledCampaigns.length === 0 && !hasSending) return;
    const checkDue = () => {
      const nowMs = Date.now();
      const hasDueScheduled = scheduledCampaigns.some(
        (c) => c.sentAt && new Date(c.sentAt).getTime() <= nowMs
      );
      if (hasDueScheduled || hasSending) {
        handleProcessScheduledQueue(true);
      }
    };
    checkDue();
    const timer = setInterval(checkDue, 15000);
    return () => clearInterval(timer);
  }, [campaigns, scheduledCampaigns, handleProcessScheduledQueue]);

  // Save Campaign from Studio
  const handleSaveCampaign = async (payload: {
    id?: string;
    title: string;
    subject: string;
    contentHtml: string;
    occasion: EmailOccasionId;
  }) => {
    try {
      const isUpdating = Boolean(payload.id);
      const res = await fetch("/api/marketing/campaigns", {
        method: isUpdating ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: payload.id,
          title: payload.title,
          subject: payload.subject,
          contentHtml: payload.contentHtml,
        }),
      });

      const parsed = await safeParseJson(res);
      if (parsed.ok) {
        toastSuccess(
          isUpdating ? "Campaign Updated" : "Campaign Saved to Drafts",
          "Your email design and subject are ready for scheduling or dispatch."
        );
        setEditingCampaign(null);
        await fetchCampaigns();
        setActiveTab("drafts");
      } else {
        toastError("Save Issue", parsed.error || "Could not save campaign.");
      }
    } catch {
      toastError("Connection Error", "Please verify connection to email service.");
    }
  };

  // Save and Dispatch Campaign Broadcast Immediately
  const handleSaveAndDispatchCampaign = async (payload: {
    id?: string;
    title: string;
    subject: string;
    contentHtml: string;
    occasion: EmailOccasionId;
    targetAudience: string;
    customRecipients?: Array<{ email: string; fullName?: string }>;
  }) => {
    try {
      const isUpdating = Boolean(payload.id);
      const saveRes = await fetch("/api/marketing/campaigns", {
        method: isUpdating ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: payload.id,
          title: payload.title,
          subject: payload.subject,
          contentHtml: payload.contentHtml,
        }),
      });

      const saveParsed = await safeParseJson(saveRes);
      if (!saveParsed.ok) {
        toastError("Save Issue", saveParsed.error || "Could not save campaign before dispatch.");
        return;
      }

      const campaignId = payload.id || saveParsed.data?.campaign?.id;

      if (!campaignId) {
        toastError("Dispatch Error", "Campaign identifier missing.");
        return;
      }

      setDispatchingId(campaignId);
      const dispatchRes = await fetch(`/api/marketing/campaigns/${campaignId}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetCategory: payload.targetAudience || targetAudienceCategory,
          customRecipients: payload.customRecipients,
        }),
      });

      const dispatchParsed = await safeParseJson(dispatchRes);
      if (dispatchParsed.ok) {
        toastSuccess(
          "Broadcast Dispatched",
          `Campaign transmitted to ${dispatchParsed.data?.recipientCount ?? "all"} contact(s) via SMTP.`
        );
        setEditingCampaign(null);
        await fetchCampaigns();
        setActiveTab("sent");
      } else {
        toastError("Delivery Notice", dispatchParsed.error || "Could not complete email dispatch.");
      }
    } catch (err: unknown) {
      toastError("Network Error", err instanceof Error ? err.message : "Error contacting email dispatcher.");
    } finally {
      setDispatchingId(null);
    }
  };

  // Save and Schedule Campaign Broadcast for Future Delivery
  const handleSaveAndScheduleCampaign = async (payload: {
    id?: string;
    title: string;
    subject: string;
    contentHtml: string;
    occasion: EmailOccasionId;
    targetAudience: string;
    scheduledAt: string;
    customRecipients?: Array<{ email: string; fullName?: string }>;
  }) => {
    try {
      const isUpdating = Boolean(payload.id);
      const saveRes = await fetch("/api/marketing/campaigns", {
        method: isUpdating ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: payload.id,
          title: payload.title,
          subject: payload.subject,
          contentHtml: payload.contentHtml,
        }),
      });

      const saveParsed = await safeParseJson(saveRes);
      if (!saveParsed.ok) {
        toastError("Save Issue", saveParsed.error || "Could not save campaign before scheduling.");
        return;
      }

      const campaignId = payload.id || saveParsed.data?.campaign?.id;

      if (!campaignId) {
        toastError("Scheduling Error", "Campaign identifier missing.");
        return;
      }

      setIsScheduling(true);
      const scheduleRes = await fetch(`/api/marketing/campaigns/${campaignId}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduledAt: payload.scheduledAt,
          targetCategory: payload.targetAudience || targetAudienceCategory,
          customRecipients: payload.customRecipients,
        }),
      });

      const schedParsed = await safeParseJson(scheduleRes);
      if (schedParsed.ok) {
        toastSuccess(
          "Campaign Scheduled",
          schedParsed.data?.message || `Scheduled for automated delivery on ${new Date(payload.scheduledAt).toLocaleString()}`
        );
        setEditingCampaign(null);
        await fetchCampaigns();
        setActiveTab("scheduled");
      } else {
        toastError("Schedule Issue", schedParsed.error || "Could not schedule campaign delivery.");
      }
    } catch (err: unknown) {
      toastError("Network Error", err instanceof Error ? err.message : "Error contacting scheduling service.");
    } finally {
      setIsScheduling(false);
    }
  };

  // Schedule Campaign
  const openScheduleModal = (camp: EmailCampaign) => {
    // Default to tomorrow at 09:00 AM
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);

    // Format for datetime-local: YYYY-MM-DDTHH:mm
    const tzOffset = tomorrow.getTimezoneOffset() * 60000;
    const localISOTime = new Date(tomorrow.getTime() - tzOffset).toISOString().slice(0, 16);

    setScheduledDateTime(localISOTime);
    setSchedulingCampaign(camp);
  };

  const handleConfirmSchedule = async () => {
    if (!schedulingCampaign || !scheduledDateTime) return;
    setIsScheduling(true);
    try {
      const res = await fetch(`/api/marketing/campaigns/${schedulingCampaign.id}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduledAt: new Date(scheduledDateTime).toISOString(),
          targetCategory: targetAudienceCategory,
          batchConfig: {
            mode: batchMode,
            batchCount,
            batchSize,
            delaySeconds: batchDelaySeconds,
            manualStep: batchManualStep,
          },
        }),
      });

      const parsed = await safeParseJson(res);
      if (!parsed.ok) throw new Error(parsed.error || "Failed to schedule campaign");

      toastSuccess("Campaign Scheduled", parsed.data?.message || "Scheduled for automated delivery.");
      setSchedulingCampaign(null);
      await fetchCampaigns();
      setActiveTab("scheduled");
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : "Scheduling error");
    } finally {
      setIsScheduling(false);
    }
  };

  // Cancel Schedule
  const handleCancelSchedule = async (campaignId: string) => {
    try {
      const res = await fetch(`/api/marketing/campaigns/${campaignId}/schedule`, {
        method: "DELETE",
      });
      if (res.ok) {
        toastSuccess("Schedule Cancelled", "Campaign reverted back to drafts.");
        await fetchCampaigns();
      } else {
        toastError("Cancel Error", "Could not cancel scheduled campaign.");
      }
    } catch {
      toastError("Connection Error", "Failed to contact scheduling engine.");
    }
  };

  const fetchBatchStatus = React.useCallback(async (campaignId: string) => {
    try {
      const res = await fetch(`/api/marketing/campaigns/${campaignId}/batches`, {
        cache: "no-store",
      });
      const parsed = await safeParseJson(res);
      if (parsed.ok && parsed.data) {
        setBatchRecords(parsed.data.batches || []);
        if (parsed.data.campaign) {
          setBatchMonitorCampaign(parsed.data.campaign);
        }
        await fetchCampaigns();
      }
    } catch {
      // silent poll error
    }
  }, [fetchCampaigns]);

  React.useEffect(() => {
    if (!batchMonitorCampaign) return;
    if (batchMonitorCampaign.status !== "SENDING") return;
    const timer = setInterval(() => {
      fetchBatchStatus(batchMonitorCampaign.id);
    }, 4000);
    return () => clearInterval(timer);
  }, [batchMonitorCampaign, fetchBatchStatus]);

  const handleBatchAction = async (
    campaignId: string,
    action: "send_next" | "pause" | "resume" | "retry_failed" | "cancel"
  ) => {
    setBatchActionLoading(action);
    try {
      const res = await fetch(`/api/marketing/campaigns/${campaignId}/batches`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const parsed = await safeParseJson(res);
      if (parsed.ok && parsed.data) {
        setBatchRecords(parsed.data.batches || []);
        if (parsed.data.campaign) {
          setBatchMonitorCampaign(parsed.data.campaign);
        }
        toastSuccess("Batch Queue Updated", `Action "${action.replace("_", " ")}" completed.`);
        await fetchCampaigns();
      } else {
        toastError("Batch Error", parsed.error || "Could not update batch queue.");
      }
    } catch {
      toastError("Connection Error", "Failed to reach batch engine.");
    } finally {
      setBatchActionLoading(null);
    }
  };

  // Dispatch Immediately via Batch SMTP Engine
  const handleDispatchNow = async (campaignId: string) => {
    setDispatchingId(campaignId);
    try {
      const res = await fetch(`/api/marketing/campaigns/${campaignId}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetCategory: targetAudienceCategory,
          batchConfig: {
            mode: batchMode,
            batchCount,
            batchSize,
            delaySeconds: batchDelaySeconds,
            manualStep: batchManualStep,
          },
        }),
      });

      const parsed = await safeParseJson(res);
      if (parsed.ok && parsed.data) {
        const camp = parsed.data.campaign as EmailCampaign;
        const batches = (parsed.data.batches || []) as CampaignBatchRecord[];
        toastSuccess(
          batches.length > 1 ? "Batch Delivery Started" : "Email Broadcast Dispatched",
          batches.length > 1
            ? `Batch 1 of ${batches.length} sent. Monitoring remaining batches.`
            : "Delivered to target audience contacts via corporate SMTP."
        );
        setSendConfirmCampaign(null);
        await fetchCampaigns();
        setActiveTab("sent");
        if (batches.length > 1 || camp.status === "SENDING") {
          setBatchRecords(batches);
          setBatchMonitorCampaign(camp);
        }
      } else {
        toastError("Dispatch Error", parsed.error || "Could not dispatch campaign.");
      }
    } catch {
      toastError("Connection Error", "Could not reach email delivery daemon.");
    } finally {
      setDispatchingId(null);
    }
  };

  const handleReuseCampaign = (camp: EmailCampaign) => {
    setEditingCampaign({
      ...camp,
      id: "",
      title: camp.title.endsWith("(Copy)") ? camp.title : `${camp.title} (Copy)`,
      status: "DRAFT",
    });
    setActiveTab("compose");
    toastSuccess(
      "Campaign Loaded in Composer",
      "Adjust your message or pick a new audience segment, then send."
    );
  };

  // Delete Campaign
  const handleDeleteCampaign = async (campaignId: string) => {
    setIsDeleting(true);
    try {
      const res = await fetch("/api/marketing/campaigns", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: campaignId }),
      });

      if (res.ok) {
        toastSuccess("Campaign Deleted", "Campaign removed from workspace.");
        setDeleteConfirmCampaign(null);
        await fetchCampaigns();
      } else {
        toastError("Delete Error", "Could not delete campaign.");
      }
    } catch {
      toastError("Connection Error", "Failed to communicate with service.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Set quick preset schedule time
  const applyPresetTime = (hoursFromNow: number) => {
    const target = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
    const tzOffset = target.getTimezoneOffset() * 60000;
    const localISOTime = new Date(target.getTime() - tzOffset).toISOString().slice(0, 16);
    setScheduledDateTime(localISOTime);
  };

  return (
    <div className="space-y-6 animate-fade-in w-full max-w-7xl mx-auto">
      {/* 1. Executive Top Header */}
      <div className="rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-4 sm:p-6 lg:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-[#ED2618] animate-pulse" />
              <span className="text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-wider text-[#ED2618]">
                Corporate Communications &bull; SMTP Live
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Email Marketing &amp; Broadcast Scheduling
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
              Design, schedule, and automate branded client broadcasts, project delivery announcements, and operational notices.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 w-full lg:w-auto shrink-0">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setEditingCampaign(null);
                setActiveTab("compose");
              }}
              leftIcon={<Plus className="h-4 w-4" />}
              className="bg-[#ED2618] hover:bg-[#c91e12] text-xs font-bold w-full sm:w-auto justify-center"
            >
              Compose New Broadcast
            </Button>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <Link href="/marketing/audience" className="w-full sm:w-auto">
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<Users className="h-3.5 w-3.5 text-slate-500" />}
                  className="text-xs w-full justify-center"
                >
                  Audience ({subscribersCount})
                </Button>
              </Link>

              <Button
                size="sm"
                variant="outline"
                onClick={fetchCampaigns}
                isLoading={isLoading}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                className="text-xs w-full justify-center"
              >
                Sync
              </Button>
            </div>
          </div>
        </div>

        {/* Real Metrics Overview Banner */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 pt-4 sm:pt-6 mt-4 sm:mt-6 border-t border-slate-100 dark:border-white/[0.06]">
          <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/[0.05]">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] sm:text-xs font-semibold">Scheduled</span>
              <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#ED2618]" />
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {scheduledCampaigns.length}
            </div>
            <span className="hidden sm:block text-[10px] text-slate-400">Automated background dispatch</span>
          </div>

          <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/[0.05]">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] sm:text-xs font-semibold">Drafts</span>
              <Pencil className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400" />
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {draftCampaigns.length}
            </div>
            <span className="hidden sm:block text-[10px] text-slate-400">In design or awaiting schedule</span>
          </div>

          <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/[0.05]">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] sm:text-xs font-semibold">Delivered</span>
              <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-emerald-500" />
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {sentCampaigns.length}
            </div>
            <span className="hidden sm:block text-[10px] text-slate-400">Successfully sent via SMTP</span>
          </div>

          <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/[0.05]">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] sm:text-xs font-semibold">Audience</span>
              <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-indigo-500" />
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {subscribersCount}
            </div>
            <span className="hidden sm:block text-[10px] text-slate-400">Subscribed partner contacts</span>
          </div>
        </div>

        {/* Modern Tab Bar */}
        <div className="flex items-center gap-1.5 pt-4 sm:pt-6 mt-4 sm:mt-6 border-t border-slate-100 dark:border-white/[0.06] overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              setEditingCampaign(null);
              setActiveTab("compose");
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === "compose"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#ED2618]" />
            <span>Studio Composer</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("scheduled")}
            className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === "scheduled"
                ? "bg-[#ED2618] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Scheduled ({scheduledCampaigns.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("drafts")}
            className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === "drafts"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Drafts ({draftCampaigns.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("sent")}
            className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === "sent"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            <span>History ({sentCampaigns.length})</span>
          </button>
        </div>
      </div>

      {/* 2. TAB CONTENT: SCHEDULED QUEUE */}
      {activeTab === "scheduled" && (
        <div className="space-y-4">
          {scheduledCampaigns.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-200 dark:border-white/10 bg-white/50 dark:bg-[#0D1017]/50 p-12 text-center space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-500/10 text-[#ED2618] mx-auto">
                <Clock className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                No Scheduled Broadcasts in Queue
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                You can draft a campaign in the Studio and set an automated dispatch time for future delivery.
              </p>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setEditingCampaign(null);
                  setActiveTab("compose");
                }}
                className="bg-[#ED2618] hover:bg-[#c91e12] text-xs font-bold"
              >
                Schedule Your First Broadcast
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017]">
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-bold text-slate-900 dark:text-white">Automated Scheduler Active:</span>{" "}
                  Due campaigns dispatch automatically when their scheduled time arrives.
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  isLoading={isProcessingQueue}
                  onClick={() => handleProcessScheduledQueue(false)}
                  leftIcon={<Send className="h-3.5 w-3.5 text-[#ED2618]" />}
                  className="text-xs font-bold"
                >
                  Run Due Queue Now
                </Button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {scheduledCampaigns.map((camp) => (
                <div
                  key={camp.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 shadow-sm space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 dark:bg-red-500/15 text-[#ED2618] border border-red-200 dark:border-red-500/25">
                        <Clock className="h-3 w-3 animate-pulse" />
                        Scheduled
                      </span>

                      <span className="text-[11px] text-slate-400 font-mono">
                        {camp.recipientCount || subscribersCount} Recipients
                      </span>
                    </div>

                    <div>
                      <h4 className="text-base font-bold text-slate-900 dark:text-white line-clamp-1">
                        {camp.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        Subject: <em>&ldquo;{camp.subject}&rdquo;</em>
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/[0.05] flex items-center gap-3">
                      <Calendar className="h-4 w-4 text-[#ED2618] shrink-0" />
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Scheduled Delivery Time
                        </span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {camp.sentAt ? new Date(camp.sentAt).toLocaleString() : "Upcoming"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-white/[0.05]">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewCampaign(camp)}
                        className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                        title="Preview HTML Email"
                      >
                        <Eye className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => openScheduleModal(camp)}
                        className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
                      >
                        Reschedule
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCancelSchedule(camp.id)}
                        className="text-xs font-semibold text-red-500 hover:underline cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => setSendConfirmCampaign(camp)}
                      leftIcon={<Send className="h-3.5 w-3.5" />}
                      className="bg-[#ED2618] hover:bg-[#c91e12] text-xs font-bold"
                    >
                      Dispatch Now
                    </Button>
                  </div>
                </div>
              ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. TAB CONTENT: DRAFTS */}
      {activeTab === "drafts" && (
        <div className="space-y-4">
          {draftCampaigns.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-200 dark:border-white/10 bg-white/50 dark:bg-[#0D1017]/50 p-12 text-center space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-white/[0.05] text-slate-500 mx-auto">
                <Pencil className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                No Draft Campaigns Available
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                All created broadcasts have either been delivered or scheduled. Start a new draft in the Studio.
              </p>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setEditingCampaign(null);
                  setActiveTab("compose");
                }}
                className="bg-[#ED2618] hover:bg-[#c91e12] text-xs font-bold"
              >
                Compose New Draft
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {draftCampaigns.map((camp) => (
                <div
                  key={camp.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 shadow-sm space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="text-[10px] font-bold">
                        Draft
                      </Badge>
                      <span className="text-[10px] text-slate-400">
                        {formatDate(camp.createdAt)}
                      </span>
                    </div>

                    <h4 className="text-base font-bold text-slate-900 dark:text-white line-clamp-1">
                      {camp.title}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      Subject: {camp.subject}
                    </p>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-white/[0.05]">
                    <div className="flex items-center justify-between gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openScheduleModal(camp)}
                        leftIcon={<Clock className="h-3.5 w-3.5 text-[#ED2618]" />}
                        className="text-xs font-bold flex-1"
                      >
                        Schedule
                      </Button>

                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          setEditingCampaign(camp);
                          setActiveTab("compose");
                        }}
                        leftIcon={<Pencil className="h-3.5 w-3.5" />}
                        className="text-xs font-bold flex-1 bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                      >
                        Edit
                      </Button>
                    </div>

                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewCampaign(camp)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                        title="Preview"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteConfirmCampaign(camp)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                        title="Delete Draft"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. TAB CONTENT: DELIVERED HISTORY */}
      {activeTab === "sent" && (
        <div className="space-y-4">
          {sentCampaigns.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-200 dark:border-white/10 bg-white/50 dark:bg-[#0D1017]/50 p-12 text-center space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-500 mx-auto">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                No Delivered Broadcasts Yet
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Broadcasts sent via corporate SMTP will appear here with delivery telemetry and recipient metrics.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-white/[0.03] text-slate-500 border-b border-slate-200/80 dark:border-white/[0.08]">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Broadcast Title &amp; Subject</th>
                      <th className="px-5 py-3 font-semibold">Delivery Timestamp</th>
                      <th className="px-5 py-3 font-semibold">Recipients</th>
                      <th className="px-5 py-3 font-semibold">SMTP Status</th>
                      <th className="px-5 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                    {sentCampaigns.map((camp) => (
                      <tr key={camp.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.01]">
                        <td className="px-5 py-3.5">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {camp.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-sm">
                            {camp.subject}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400">
                          {camp.sentAt ? formatDate(camp.sentAt) : "Delivered"}
                        </td>
                        <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">
                          <div>{camp.sentCount || camp.recipientCount || subscribersCount} contacts</div>
                          {(camp.totalBatches ?? 0) > 1 && (
                            <div className="text-[10px] font-mono text-slate-400">
                              Batch {camp.completedBatches ?? 0}/{camp.totalBatches}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          {camp.status === "SENDING" ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                              <RefreshCw className="h-3 w-3 animate-spin" />
                              Sending Batches
                            </span>
                          ) : camp.status === "PAUSED" ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              <Pause className="h-3 w-3" />
                              Paused
                            </span>
                          ) : camp.status === "PARTIAL" ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              <AlertCircle className="h-3 w-3" />
                              Partial ({camp.failedCount || 0} failed)
                            </span>
                          ) : camp.status === "FAILED" ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                              <AlertCircle className="h-3 w-3" />
                              Delivery Failed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              <CheckCircle2 className="h-3 w-3" />
                              Delivered via SMTP
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {(camp.totalBatches ?? 0) > 0 && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setBatchMonitorCampaign(camp);
                                  fetchBatchStatus(camp.id);
                                }}
                                leftIcon={<Layers className="h-3.5 w-3.5 text-[#ED2618]" />}
                                className="text-xs"
                              >
                                Batches
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => handleReuseCampaign(camp)}
                              leftIcon={<Copy className="h-3.5 w-3.5" />}
                              className="text-xs bg-[#ED2618] hover:bg-[#d01f12] text-white font-bold"
                            >
                              Reuse &amp; Resend
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setPreviewCampaign(camp)}
                              leftIcon={<Eye className="h-3.5 w-3.5" />}
                              className="text-xs"
                            >
                              View HTML
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. TAB CONTENT: STUDIO COMPOSER */}
      {activeTab === "compose" && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-6 sm:p-8 shadow-sm space-y-5">
          {sentCampaigns.length > 0 && !editingCampaign && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] px-4 py-3 text-xs">
              <div className="min-w-0">
                <span className="font-bold text-slate-900 dark:text-white">
                  Need to resend your last email to another audience?
                </span>
                <span className="text-slate-500 dark:text-slate-400 ml-1.5 truncate">
                  Last sent: &ldquo;{sentCampaigns[0].title}&rdquo;
                </span>
              </div>
              <Button
                size="sm"
                variant="secondary"
                type="button"
                onClick={() => handleReuseCampaign(sentCampaigns[0])}
                leftIcon={<RotateCcw className="h-3.5 w-3.5 text-[#ED2618]" />}
                className="text-xs font-bold shrink-0"
              >
                Load Last Sent Email
              </Button>
            </div>
          )}
          <EmailComposerStudio
            key={editingCampaign ? `${editingCampaign.id || "clone"}-${editingCampaign.title}` : "new-compose"}
            mode="campaign"
            initialPreset={selectedPreset}
            initialData={
              editingCampaign
                ? {
                    id: editingCampaign.id || undefined,
                    title: editingCampaign.title,
                    subject: editingCampaign.subject,
                    contentHtml: editingCampaign.contentHtml,
                  }
                : null
            }
            targetAudience={targetAudienceCategory}
            onTargetAudienceChange={setTargetAudienceCategory}
            onSaveDraft={handleSaveCampaign}
            onSchedule={handleSaveAndScheduleCampaign}
            onDispatchNow={handleSaveAndDispatchCampaign}
            onCancel={() => setActiveTab("drafts")}
          />
        </div>
      )}

      {/* MODAL 1: SCHEDULE BROADCAST MODAL */}
      <Modal
        isOpen={Boolean(schedulingCampaign)}
        onClose={() => setSchedulingCampaign(null)}
        title="Schedule Email Broadcast"
        description="Configure automated future dispatch time via Dexta SMTP"
        maxWidth="md"
        footer={
          <div className="flex items-center justify-end gap-3 w-full">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSchedulingCampaign(null)}
              disabled={isScheduling}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleConfirmSchedule}
              isLoading={isScheduling}
              leftIcon={<Clock className="h-4 w-4" />}
              className="bg-[#ED2618] hover:bg-[#c91e12] text-xs font-bold"
            >
              Confirm &amp; Schedule Broadcast
            </Button>
          </div>
        }
      >
        {schedulingCampaign && (
          <div className="space-y-4 pt-1">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/[0.06] space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Target Campaign</span>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {schedulingCampaign.title}
              </p>
              <p className="text-xs text-slate-500">
                Subject: &ldquo;{schedulingCampaign.subject}&rdquo;
              </p>
            </div>

            {/* Quick Presets */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Quick Schedule Presets
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => applyPresetTime(14)}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#ED2618] hover:bg-red-50/50 dark:hover:bg-red-500/10 text-xs text-center font-semibold transition-all cursor-pointer"
                >
                  Tomorrow 9:00 AM
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetTime(24)}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#ED2618] hover:bg-red-50/50 dark:hover:bg-red-500/10 text-xs text-center font-semibold transition-all cursor-pointer"
                >
                  In 24 Hours
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetTime(72)}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#ED2618] hover:bg-red-50/50 dark:hover:bg-red-500/10 text-xs text-center font-semibold transition-all cursor-pointer"
                >
                  In 3 Days
                </button>
              </div>
            </div>

            {/* Exact Date & Time Picker */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Custom Dispatch Date &amp; Time
              </label>
              <input
                type="datetime-local"
                value={scheduledDateTime}
                onChange={(e) => setScheduledDateTime(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white text-xs sm:text-sm font-semibold focus:outline-none focus:border-[#ED2618] transition-colors"
              />
            </div>

            {/* Audience Info */}
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-400 flex items-center justify-between">
              <span>Verified Audience Delivery List:</span>
              <strong>{subscribersCount} Active Subscribers</strong>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 2: ENTERPRISE BATCH DELIVERY PLANNER */}
      <Modal
        isOpen={Boolean(sendConfirmCampaign)}
        onClose={() => setSendConfirmCampaign(null)}
        title="Batch Email Delivery Planner"
        description="Structure your broadcast in controlled batches to prevent provider throttling & spam flags"
        maxWidth="lg"
        footer={
          <div className="flex items-center justify-end gap-3 w-full">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSendConfirmCampaign(null)}
              disabled={Boolean(dispatchingId)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => sendConfirmCampaign && handleDispatchNow(sendConfirmCampaign.id)}
              isLoading={Boolean(dispatchingId)}
              disabled={
                Boolean(dispatchingId) ||
                (targetAudienceCategory === "ALL"
                  ? subscribersCount === 0
                  : (categoryCounts[targetAudienceCategory] ?? 0) === 0)
              }
              leftIcon={<Send className="h-4 w-4" />}
              className="bg-[#ED2618] hover:bg-[#c91e12] text-xs font-bold disabled:opacity-50"
            >
              {dispatchingId ? "Launching Batch 1..." : "Start Batched Broadcast"}
            </Button>
          </div>
        }
      >
        {sendConfirmCampaign && (() => {
          const totalTarget =
            targetAudienceCategory === "ALL"
              ? subscribersCount
              : (categoryCounts[targetAudienceCategory] ?? 0);

          const previewSizes: number[] = [];
          if (totalTarget > 0) {
            if (batchMode === "size") {
              const sz = Math.max(1, batchSize);
              for (let rem = totalTarget; rem > 0; rem -= sz) {
                previewSizes.push(Math.min(sz, rem));
              }
            } else {
              const cnt = Math.max(1, Math.min(totalTarget, batchCount));
              const base = Math.floor(totalTarget / cnt);
              const extra = totalTarget % cnt;
              for (let i = 0; i < cnt; i++) {
                previewSizes.push(base + (i < extra ? 1 : 0));
              }
            }
          }

          return (
            <div className="space-y-4 pt-1 text-xs text-slate-600 dark:text-slate-400">
              <p>
                Preparing broadcast for <strong>{sendConfirmCampaign.title}</strong>.
              </p>

              {/* Recipient Target Group Selector */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Recipient Target Group
                </label>
                <select
                  value={targetAudienceCategory}
                  onChange={(e) => setTargetAudienceCategory(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121217] px-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
                >
                  <option value="ALL">All Active Contacts ({subscribersCount})</option>
                  <option value="CLIENT">Clients Only ({categoryCounts.CLIENT ?? 0})</option>
                  <option value="LEAD">Prospective Leads Only ({categoryCounts.LEAD ?? 0})</option>
                  <option value="INVESTOR">Investors &amp; Capital Partners ({categoryCounts.INVESTOR ?? 0})</option>
                  <option value="PARTNER">Strategic Partners ({categoryCounts.PARTNER ?? 0})</option>
                  <option value="CONTRACTOR">Contractors &amp; Engineers ({categoryCounts.CONTRACTOR ?? 0})</option>
                  <option value="NEWSLETTER">Newsletter Subscribers ({categoryCounts.NEWSLETTER ?? 0})</option>
                </select>
              </div>

              {/* Batch Strategy Configuration */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-[#ED2618]" />
                    <span>Batch Splitting Strategy</span>
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {totalTarget} Recipients
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBatchMode("count")}
                    className={`h-9 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      batchMode === "count"
                        ? "border-[#ED2618] bg-[#ED2618]/10 text-[#ED2618]"
                        : "border-slate-200 dark:border-white/10 text-slate-500"
                    }`}
                  >
                    Split into N Batches
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchMode("size")}
                    className={`h-9 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      batchMode === "size"
                        ? "border-[#ED2618] bg-[#ED2618]/10 text-[#ED2618]"
                        : "border-slate-200 dark:border-white/10 text-slate-500"
                    }`}
                  >
                    Max Emails per Batch
                  </button>
                </div>

                {batchMode === "count" ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[1, 2, 3, 4, 5, 10].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setBatchCount(n)}
                          className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            batchCount === n
                              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent"
                              : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {n === 1 ? "1 (Single)" : `${n} Batches`}
                        </button>
                      ))}
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={batchCount}
                        onChange={(e) => setBatchCount(Math.max(1, Number(e.target.value) || 1))}
                        className="w-16 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-black/40 px-2 text-xs font-mono text-center"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[25, 50, 100, 150, 200].map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setBatchSize(sz)}
                          className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            batchSize === sz
                              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent"
                              : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {sz} / batch
                        </button>
                      ))}
                      <input
                        type="number"
                        min={5}
                        max={500}
                        value={batchSize}
                        onChange={(e) => setBatchSize(Math.max(1, Number(e.target.value) || 25))}
                        className="w-20 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-black/40 px-2 text-xs font-mono text-center"
                      />
                    </div>
                  </div>
                )}

                {/* Cooldown Interval */}
                <div className="space-y-1.5 pt-1">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Interval Between Batches
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: "15s", val: 15, manual: false },
                      { label: "30s", val: 30, manual: false },
                      { label: "1 min", val: 60, manual: false },
                      { label: "2 min", val: 120, manual: false },
                      { label: "5 min", val: 300, manual: false },
                      { label: "Manual Step-by-Step", val: 0, manual: true },
                    ].map((opt) => {
                      const active = opt.manual
                        ? batchManualStep
                        : !batchManualStep && batchDelaySeconds === opt.val;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => {
                            setBatchManualStep(opt.manual);
                            if (!opt.manual) setBatchDelaySeconds(opt.val);
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            active
                              ? "border-[#ED2618] bg-[#ED2618]/10 text-[#ED2618]"
                              : "border-slate-200 dark:border-white/10 text-slate-500"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Batch Breakdown Preview */}
                {previewSizes.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      Batch Execution Plan ({previewSizes.length} {previewSizes.length === 1 ? "batch" : "batches"}):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {previewSizes.slice(0, 8).map((cnt, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-md bg-white dark:bg-black/40 border border-slate-200 dark:border-white/10 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300"
                        >
                          B{idx + 1}: {cnt}
                        </span>
                      ))}
                      {previewSizes.length > 8 && (
                        <span className="text-[10px] text-slate-400 self-center">
                          +{previewSizes.length - 8} more
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {totalTarget === 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    No subscribers found in this segment. Please select &quot;All Active Contacts&quot;, or add contacts in Audience Directory.
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center text-[11px] pt-1 text-slate-400">
                <span>Need to collect more contacts first?</span>
                <Link href="/marketing/audience" className="text-[#ED2618] hover:underline font-semibold flex items-center gap-1">
                  <span>Audience Directory</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* MODAL 3: HTML PREVIEW MODAL */}
      <Modal
        isOpen={Boolean(previewCampaign)}
        onClose={() => setPreviewCampaign(null)}
        title={previewCampaign?.title || "Campaign Preview"}
        description={`Subject: ${previewCampaign?.subject || ""}`}
        maxWidth="2xl"
      >
        {previewCampaign && (
          <div className="pt-2 space-y-3">
            <div className="flex items-center justify-end">
              <Button
                size="sm"
                variant="primary"
                type="button"
                onClick={() => {
                  const target = previewCampaign;
                  setPreviewCampaign(null);
                  handleReuseCampaign(target);
                }}
                leftIcon={<Copy className="h-3.5 w-3.5" />}
                className="text-xs bg-[#ED2618] hover:bg-[#d01f12] text-white font-bold"
              >
                Load into Composer to Adjust &amp; Resend
              </Button>
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-black/40 p-4 max-h-[500px] overflow-y-auto">
              <div
                dangerouslySetInnerHTML={{ __html: previewCampaign.contentHtml }}
                className="prose dark:prose-invert max-w-none text-xs"
              />
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 4: DELETE CONFIRMATION */}
      <Modal
        isOpen={Boolean(deleteConfirmCampaign)}
        onClose={() => setDeleteConfirmCampaign(null)}
        title="Delete Campaign Draft?"
        description="This action cannot be undone."
        maxWidth="sm"
        footer={
          <div className="flex items-center justify-end gap-3 w-full">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeleteConfirmCampaign(null)}
              disabled={isDeleting}
            >
              Keep Draft
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => deleteConfirmCampaign && handleDeleteCampaign(deleteConfirmCampaign.id)}
              isLoading={isDeleting}
              leftIcon={<Trash2 className="h-4 w-4" />}
            >
              Delete
            </Button>
          </div>
        }
      >
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Are you sure you want to delete <strong>{deleteConfirmCampaign?.title}</strong>?
        </p>
      </Modal>
      {/* MODAL 5: LIVE BATCH DELIVERY MONITOR */}
      <Modal
        isOpen={Boolean(batchMonitorCampaign)}
        onClose={() => setBatchMonitorCampaign(null)}
        title={batchMonitorCampaign ? `Batch Delivery • ${batchMonitorCampaign.title}` : "Batch Delivery"}
        description="Real-time batch execution progress, throttling controls, and failure recovery"
        maxWidth="2xl"
      >
        {batchMonitorCampaign && (
          <div className="space-y-4 pt-1 text-xs">
            {/* Summary Bar */}
            <div className="grid grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10">
              <div>
                <span className="text-slate-400 block">Status</span>
                <span className="font-bold text-slate-900 dark:text-white text-sm">
                  {batchMonitorCampaign.status}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Batches Completed</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                  {batchMonitorCampaign.completedBatches ?? 0} / {batchMonitorCampaign.totalBatches ?? batchRecords.length}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Delivered / Failed</span>
                <span className="font-mono font-bold text-sm">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {batchMonitorCampaign.sentCount ?? 0}
                  </span>{" "}
                  /{" "}
                  <span className="text-red-500">
                    {batchMonitorCampaign.failedCount ?? 0}
                  </span>
                </span>
              </div>
            </div>

            {/* Control Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {batchRecords.some((b) => b.status === "PENDING") && (
                <Button
                  size="sm"
                  variant="primary"
                  isLoading={batchActionLoading === "send_next"}
                  onClick={() => handleBatchAction(batchMonitorCampaign.id, "send_next")}
                  leftIcon={<Send className="h-3.5 w-3.5" />}
                  className="bg-[#ED2618] hover:bg-[#c91e12] text-xs font-bold"
                >
                  Send Next Batch Now
                </Button>
              )}

              {batchMonitorCampaign.status === "SENDING" && (
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={batchActionLoading === "pause"}
                  onClick={() => handleBatchAction(batchMonitorCampaign.id, "pause")}
                  leftIcon={<Pause className="h-3.5 w-3.5" />}
                  className="text-xs font-bold"
                >
                  Pause Remaining
                </Button>
              )}

              {batchMonitorCampaign.status === "PAUSED" && (
                <Button
                  size="sm"
                  variant="primary"
                  isLoading={batchActionLoading === "resume"}
                  onClick={() => handleBatchAction(batchMonitorCampaign.id, "resume")}
                  leftIcon={<Play className="h-3.5 w-3.5" />}
                  className="text-xs font-bold"
                >
                  Resume Delivery
                </Button>
              )}

              {(batchMonitorCampaign.status === "SENDING" || batchMonitorCampaign.status === "PAUSED") && (
                <Button
                  size="sm"
                  variant="primary"
                  isLoading={batchActionLoading === "cancel"}
                  onClick={() => handleBatchAction(batchMonitorCampaign.id, "cancel")}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                >
                  Stop &amp; Cancel Broadcast
                </Button>
              )}

              {(batchMonitorCampaign.failedCount ?? 0) > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={batchActionLoading === "retry_failed"}
                  onClick={() => handleBatchAction(batchMonitorCampaign.id, "retry_failed")}
                  leftIcon={<RotateCcw className="h-3.5 w-3.5 text-[#ED2618]" />}
                  className="text-xs font-bold"
                >
                  Retry Failed ({batchMonitorCampaign.failedCount})
                </Button>
              )}

              <Button
                size="sm"
                variant="ghost"
                onClick={() => fetchBatchStatus(batchMonitorCampaign.id)}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                className="text-xs ml-auto"
              >
                Refresh
              </Button>
            </div>

            {/* Batch Cards */}
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {batchRecords.map((b) => (
                <div
                  key={b.id}
                  className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-black/30 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        Batch #{b.batchNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          b.status === "COMPLETED"
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : b.status === "SENDING"
                            ? "bg-blue-500/15 text-blue-600 dark:text-blue-400"
                            : b.status === "PAUSED"
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            : b.status === "FAILED" || b.status === "PARTIAL"
                            ? "bg-red-500/15 text-red-600 dark:text-red-400"
                            : "bg-slate-100 dark:bg-white/10 text-slate-500"
                        }`}
                      >
                        {b.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {b.sentCount}/{b.totalCount} delivered
                      {b.failedCount > 0 ? ` • ${b.failedCount} failed` : ""}
                      {b.scheduledFor && b.status === "PENDING"
                        ? ` • Scheduled ${new Date(b.scheduledFor).toLocaleTimeString()}`
                        : ""}
                    </p>
                  </div>
                  {b.lastError && (
                    <span className="text-[10px] text-red-400 max-w-[200px] truncate" title={b.lastError}>
                      {b.lastError}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function CampaignsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[400px] text-slate-400 text-xs">
          <div className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 animate-spin text-red-600" />
            <span>Loading Campaigns Studio...</span>
          </div>
        </div>
      }
    >
      <CampaignsPageContent />
    </React.Suspense>
  );
}
