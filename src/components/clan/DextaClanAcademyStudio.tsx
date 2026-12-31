"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  Link2,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  Users,
  Video,
  X,
} from "lucide-react";

type AcademyTab =
  | "cohorts"
  | "form_builder"
  | "live_classes"
  | "roster"
  | "reports";

interface Cohort {
  id: string;
  cohortNumber: number;
  name: string;
  theme: string;
  description: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  certificationDate: string | null;
  targetCapacity: number;
  formId: string;
  registrationSlug?: string;
  eflierUrl?: string;
  adCampaignTag?: string;
  ndprNotice?: string;
  assignedStaffName: string;
  assignedStaffEmail: string;
  totalMembers?: number;
  appliedCount?: number;
  selectedCount?: number;
  enrolledCount?: number;
  attendedCount?: number;
  certifiedCount?: number;
}

interface Member {
  id: string;
  cohortId: string;
  cohortName?: string;
  cohortNumber?: number;
  fullName: string;
  email: string;
  phone: string;
  company: string;
  jobTitle: string;
  specialization: string;
  batchName?: string;
  status: string;
  attendanceScore: number;
  certificateNumber: string;
  certificateStatus?: string;
  certificateSentAt?: string | null;
  certificateBatchId?: string | null;
  ndprConsent?: boolean;
  marketingConsent?: boolean;
  onboardingStatus?: string;
  notes: string;
  createdAt: string;
}

interface LiveSession {
  id: string;
  cohortId: string;
  title: string;
  instructor: string;
  scheduledAt: string;
  meetingUrl: string;
  materialsUrl: string;
  recordingUrl: string;
  notes: string;
}

interface FormFieldDef {
  id: string;
  label: string;
  type: "text" | "select" | "textarea" | "checkbox" | "url";
  required: boolean;
  placeholder?: string;
  options?: string[];
}

interface CertTemplate {
  id: string;
  name: string;
}

interface ParsedRosterRow {
  fullName: string;
  email: string;
  phone?: string;
  batchName?: string;
  company?: string;
  jobTitle?: string;
  specialization?: string;
}

interface VaultDocItem {
  id: string;
  cohortId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  sha256: string;
  rowCount: number;
  uploadedBy: string;
  createdAt: string;
}

interface ClanReports {
  metrics: {
    totalCandidates: number;
    selectedCount: number;
    enrolledCount: number;
    attendedCount?: number;
    certifiedCount: number;
    pendingAppliedCount: number;
    ndprConsentedCount?: number;
    marketingConsentedCount?: number;
    acceptanceRate: number;
    graduationRate: number;
  };
  cohortPerformance: any[];
  topBrokerages: { company: string; count: number }[];
  specializationBreakdown: { label: string; count: number }[];
}

const DEFAULT_NDPR_NOTICE =
  "In compliance with the Nigeria Data Protection Act (NDPA / NDPR), Dexta Africa Limited collects and processes your registration details, professional credentials, and uploaded documents strictly for Dexta Clan Academy admissions, live class delivery, certificate verification, and—where you opt in—receiving class materials and executive updates. You may request access, correction, or deletion at any time.";

