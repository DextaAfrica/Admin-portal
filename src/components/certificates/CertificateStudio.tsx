"use client";

import * as React from "react";
import {
  Award,
  Upload,
  Users,
  Eye,
  Send,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Trash2,
  Save,
  FileSpreadsheet,
  Sparkles,
  QrCode,
  Type,
  AlertCircle,
  ExternalLink,
  Plus,
  Download,
  FolderOpen,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { R2AssetVaultModal } from "@/components/storage/R2AssetVaultModal";
import {
  CertificateFieldConfig,
  DEFAULT_CERTIFICATE_FIELDS,
} from "@/lib/certificates/types";

interface SavedTemplate {
  id: string;
  name: string;
  description?: string | null;
  backgroundUrl: string;
  backgroundType: string;
  canvasWidth: number;
  canvasHeight: number;
  fieldsJson: string;
  updatedAt: string;
}

interface ParsedParticipant {
  fullName: string;
  email: string;
  extra?: Record<string, string>;
}

interface BatchRecord {
  id: string;
  title: string;
  programName: string;
  status: string;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  batchSize: number;
  delaySeconds: number;
  createdAt: string;
  template?: { id: string; name: string; backgroundUrl: string };
  recipients: Array<{
    id: string;
    fullName: string;
    email: string;
    certificateCode: string;
    verifyUrl?: string;
    status: string;
    errorMessage?: string | null;
    sentAt?: string | null;
  }>;
}

export function CertificateStudio() {
  const { success: toastSuccess, error: toastError } = useToast();

  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [templates, setTemplates] = React.useState<SavedTemplate[]>([]);
  const [batches, setBatches] = React.useState<BatchRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  // Step 1: Template Designer State
  const [selectedTemplateId, setSelectedTemplateId] = React.useState<string | null>(null);
  const [templateName, setTemplateName] = React.useState("Executive Completion Certificate");
  const [backgroundUrl, setBackgroundUrl] = React.useState("");
  const [backgroundType, setBackgroundType] = React.useState<"IMAGE" | "PDF">("IMAGE");
  const [canvasWidth, setCanvasWidth] = React.useState(1200);
  const [canvasHeight, setCanvasHeight] = React.useState(850);
  const [fields, setFields] = React.useState<CertificateFieldConfig[]>(DEFAULT_CERTIFICATE_FIELDS);
  const [activeFieldId, setActiveFieldId] = React.useState<string>("field-name");
  const [isUploadingBg, setIsUploadingBg] = React.useState(false);
  const [isSavingTemplate, setIsSavingTemplate] = React.useState(false);
  const canvasRef = React.useRef<HTMLDivElement | null>(null);
  const [canvasDisplayWidth, setCanvasDisplayWidth] = React.useState(720);
  const [draggingFieldId, setDraggingFieldId] = React.useState<string | null>(null);

  // Step 2: Roster Upload State
  const [rosterFileName, setRosterFileName] = React.useState("");
  const [detectedFormat, setDetectedFormat] = React.useState("");
  const [participants, setParticipants] = React.useState<ParsedParticipant[]>([]);
  const [pasteInput, setPasteInput] = React.useState("");
  const [showPasteBox, setShowPasteBox] = React.useState(false);
  const [invalidRows, setInvalidRows] = React.useState<Array<{ raw: string; reason: string }>>([]);
  const [duplicatesSkipped, setDuplicatesSkipped] = React.useState(0);
  const [isParsingRoster, setIsParsingRoster] = React.useState(false);

  // Step 3: Preview & Email Setup State
  const [previewParticipantIndex, setPreviewParticipantIndex] = React.useState(0);
  const [previewPdfUrl, setPreviewPdfUrl] = React.useState<string | null>(null);
  const [isGeneratingPreview, setIsGeneratingPreview] = React.useState(false);
  const [batchTitle, setBatchTitle] = React.useState("Cohort Completion Certificates");
  const [programName, setProgramName] = React.useState("Dexta Clan Real Estate Masterclass");
  const [emailSubject, setEmailSubject] = React.useState("Congratulations {{name}} — Your Official Certificate");
  const [includeOfficialBadge, setIncludeOfficialBadge] = React.useState(false);
  const [includeCredentialSummary, setIncludeCredentialSummary] = React.useState(false);
  const [includeVerifyLink, setIncludeVerifyLink] = React.useState(false);
  const [signatureImageUrl, setSignatureImageUrl] = React.useState("");
  const [isUploadingSignature, setIsUploadingSignature] = React.useState(false);
  const [vaultTarget, setVaultTarget] = React.useState<"template" | "signature" | null>(null);
  const [emailBody, setEmailBody] = React.useState(
    "<p>Dear <strong>{{name}}</strong>,</p><p>Thank you for your participation in <strong>{{program}}</strong>. Your personalized official certificate is attached to this email.</p><p>We appreciate your commitment and wish you continued success.</p>"
  );
  const [batchSize, setBatchSize] = React.useState(25);
  const [delaySeconds, setDelaySeconds] = React.useState(2);

  // Step 4: Dispatch State
  const [activeBatch, setActiveBatch] = React.useState<BatchRecord | null>(null);
  const [isDispatching, setIsDispatching] = React.useState(false);

  // Dexta Clan Cohort Bridge State
  const [clanCohorts, setClanCohorts] = React.useState<
    Array<{ id: string; cohortNumber: number; name: string; totalMembers?: number }>
  >([]);
  const [selectedClanCohortId, setSelectedClanCohortId] = React.useState("");
  const [selectedClanBatchName, setSelectedClanBatchName] = React.useState("ALL");
  const [isLoadingClanRoster, setIsLoadingClanRoster] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [tplRes, batchRes, clanRes] = await Promise.all([
        fetch("/api/certificates/templates"),
        fetch("/api/certificates/batches"),
        fetch("/api/clan/cohorts"),
      ]);
      if (tplRes.ok) {
        const tplData = await tplRes.json();
        setTemplates(tplData.templates || []);
      }
      if (batchRes.ok) {
        const batchData = await batchRes.json();
        const loadedBatches: BatchRecord[] = batchData.batches || [];
        setBatches(loadedBatches);
        if (typeof window !== "undefined") {
          const urlBatchId = new URLSearchParams(window.location.search).get("batchId");
          if (urlBatchId) {
            const matched = loadedBatches.find((b) => b.id === urlBatchId);
            if (matched) {
              setActiveBatch(matched);
              setStep(4);
            }
          }
        }
      }
      if (clanRes.ok) {
        const clanData = await clanRes.json();
        const cohortsList = clanData.cohorts || [];
        setClanCohorts(cohortsList);
        const urlCohortId =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("cohortId")
            : null;
        const targetCohortId =
          (urlCohortId && cohortsList.some((c: any) => c.id === urlCohortId)
            ? urlCohortId
            : cohortsList[0]?.id) || "";
        if (targetCohortId) {
          setSelectedClanCohortId((prev) => prev || targetCohortId);
        }
        if (urlCohortId && targetCohortId === urlCohortId) {
          const mRes = await fetch(
            `/api/clan/members?cohortId=${encodeURIComponent(urlCohortId)}`,
            { cache: "no-store" }
          );
          if (mRes.ok) {
            const mData = await mRes.json();
            const list = mData.members || [];
            const cohortObj = cohortsList.find((c: any) => c.id === urlCohortId);
            setParticipants(
              list.map((m: any) => ({
                fullName: m.fullName,
                email: m.email,
                extra: {
                  ...(m.batchName ? { Batch: m.batchName } : {}),
                  ...(m.company ? { Company: m.company } : {}),
                  ...(m.phone ? { Phone: m.phone } : {}),
                },
              }))
            );
            setRosterFileName(cohortObj?.name || "Dexta Clan Cohort");
            setDetectedFormat("CLAN_COHORT");
            if (cohortObj?.name) {
              setProgramName(cohortObj.name);
              setBatchTitle(`${cohortObj.name} Certificates`);
            }
            setStep(2);
          }
        }
      }
    } catch {
      // non-blocking
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  React.useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const updateWidth = () => {
      if (el.clientWidth > 0) setCanvasDisplayWidth(el.clientWidth);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [step, backgroundUrl]);

  // Pointer drag positioning on the interactive certificate canvas
  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingFieldId || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const xPct = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(5, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100));
    setFields((prev) =>
      prev.map((f) =>
        f.id === draggingFieldId
          ? { ...f, xPercent: Math.round(xPct * 10) / 10, yPercent: Math.round(yPct * 10) / 10 }
          : f
      )
    );
  };

  const handleUploadTemplateBackground = async (file: File) => {
    setIsUploadingBg(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "certificates");
      const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Template upload failed");

      const uploadedUrl = data.url || data.asset?.url;
      if (!uploadedUrl) throw new Error("No URL returned from storage upload");

      setBackgroundUrl(uploadedUrl);
      setBackgroundType(file.type.includes("pdf") || file.name.toLowerCase().endsWith(".pdf") ? "PDF" : "IMAGE");
      toastSuccess("Template Uploaded", "Your certificate design is ready for field placement.");
    } catch (err: unknown) {
      toastError("Upload Failed", err instanceof Error ? err.message : "Could not upload template");
    } finally {
      setIsUploadingBg(false);
    }
  };

  const handleSaveTemplate = async (): Promise<string | null> => {
    if (!templateName.trim() || !backgroundUrl.trim()) {
      toastError("Missing Details", "Please provide a template name and upload a certificate image or PDF.");
      return null;
    }
    setIsSavingTemplate(true);
    try {
      const res = await fetch("/api/certificates/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedTemplateId || undefined,
          name: templateName,
          backgroundUrl,
          backgroundType,
          canvasWidth,
          canvasHeight,
          fields,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save template");

      setSelectedTemplateId(data.template.id);
      toastSuccess("Template Saved", `"${data.template.name}" is saved and synced.`);
      loadData();
      return data.template.id;
    } catch (err: unknown) {
      toastError("Save Error", err instanceof Error ? err.message : "Failed to save template");
      return null;
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleSelectSavedTemplate = (tpl: SavedTemplate) => {
    setSelectedTemplateId(tpl.id);
    setTemplateName(tpl.name);
    setBackgroundUrl(tpl.backgroundUrl);
    setBackgroundType(tpl.backgroundType === "PDF" ? "PDF" : "IMAGE");
    setCanvasWidth(tpl.canvasWidth || 1200);
    setCanvasHeight(tpl.canvasHeight || 850);
    try {
      const parsed = JSON.parse(tpl.fieldsJson || "[]");
      if (Array.isArray(parsed) && parsed.length > 0) {
        const merged = DEFAULT_CERTIFICATE_FIELDS.map((def) => {
          const match = parsed.find((p: CertificateFieldConfig) => p.key === def.key || p.id === def.id);
          return match ? { ...def, ...match } : def;
        });
        setFields(merged);
      } else {
        setFields(DEFAULT_CERTIFICATE_FIELDS);
      }
    } catch {
      setFields(DEFAULT_CERTIFICATE_FIELDS);
    }
    toastSuccess("Template Loaded", `Loaded "${tpl.name}".`);
  };

  const handleUploadRoster = async (file: File) => {
    setIsParsingRoster(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/certificates/parse-roster", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not parse participant document");

      setRosterFileName(data.fileName || file.name);
      setDetectedFormat(data.detectedFormat || "DOCUMENT");
      setParticipants(data.validRecipients || []);
      setInvalidRows(data.invalidRows || []);
      setDuplicatesSkipped(data.duplicatesSkipped || 0);
      setPreviewParticipantIndex(0);

      toastSuccess(
        "Participants Extracted",
        `Matched ${data.validRecipients?.length || 0} participant name & email pairs from ${file.name}.`
      );
    } catch (err: unknown) {
      toastError("Roster Parse Error", err instanceof Error ? err.message : "Failed to extract participants");
    } finally {
      setIsParsingRoster(false);
    }
  };

  const handleLoadFromClanCohort = async () => {
    if (!selectedClanCohortId) {
      toastError("Select Cohort", "Choose a Dexta Clan cohort first.");
      return;
    }
    setIsLoadingClanRoster(true);
    try {
      const res = await fetch(
        `/api/clan/members?cohortId=${encodeURIComponent(selectedClanCohortId)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load cohort members");
      const allMembers: Array<{
        fullName: string;
        email: string;
        batchName?: string;
        company?: string;
        phone?: string;
      }> = data.members || [];
      const filtered =
        selectedClanBatchName === "ALL"
          ? allMembers
          : allMembers.filter(
              (m) => (m.batchName || "").toLowerCase() === selectedClanBatchName.toLowerCase()
            );
      const cohortObj = clanCohorts.find((c) => c.id === selectedClanCohortId);
      setParticipants(
        filtered.map((m) => ({
          fullName: m.fullName,
          email: m.email,
          extra: {
            ...(m.batchName ? { Batch: m.batchName } : {}),
            ...(m.company ? { Company: m.company } : {}),
            ...(m.phone ? { Phone: m.phone } : {}),
          },
        }))
      );
      setRosterFileName(
        `${cohortObj?.name || "Dexta Clan Cohort"}${
          selectedClanBatchName !== "ALL" ? ` (${selectedClanBatchName})` : ""
        }`
      );
      setDetectedFormat("CLAN_COHORT");
      if (cohortObj?.name) {
        setProgramName(cohortObj.name);
        setBatchTitle(
          `${cohortObj.name}${
            selectedClanBatchName !== "ALL" ? ` — ${selectedClanBatchName}` : ""
          } Certificates`
        );
      }
      setPreviewParticipantIndex(0);
      toastSuccess(
        "Cohort Loaded",
        `Loaded ${filtered.length} participant(s) directly from Dexta Clan.`
      );
    } catch (err: unknown) {
      toastError(
        "Cohort Load Error",
        err instanceof Error ? err.message : "Could not load Dexta Clan cohort"
      );
    } finally {
      setIsLoadingClanRoster(false);
    }
  };

  const handleGeneratePreview = async (index = previewParticipantIndex) => {
    if (!backgroundUrl) {
      toastError("Template Required", "Please upload a certificate template in Step 1 first.");
      return;
    }
    const sample = participants[index] || {
      fullName: "Adaeze Okafor",
      email: "adaeze@dextaafrica.com",
    };
    setIsGeneratingPreview(true);
    try {
      const res = await fetch("/api/certificates/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          backgroundUrl,
          canvasWidth,
          canvasHeight,
          fields,
          participantName: sample.fullName,
          certificateCode: `DXT-CERT-${new Date().getFullYear()}-PREVIEW`,
          programTitle: programName,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Preview generation failed");
      }
      const blob = await res.blob();
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
      const url = URL.createObjectURL(blob);
      setPreviewPdfUrl(url);
    } catch (err: unknown) {
      toastError("Preview Error", err instanceof Error ? err.message : "Could not render preview");
    } finally {
      setIsGeneratingPreview(false);
    }
  };

  const handleCreateAndDispatchBatch = async () => {
    if (participants.length === 0) {
      toastError("No Participants", "Upload a participant roster in Step 2 first.");
      return;
    }

    // Always persist latest field placements, background, and dimensions before dispatching
    const tplId = await handleSaveTemplate();
    if (!tplId) return;

    setIsDispatching(true);
    try {
      const createRes = await fetch("/api/certificates/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: tplId,
          title: batchTitle,
          programName,
          emailSubject,
          emailBody,
          batchSize,
          delaySeconds,
          recipients: participants,
        }),
      });
      const createData = await createRes.json();
      if (!createRes.ok) throw new Error(createData.error || "Could not create batch");

      const createdBatch: BatchRecord = createData.batch;
      setActiveBatch(createdBatch);
      setStep(4);

      const dispatchRes = await fetch(`/api/certificates/batches/${createdBatch.id}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          retryFailedOnly: false,
          includeOfficialBadge,
          includeCredentialSummary,
          includeVerifyLink,
          signatureImageUrl,
        }),
      });
      const dispatchData = await dispatchRes.json();
      if (!dispatchRes.ok) throw new Error(dispatchData.error || "Dispatch failed");

      setActiveBatch(dispatchData.batch);
      toastSuccess(
        "Certificates Dispatched",
        `Sent ${dispatchData.summary?.totalSent || 0} personalized certificates.`
      );
      loadData();
    } catch (err: unknown) {
      toastError("Dispatch Error", err instanceof Error ? err.message : "Batch dispatch failed");
    } finally {
      setIsDispatching(false);
    }
  };

  const handleRetryFailed = async (batchId: string) => {
    setIsDispatching(true);
    try {
      const res = await fetch(`/api/certificates/batches/${batchId}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          retryFailedOnly: true,
          includeOfficialBadge,
          includeCredentialSummary,
          includeVerifyLink,
          signatureImageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Retry failed");
      setActiveBatch(data.batch);
      toastSuccess("Retry Complete", `Sent ${data.summary?.sentInRun || 0} previously failed certificates.`);
      loadData();
    } catch (err: unknown) {
      toastError("Retry Error", err instanceof Error ? err.message : "Could not retry failed deliveries");
    } finally {
      setIsDispatching(false);
    }
  };

  const activeField = fields.find((f) => f.id === activeFieldId) || fields[0];

  return (
    <div className="w-full min-w-0 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-white/10 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-red-200/80 dark:border-red-500/25 bg-red-50/80 dark:bg-red-500/10 px-3 py-1 mb-2">
            <Award className="h-3.5 w-3.5 text-[#ED2618]" />
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#ED2618]">
              Certificate Studio &amp; Automated Dispatch
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Automated Certificate Builder
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Upload your certificate template, drop a participant file (PDF, Excel, or CSV), preview personalized PDFs, and send in verified batches.
          </p>
        </div>

        <Button
          size="sm"
          variant="secondary"
          onClick={loadData}
          leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />}
        >
          Refresh
        </Button>
      </div>

      {/* 4-Step Stepper */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { num: 1 as const, title: "1. Template Designer", sub: "Upload & place fields", icon: Type },
          { num: 2 as const, title: "2. Participant Roster", sub: "Upload PDF / CSV / Excel", icon: FileSpreadsheet },
          { num: 3 as const, title: "3. Preview & Email", sub: "Verify personalized PDFs", icon: Eye },
          { num: 4 as const, title: "4. Batch Dispatch", sub: "Send & track delivery", icon: Send },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = step === item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => setStep(item.num)}
              className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                isActive
                  ? "border-[#ED2618] bg-red-50/60 dark:bg-red-500/10 shadow-xs"
                  : "border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] hover:border-slate-300"
              }`}
            >
              <div
                className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isActive
                    ? "bg-[#ED2618] text-white"
                    : "bg-slate-100 dark:bg-white/10 text-slate-500"
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className={`text-xs font-bold truncate ${isActive ? "text-[#ED2618]" : "text-slate-900 dark:text-white"}`}>
                  {item.title}
                </p>
                <p className="text-[11px] text-slate-400 truncate">{item.sub}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* STEP 1: TEMPLATE DESIGNER */}
      {step === 1 && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Left: Interactive Canvas */}
          <div className="xl:col-span-2 rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Interactive Certificate Canvas
                </h2>
                <p className="text-xs text-slate-500">
                  Drag any field directly on your template to position where each participant&apos;s details appear.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVaultTarget("template")}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-zinc-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#ED2618] cursor-pointer"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-slate-500" />
                  <span>Choose from R2</span>
                </button>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer hover:opacity-90 transition-opacity">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{isUploadingBg ? "Uploading..." : backgroundUrl ? "Replace Template" : "Upload Template Image / PDF"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadTemplateBackground(f);
                    }}
                  />
                </label>
              </div>
            </div>

            <div
              ref={canvasRef}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={() => setDraggingFieldId(null)}
              onPointerLeave={() => setDraggingFieldId(null)}
              style={{ aspectRatio: `${canvasWidth} / ${canvasHeight}` }}
              className="relative w-full rounded-2xl border-2 border-dashed border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 overflow-hidden select-none"
            >
              {backgroundUrl ? (
                backgroundType === "PDF" ? (
                  <iframe
                    src={`${backgroundUrl}#toolbar=0&navpanes=0&scrollbar=0&view=Fit`}
                    title="PDF Certificate Template"
                    className="absolute inset-0 w-full h-full border-0 pointer-events-none bg-white"
                  />
                ) : (
                  <img
                    src={backgroundUrl}
                    alt="Certificate template"
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                        setCanvasWidth(img.naturalWidth);
                        setCanvasHeight(img.naturalHeight);
                      }
                    }}
                    className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                  />
                )
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 gap-2">
                  <Upload className="h-8 w-8 text-slate-400" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    Upload a Certificate Background (PNG, JPG, or PDF)
                  </p>
                  <p className="text-xs text-slate-400 max-w-md">
                    Once uploaded, drag the Participant Name, Program Title, Issue Date, Certificate ID, and QR Code placeholders into position.
                  </p>
                </div>
              )}

              {/* Draggable Field Overlays */}
              {fields
                .filter((f) => f.enabled)
                .map((f) => {
                  const isSelected = f.id === activeFieldId;
                  const sampleText =
                    f.key === "participant_name"
                      ? participants[0]?.fullName || "Adaeze Okafor"
                      : f.key === "program_title"
                        ? programName || "Executive Leadership Program"
                        : f.key === "issue_date"
                          ? "02 December 2026"
                          : f.key === "certificate_id"
                            ? "ID: DXT-CERT-2026-A1B2C3"
                            : "QR";

                  return (
                    <div
                      key={f.id}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setActiveFieldId(f.id);
                        setDraggingFieldId(f.id);
                      }}
                      style={{
                        left: `${f.xPercent}%`,
                        top: `${f.yPercent}%`,
                        transform: "translate(-50%, -50%)",
                        color: f.color,
                        fontSize: `${Math.max(
                          10,
                          Math.round(f.fontSize * (canvasDisplayWidth / (canvasWidth || 1200)))
                        )}px`,
                        fontFamily:
                          (f.fontFamily || (f.key === "participant_name" ? "serif" : "sans")) === "serif"
                            ? "Georgia, Times New Roman, serif"
                            : f.fontFamily === "mono"
                              ? "ui-monospace, monospace"
                              : "inherit",
                      }}
                      className={`absolute cursor-move px-2 py-1 rounded-lg transition-shadow whitespace-nowrap ${
                        isSelected
                          ? "ring-2 ring-[#ED2618] bg-white/80 dark:bg-black/60 shadow-md"
                          : "hover:ring-1 hover:ring-slate-400 bg-white/40 dark:bg-black/30"
                      } ${f.bold ? "font-bold" : "font-medium"} ${f.uppercase ? "uppercase" : ""}`}
                    >
                      {f.key === "qr_code" ? (
                        <div className="flex flex-col items-center justify-center p-1 bg-white rounded border border-slate-300">
                          <QrCode className="h-8 w-8 text-slate-900" />
                          <span className="text-[8px] font-bold text-slate-600">VERIFY</span>
                        </div>
                      ) : (
                        sampleText
                      )}
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Right: Field Controls & Saved Templates */}
          <div className="space-y-4">
            <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Template Settings</h3>
              <Input
                label="Template Name"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="e.g. Executive Cohort Certificate"
              />

              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/10">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Dynamic Fields</p>
                {!fields.some((f) => f.key === "participant_name" && f.enabled) && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/30 p-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>
                      <strong>Participant Name</strong> is disabled. Enable it below so recipient names appear on certificates.
                    </span>
                  </div>
                )}
                <div className="space-y-1.5">
                  {fields.map((f) => (
                    <div
                      key={f.id}
                      onClick={() => setActiveFieldId(f.id)}
                      className={`flex items-center justify-between p-2 rounded-xl border text-xs cursor-pointer ${
                        f.id === activeFieldId
                          ? "border-[#ED2618] bg-red-50/50 dark:bg-red-500/10"
                          : "border-slate-200 dark:border-white/10"
                      }`}
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{f.label}</span>
                      <input
                        type="checkbox"
                        checked={f.enabled}
                        onChange={(e) => {
                          e.stopPropagation();
                          setFields((prev) =>
                            prev.map((item) =>
                              item.id === f.id ? { ...item, enabled: e.target.checked } : item
                            )
                          );
                        }}
                        className="accent-[#ED2618] cursor-pointer"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {activeField && activeField.key !== "qr_code" && (
                <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-white/10">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Style: {activeField.label}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500 block mb-1">Font Style</label>
                      <select
                        value={activeField.fontFamily || (activeField.key === "participant_name" ? "serif" : "sans")}
                        onChange={(e) =>
                          setFields((prev) =>
                            prev.map((f) =>
                              f.id === activeField.id
                                ? { ...f, fontFamily: e.target.value as "serif" | "sans" | "mono" }
                                : f
                            )
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                      >
                        <option value="serif">Formal Serif</option>
                        <option value="sans">Modern Sans</option>
                        <option value="mono">Monospace</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500 block mb-1">Font Size</label>
                      <input
                        type="number"
                        min={10}
                        max={96}
                        value={activeField.fontSize}
                        onChange={(e) =>
                          setFields((prev) =>
                            prev.map((f) =>
                              f.id === activeField.id ? { ...f, fontSize: Number(e.target.value) || 24 } : f
                            )
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500 block mb-1">Text Color</label>
                      <input
                        type="color"
                        value={activeField.color}
                        onChange={(e) =>
                          setFields((prev) =>
                            prev.map((f) =>
                              f.id === activeField.id ? { ...f, color: e.target.value } : f
                            )
                          )
                        }
                        className="w-full h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-transparent cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setFields((prev) =>
                          prev.map((f) => (f.id === activeField.id ? { ...f, bold: !f.bold } : f))
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        activeField.bold
                          ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900"
                          : "border-slate-200 dark:border-white/10 text-slate-500"
                      }`}
                    >
                      Bold
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFields((prev) =>
                          prev.map((f) => (f.id === activeField.id ? { ...f, uppercase: !f.uppercase } : f))
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        activeField.uppercase
                          ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900"
                          : "border-slate-200 dark:border-white/10 text-slate-500"
                      }`}
                    >
                      UPPERCASE
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <Button
                  size="sm"
                  variant="secondary"
                  isLoading={isSavingTemplate}
                  onClick={handleSaveTemplate}
                  leftIcon={<Save className="h-3.5 w-3.5" />}
                  className="flex-1"
                >
                  Save Template
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setStep(2)}
                  className="flex-1"
                >
                  Next: Roster &rarr;
                </Button>
              </div>
            </div>

            {templates.length > 0 && (
              <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-4 space-y-2.5">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Saved Templates ({templates.length})</p>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      onClick={() => handleSelectSavedTemplate(tpl)}
                      className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer hover:border-[#ED2618] ${
                        selectedTemplateId === tpl.id
                          ? "border-[#ED2618] bg-red-50/40 dark:bg-red-500/10"
                          : "border-slate-200/80 dark:border-white/10"
                      }`}
                    >
                      <span className="font-semibold truncate">{tpl.name}</span>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await fetch(`/api/certificates/templates?id=${tpl.id}`, { method: "DELETE" });
                          loadData();
                        }}
                        className="text-slate-400 hover:text-rose-500 p-1"
                        title="Delete template"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 2: PARTICIPANT ROSTER UPLOAD */}
      {step === 2 && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Automated Participant Document Upload
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload a CSV, Excel (.xlsx/.xls), PDF, or TXT file. Names and email addresses are automatically paired — zero manual typing.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  const csv = "Full Name,Email\nAdaeze Okafor,adaeze.okafor@example.com\nChukwudi Eze,chukwudi.eze@example.com\n";
                  const blob = new Blob([csv], { type: "text/csv" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "sample-participants.csv";
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#ED2618] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Sample CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPasteBox((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#ED2618] cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#ED2618]" />
                <span>{showPasteBox ? "Hide Paste Box" : "Paste Names & Emails"}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setParticipants((prev) => [
                    ...prev,
                    { fullName: "", email: "" },
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#ED2618] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </button>

              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#ED2618] hover:bg-[#d02013] text-white text-xs font-bold cursor-pointer shadow-sm">
                <Upload className="h-4 w-4" />
                <span>{isParsingRoster ? "Extracting Roster..." : "Upload Participant File (PDF / CSV / Excel)"}</span>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls,.pdf,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadRoster(f);
                  }}
                />
              </label>
            </div>
          </div>

          {clanCohorts.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-red-500/20 bg-red-500/5 p-3.5">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-[#ED2618] shrink-0" />
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Pull Directly from Dexta Clan Academy
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Load imported or registered cohort participants without re-uploading spreadsheets.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedClanCohortId}
                  onChange={(e) => setSelectedClanCohortId(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12141C] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {clanCohorts.map((c) => (
                    <option key={c.id} value={c.id}>
                      Cohort {c.cohortNumber}: {c.name} ({c.totalMembers || 0})
                    </option>
                  ))}
                </select>
                <select
                  value={selectedClanBatchName}
                  onChange={(e) => setSelectedClanBatchName(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12141C] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">All Batches</option>
                  {["Batch A", "Batch B", "Batch C", "Batch D", "Batch E", "Batch F", "Batch G"].map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="primary"
                  type="button"
                  disabled={isLoadingClanRoster}
                  onClick={handleLoadFromClanCohort}
                >
                  {isLoadingClanRoster ? "Loading..." : "Load Cohort Roster"}
                </Button>
              </div>
            </div>
          )}

          {rosterFileName && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10">
                <span className="text-[11px] text-slate-400 block">Source File</span>
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate block">{rosterFileName}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20">
                <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block">Matched Participants</span>
                <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">{participants.length}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20">
                <span className="text-[11px] text-amber-700 dark:text-amber-300 block">Duplicates Skipped</span>
                <span className="text-lg font-extrabold text-amber-700 dark:text-amber-300">{duplicatesSkipped}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20">
                <span className="text-[11px] text-rose-700 dark:text-rose-300 block">Invalid Rows ({detectedFormat})</span>
                <span className="text-lg font-extrabold text-rose-700 dark:text-rose-300">{invalidRows.length}</span>
              </div>
            </div>
          )}

          {showPasteBox && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Copy &amp; Paste Participants
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Paste one person per line from Excel, WhatsApp, or email — e.g. <span className="font-mono">Ogba Peter, peter4tech@gmail.com</span> or <span className="font-mono">Adaeze Okafor &lt;adaeze@company.com&gt;</span>
                  </p>
                </div>
              </div>
              <textarea
                rows={4}
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder={"Ogba Peter, peter4tech@gmail.com\nAdaeze Okafor, adaeze@dextaafrica.com"}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12141C] p-3 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
              />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" type="button" onClick={() => setShowPasteBox(false)}>
                  Close
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  type="button"
                  disabled={!pasteInput.trim()}
                  onClick={() => {
                    const lines = pasteInput
                      .split(/\r?\n/)
                      .map((l) => l.trim())
                      .filter(Boolean);
                    const parsed: ParsedParticipant[] = [];
                    const existingEmails = new Set(participants.map((p) => p.email.toLowerCase()));
                    for (const line of lines) {
                      const emailMatch = line.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
                      if (!emailMatch) continue;
                      const email = emailMatch[0].toLowerCase();
                      if (existingEmails.has(email)) continue;
                      existingEmails.add(email);
                      const rawName = line
                        .replace(emailMatch[0], "")
                        .replace(/[<>(),;\t|]+/g, " ")
                        .replace(/\s+/g, " ")
                        .trim();
                      const fullName = rawName || email.split("@")[0].replace(/[._-]+/g, " ");
                      parsed.push({ fullName, email });
                    }
                    if (parsed.length === 0) {
                      toastError("No Valid Emails Found", "Include at least one valid email address per line.");
                      return;
                    }
                    setParticipants((prev) => [...prev, ...parsed]);
                    setPasteInput("");
                    setShowPasteBox(false);
                    toastSuccess("Participants Added", `Added ${parsed.length} participant(s) to the roster.`);
                  }}
                >
                  Parse &amp; Add to Roster
                </Button>
              </div>
            </div>
          )}

          {participants.length > 0 ? (
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/10 max-h-96">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-white/[0.03] text-slate-500 uppercase text-[10px] font-bold sticky top-0">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Participant Name (Stamped on Certificate)</th>
                    <th className="px-4 py-3">Recipient Email Address</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {participants.map((p, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                      <td className="px-4 py-2 text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="px-4 py-2">
                        <input
                          type="text"
                          value={p.fullName}
                          placeholder="Full Name (e.g. Ogba Peter)"
                          onChange={(e) => {
                            const val = e.target.value;
                            setParticipants((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, fullName: val } : row))
                            );
                          }}
                          className="w-full bg-transparent font-semibold text-slate-900 dark:text-white border border-slate-200/70 dark:border-white/10 focus:border-[#ED2618] rounded-lg px-2.5 py-1.5 outline-none"
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="email"
                          value={p.email}
                          placeholder="email@example.com"
                          onChange={(e) => {
                            const val = e.target.value;
                            setParticipants((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, email: val } : row))
                            );
                          }}
                          className="w-full bg-transparent font-mono text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10 focus:border-[#ED2618] rounded-lg px-2.5 py-1.5 outline-none"
                        />
                      </td>
                      <td className="px-4 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => setParticipants((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 dark:border-white/10 p-10 text-center space-y-2">
              <Users className="h-8 w-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No Participant File Uploaded Yet</p>
              <p className="text-xs text-slate-400">
                Upload any CSV, Excel spreadsheet, or PDF attendance list containing names and email addresses.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <Button size="sm" variant="secondary" onClick={() => setStep(1)}>
              &larr; Back to Designer
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={participants.length === 0}
              onClick={() => {
                setStep(3);
                handleGeneratePreview(0);
              }}
            >
              Next: Preview &amp; Email ({participants.length}) &rarr;
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: LIVE PERSONALIZED PREVIEW & EMAIL SETUP */}
      {step === 3 && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Live Personalized PDF Preview
                </h2>
                <p className="text-xs text-slate-500">
                  Select a participant to verify exact certificate rendering before sending.
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                isLoading={isGeneratingPreview}
                onClick={() => handleGeneratePreview(previewParticipantIndex)}
                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              >
                Render PDF
              </Button>
            </div>

            {participants.length > 0 && (
              <select
                value={previewParticipantIndex}
                onChange={(e) => {
                  const idx = Number(e.target.value);
                  setPreviewParticipantIndex(idx);
                  handleGeneratePreview(idx);
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-semibold"
              >
                {participants.map((p, idx) => (
                  <option key={p.email} value={idx}>
                    {p.fullName} ({p.email})
                  </option>
                ))}
              </select>
            )}

            <div
              style={{ aspectRatio: `${canvasWidth} / ${canvasHeight}` }}
              className="w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-black/40 overflow-hidden flex items-center justify-center"
            >
              {previewPdfUrl ? (
                <iframe src={previewPdfUrl} className="w-full h-full" title="Certificate Preview" />
              ) : (
                <p className="text-xs text-slate-400">Click &quot;Render PDF&quot; to inspect the generated certificate.</p>
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Email &amp; Batch Dispatch Settings
            </h2>

            <Input
              label="Batch Title"
              value={batchTitle}
              onChange={(e) => setBatchTitle(e.target.value)}
            />
            <Input
              label="Program / Course Title (Stamped on Certificate)"
              value={programName}
              onChange={(e) => setProgramName(e.target.value)}
            />
            <Input
              label="Email Subject"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
            />

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Email Body (supports {"{{name}}"}, {"{{program}}"}, {"{{certificate_id}}"})
              </label>
              <textarea
                rows={4}
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 p-3 text-xs font-mono"
              />
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Email Signature Image (Optional)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Upload a signature card/banner (PNG, JPG, WebP) to render at the bottom of the email.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVaultTarget("signature")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-[#ED2618] cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-slate-500" />
                    <span>Choose from R2</span>
                  </button>
                  <label className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3 py-1.5 text-[11px] font-bold cursor-pointer hover:opacity-90 transition-opacity">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{isUploadingSignature ? "Uploading..." : "Upload Signature"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={isUploadingSignature}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setIsUploadingSignature(true);
                        try {
                          const fd = new FormData();
                          fd.append("file", file);
                          fd.append("folder", "branding");
                          const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
                          const data = await res.json();
                          const url = data.url || data.asset?.url;
                          if (!res.ok || !url) throw new Error(data.error || "Signature upload failed");
                          setSignatureImageUrl(url);
                          toastSuccess("Signature Uploaded", "Signature image attached to email settings.");
                        } catch (err: unknown) {
                          toastError("Upload Failed", err instanceof Error ? err.message : "Could not upload signature");
                        } finally {
                          setIsUploadingSignature(false);
                          e.target.value = "";
                        }
                      }}
                      className="sr-only"
                    />
                  </label>
                  {signatureImageUrl && (
                    <button
                      type="button"
                      onClick={() => setSignatureImageUrl("")}
                      className="rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
              {signatureImageUrl && (
                <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white p-2 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={signatureImageUrl}
                    alt="Signature preview"
                    className="w-full max-w-md h-auto rounded-lg object-contain"
                  />
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-3.5 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Optional Email Sections
              </p>
              <label className="flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <span>Include &ldquo;Official Credential&rdquo; header label</span>
                <input
                  type="checkbox"
                  checked={includeOfficialBadge}
                  onChange={(e) => setIncludeOfficialBadge(e.target.checked)}
                  className="h-4 w-4 accent-[#ED2618] rounded cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <span>Include Recipient &amp; Certificate Details box</span>
                <input
                  type="checkbox"
                  checked={includeCredentialSummary}
                  onChange={(e) => setIncludeCredentialSummary(e.target.checked)}
                  className="h-4 w-4 accent-[#ED2618] rounded cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <span>Include Verification Button &amp; Link</span>
                <input
                  type="checkbox"
                  checked={includeVerifyLink}
                  onChange={(e) => setIncludeVerifyLink(e.target.checked)}
                  className="h-4 w-4 accent-[#ED2618] rounded cursor-pointer"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Emails per Batch"
                type="number"
                min={1}
                max={100}
                value={batchSize}
                onChange={(e) => setBatchSize(Number(e.target.value) || 25)}
              />
              <Input
                label="Delay Between Batches (sec)"
                type="number"
                min={0}
                max={30}
                value={delaySeconds}
                onChange={(e) => setDelaySeconds(Number(e.target.value) || 2)}
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/10">
              <Button size="sm" variant="secondary" onClick={() => setStep(2)}>
                &larr; Back
              </Button>
              <Button
                size="sm"
                variant="primary"
                isLoading={isDispatching}
                onClick={handleCreateAndDispatchBatch}
                leftIcon={<Send className="h-4 w-4" />}
              >
                Send {participants.length} Personalized Certificates
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: BATCH DISPATCH & DELIVERY TRACKER */}
      {step === 4 && (
        <div className="space-y-6">
          {activeBatch && (
            <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {activeBatch.title}
                    </h2>
                    <Badge variant={activeBatch.status === "COMPLETED" ? "success" : "warning"}>
                      {activeBatch.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sent {activeBatch.sentCount} of {activeBatch.totalRecipients} &bull; Failed: {activeBatch.failedCount}
                  </p>
                </div>

                {activeBatch.failedCount > 0 && (
                  <Button
                    size="sm"
                    variant="primary"
                    isLoading={isDispatching}
                    onClick={() => handleRetryFailed(activeBatch.id)}
                    leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                  >
                    Retry Failed ({activeBatch.failedCount})
                  </Button>
                )}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/10 max-h-96">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-white/[0.03] text-slate-500 uppercase text-[10px] font-bold">
                    <tr>
                      <th className="px-4 py-3">Participant</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Certificate ID</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Verify</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {activeBatch.recipients.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">{r.fullName}</td>
                        <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">{r.email}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-[#ED2618]">{r.certificateCode}</td>
                        <td className="px-4 py-2.5">
                          {r.status === "SENT" ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Sent
                            </span>
                          ) : r.status === "FAILED" ? (
                            <span className="inline-flex items-center gap-1 text-rose-600 font-bold" title={r.errorMessage || ""}>
                              <XCircle className="h-3.5 w-3.5" /> Failed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-600 font-bold">
                              <AlertCircle className="h-3.5 w-3.5" /> Queued
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right space-x-3 whitespace-nowrap">
                          <a
                            href={`/api/certificates/batches/${encodeURIComponent(activeBatch.id)}/recipients/${encodeURIComponent(r.id)}/pdf`}
                            className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-bold hover:text-[#ED2618]"
                          >
                            <Download className="h-3 w-3" />
                            <span>PDF</span>
                          </a>
                          {r.verifyUrl && (
                            <a
                              href={r.verifyUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#ED2618] font-bold hover:underline"
                            >
                              <span>Verify</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Historical Batches */}
          <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Certificate Dispatch History ({batches.length})
              </h3>
              <Button size="sm" variant="secondary" onClick={() => setStep(1)} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                New Certificate Batch
              </Button>
            </div>
            {batches.length === 0 ? (
              <p className="text-xs text-slate-400">No certificate batches dispatched yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {batches.map((b) => (
                  <div
                    key={b.id}
                    onClick={() => setActiveBatch(b)}
                    className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 hover:border-[#ED2618] cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{b.title}</span>
                      <Badge variant={b.status === "COMPLETED" ? "success" : "warning"}>{b.status}</Badge>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {b.sentCount}/{b.totalRecipients} sent &bull; Template: {b.template?.name || "Custom"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <R2AssetVaultModal
        isOpen={vaultTarget !== null}
        onClose={() => setVaultTarget(null)}
        defaultFolder={vaultTarget === "signature" ? "branding" : "certificates"}
        uploadFolder={vaultTarget === "signature" ? "branding" : "certificates"}
        kind={vaultTarget === "signature" ? "image" : "all"}
        accept={
          vaultTarget === "signature"
            ? "image/png,image/jpeg,image/webp,image/gif"
            : "image/png,image/jpeg,application/pdf"
        }
        onSelect={(asset) => {
          if (vaultTarget === "signature") {
            setSignatureImageUrl(asset.url);
            toastSuccess("Signature Selected", `${asset.fileName} attached from R2 storage.`);
          } else if (vaultTarget === "template") {
            const isPdf =
              asset.mimeType === "application/pdf" ||
              asset.fileName.toLowerCase().endsWith(".pdf");
            setBackgroundUrl(asset.url);
            setBackgroundType(isPdf ? "PDF" : "IMAGE");
            toastSuccess("Template Selected", `${asset.fileName} loaded from R2 storage.`);
          }
          setVaultTarget(null);
        }}
      />
    </div>
  );
}