export default function DextaClanAcademyStudio() {
  const [activeTab, setActiveTab] = useState<AcademyTab>("cohorts");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [reports, setReports] = useState<ClanReports | null>(null);
  const [certTemplates, setCertTemplates] = useState<CertTemplate[]>([]);
  const [vaultDocs, setVaultDocs] = useState<VaultDocItem[]>([]);

  const [selectedCohortId, setSelectedCohortId] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [batchFilter, setBatchFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [lastCertBatchId, setLastCertBatchId] = useState<string | null>(null);

  // 3-Step Guided Cohort & Ad Launch Wizard Modal
  const [showCohortModal, setShowCohortModal] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [editingCohortId, setEditingCohortId] = useState<string | null>(null);
  const [newCohortNumber, setNewCohortNumber] = useState("5");
  const [newCohortName, setNewCohortName] = useState("");
  const [newCohortTheme, setNewCohortTheme] = useState("");
  const [newCohortDescription, setNewCohortDescription] = useState("");
  const [newCohortStatus, setNewCohortStatus] = useState("open");
  const [newCohortCapacity, setNewCohortCapacity] = useState("150");
  const [newCohortStart, setNewCohortStart] = useState("");
  const [newCohortEnd, setNewCohortEnd] = useState("");
  const [newCohortCertDate, setNewCohortCertDate] = useState("");
  const [newCohortEflierUrl, setNewCohortEflierUrl] = useState("");
  const [newCohortAdTag, setNewCohortAdTag] = useState("");
  const [newCohortSlug, setNewCohortSlug] = useState("");
  const [newCohortNdprNotice, setNewCohortNdprNotice] = useState(DEFAULT_NDPR_NOTICE);
  const [uploadingEflier, setUploadingEflier] = useState(false);

  // Form Builder State
  const [builderCohortId, setBuilderCohortId] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formLocation, setFormLocation] = useState(
    "Dexta Africa Executive Gallery, Lagos & Live Hybrid Stream"
  );
  const [formConfirmSubject, setFormConfirmSubject] = useState("");
  const [formConfirmMessage, setFormConfirmMessage] = useState("");
  const [formNdprNotice, setFormNdprNotice] = useState(DEFAULT_NDPR_NOTICE);
  const [formFields, setFormFields] = useState<FormFieldDef[]>([]);
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState<FormFieldDef["type"]>("text");
  const [newFieldRequired, setNewFieldRequired] = useState(true);
  const [newFieldOptions, setNewFieldOptions] = useState("");

  // Excel / PDF Ingestion Modal
  const [showIngestModal, setShowIngestModal] = useState(false);
  const [ingestCohortId, setIngestCohortId] = useState("__NEW__");
  const [ingestNewCohortNumber, setIngestNewCohortNumber] = useState("4");
  const [ingestNewCohortName, setIngestNewCohortName] = useState("");
  const [ingestStatus, setIngestStatus] = useState("certified");
  const [ingestSyncMarketing, setIngestSyncMarketing] = useState(true);
  const [ingestPreview, setIngestPreview] = useState<ParsedRosterRow[]>([]);
  const [ingestFileName, setIngestFileName] = useState("");

  // Live Class Modal
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [sessionCohortId, setSessionCohortId] = useState("");
  const [sessionTitle, setSessionTitle] = useState("");
  const [sessionInstructor, setSessionInstructor] = useState("");
  const [sessionDate, setSessionDate] = useState("");
  const [sessionMeetingUrl, setSessionMeetingUrl] = useState("");
  const [sessionMaterialsUrl, setSessionMaterialsUrl] = useState("");

  // Follow-up Email / Materials Broadcast Modal
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [emailMaterialsUrl, setEmailMaterialsUrl] = useState("");
  const [emailMeetingUrl, setEmailMeetingUrl] = useState("");
  const [emailMarketingOnly, setEmailMarketingOnly] = useState(true);

  // Issue Certificates Modal
  const [showCertModal, setShowCertModal] = useState(false);
  const [certTemplateId, setCertTemplateId] = useState("");
  const [certBatchTitle, setCertBatchTitle] = useState("");

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [cRes, mRes, sRes, rRes, tRes, vRes] = await Promise.all([
        fetch("/api/clan/cohorts", { cache: "no-store" }),
        fetch("/api/clan/members", { cache: "no-store" }),
        fetch("/api/clan/sessions", { cache: "no-store" }),
        fetch("/api/clan/reports", { cache: "no-store" }),
        fetch("/api/clan/certificates", { cache: "no-store" }),
        fetch("/api/clan/ingest", { cache: "no-store" }),
      ]);
      const [cData, mData, sData, rData, tData, vData] = await Promise.all([
        cRes.json(),
        mRes.json(),
        sRes.json(),
        rRes.json(),
        tRes.json(),
        vRes.json(),
      ]);
      const loadedCohorts: Cohort[] = cData.cohorts || [];
      setCohorts(loadedCohorts);
      setMembers(mData.members || []);
      setSessions(sData.sessions || []);
      setReports(rData.success ? rData : null);
      setCertTemplates(tData.templates || []);
      setVaultDocs(vData.documents || []);
      if (tData.templates?.[0]?.id && !certTemplateId) {
        setCertTemplateId(tData.templates[0].id);
      }
      if (loadedCohorts.length > 0) {
        const active =
          loadedCohorts.find((c) => c.status === "in_progress" || c.status === "open") ||
          loadedCohorts[0];
        if (!builderCohortId || !loadedCohorts.some((c) => c.id === builderCohortId)) {
          setBuilderCohortId(active.id);
        }
        if (!ingestCohortId || (ingestCohortId !== "__NEW__" && !loadedCohorts.some((c) => c.id === ingestCohortId))) {
          setIngestCohortId(active.id);
        }
        if (!sessionCohortId || !loadedCohorts.some((c) => c.id === sessionCohortId)) {
          setSessionCohortId(active.id);
        }
      } else {
        setBuilderCohortId("");
        setIngestCohortId("__NEW__");
        setSessionCohortId("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Dexta Clan data.");
    } finally {
      setLoading(false);
    }
  }, [builderCohortId, certTemplateId, ingestCohortId, sessionCohortId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadCohortForm = useCallback(async (cohortId: string) => {
    if (!cohortId) return;
    try {
      const res = await fetch(`/api/clan/forms?cohortId=${encodeURIComponent(cohortId)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (data.cohort) {
        const c: Cohort = data.cohort;
        const f = data.form;
        setFormSlug(f?.slug || c.registrationSlug || c.formId || `dexta-clan-cohort-${c.cohortNumber}`);
        setFormTitle(f?.title || c.name);
        setFormDescription(f?.description || c.description || "");
        setFormLocation(
          f?.eventLocation || "Dexta Africa Executive Gallery, Lagos & Live Hybrid Stream"
        );
        setFormConfirmSubject(
          f?.confirmationSubject || `Welcome to ${c.name} — Registration Confirmed`
        );
        setFormConfirmMessage(
          f?.confirmationMessage ||
            `Thank you for registering for ${c.name}. Class materials and live links will be sent to your email.`
        );
        setFormNdprNotice(f?.consentNotice || c.ndprNotice || DEFAULT_NDPR_NOTICE);
        setFormFields(Array.isArray(f?.fields) ? f.fields : []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (activeTab === "form_builder" && builderCohortId) {
      loadCohortForm(builderCohortId);
    }
  }, [activeTab, builderCohortId, loadCohortForm]);

  const availableBatches = useMemo(() => {
    const set = new Set<string>();
    for (const m of members) {
      if (m.batchName) set.add(m.batchName);
    }
    return Array.from(set).sort();
  }, [members]);

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      if (selectedCohortId !== "ALL" && m.cohortId !== selectedCohortId) return false;
      if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
      if (batchFilter !== "ALL" && (m.batchName || "") !== batchFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          (m.batchName || "").toLowerCase().includes(q) ||
          (m.company || "").toLowerCase().includes(q) ||
          (m.certificateNumber || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [members, selectedCohortId, statusFilter, batchFilter, searchQuery]);

  const copyRegistrationLink = (slug: string, utmTag?: string) => {
    const base = `${window.location.origin}/events/${slug}`;
    const url = utmTag ? `${base}?utm_campaign=${encodeURIComponent(utmTag)}` : base;
    navigator.clipboard.writeText(url);
    notify(`Copied ${utmTag ? "Ad" : "Registration"} link: ${url}`);
  };

  const openCohortWizard = (cohort?: Cohort) => {
    setError(null);
    setWizardStep(1);
    if (cohort) {
      setEditingCohortId(cohort.id);
      setNewCohortNumber(String(cohort.cohortNumber));
      setNewCohortName(cohort.name);
      setNewCohortTheme(cohort.theme || "");
      setNewCohortDescription(cohort.description || "");
      setNewCohortStatus(cohort.status || "open");
      setNewCohortCapacity(String(cohort.targetCapacity || 120));
      setNewCohortStart(cohort.startDate ? cohort.startDate.slice(0, 10) : "");
      setNewCohortEnd(cohort.endDate ? cohort.endDate.slice(0, 10) : "");
      setNewCohortCertDate(
        cohort.certificationDate ? cohort.certificationDate.slice(0, 10) : ""
      );
      setNewCohortEflierUrl(cohort.eflierUrl || "");
      setNewCohortAdTag(cohort.adCampaignTag || "");
      setNewCohortSlug(
        cohort.registrationSlug || cohort.formId || `dexta-clan-cohort-${cohort.cohortNumber}`
      );
      setNewCohortNdprNotice(cohort.ndprNotice || DEFAULT_NDPR_NOTICE);
    } else {
      const nextNum =
        cohorts.length > 0
          ? Math.max(...cohorts.map((c) => c.cohortNumber)) + 1
          : 5;
      setEditingCohortId(null);
      setNewCohortNumber(String(nextNum));
      setNewCohortName("");
      setNewCohortTheme("");
      setNewCohortDescription("");
      setNewCohortStatus("open");
      setNewCohortCapacity("150");
      setNewCohortStart("");
      setNewCohortEnd("");
      setNewCohortCertDate("");
      setNewCohortEflierUrl("");
      setNewCohortAdTag(`dexta-clan-cohort-${nextNum}-ads`);
      setNewCohortSlug(`dexta-clan-cohort-${nextNum}`);
      setNewCohortNdprNotice(DEFAULT_NDPR_NOTICE);
    }
    setShowCohortModal(true);
  };

  const handleUploadEflier = async (file: File) => {
    try {
      setUploadingEflier(true);
      setError(null);
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/clan/eflier", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to upload E-Flier.");
      setNewCohortEflierUrl(data.eflierUrl);
      notify("Cohort E-Flier uploaded and attached to registration portal.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "E-Flier upload failed.");
    } finally {
      setUploadingEflier(false);
    }
  };

  const handleCreateCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError(null);
      const res = await fetch("/api/clan/cohorts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingCohortId || undefined,
          cohortNumber: Number(newCohortNumber),
          name: newCohortName.trim(),
          theme: newCohortTheme.trim(),
          description: newCohortDescription.trim(),
          targetCapacity: Number(newCohortCapacity) || 120,
          startDate: newCohortStart || null,
          endDate: newCohortEnd || null,
          certificationDate: newCohortCertDate || null,
          status: newCohortStatus,
          eflierUrl: newCohortEflierUrl,
          adCampaignTag: newCohortAdTag.trim(),
          registrationSlug:
            newCohortSlug.trim() || `dexta-clan-cohort-${newCohortNumber}`,
          ndprNotice: newCohortNdprNotice.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save cohort.");
      setShowCohortModal(false);
      notify(
        `Cohort saved & NDPR registration portal live at ${data.publicPath || `/events/${newCohortSlug}`}`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save cohort.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCohort = async (cohort: Cohort) => {
    if (
      !window.confirm(
        `Delete "${cohort.name}" and its ${cohort.totalMembers || 0} cohort records?`
      )
    ) {
      return;
    }
    try {
      setBusy(true);
      setError(null);
      const res = await fetch(`/api/clan/cohorts?id=${encodeURIComponent(cohort.id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete cohort.");
      notify(`Deleted ${cohort.name}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError(null);
      const res = await fetch("/api/clan/forms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cohortId: builderCohortId,
          slug: formSlug,
          title: formTitle,
          description: formDescription,
          eventLocation: formLocation,
          confirmationSubject: formConfirmSubject,
          confirmationMessage: formConfirmMessage,
          consentNotice: formNdprNotice,
          fields: formFields,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save form.");
      notify(`NDPR registration portal saved at ${data.publicPath}`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save form.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddBuilderField = () => {
    if (!newFieldLabel.trim()) return;
    const id = newFieldLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    setFormFields((prev) => [
      ...prev,
      {
        id: id || `field_${Date.now()}`,
        label: newFieldLabel.trim(),
        type: newFieldType,
        required: newFieldRequired,
        options:
          newFieldType === "select"
            ? newFieldOptions
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined,
      },
    ]);
    setNewFieldLabel("");
    setNewFieldOptions("");
  };

  const handleIngestFile = async (file: File) => {
    try {
      setBusy(true);
      setError(null);
      const fd = new FormData();
      fd.append("file", file);
      if (ingestCohortId && ingestCohortId !== "__NEW__") {
        fd.append("cohortId", ingestCohortId);
      }
      const res = await fetch("/api/clan/ingest", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to parse file.");
      setIngestFileName(file.name);
      setIngestPreview(data.rows || []);
      if (!ingestNewCohortName) {
        const cleanTitle = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
        const numMatch = cleanTitle.match(/cohort\s*(\d+)/i);
        if (numMatch?.[1]) setIngestNewCohortNumber(numMatch[1]);
        setIngestNewCohortName(cleanTitle || "Dexta Clan Cohort");
      }
      if (!data.rows?.length) {
        setError("No valid Name + Email rows were found in that file.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse roster.");
    } finally {
      setBusy(false);
    }
  };

  const handleCommitIngest = async () => {
    const isCreatingNew = ingestCohortId === "__NEW__" || cohorts.length === 0;
    if (isCreatingNew && !ingestNewCohortName.trim()) {
      setError("Please enter a Cohort Name for this imported roster.");
      return;
    }
    if (ingestPreview.length === 0) return;
    try {
      setBusy(true);
      setError(null);
      const res = await fetch("/api/clan/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cohortId: isCreatingNew ? "__NEW__" : ingestCohortId,
          createCohort: isCreatingNew
            ? {
                cohortNumber: Number(ingestNewCohortNumber) || 1,
                name: ingestNewCohortName.trim(),
                status: ingestStatus === "certified" ? "completed" : "in_progress",
              }
            : undefined,
          defaultStatus: ingestStatus,
          syncAudience: ingestSyncMarketing,
          rows: ingestPreview,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to import roster.");
      setShowIngestModal(false);
      setIngestPreview([]);
      setIngestFileName("");
      notify(`Imported ${data.added} new and ${data.updated} updated cohort members.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError(null);
      const res = await fetch("/api/clan/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cohortId: sessionCohortId,
          title: sessionTitle.trim(),
          instructor: sessionInstructor.trim(),
          scheduledAt: sessionDate,
          meetingUrl: sessionMeetingUrl.trim(),
          materialsUrl: sessionMaterialsUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not schedule live class.");
      setShowSessionModal(false);
      setSessionTitle("");
      setSessionMeetingUrl("");
      setSessionMaterialsUrl("");
      notify("Live class session scheduled.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to schedule class.");
    } finally {
      setBusy(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError(null);
      const res = await fetch("/api/clan/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "broadcast_materials",
          cohortId: selectedCohortId !== "ALL" ? selectedCohortId : cohorts[0]?.id,
          memberIds: selectedMemberIds,
          subject: emailSubject.trim(),
          message: emailMessage.trim(),
          materialsUrl: emailMaterialsUrl.trim(),
          meetingUrl: emailMeetingUrl.trim(),
          marketingOnly: emailMarketingOnly,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not dispatch emails.");
      setShowEmailModal(false);
      setSelectedMemberIds([]);
      notify(`Dispatched ${data.sentCount} emails via Dexta Clan Academy.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Email dispatch failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleIssueCertificates = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError(null);
      const res = await fetch("/api/clan/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cohortId: selectedCohortId !== "ALL" ? selectedCohortId : cohorts[0]?.id,
          memberIds: selectedMemberIds,
          templateId: certTemplateId,
          title: certBatchTitle.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Certificate batch failed.");
      setShowCertModal(false);
      setSelectedMemberIds([]);
      setLastCertBatchId(data.batchId || null);
      notify(
        `Created Certificate Batch (${data.issuedCount} recipients) in Certificate Studio.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to issue certificates.");
    } finally {
      setBusy(false);
    }
  };

  const sanitizeCell = (v: string | null | undefined) => {
    const s = String(v || "");
    return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  };

  const exportRosterExcel = () => {
    const ws = XLSX.utils.json_to_sheet(
      filteredMembers.map((m) => ({
        Name: sanitizeCell(m.fullName),
        Email: sanitizeCell(m.email),
        Phone: sanitizeCell(m.phone),
        Company: sanitizeCell(m.company),
        Job_Title: sanitizeCell(m.jobTitle),
        Cohort: sanitizeCell(m.cohortName || m.cohortId),
        Status: sanitizeCell(m.status),
        NDPR_Consent: m.ndprConsent ? "Yes" : "No",
        Marketing_OptIn: m.marketingConsent ? "Yes" : "No",
        Certificate_No: sanitizeCell(m.certificateNumber),
      }))
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Dexta Clan Roster");
    XLSX.writeFile(wb, `Dexta_Clan_Roster_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const activeCohort =
    cohorts.find((c) => c.status === "in_progress" || c.status === "open") || cohorts[0];

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/90 px-4 py-3 text-xs font-semibold text-emerald-100 shadow-2xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
            <Sparkles className="h-3.5 w-3.5" />
            Executive Academy • {activeCohort?.name || "Dexta Clan"}
          </div>
          <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            <GraduationCap className="h-7 w-7 text-red-600" />
            Dexta Clan Executive Academy
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            NDPR-compliant cohort registration, completed-cohort Excel/PDF ingestion, live classes, email marketing, and Certificate Studio sync.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={exportRosterExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            <Download className="h-3.5 w-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => openCohortWizard()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            New Cohort
          </button>
          <button
            type="button"
            onClick={() => setShowIngestModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-red-700"
          >
            <UploadCloud className="h-4 w-4" />
            Upload Cohort (Excel / PDF)
          </button>
        </div>
      </div>

      {/* Live Telemetry KPIs (Zero Mock Data) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            <span>Total Candidates</span>
            <Users className="h-4 w-4 text-zinc-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
            {reports?.metrics.totalCandidates ?? members.length}
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">Across {cohorts.length} cohorts</p>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            <span>Active Cohort</span>
            <Sparkles className="h-4 w-4 text-red-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
            {activeCohort?.totalMembers ?? 0}
            <span className="text-sm font-normal text-zinc-400">
              {" "}
              / {activeCohort?.targetCapacity ?? 0}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400 truncate">
            {activeCohort?.name || "No active cohort"}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            <span>Acceptance Rate</span>
            <BarChart3 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {reports?.metrics.acceptanceRate ?? 0}%
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">Live admission ratio</p>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            <span>Certified Alumni</span>
            <Award className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-400">
            {reports?.metrics.certifiedCount ?? 0}
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">Credentialed graduates</p>
        </div>

        <div className="col-span-2 rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70 lg:col-span-1">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            <span>NDPR Consented</span>
            <ShieldCheck className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-sky-600 dark:text-sky-400">
            {reports?.metrics.ndprConsentedCount ?? 0}
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {reports?.metrics.marketingConsentedCount ?? 0} email opt-in
          </p>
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

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        {[
          { id: "cohorts" as AcademyTab, label: `Cohorts Lifecycle (${cohorts.length})`, icon: GraduationCap },
          { id: "form_builder" as AcademyTab, label: "Registration Form Builder (NDPR)", icon: Link2 },
          { id: "live_classes" as AcademyTab, label: `Live Classes & Materials (${sessions.length})`, icon: Video },
          { id: "roster" as AcademyTab, label: `Candidates & Alumni Log (${members.length})`, icon: Users },
          { id: "reports" as AcademyTab, label: "Academy Reports", icon: BarChart3 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-red-600 text-white shadow-sm"
                  : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: COHORTS LIFECYCLE */}
      {activeTab === "cohorts" && cohorts.length === 0 && (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center dark:border-zinc-700 dark:bg-zinc-900/50">
          <GraduationCap className="mx-auto h-8 w-8 text-red-500" />
          <h3 className="mt-3 text-base font-bold text-zinc-900 dark:text-white">
            No Academy Cohorts Yet
          </h3>
          <p className="mt-1 text-xs text-zinc-500">
            Click &ldquo;New Cohort&rdquo; above to launch a cohort, upload its E-Flier, and publish an NDPR-compliant registration link.
          </p>
        </div>
      )}
      {activeTab === "cohorts" && cohorts.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {cohorts.map((c) => {
            const slug = c.registrationSlug || c.formId || `dexta-clan-cohort-${c.cohortNumber}`;
            return (
              <div
                key={c.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70"
              >
                <div>
                  {c.eflierUrl && (
                    <div className="mb-3 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={c.eflierUrl}
                        alt={`${c.name} E-Flier`}
                        className="h-36 w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-red-500/10 px-2.5 py-0.5 text-[11px] font-bold text-red-600 dark:text-red-400">
                      Cohort {c.cohortNumber}
                    </span>
                    <span className="rounded-full border border-zinc-200 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-500 dark:border-zinc-700">
                      {c.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-base font-bold text-zinc-900 dark:text-white">
                    {c.name}
                  </h3>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {c.description || c.theme}
                  </p>

                  <div className="mt-4 grid grid-cols-4 gap-2 rounded-xl border border-zinc-100 bg-zinc-50 p-3 text-center text-xs dark:border-zinc-800 dark:bg-zinc-800/50">
                    <div>
                      <div className="font-bold text-zinc-900 dark:text-white">
                        {c.totalMembers || 0}
                      </div>
                      <div className="text-[10px] text-zinc-400">Total</div>
                    </div>
                    <div>
                      <div className="font-bold text-sky-600">{c.appliedCount || 0}</div>
                      <div className="text-[10px] text-zinc-400">Applied</div>
                    </div>
                    <div>
                      <div className="font-bold text-indigo-600">
                        {(c.enrolledCount || 0) + (c.attendedCount || 0)}
                      </div>
                      <div className="text-[10px] text-zinc-400">Active</div>
                    </div>
                    <div>
                      <div className="font-bold text-emerald-600">{c.certifiedCount || 0}</div>
                      <div className="text-[10px] text-zinc-400">Certified</div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyRegistrationLink(slug)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                    >
                      <Copy className="h-3 w-3" />
                      Reg Link
                    </button>
                    {c.adCampaignTag && (
                      <button
                        type="button"
                        onClick={() => copyRegistrationLink(slug, c.adCampaignTag)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                      >
                        <Sparkles className="h-3 w-3" />
                        Copy Ad Link
                      </button>
                    )}
                    <Link
                      href={`/events/${slug}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Open
                    </Link>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Link
                      href={`/certificates?cohortId=${encodeURIComponent(c.id)}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                    >
                      <Award className="h-3 w-3" />
                      Certificate Studio
                    </Link>
                    <button
                      type="button"
                      onClick={() => openCohortWizard(c)}
                      className="text-[11px] font-semibold text-zinc-600 hover:underline dark:text-zinc-300"
                    >
                      Edit / E-Flier
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBuilderCohortId(c.id);
                        setActiveTab("form_builder");
                      }}
                      className="text-[11px] font-semibold text-red-600 hover:underline"
                    >
                      Form Builder
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCohort(c)}
                      title="Delete cohort"
                      className="text-zinc-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: NDPR COHORT REGISTRATION FORM BUILDER */}
      {activeTab === "form_builder" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleSaveForm}
            className="space-y-4 rounded-2xl border border-zinc-200/80 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/70 lg:col-span-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                  Cohort Registration Form Builder (NDPR Compliant)
                </h2>
                <p className="text-xs text-zinc-500">
                  Submissions automatically enroll registrants into this cohort, sync consented contacts to Marketing, and send welcome emails.
                </p>
              </div>
              <select
                value={builderCohortId}
                onChange={(e) => setBuilderCohortId(e.target.value)}
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
              >
                {cohorts.map((c) => (
                  <option key={c.id} value={c.id}>
                    Cohort {c.cohortNumber}: {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Public URL Slug
                </label>
                <input
                  type="text"
                  value={formSlug}
                  onChange={(e) => setFormSlug(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Venue / Hybrid Link Label
                </label>
                <input
                  type="text"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Portal Headline
              </label>
              <input
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Cohort Overview &amp; Instructions
              </label>
              <textarea
                rows={2}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>

            <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-sky-700 dark:text-sky-400">
                <ShieldCheck className="h-4 w-4" />
                Mandatory NDPR Data Privacy &amp; Consent Notice
              </div>
              <textarea
                rows={3}
                value={formNdprNotice}
                onChange={(e) => setFormNdprNotice(e.target.value)}
                className="mt-2 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>

            {/* Custom Fields */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                Custom Registration &amp; Document Fields ({formFields.length})
              </div>
              {formFields.map((f, idx) => (
                <div
                  key={`${f.id}-${idx}`}
                  className="flex items-center justify-between rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800"
                >
                  <div>
                    <span className="font-semibold text-zinc-900 dark:text-white">
                      {f.label}
                    </span>{" "}
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] uppercase text-zinc-500 dark:bg-zinc-800">
                      {f.type}
                    </span>
                    {f.required && (
                      <span className="ml-1.5 text-[10px] font-semibold text-red-500">
                        Required
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFormFields((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-zinc-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

              <div className="grid grid-cols-1 gap-2 rounded-xl border border-dashed border-zinc-300 p-3 dark:border-zinc-700 sm:grid-cols-4">
                <input
                  type="text"
                  placeholder="Field label (e.g. Portfolio URL)"
                  value={newFieldLabel}
                  onChange={(e) => setNewFieldLabel(e.target.value)}
                  className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800 sm:col-span-2"
                />
                <select
                  value={newFieldType}
                  onChange={(e) =>
                    setNewFieldType(e.target.value as FormFieldDef["type"])
                  }
                  className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                >
                  <option value="text">Text</option>
                  <option value="select">Dropdown</option>
                  <option value="textarea">Paragraph</option>
                  <option value="checkbox">Consent Checkbox</option>
                  <option value="url">Document / Link</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddBuilderField}
                  className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-zinc-900"
                >
                  + Add Field
                </button>
                {newFieldType === "select" && (
                  <input
                    type="text"
                    placeholder="Comma-separated options (e.g. Luxury, Commercial, Land)"
                    value={newFieldOptions}
                    onChange={(e) => setNewFieldOptions(e.target.value)}
                    className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800 sm:col-span-4"
                  />
                )}
                <label className="flex items-center gap-2 text-[11px] text-zinc-500 sm:col-span-4">
                  <input
                    type="checkbox"
                    checked={newFieldRequired}
                    onChange={(e) => setNewFieldRequired(e.target.checked)}
                  />
                  Required field
                </label>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save &amp; Publish Registration Link
              </button>
            </div>
          </form>

          {/* Live Link Preview Card */}
          <div className="space-y-4 rounded-2xl border border-zinc-200/80 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/70">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
              Shareable Cohort Portal
            </h3>
            <p className="text-xs text-zinc-500">
              Share this link on social media, WhatsApp, or email campaigns. Every registration is NDPR-logged and synced automatically.
            </p>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 font-mono text-[11px] break-all dark:border-zinc-800 dark:bg-zinc-800">
              /events/{formSlug}
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => copyRegistrationLink(formSlug)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Registration URL
              </button>
              <Link
                href={`/events/${formSlug}`}
                target="_blank"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-zinc-900"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Preview Live Form
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LIVE CLASSES & MATERIALS */}
      {activeTab === "live_classes" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                Live Classes, Schedule &amp; Class Materials
              </h2>
              <p className="text-xs text-zinc-500">
                Schedule live masterclasses, attach slides/resources, and dispatch class invites to your cohort in one click.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSessionModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              <Plus className="h-4 w-4" />
              Schedule Live Class
            </button>
          </div>

          {sessions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 py-14 text-center text-xs text-zinc-500 dark:border-zinc-700">
              No live classes scheduled yet. Click &ldquo;Schedule Live Class&rdquo; above to add your first session.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold text-red-600">
                        {new Date(s.scheduledAt).toLocaleString()}
                      </span>
                      <h3 className="mt-1 text-sm font-bold text-zinc-900 dark:text-white">
                        {s.title}
                      </h3>
                      <p className="text-xs text-zinc-500">Instructor: {s.instructor}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {s.meetingUrl && (
                      <a
                        href={s.meetingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"
                      >
                        <Video className="h-3.5 w-3.5 text-red-500" />
                        Join Room
                      </a>
                    )}
                    {s.materialsUrl && (
                      <a
                        href={s.materialsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-sky-500" />
                        Class Materials
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEmailSubject(`Live Class & Materials: ${s.title}`);
                        setEmailMessage(
                          `You are invited to our upcoming live Dexta Clan session "${s.title}" scheduled for ${new Date(
                            s.scheduledAt
                          ).toLocaleString()} with ${s.instructor}.`
                        );
                        setEmailMeetingUrl(s.meetingUrl || "");
                        setEmailMaterialsUrl(s.materialsUrl || "");
                        setSelectedCohortId(s.cohortId);
                        setShowEmailModal(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-semibold text-white dark:bg-white dark:text-zinc-900"
                    >
                      <Send className="h-3 w-3" />
                      Email Class Invite &amp; Materials
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CANDIDATES & ALUMNI LOG */}
      {activeTab === "roster" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedCohortId}
                onChange={(e) => setSelectedCohortId(e.target.value)}
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
              >
                <option value="ALL">All Cohorts</option>
                {cohorts.map((c) => (
                  <option key={c.id} value={c.id}>
                    Cohort {c.cohortNumber}: {c.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
              >
                <option value="ALL">All Statuses</option>
                <option value="applied">Applied</option>
                <option value="selected">Selected</option>
                <option value="enrolled">Enrolled</option>
                <option value="attended">Attended</option>
                <option value="certified">Certified</option>
              </select>

              {availableBatches.length > 0 && (
                <select
                  value={batchFilter}
                  onChange={(e) => setBatchFilter(e.target.value)}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
                >
                  <option value="ALL">All Batches</option>
                  {availableBatches.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              )}

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, email, brokerage..."
                  className="rounded-xl border border-zinc-200 bg-white py-2 pl-8 pr-3 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEmailSubject("Dexta Clan Follow-Up & Class Materials");
                  setEmailMessage(
                    "Thank you for being part of Dexta Clan Executive Academy. Please find your follow-up notes and resources below."
                  );
                  setShowEmailModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <Mail className="h-3.5 w-3.5 text-sky-500" />
                Send Follow-Up Email ({selectedMemberIds.length || filteredMembers.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setCertBatchTitle(
                    selectedCohortId !== "ALL"
                      ? `${cohorts.find((c) => c.id === selectedCohortId)?.name || "Dexta Clan"} — Certificates`
                      : "Dexta Clan Graduation Certificates"
                  );
                  setShowCertModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Award className="h-3.5 w-3.5" />
                Issue Certificates ({selectedMemberIds.length || "Eligible"})
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50/70 text-[11px] uppercase text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800/40">
                <tr>
                  <th className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={
                        filteredMembers.length > 0 &&
                        selectedMemberIds.length === filteredMembers.length
                      }
                      onChange={(e) =>
                        setSelectedMemberIds(
                          e.target.checked ? filteredMembers.map((m) => m.id) : []
                        )
                      }
                    />
                  </th>
                  <th className="px-4 py-3">Participant</th>
                  <th className="px-4 py-3">Cohort / Batch</th>
                  <th className="px-4 py-3">Brokerage / Role</th>
                  <th className="px-4 py-3">NDPR Consent</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Certificate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-zinc-400">
                      No participants match this filter. Upload a completed cohort Excel/PDF or share your registration link.
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((m) => (
                    <tr key={m.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedMemberIds.includes(m.id)}
                          onChange={(e) =>
                            setSelectedMemberIds((prev) =>
                              e.target.checked
                                ? [...prev, m.id]
                                : prev.filter((id) => id !== m.id)
                            )
                          }
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-zinc-900 dark:text-white">
                          {m.fullName}
                        </div>
                        <div className="text-[11px] text-zinc-500">{m.email}</div>
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">
                        <div>{m.cohortName || `Cohort ${m.cohortNumber || ""}`}</div>
                        {m.batchName && (
                          <span className="inline-block rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                            {m.batchName}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-zinc-800 dark:text-zinc-200">{m.company || "—"}</div>
                        <div className="text-[11px] text-zinc-400">{m.jobTitle || m.specialization}</div>
                      </td>
                      <td className="px-4 py-3">
                        {m.ndprConsent ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">
                            NDPR ✓ {m.marketingConsent ? "• Email Opt-In" : ""}
                          </span>
                        ) : (
                          <span className="text-[11px] text-zinc-400">Legacy / Imported</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full border border-zinc-200 px-2.5 py-0.5 text-[10px] font-semibold uppercase dark:border-zinc-700">
                          {m.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                        {m.certificateNumber ? (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-zinc-900 dark:text-white">
                              {m.certificateNumber}
                            </div>
                            {m.certificateStatus && (
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                    m.certificateStatus === "SENT"
                                      ? "bg-emerald-500/10 text-emerald-600"
                                      : "bg-amber-500/10 text-amber-600"
                                  }`}
                                >
                                  {m.certificateStatus}
                                </span>
                                {m.certificateBatchId && (
                                  <Link
                                    href={`/certificates?batchId=${encodeURIComponent(
                                      m.certificateBatchId
                                    )}`}
                                    className="text-[10px] font-sans font-semibold text-red-600 hover:underline"
                                  >
                                    View Batch
                                  </Link>
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {lastCertBatchId && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs">
              <div className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
                <Award className="h-4 w-4" />
                Certificate batch is ready in Certificate Studio for PDF generation &amp; email dispatch.
              </div>
              <Link
                href={`/certificates?batchId=${encodeURIComponent(lastCertBatchId)}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-700"
              >
                Open in Certificate Studio →
              </Link>
            </div>
          )}

          {vaultDocs.length > 0 && (
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                    Encrypted Cohort Document Vault ({vaultDocs.length})
                  </h3>
                </div>
                <span className="text-[11px] text-zinc-400">
                  Protected &amp; checksummed archives
                </span>
              </div>
              <div className="mt-3 divide-y divide-zinc-100 text-xs dark:divide-zinc-800">
                {vaultDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <div className="font-semibold text-zinc-900 dark:text-white">
                        {doc.fileName}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        {doc.rowCount} participants • Uploaded by {doc.uploadedBy} •{" "}
                        {new Date(doc.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <a
                      href={`/api/clan/ingest?action=download&id=${encodeURIComponent(doc.id)}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Original
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: REPORTS */}
      {activeTab === "reports" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
              Cohort Performance Funnel
            </h3>
            <div className="mt-4 space-y-3">
              {(reports?.cohortPerformance || []).map((row: any) => (
                <div
                  key={row.cohortNumber}
                  className="flex items-center justify-between rounded-xl border border-zinc-100 p-3 text-xs dark:border-zinc-800"
                >
                  <div>
                    <div className="font-semibold text-zinc-900 dark:text-white">
                      Cohort {row.cohortNumber}: {row.cohortName}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Capacity {row.targetCapacity} • {row.cohortStatus}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-zinc-900 dark:text-white">
                      {row.totalApplicants} total
                    </div>
                    <div className="text-[11px] text-emerald-600">
                      {row.graduatedCount} certified
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
              Top Partner Brokerages &amp; Firms
            </h3>
            <div className="mt-4 space-y-2.5">
              {(reports?.topBrokerages || []).length === 0 ? (
                <p className="text-xs text-zinc-400">No brokerage data recorded yet.</p>
              ) : (
                reports?.topBrokerages.map((b) => (
                  <div
                    key={b.company}
                    className="flex items-center justify-between rounded-xl border border-zinc-100 px-3 py-2 text-xs dark:border-zinc-800"
                  >
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {b.company}
                    </span>
                    <span className="font-mono font-bold text-red-600">{b.count}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: 3-STEP GUIDED COHORT, E-FLIER & AD LAUNCH WIZARD */}
      {showCohortModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                  {editingCohortId
                    ? "Edit Cohort, E-Flier & Registration Portal"
                    : "Launch New Academy Cohort & Ad Portal"}
                </h3>
                <p className="text-xs text-zinc-500">
                  Step {wizardStep} of 3 —{" "}
                  {wizardStep === 1
                    ? "Cohort Identity & Schedule"
                    : wizardStep === 2
                    ? "E-Flier Upload & Ad Campaign Tracking"
                    : "Registration Link & NDPR Privacy Consent"}
                </p>
              </div>
              <button type="button" onClick={() => setShowCohortModal(false)}>
                <X className="h-4 w-4 text-zinc-400" />
              </button>
            </div>

            {/* Step Indicator */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                { step: 1 as const, label: "1. Identity & Dates" },
                { step: 2 as const, label: "2. E-Flier & Ads" },
                { step: 3 as const, label: "3. Link & NDPR" },
              ].map((s) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setWizardStep(s.step)}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    wizardStep === s.step
                      ? "bg-red-600 text-white"
                      : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleCreateCohort} className="mt-5 space-y-4">
              {wizardStep === 1 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Cohort #</label>
                      <input
                        type="number"
                        required
                        value={newCohortNumber}
                        onChange={(e) => setNewCohortNumber(e.target.value)}
                        className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Target Capacity</label>
                      <input
                        type="number"
                        value={newCohortCapacity}
                        onChange={(e) => setNewCohortCapacity(e.target.value)}
                        className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Status</label>
                      <select
                        value={newCohortStatus}
                        onChange={(e) => setNewCohortStatus(e.target.value)}
                        className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                      >
                        <option value="open">Open for Registration</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Cohort Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Cohort 5: Institutional Real Estate Mastery"
                      value={newCohortName}
                      onChange={(e) => setNewCohortName(e.target.value)}
                      className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Theme / Tagline</label>
                    <input
                      type="text"
                      placeholder="e.g. Real Estate Certification Masterclass 5.0"
                      value={newCohortTheme}
                      onChange={(e) => setNewCohortTheme(e.target.value)}
                      className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Program Overview</label>
                    <textarea
                      rows={2}
                      placeholder="Key modules, target audience, and outcomes..."
                      value={newCohortDescription}
                      onChange={(e) => setNewCohortDescription(e.target.value)}
                      className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Kickoff Date</label>
                      <input
                        type="date"
                        value={newCohortStart}
                        onChange={(e) => setNewCohortStart(e.target.value)}
                        className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">End Date</label>
                      <input
                        type="date"
                        value={newCohortEnd}
                        onChange={(e) => setNewCohortEnd(e.target.value)}
                        className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Graduation Date</label>
                      <input
                        type="date"
                        value={newCohortCertDate}
                        onChange={(e) => setNewCohortCertDate(e.target.value)}
                        className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                      />
                    </div>
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-800/40">
                    <div className="text-xs font-bold text-zinc-900 dark:text-white">
                      Cohort E-Flier &amp; Ad Banner
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      Upload your promotional E-Flier. It automatically displays as the hero banner when ad traffic clicks your registration link.
                    </p>
                    <label className="mt-3 flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-white p-5 text-center hover:border-red-500 dark:border-zinc-700 dark:bg-zinc-900">
                      <UploadCloud className="h-6 w-6 text-red-500" />
                      <span className="text-xs font-semibold">
                        {uploadingEflier
                          ? "Uploading E-Flier..."
                          : "Click to upload E-Flier (PNG, JPG, WebP, or PDF)"}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,.pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadEflier(f);
                        }}
                      />
                    </label>
                    {newCohortEflierUrl && (
                      <div className="mt-3 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-700">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={newCohortEflierUrl}
                          alt="Uploaded E-Flier preview"
                          className="max-h-44 w-full object-cover"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      Ad Campaign / UTM Tracking Tag
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. meta-cohort-5-lagos"
                      value={newCohortAdTag}
                      onChange={(e) => setNewCohortAdTag(e.target.value)}
                      className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div className="space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      Attached Public Registration Link Slug
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800">
                        /events/
                      </span>
                      <input
                        type="text"
                        required
                        value={newCohortSlug}
                        onChange={(e) => setNewCohortSlug(e.target.value)}
                        className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-800"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400">
                      This automatically creates &amp; links an active NDPR registration form with your uploaded E-Flier.
                    </p>
                  </div>

                  <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-400">
                      <ShieldCheck className="h-4 w-4" />
                      NDPR Data Privacy &amp; Marketing Consent Notice
                    </div>
                    <textarea
                      rows={3}
                      value={newCohortNdprNotice}
                      onChange={(e) => setNewCohortNdprNotice(e.target.value)}
                      className="mt-2 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-zinc-100 pt-4 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() =>
                    wizardStep > 1
                      ? setWizardStep((wizardStep - 1) as 1 | 2)
                      : setShowCohortModal(false)
                  }
                  className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold dark:border-zinc-700"
                >
                  {wizardStep > 1 ? "← Previous" : "Cancel"}
                </button>

                {wizardStep < 3 ? (
                  <button
                    type="button"
                    onClick={() => setWizardStep((wizardStep + 1) as 2 | 3)}
                    className="rounded-xl bg-zinc-900 px-5 py-2 text-xs font-semibold text-white dark:bg-white dark:text-zinc-900"
                  >
                    Next Step →
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save Cohort &amp; Publish Link
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EXCEL / PDF COHORT INGESTION */}
      {showIngestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                  Upload Completed Cohort Roster (Excel / CSV / PDF)
                </h3>
                <p className="text-xs text-zinc-500">
                  Extract participants from your completed cohort spreadsheet or PDF into the Dexta Clan Alumni Log.
                </p>
              </div>
              <button type="button" onClick={() => setShowIngestModal(false)}>
                <X className="h-4 w-4 text-zinc-400" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Assign to Cohort</label>
                <select
                  value={ingestCohortId}
                  onChange={(e) => setIngestCohortId(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                >
                  {cohorts.map((c) => (
                    <option key={c.id} value={c.id}>
                      Cohort {c.cohortNumber}: {c.name}
                    </option>
                  ))}
                  <option value="__NEW__">+ Create New Cohort from This File</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Default Status</label>
                <select
                  value={ingestStatus}
                  onChange={(e) => setIngestStatus(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                >
                  <option value="attended">Attended (Ready for Certificates)</option>
                  <option value="certified">Certified Alumni</option>
                  <option value="enrolled">Enrolled</option>
                </select>
              </div>
            </div>

            {(ingestCohortId === "__NEW__" || cohorts.length === 0) && (
              <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/50 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">Cohort #</label>
                  <input
                    type="number"
                    min="1"
                    value={ingestNewCohortNumber}
                    onChange={(e) => setIngestNewCohortNumber(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-semibold">
                    New Cohort Name (auto-created on import)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Dexta Clan Cohort 4"
                    value={ingestNewCohortName}
                    onChange={(e) => setIngestNewCohortName(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </div>
              </div>
            )}

            <label className="mt-4 flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 p-6 text-center hover:border-red-500 dark:border-zinc-700 dark:bg-zinc-800/40">
              <FileSpreadsheet className="h-6 w-6 text-red-500" />
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                {ingestFileName || "Click to upload Excel (.xlsx/.xls), CSV, or PDF roster"}
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleIngestFile(file);
                }}
              />
            </label>

            <label className="mt-3 flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={ingestSyncMarketing}
                onChange={(e) => setIngestSyncMarketing(e.target.checked)}
              />
              Also sync imported alumni to Email Marketing Audience for follow-ups
            </label>

            {ingestPreview.length > 0 && (
              <div className="mt-4 max-h-52 overflow-auto rounded-xl border border-zinc-200 text-xs dark:border-zinc-800">
                <table className="w-full text-left">
                  <thead className="bg-zinc-50 text-[11px] text-zinc-500 dark:bg-zinc-800">
                    <tr>
                      <th className="px-3 py-2">Full Name</th>
                      <th className="px-3 py-2">Email</th>
                      <th className="px-3 py-2">Batch / Phone</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {ingestPreview.slice(0, 50).map((r, i) => (
                      <tr key={i}>
                        <td className="px-3 py-1.5 font-medium">{r.fullName}</td>
                        <td className="px-3 py-1.5 text-zinc-500">{r.email}</td>
                        <td className="px-3 py-1.5 text-zinc-500">
                          {r.batchName || r.company || r.phone || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-5 flex items-center justify-between">
              <span className="text-xs text-zinc-500">
                {ingestPreview.length} rows ready to import
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowIngestModal(false)}
                  className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold dark:border-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || ingestPreview.length === 0}
                  onClick={handleCommitIngest}
                  className="rounded-xl bg-red-600 px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Import into Cohort Log
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SCHEDULE LIVE CLASS */}
      {showSessionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Schedule Live Class</h3>
              <button type="button" onClick={() => setShowSessionModal(false)}>
                <X className="h-4 w-4 text-zinc-400" />
              </button>
            </div>
            <form onSubmit={handleCreateSession} className="mt-4 space-y-3">
              <select
                value={sessionCohortId}
                onChange={(e) => setSessionCohortId(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              >
                {cohorts.map((c) => (
                  <option key={c.id} value={c.id}>
                    Cohort {c.cohortNumber}: {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Session Title (e.g. Module 1: High-Yield Closing)"
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
              <input
                type="text"
                placeholder="Instructor Name"
                value={sessionInstructor}
                onChange={(e) => setSessionInstructor(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
              <input
                type="datetime-local"
                required
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
              <input
                type="url"
                placeholder="Live Meeting Room URL"
                value={sessionMeetingUrl}
                onChange={(e) => setSessionMeetingUrl(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
              <input
                type="url"
                placeholder="Class Materials / Slides Link"
                value={sessionMaterialsUrl}
                onChange={(e) => setSessionMaterialsUrl(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSessionModal(false)}
                  className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold dark:border-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Save Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: FOLLOW-UP & CLASS MATERIALS EMAIL */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                Send Follow-Up &amp; Class Materials
              </h3>
              <button type="button" onClick={() => setShowEmailModal(false)}>
                <X className="h-4 w-4 text-zinc-400" />
              </button>
            </div>
            <form onSubmit={handleSendBroadcast} className="mt-4 space-y-3">
              <input
                type="text"
                required
                placeholder="Email Subject"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
              <textarea
                rows={4}
                required
                placeholder="Write your follow-up message..."
                value={emailMessage}
                onChange={(e) => setEmailMessage(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
              <input
                type="url"
                placeholder="Class Materials / Slides Link (optional)"
                value={emailMaterialsUrl}
                onChange={(e) => setEmailMaterialsUrl(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
              <input
                type="url"
                placeholder="Live Class Room Link (optional)"
                value={emailMeetingUrl}
                onChange={(e) => setEmailMeetingUrl(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
              <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={emailMarketingOnly}
                  onChange={(e) => setEmailMarketingOnly(e.target.checked)}
                />
                Respect NDPR email marketing opt-in preference
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEmailModal(false)}
                  className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold dark:border-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Send Email Broadcast
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ISSUE CERTIFICATES TO CERTIFICATE STUDIO */}
      {showCertModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                Issue Certificates via Certificate Studio
              </h3>
              <button type="button" onClick={() => setShowCertModal(false)}>
                <X className="h-4 w-4 text-zinc-400" />
              </button>
            </div>
            <form onSubmit={handleIssueCertificates} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Batch Title</label>
                <input
                  type="text"
                  required
                  value={certBatchTitle}
                  onChange={(e) => setCertBatchTitle(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Certificate Template
                </label>
                <select
                  value={certTemplateId}
                  onChange={(e) => setCertTemplateId(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                >
                  {certTemplates.length === 0 ? (
                    <option value="">Create a template in Certificate Studio first</option>
                  ) : (
                    certTemplates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCertModal(false)}
                  className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold dark:border-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || certTemplates.length === 0}
                  className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Generate Batch &amp; Mark Certified
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
