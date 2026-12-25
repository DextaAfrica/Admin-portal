"use client";

import * as React from "react";
import Link from "next/link";
import {
  Users,
  UserPlus,
  Calendar,
  FileCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Briefcase,
  Building2,
  Shield,
  Download,
  Eye,
  FileText,
  Search,
  Filter,
  RefreshCw,
  Phone,
  Mail,
  MapPin,
  AlertCircle,
  Banknote,
  Target,
  User,
  BarChart3,
  TrendingUp,
  Bell,
  FileSpreadsheet,
  Trash2,
  Upload,
  Sparkles,
  Edit3,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/utils";
import { CreateHrEmployeeSchema, formatZodError } from "@/lib/validation/schemas";
import { HrSelfServicePanel } from "@/components/hr/HrSelfServicePanel";
import { HrRecruitmentPanel } from "@/components/hr/HrRecruitmentPanel";
import { HrAttendanceLeavePanel } from "@/components/hr/HrAttendanceLeavePanel";
import { HrFormsHub } from "@/components/hr/HrFormsHub";
import { HrApprovalsQueuePanel } from "@/components/hr/HrApprovalsQueuePanel";
import { HrCelebrationsPanel } from "@/components/hr/HrCelebrationsPanel";
import { BIRTHDAY_MONTHS, formatBirthdayMonthDay } from "@/lib/hr/birthday";
import { DonutBreakdownChart } from "@/components/dashboard/DashboardCharts";
import { HrPayrollCompliancePanel } from "@/components/hr/HrPayrollCompliancePanel";
import { HrPerformanceRelationsPanel } from "@/components/hr/HrPerformanceRelationsPanel";
import { HrReportsPanel } from "@/components/hr/HrReportsPanel";

interface EmployeeDocument {
  id: string;
  title: string;
  category: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  verified: boolean;
  createdAt: string;
}

interface Employee {
  id: string;
  employeeNumber: string;
  fullName: string;
  workEmail: string;
  phone: string;
  department: string;
  jobTitle: string;
  employmentType: string;
  status: "ACTIVE" | "ONBOARDING" | "ON_LEAVE" | "PROBATION" | "OFFBOARDING";
  startDate: string;
  location: string;
  emergencyContact?: string | null;
  annualLeaveBalance: number;
  usedLeaveDays: number;
  notes?: string | null;
  documents: EmployeeDocument[];
}

interface LeaveRequest {
  id: string;
  userId: string;
  employeeName: string;
  department: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  handoverNotes?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  reviewerNotes?: string | null;
  reviewedBy?: { fullName: string; email: string } | null;
  reviewedAt?: string | null;
  createdAt: string;
}

const DEPARTMENTS = [
  "ALL",
  "Executive",
  "Engineering",
  "Architecture",
  "Operations",
  "Finance",
  "Legal",
  "HR",
  "IT",
];

export default function HrDashboardPage() {
  const { success: toastSuccess, error: toastError } = useToast();

  const [activeTab, setActiveTab] = React.useState<
    | "overview"
    | "self_service"
    | "recruitment"
    | "directory"
    | "attendance"
    | "leave"
    | "attendance_leave"
    | "payroll_compliance"
    | "performance_relations"
    | "documents"
    | "forms"
    | "approvals"
    | "celebrations"
    | "reports"
  >("overview");
  const [hrScope, setHrScope] = React.useState<any>(null);
  const [myProfile, setMyProfile] = React.useState<any>(null);
  const [selfServiceData, setSelfServiceData] = React.useState<any>(null);
  const [overviewMetrics, setOverviewMetrics] = React.useState<any>(null);
  const [employees, setEmployees] = React.useState<Employee[]>([]);
  const [leaves, setLeaves] = React.useState<LeaveRequest[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isAccessDenied, setIsAccessDenied] = React.useState(false);

  // Filters
  const [selectedDept, setSelectedDept] = React.useState("ALL");
  const [selectedStatus, setSelectedStatus] = React.useState("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");

  // Modals
  const [isOnboardOpen, setIsOnboardOpen] = React.useState(false);
  const [selectedEmployee, setSelectedEmployee] = React.useState<Employee | null>(null);
  const [editEmpOpen, setEditEmpOpen] = React.useState(false);
  const [editEmpForm, setEditEmpForm] = React.useState({
    fullName: "",
    department: "",
    jobTitle: "",
    dateOfBirth: "",
    startDate: "",
    monthlyGross: "",
    employmentCategory: "STAFF",
    bankName: "",
    bankAccountNumber: "",
    pfaName: "",
    pensionPin: "",
    taxId: "",
    annualRentPaid: "",
    annualLeaveBalance: "20",
  });
  const [savingEmpEdit, setSavingEmpEdit] = React.useState(false);
  const [docVaultFilter, setDocVaultFilter] = React.useState<
    "PENDING_HR_REVIEW" | "VERIFIED" | "REJECTED_REUPLOAD" | "ALL"
  >("PENDING_HR_REVIEW");
  const [bulkOnboardingOpen, setBulkOnboardingOpen] = React.useState(false);
  const [bulkOnlyIncomplete, setBulkOnlyIncomplete] = React.useState(true);
  const [sendingBulkOnboarding, setSendingBulkOnboarding] = React.useState(false);
  const [reviewLeave, setReviewLeave] = React.useState<LeaveRequest | null>(null);
  const [reviewerDecision, setReviewerDecision] = React.useState<"APPROVED" | "REJECTED">("APPROVED");
  const [reviewerNotes, setReviewerNotes] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = React.useState<{ id: string; title: string } | null>(null);
  const [confirmDeleteStaff, setConfirmDeleteStaff] = React.useState<Employee | null>(null);
  const [isDeletingHrItem, setIsDeletingHrItem] = React.useState(false);

  // Smart Document Import State
  const [isSmartImportOpen, setIsSmartImportOpen] = React.useState(false);
  const [extractingFile, setExtractingFile] = React.useState(false);
  const [importingRows, setImportingRows] = React.useState(false);
  const [extractedRows, setExtractedRows] = React.useState<any[]>([]);
  const [extractedFileName, setExtractedFileName] = React.useState("");

  // Onboard Form State
  const [onboardForm, setOnboardForm] = React.useState({
    fullName: "",
    workEmail: "",
    phone: "",
    department: "Operations",
    jobTitle: "",
    employmentType: "FULL_TIME",
    startDate: new Date().toISOString().split("T")[0],
    location: "Flat 6a, Block 28, Road 14, Lekki Peninsula Scheme II, Ajah, Lagos State",
    emergencyContact: "",
    notes: "",
  });
  const [onboardFieldErrors, setOnboardFieldErrors] = React.useState<Record<string, string>>({});

  const clearOnboardFieldError = (field: string) => {
    setOnboardFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const fetchData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const ovRes = await fetch("/api/hr/overview", { cache: "no-store" });
      if (ovRes.ok) {
        const ovData = await ovRes.json();
        setHrScope(ovData.scope || null);
        setMyProfile(ovData.myProfile || null);
        setSelfServiceData(ovData.selfService || null);
        setOverviewMetrics(ovData.metrics || null);

        const sc = ovData.scope;
        if (sc && !sc.isHr && !sc.isManagement && !sc.isFinance && !sc.isManager) {
          setActiveTab("self_service");
          setIsAccessDenied(false);
          setIsLoading(false);
          return;
        }
      }

      const [empRes, leaveRes] = await Promise.all([
        fetch(`/api/hr/employees?department=${selectedDept}&status=${selectedStatus}&search=${encodeURIComponent(searchQuery)}`),
        fetch("/api/hr/leaves"),
      ]);

      if (empRes.ok) {
        const empData = await empRes.json();
        setEmployees(empData.employees || []);
      }
      if (leaveRes.ok) {
        const leaveData = await leaveRes.json();
        setLeaves(leaveData.leaves || []);
      }
    } catch {
      toastError("Load Issue", "Could not synchronize HR records.");
    } finally {
      setIsLoading(false);
    }
  }, [selectedDept, selectedStatus, searchQuery, toastError]);

  React.useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Sync active tab with URL (?tab=...) and Sidebar dexta:switch-tab events
  React.useEffect(() => {
    const mapTabParam = (raw: string | null) => {
      if (!raw) return null;
      const normalized = raw.toLowerCase();
      if (normalized === "attendance") return "attendance";
      if (normalized === "leave") return "leave";
      if (normalized === "attendance_leave") return "attendance_leave";
      if (normalized === "payroll" || normalized === "payroll_compliance") return "payroll_compliance";
      if (normalized === "performance" || normalized === "performance_relations") return "performance_relations";
      if (
        normalized === "overview" ||
        normalized === "directory" ||
        normalized === "recruitment" ||
        normalized === "documents" ||
        normalized === "self_service" ||
        normalized === "reports"
      ) {
        return normalized;
      }
      return null;
    };

    const params = new URLSearchParams(window.location.search);
    const initial = mapTabParam(params.get("tab"));
    if (initial) setActiveTab(initial);

    const handleSwitchTab = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      const mapped = mapTabParam(detail);
      if (mapped) setActiveTab(mapped);
    };

    window.addEventListener("dexta:switch-tab", handleSwitchTab);
    return () => window.removeEventListener("dexta:switch-tab", handleSwitchTab);
  }, []);

  const handleOnboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const rawPayload = {
      fullName: onboardForm.fullName.trim(),
      workEmail: onboardForm.workEmail.trim(),
      phone: onboardForm.phone ? onboardForm.phone.trim() : undefined,
      department: onboardForm.department.trim(),
      jobTitle: onboardForm.jobTitle.trim(),
      employmentType: onboardForm.employmentType as any,
      status: "ACTIVE" as any,
      startDate: onboardForm.startDate,
      location: onboardForm.location.trim(),
      emergencyContact: onboardForm.emergencyContact ? onboardForm.emergencyContact.trim() : undefined,
      notes: onboardForm.notes ? onboardForm.notes.trim() : undefined,
    };

    const parsed = CreateHrEmployeeSchema.safeParse(rawPayload);
    if (!parsed.success) {
      const errResult = formatZodError(parsed.error);
      const errMap: Record<string, string> = {};
      for (const [k, v] of Object.entries(errResult.fieldErrors)) {
        errMap[k] = v[0];
      }
      setOnboardFieldErrors(errMap);
      toastError("Validation Error", errResult.error);
      return;
    }

    setOnboardFieldErrors({});
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/hr/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.fieldErrors) {
          const serverErrMap: Record<string, string> = {};
          for (const [k, v] of Object.entries(data.fieldErrors)) {
            serverErrMap[k] = Array.isArray(v) ? (v as string[])[0] : String(v);
          }
          setOnboardFieldErrors(serverErrMap);
        }
        throw new Error(data.error || "Failed to onboard employee");
      }

      toastSuccess("Colleague Onboarded", `${onboardForm.fullName} has been added to the internal HR directory.`);
      setIsOnboardOpen(false);
      setOnboardForm({
        fullName: "",
        workEmail: "",
        phone: "",
        department: "Operations",
        jobTitle: "",
        employmentType: "FULL_TIME",
        startDate: new Date().toISOString().split("T")[0],
        location: "Flat 6a, Block 28, Road 14, Lekki Peninsula Scheme II, Ajah, Lagos State",
        emergencyContact: "",
        notes: "",
      });
      fetchData();
    } catch (err: unknown) {
      toastError("Onboarding Error", err instanceof Error ? err.message : "Error onboarding employee");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLeaveDecision = async () => {
    if (!reviewLeave) return;
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/hr/leaves", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: reviewLeave.id,
          status: reviewerDecision,
          reviewerNotes,
        }),
      });

      if (!res.ok) throw new Error("Could not update leave decision");

      toastSuccess(
        reviewerDecision === "APPROVED" ? "Leave Approved" : "Leave Rejected",
        `Decision recorded for ${reviewLeave.employeeName}.`
      );
      setReviewLeave(null);
      setReviewerNotes("");
      fetchData();
    } catch (err: unknown) {
      toastError("Decision Error", err instanceof Error ? err.message : "Error saving decision");
    } finally {
      setIsSubmitting(false);
    }
  };

  const pendingLeavesCount = leaves.filter((l) => l.status === "PENDING").length;

  if (isAccessDenied) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <div className="w-full max-w-md p-8 rounded-3xl border border-red-200 dark:border-red-500/20 bg-white dark:bg-[#0D1017] shadow-xl text-center space-y-5 animate-fade-in">
          <div className="h-16 w-16 mx-auto rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 flex items-center justify-center text-[#ED2618]">
            <Shield className="h-8 w-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Departmental Access Restricted
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              The People &amp; HR Directorate manages confidential workforce records, personnel documents, and employee leaves. Access is strictly restricted to designated HR Officers and Executive Directors.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.06] text-xs text-slate-600 dark:text-slate-300 font-mono">
            Security Policy: ZERO_TRUST_RBAC_ENFORCED
          </div>
          <div className="pt-2">
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center w-full px-5 py-2.5 rounded-xl bg-[#ED2618] hover:bg-[#d01f12] text-white text-xs font-bold transition-all shadow-sm"
            >
              Return to Your Designated Workspace &rarr;
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-8 animate-fade-in">
      {/* Executive Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-white/10 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-red-200/80 dark:border-red-500/25 bg-red-50/80 dark:bg-red-500/10 px-3 py-1 mb-2">
            <span className="h-2 w-2 rounded-full bg-[#ED2618]" />
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#ED2618] dark:text-red-400">
              {hrScope?.isHrAssistant ? "HR Assistant Operations Desk" : "Human Resources Management Hub"}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            {hrScope?.dashboardTitle || "People, Culture & Internal Operations"}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            {hrScope?.dashboardSubtitle ||
              "Centralized staff directory, time-off approvals, and internal contract vault — eliminating scattered spreadsheets and external files."}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setActiveTab("self_service")}
            leftIcon={<User className="h-3.5 w-3.5" />}
          >
            My Profile &amp; Leave
          </Button>

          <Button
            size="sm"
            variant="secondary"
            onClick={() => fetchData()}
            leftIcon={<RefreshCw className={isLoading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />}
          >
            Refresh
          </Button>

          {(hrScope?.isHr || hrScope?.isManagement) && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setExtractedRows([]);
                setExtractedFileName("");
                setIsSmartImportOpen(true);
              }}
              leftIcon={<Upload className="h-3.5 w-3.5" />}
            >
              Import PDF / Excel
            </Button>
          )}

          <Button
            size="sm"
            variant="primary"
            onClick={() => setIsOnboardOpen(true)}
            leftIcon={<UserPlus className="h-4 w-4" />}
          >
            + Add Employee
          </Button>
        </div>
      </div>

      {/* Navigation Tabs (6 Clean Executive HR Hubs) */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 dark:border-white/10 pb-2.5">
        {(hrScope?.isHr || hrScope?.isManagement || hrScope?.isManager || hrScope?.isFinance) && (
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer shrink-0 ${
              activeTab === "overview"
                ? "bg-[#ED2618] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Overview</span>
          </button>
        )}

        {(hrScope?.isHr || hrScope?.isManagement || hrScope?.isManager) && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab("directory")}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer shrink-0 ${
                activeTab === "directory" || activeTab === "documents" || activeTab === "celebrations"
                  ? "bg-[#ED2618] text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>People ({employees.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("attendance_leave")}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer shrink-0 relative ${
                activeTab === "attendance_leave" ||
                activeTab === "attendance" ||
                activeTab === "leave" ||
                activeTab === "forms"
                  ? "bg-[#ED2618] text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Leave &amp; Attendance</span>
              {(overviewMetrics?.pendingLeaves ?? pendingLeavesCount) > 0 && (
                <span className="rounded-full bg-white/20 px-1.5 py-0.2 text-[10px] font-extrabold">
                  {overviewMetrics?.pendingLeaves ?? pendingLeavesCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("recruitment")}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer shrink-0 ${
                activeTab === "recruitment" || activeTab === "performance_relations"
                  ? "bg-[#ED2618] text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Hiring &amp; Reviews</span>
            </button>
          </>
        )}

        {(hrScope?.canRunPayroll || hrScope?.isHr || hrScope?.isManagement || hrScope?.isFinance || hrScope?.isSuperAdmin) && (
          <button
            type="button"
            onClick={() => setActiveTab("payroll_compliance")}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer shrink-0 ${
              activeTab === "payroll_compliance"
                ? "bg-[#ED2618] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
            }`}
          >
            <Banknote className="h-3.5 w-3.5" />
            <span>Payroll</span>
          </button>
        )}

        {(hrScope?.isHr || hrScope?.isManagement || hrScope?.isFinance || hrScope?.isSuperAdmin) && (
          <button
            type="button"
            onClick={() => setActiveTab("approvals")}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer shrink-0 ${
              activeTab === "approvals" || activeTab === "reports"
                ? "bg-[#ED2618] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            <span>{hrScope?.isHrAssistant ? "My Queue & Reports" : "Approvals & Reports"}</span>
          </button>
        )}
      </div>

      {/* Sub-navigation pills for grouped hubs */}
      {(activeTab === "directory" || activeTab === "documents" || activeTab === "celebrations") && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("directory")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === "directory"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
            }`}
          >
            Staff Directory
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("documents")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === "documents"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
            }`}
          >
            Vault Documents
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("celebrations")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === "celebrations"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
            }`}
          >
            Birthdays &amp; Milestones
          </button>
          {(hrScope?.isHr || hrScope?.isManagement || hrScope?.isSuperAdmin) && (
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBulkOnboardingOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#ED2618] text-white hover:bg-red-700 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                Bulk Send Onboarding Links
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await fetch("/api/hr/onboarding-link", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "send_reminders" }),
                    });
                    const d = await res.json();
                    if (!res.ok) {
                      toastError("Reminder Error", d.error || "Could not send onboarding reminders.");
                      return;
                    }
                    toastSuccess(
                      "Onboarding Reminders Sent",
                      d.remindedCount > 0
                        ? `Emailed ${d.remindedCount} staff member(s) with incomplete onboarding.`
                        : "All active onboarding staff have completed their required steps."
                    );
                  } catch {
                    toastError("Reminder Error", "Network error while sending onboarding reminders.");
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#ED2618]/10 text-[#ED2618] hover:bg-[#ED2618]/20 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                Send Onboarding Reminders
              </button>
            </div>
          )}
        </div>
      )}

      {(activeTab === "attendance_leave" || activeTab === "attendance" || activeTab === "leave" || activeTab === "forms") && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("attendance_leave")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === "attendance_leave" || activeTab === "attendance" || activeTab === "leave"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
            }`}
          >
            Leave Controller &amp; Attendance
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("forms")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === "forms"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
            }`}
          >
            Digital HR Forms (Leave / Guarantor / Training)
          </button>
        </div>
      )}

      {(activeTab === "recruitment" || activeTab === "performance_relations") && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("recruitment")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === "recruitment"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
            }`}
          >
            Hiring &amp; Requisitions
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("performance_relations")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === "performance_relations"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
            }`}
          >
            Reviews, Training &amp; Relations
          </button>
        </div>
      )}

      {(activeTab === "approvals" || activeTab === "reports") && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("approvals")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === "approvals"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
            }`}
          >
            {hrScope?.isHrAssistant ? "My Queued Requests" : "HR Approvals Queue"}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("reports")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === "reports"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
            }`}
          >
            HR Reports &amp; Exports
          </button>
        </div>
      )}

      {/* HR ASSISTANT GOVERNANCE NOTICE */}
      {hrScope?.isHrAssistant && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 dark:bg-amber-500/10 dark:border-amber-500/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <span>
            <strong>HR Assistant Desk:</strong> Any staff onboarding, profile edits, leave approvals, payroll submissions, or form reviews you initiate are automatically routed to the <strong>HR Manager Approval Queue</strong> before concluding.
          </span>
          <button
            type="button"
            onClick={() => setActiveTab("approvals")}
            className="self-start sm:self-center px-3 py-1 rounded-lg bg-amber-600 text-white font-bold text-[11px] hover:bg-amber-700 shrink-0 cursor-pointer"
          >
            View My Queue
          </button>
        </div>
      )}

      {/* OVERVIEW HOME TAB (LeadStack-style Simple Action Hub) */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Executive HR Welcome Strip */}
          <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-gradient-to-br from-white via-slate-50/80 to-red-50/40 dark:from-[#121318] dark:via-[#121318] dark:to-[#1d1115] p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 rounded-full bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 px-3 py-1 text-[11px] font-bold text-[#ED2618]">
                <span>People &amp; Culture Workspace</span>
                <span>&bull;</span>
                <span>{new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white">
                {myProfile?.fullName ? `Welcome back, ${myProfile.fullName.split(" ")[0]}` : "Welcome to People & HR"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl">
                Manage your team directory, approve time off, run Naira payroll schedules, and keep staff records organized in one place.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setActiveTab("directory")}
                leftIcon={<Users className="h-3.5 w-3.5" />}
              >
                View People ({employees.length})
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => setIsOnboardOpen(true)}
                leftIcon={<UserPlus className="h-4 w-4" />}
              >
                + Add Employee
              </Button>
            </div>
          </div>

          {/* Quick Actions Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setIsOnboardOpen(true)}
              className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] hover:border-[#ED2618] text-left transition-all cursor-pointer group"
            >
              <div className="h-9 w-9 rounded-xl bg-red-50 dark:bg-red-500/10 text-[#ED2618] flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform">
                <UserPlus className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">Add Employee</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Onboard new staff profile</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("leave")}
              className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] hover:border-[#ED2618] text-left transition-all cursor-pointer group"
            >
              <div className="h-9 w-9 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform">
                <Calendar className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">Leave Management</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Review requests &amp; calendar</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("recruitment")}
              className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] hover:border-[#ED2618] text-left transition-all cursor-pointer group"
            >
              <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform">
                <Briefcase className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">Hire &amp; Screen</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Manage jobs &amp; candidates</p>
            </button>

            {hrScope?.canRunPayroll ? (
              <button
                type="button"
                onClick={() => setActiveTab("payroll_compliance")}
                className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] hover:border-[#ED2618] text-left transition-all cursor-pointer group"
              >
                <div className="h-9 w-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform">
                  <Banknote className="h-4 w-4" />
                </div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">Run Payroll</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Salaries &amp; statutory filings</p>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab("documents")}
                className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] hover:border-[#ED2618] text-left transition-all cursor-pointer group"
              >
                <div className="h-9 w-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform">
                  <FileCheck className="h-4 w-4" />
                </div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">Document Vault</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Verify IDs &amp; contracts</p>
              </button>
            )}
          </div>

          {/* 4 Clean Summary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">Total Staff</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-50 dark:bg-red-500/10 text-[#ED2618]">
                  <Users className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {employees.length}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">Active company directory</p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">Present Today</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {overviewMetrics?.presentToday ?? employees.filter((e) => e.status === "ACTIVE").length}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">Checked in &amp; active</p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">Pending Leave</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-50 dark:bg-red-500/10 text-[#ED2618]">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-bold text-[#ED2618] dark:text-red-400 tabular-nums">
                {overviewMetrics?.pendingLeaves ?? pendingLeavesCount}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">Requests awaiting action</p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">Files Verified</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600">
                  <FileCheck className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {employees.length === 0
                  ? "0%"
                  : `${Math.round(
                      (employees.filter((e) => (e.documents?.length || 0) > 0).length / employees.length) * 100
                    )}%`}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">Staff contracts uploaded</p>
            </div>
          </div>

          {/* Live HR Analytics Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <DonutBreakdownChart
              title="Workforce by Department"
              subtitle="Live headcount distribution across Dexta Africa divisions"
              centerLabel="STAFF"
              centerValue={String(employees.length)}
              segments={(() => {
                const palette = ["#ED2618", "#2563EB", "#059669", "#D97706", "#7C3AED", "#0891B2"];
                const counts = new Map<string, number>();
                for (const e of employees) {
                  counts.set(e.department || "Other", (counts.get(e.department || "Other") || 0) + 1);
                }
                return Array.from(counts.entries()).map(([dept, count], idx) => ({
                  label: dept,
                  value: count,
                  color: palette[idx % palette.length],
                  displayValue: `${count} staff`,
                }));
              })()}
            />
            <DonutBreakdownChart
              title="Employment & Leave Posture"
              subtitle="Active workforce status & leave utilization"
              centerLabel="ACTIVE"
              centerValue={String(employees.filter((e) => e.status === "ACTIVE").length)}
              segments={[
                {
                  label: "Active Staff",
                  value: employees.filter((e) => e.status === "ACTIVE").length,
                  color: "#059669",
                },
                {
                  label: "On Probation / Onboarding",
                  value: employees.filter((e) => e.status === "PROBATION" || e.status === "ONBOARDING").length,
                  color: "#D97706",
                },
                {
                  label: "On Leave",
                  value: employees.filter((e) => e.status === "ON_LEAVE").length,
                  color: "#2563EB",
                },
                {
                  label: "Pending Leave Requests",
                  value: leaves.filter((l) => l.status !== "APPROVED" && l.status !== "REJECTED").length,
                  color: "#ED2618",
                },
              ]}
            />
          </div>

          {/* Alerts & Visual Insights */}
          {overviewMetrics && (
            <div className="space-y-4">
              {(overviewMetrics.probationDueCount > 0 ||
                overviewMetrics.upcomingCompliance > 0 ||
                overviewMetrics.pendingLeaves > 0 ||
                overviewMetrics.pendingPayroll > 0) && (
                <div className="rounded-2xl border border-amber-200/80 dark:border-amber-500/20 bg-amber-50/70 dark:bg-amber-500/5 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="h-8 w-8 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <Bell className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                        Needs Your Attention
                      </p>
                      <p className="text-xs text-amber-900/80 dark:text-amber-200/80 mt-0.5">
                        {overviewMetrics.probationDueCount > 0 && `${overviewMetrics.probationDueCount} probation confirmation(s) due soon. `}
                        {overviewMetrics.upcomingCompliance > 0 && `${overviewMetrics.upcomingCompliance} compliance item(s) due. `}
                        {overviewMetrics.pendingLeaves > 0 && `${overviewMetrics.pendingLeaves} leave request(s) waiting. `}
                        {overviewMetrics.pendingPayroll > 0 && `${overviewMetrics.pendingPayroll} payroll run(s) in progress.`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {overviewMetrics.pendingLeaves > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab("attendance_leave")}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#121318] border border-amber-200 dark:border-amber-500/30 text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100/60 transition-colors cursor-pointer"
                      >
                        Review Leaves &rarr;
                      </button>
                    )}
                    {hrScope?.canRunPayroll && (overviewMetrics.upcomingCompliance > 0 || overviewMetrics.pendingPayroll > 0) && (
                      <button
                        type="button"
                        onClick={() => setActiveTab("payroll_compliance")}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#121318] border border-amber-200 dark:border-amber-500/30 text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100/60 transition-colors cursor-pointer"
                      >
                        Open Payroll &rarr;
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* Department Headcount Bar Chart */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                      <BarChart3 className="h-3.5 w-3.5 text-[#ED2618]" />
                      Team by Department
                    </p>
                  </div>
                  <div className="space-y-2.5">
                    {(overviewMetrics.departmentBreakdown || []).slice(0, 5).map((item: any) => {
                      const maxVal = Math.max(1, ...(overviewMetrics.departmentBreakdown || []).map((d: any) => d.count));
                      const pct = Math.round((item.count / maxVal) * 100);
                      return (
                        <div key={item.department} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-slate-600 dark:text-slate-300 truncate">{item.department}</span>
                            <span className="font-bold text-slate-900 dark:text-white tabular-nums">{item.count}</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                            <div className="h-full rounded-full bg-[#ED2618] transition-all" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                    {(!overviewMetrics.departmentBreakdown || overviewMetrics.departmentBreakdown.length === 0) && (
                      <p className="text-xs text-slate-400 py-4 text-center">Add employees to see team breakdown.</p>
                    )}
                  </div>
                </div>

                {/* Today's Attendance Breakdown */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-emerald-600" />
                      Attendance Today
                    </p>
                    <span className="text-[10px] font-semibold text-slate-400">{overviewMetrics.presentToday || 0} In</span>
                  </div>
                  <div className="space-y-2.5">
                    {(overviewMetrics.attendanceBreakdown || []).map((item: any) => {
                      const totalAtt = Math.max(1, overviewMetrics.activeEmployees || 1);
                      const pct = Math.min(100, Math.round((item.count / totalAtt) * 100));
                      const barColor =
                        item.status === "PRESENT"
                          ? "bg-emerald-500"
                          : item.status === "LATE"
                            ? "bg-amber-500"
                            : item.status === "REMOTE"
                              ? "bg-blue-500"
                              : "bg-slate-400";
                      return (
                        <div key={item.status} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-slate-600 dark:text-slate-300">{item.status}</span>
                            <span className="font-bold text-slate-900 dark:text-white tabular-nums">{item.count}</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                            <div className={`h-full rounded-full ${barColor} transition-all`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recruitment Funnel */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                      <Briefcase className="h-3.5 w-3.5 text-blue-600" />
                      Hiring Pipeline
                    </p>
                    <span className="text-[10px] font-semibold text-slate-400">{overviewMetrics.openCandidates || 0} Active</span>
                  </div>
                  <div className="space-y-2">
                    {(overviewMetrics.recruitmentFunnel || []).slice(0, 5).map((item: any) => {
                      const maxStage = Math.max(1, ...(overviewMetrics.recruitmentFunnel || []).map((s: any) => s.count));
                      const pct = Math.round((item.count / maxStage) * 100);
                      return (
                        <div key={item.stage} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-slate-600 dark:text-slate-300">{item.stage}</span>
                            <span className="font-bold text-slate-900 dark:text-white tabular-nums">{item.count}</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                            <div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Leave Distribution & Payroll Trend */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5 text-violet-600" />
                      {hrScope?.canRunPayroll ? "Payroll & Leave Pulse" : "Leave Summary"}
                    </p>
                  </div>
                  {hrScope?.canRunPayroll && overviewMetrics.payrollTrend && overviewMetrics.payrollTrend.length > 0 ? (
                    <div className="space-y-2.5">
                      {overviewMetrics.payrollTrend.slice(-4).map((run: any) => {
                        const maxNet = Math.max(1, ...overviewMetrics.payrollTrend.map((r: any) => r.totalNet || 1));
                        const pct = Math.round(((run.totalNet || 0) / maxNet) * 100);
                        return (
                          <div key={run.period} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-medium text-slate-600 dark:text-slate-300">{run.period}</span>
                              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                                ₦{Number(run.totalNet || 0).toLocaleString()}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                              <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {(overviewMetrics.leaveByCategory || []).slice(0, 4).map((l: any) => {
                        const maxL = Math.max(1, ...(overviewMetrics.leaveByCategory || []).map((x: any) => x.count));
                        const pct = Math.round((l.count / maxL) * 100);
                        return (
                          <div key={l.category} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-medium text-slate-600 dark:text-slate-300">{l.category}</span>
                              <span className="font-bold text-slate-900 dark:text-white tabular-nums">{l.count}</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                              <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                      {(!overviewMetrics.leaveByCategory || overviewMetrics.leaveByCategory.length === 0) && (
                        <p className="text-xs text-slate-400 py-4 text-center">No leave activity yet.</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SELF-SERVICE PANEL */}
      {activeTab === "self_service" && (
        <HrSelfServicePanel
          myProfile={myProfile}
          selfService={selfServiceData}
          onRefresh={fetchData}
        />
      )}

      {/* RECRUITMENT & MANPOWER */}
      {activeTab === "recruitment" && (
        <HrRecruitmentPanel scope={hrScope} onRefreshOverview={fetchData} />
      )}

      {/* STANDALONE ATTENDANCE */}
      {activeTab === "attendance" && (
        <HrAttendanceLeavePanel scope={hrScope} onRefreshOverview={fetchData} mode="attendance" />
      )}

      {/* STANDALONE LEAVE MANAGEMENT */}
      {activeTab === "leave" && (
        <HrAttendanceLeavePanel scope={hrScope} onRefreshOverview={fetchData} mode="leave" />
      )}

      {/* COMBINED FALLBACK */}
      {activeTab === "attendance_leave" && (
        <HrAttendanceLeavePanel scope={hrScope} onRefreshOverview={fetchData} mode="all" />
      )}

      {/* PAYROLL & COMPLIANCE */}
      {activeTab === "payroll_compliance" && (
        <HrPayrollCompliancePanel scope={hrScope} onRefreshOverview={fetchData} />
      )}

      {/* PERFORMANCE, TRAINING, RELATIONS & EXIT */}
      {activeTab === "performance_relations" && (
        <HrPerformanceRelationsPanel
          scope={hrScope}
          employees={employees}
          onRefreshOverview={fetchData}
        />
      )}

      {/* REPORTS & MANAGEMENT EXPORTS */}
      {activeTab === "reports" && <HrReportsPanel scope={hrScope} />}

      {/* DIGITAL HR FORMS HUB */}
      {activeTab === "forms" && <HrFormsHub scope={hrScope} employees={employees} />}

      {/* HR MANAGER APPROVALS & HR ASSISTANT QUEUE */}
      {activeTab === "approvals" && (
        <HrApprovalsQueuePanel scope={hrScope} onRefreshOverview={fetchData} />
      )}

      {/* BIRTHDAYS & WORK ANNIVERSARIES */}
      {activeTab === "celebrations" && <HrCelebrationsPanel scope={hrScope} />}

      {/* TAB 1: STAFF DIRECTORY */}
      {activeTab === "directory" && (
        <div className="space-y-4">
          {/* Search & Department Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              {DEPARTMENTS.map((dept) => (
                <button
                  key={dept}
                  type="button"
                  onClick={() => setSelectedDept(dept)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    selectedDept === dept
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:border-[#ED2618]/50"
                  }`}
                >
                  {dept}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by name, role, ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121318] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
              />
            </div>
          </div>

          {/* Directory Table or Friendly Empty State */}
          {employees.length === 0 && !isLoading ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-white/10 bg-white dark:bg-[#121318] p-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-500/10 text-[#ED2618] mb-3">
                <Users className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-slate-950 dark:text-white">
                {searchQuery || selectedDept !== "ALL"
                  ? "No matching staff members found"
                  : "No employees added yet"}
              </h3>
              <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                {searchQuery || selectedDept !== "ALL"
                  ? "Try clearing your search or switching back to All departments."
                  : "Add your first team member to start managing profiles, leave balances, and onboarding documents."}
              </p>
              <div className="mt-5 flex items-center justify-center gap-2.5">
                {searchQuery || selectedDept !== "ALL" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedDept("ALL");
                    }}
                  >
                    Clear Filters
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => setIsOnboardOpen(true)}
                    leftIcon={<UserPlus className="h-4 w-4" />}
                  >
                    + Add Employee
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[750px] text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] text-slate-500 font-bold">
                  <tr>
                    <th className="px-5 py-3.5">Staff Member</th>
                    <th className="px-5 py-3.5">Department &amp; Title</th>
                    <th className="px-5 py-3.5">Employment</th>
                    <th className="px-5 py-3.5">Leave Balance</th>
                    <th className="px-5 py-3.5">Internal Vault</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                  {employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50 dark:bg-red-500/15 text-[#ED2618] font-bold text-xs border border-red-200/60 dark:border-red-500/20">
                            {emp.fullName.charAt(0)}
                          </div>
                          <div>
                            <p className="font-bold text-slate-950 dark:text-white">{emp.fullName}</p>
                            <p className="text-[11px] text-slate-500">{emp.employeeNumber} • {emp.workEmail}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900 dark:text-white">{emp.jobTitle}</p>
                        <p className="text-[11px] text-slate-500">{emp.department}</p>
                      </td>

                      <td className="px-5 py-4">
                        <Badge variant={emp.status === "ACTIVE" ? "success" : emp.status === "ON_LEAVE" ? "warning" : "default"}>
                          {emp.status.replace("_", " ")}
                        </Badge>
                      </td>

                      <td className="px-5 py-4">
                        <div className="space-y-1">
                          <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                            {emp.annualLeaveBalance - emp.usedLeaveDays} Days Left
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {emp.usedLeaveDays} used of {emp.annualLeaveBalance}
                          </p>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          <FileText className="h-3 w-3 text-[#ED2618]" />
                          <span>{emp.documents?.length || 0} Records</span>
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => setSelectedEmployee(emp)}
                          leftIcon={<Eye className="h-3.5 w-3.5" />}
                        >
                          Profile &amp; Vault
                        </Button>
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

      {/* TAB 3: INTERNAL DOCUMENT VAULT */}
      {activeTab === "documents" && (() => {
        const allVaultDocs = employees.flatMap((emp) =>
          (emp.documents || []).map((doc) => ({ emp, doc }))
        );
        const getDocStatus = (d: any) => d.verificationStatus || "VERIFIED";
        const pendingCount = allVaultDocs.filter(({ doc }) => getDocStatus(doc) === "PENDING_HR_REVIEW").length;
        const verifiedCount = allVaultDocs.filter(({ doc }) => getDocStatus(doc) === "VERIFIED").length;
        const rejectedCount = allVaultDocs.filter(({ doc }) => getDocStatus(doc) === "REJECTED_REUPLOAD").length;
        const visibleVaultDocs =
          docVaultFilter === "ALL"
            ? allVaultDocs
            : allVaultDocs.filter(({ doc }) => getDocStatus(doc) === docVaultFilter);

        return (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Internal Staff Records &amp; Contracts Vault
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Review incoming encrypted documents. Verified or rejected items move automatically out of the Pending Scan queue.
              </p>
            </div>
            <div className="inline-flex flex-wrap rounded-xl bg-slate-100 dark:bg-white/[0.05] p-1 gap-1">
              {[
                { id: "PENDING_HR_REVIEW", label: `Pending Scan (${pendingCount})` },
                { id: "VERIFIED", label: `Verified Vault (${verifiedCount})` },
                { id: "REJECTED_REUPLOAD", label: `Re-upload Required (${rejectedCount})` },
                { id: "ALL", label: `All (${allVaultDocs.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDocVaultFilter(t.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    docVaultFilter === t.id
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {visibleVaultDocs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#121318] p-8 text-center text-xs text-slate-500">
              No documents in this queue. Switch tabs above to view Verified Vault or Re-upload Required records.
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleVaultDocs.map(({ emp, doc }) => {
              const docStatus = getDocStatus(doc);
              return (
                <div
                  key={doc.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#121318] p-5 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 dark:bg-red-500/10 text-[#ED2618]">
                      <FileText className="h-5 w-5" />
                    </div>
                    <Badge
                      variant={
                        docStatus === "REJECTED_REUPLOAD"
                          ? "danger"
                          : docStatus === "PENDING_HR_REVIEW"
                            ? "warning"
                            : "success"
                      }
                      className="text-[10px]"
                    >
                      {docStatus === "REJECTED_REUPLOAD"
                        ? "Re-upload Required"
                        : docStatus === "PENDING_HR_REVIEW"
                          ? "Pending HR Scan"
                          : "Verified Vault"}
                    </Badge>
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-slate-950 dark:text-white line-clamp-1" title={doc.title}>
                      {doc.title}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Colleague: <strong className="text-slate-800 dark:text-slate-200">{emp.fullName}</strong>
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Category: {doc.category.replace("_", " ")} • Added {formatDate(doc.createdAt)}
                    </p>
                    {(doc as any).sha256Hash && (
                      <p className="text-[10px] font-mono text-slate-400 truncate mt-0.5" title={(doc as any).sha256Hash}>
                        SHA256: {(doc as any).sha256Hash.slice(0, 16)}...
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <a
                      href={doc.fileUrl?.startsWith("vault://") ? `/api/hr/documents/${doc.id}/download` : doc.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#ED2618] hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Inspect File</span>
                    </a>
                    {(hrScope?.isHr || hrScope?.isManagement || hrScope?.isSuperAdmin) && (
                      <div className="flex items-center gap-1.5">
                        {docStatus === "PENDING_HR_REVIEW" && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await fetch("/api/hr/documents", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ id: doc.id, verificationStatus: "VERIFIED" }),
                                });
                                if (res.ok) {
                                  toastSuccess("Document Verified", `${doc.title} moved to Verified Vault.`);
                                  fetchData();
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 cursor-pointer"
                            >
                              Verify
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await fetch("/api/hr/documents", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    id: doc.id,
                                    verificationStatus: "REJECTED_REUPLOAD",
                                    scanNotes: "Document unreadable or incomplete. Please upload a clearer scan.",
                                  }),
                                });
                                if (res.ok) {
                                  toastSuccess("Re-upload Requested", `Moved to Re-upload Required & notified ${emp.fullName}.`);
                                  fetchData();
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 text-[11px] font-bold hover:bg-red-50 cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {docStatus === "REJECTED_REUPLOAD" && (
                          <span className="text-[11px] font-semibold text-amber-600">
                            Awaiting Employee Re-upload
                          </span>
                        )}
                        {docStatus === "VERIFIED" && (
                          <span className="text-[11px] font-semibold text-emerald-600">
                            Verified &amp; Locked
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
        );
      })()}

      {/* MODAL: ONBOARD NEW COLLEAGUE */}
      <Modal
        isOpen={isOnboardOpen}
        onClose={() => setIsOnboardOpen(false)}
        title="Onboard New Team Member"
        description="Register an employee profile into the internal HR directory and document vault."
        maxWidth="3xl"
      >
        <form onSubmit={handleOnboardSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Full Name"
              placeholder="e.g. Employee Full Name"
              value={onboardForm.fullName}
              error={onboardFieldErrors.fullName}
              onChange={(e) => {
                setOnboardForm({ ...onboardForm, fullName: e.target.value });
                clearOnboardFieldError("fullName");
              }}
              required
            />
            <Input
              label="Official Work Email"
              type="email"
              placeholder="staff@dextaafrica.com"
              value={onboardForm.workEmail}
              error={onboardFieldErrors.workEmail}
              onChange={(e) => {
                setOnboardForm({ ...onboardForm, workEmail: e.target.value });
                clearOnboardFieldError("workEmail");
              }}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Department
              </label>
              <select
                value={onboardForm.department}
                onChange={(e) => {
                  setOnboardForm({ ...onboardForm, department: e.target.value });
                  clearOnboardFieldError("department");
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121217] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
              >
                {DEPARTMENTS.filter((d) => d !== "ALL").map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              {onboardFieldErrors.department && <p className="text-xs font-medium text-red-500">{onboardFieldErrors.department}</p>}
            </div>

            <Input
              label="Job Title / Role"
              placeholder="e.g. Senior Project Architect"
              value={onboardForm.jobTitle}
              error={onboardFieldErrors.jobTitle}
              onChange={(e) => {
                setOnboardForm({ ...onboardForm, jobTitle: e.target.value });
                clearOnboardFieldError("jobTitle");
              }}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Direct Phone Number"
              placeholder="+234 803 000 0000"
              value={onboardForm.phone}
              error={onboardFieldErrors.phone}
              onChange={(e) => {
                setOnboardForm({ ...onboardForm, phone: e.target.value });
                clearOnboardFieldError("phone");
              }}
              required
            />
            <Input
              label="Primary Work Location"
              value={onboardForm.location}
              error={onboardFieldErrors.location}
              onChange={(e) => {
                setOnboardForm({ ...onboardForm, location: e.target.value });
                clearOnboardFieldError("location");
              }}
            />
          </div>

          <Input
            label="Emergency Contact (Name & Phone)"
            placeholder="Next of Kin: Folake Adeyemi (+234 802 000 0000)"
            value={onboardForm.emergencyContact}
            onChange={(e) => setOnboardForm({ ...onboardForm, emergencyContact: e.target.value })}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-white/10">
            <Button size="sm" variant="ghost" onClick={() => setIsOnboardOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" type="submit" isLoading={isSubmitting}>
              Complete Onboarding
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: REVIEW LEAVE REQUEST */}
      <Modal
        isOpen={Boolean(reviewLeave)}
        onClose={() => setReviewLeave(null)}
        title="Review Time-Off Application"
        description="Verify department coverage and authorize or reject the leave application."
        maxWidth="md"
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setReviewLeave(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant={reviewerDecision === "APPROVED" ? "primary" : "danger"}
              isLoading={isSubmitting}
              onClick={handleLeaveDecision}
            >
              Confirm {reviewerDecision === "APPROVED" ? "Approval" : "Rejection"}
            </Button>
          </>
        }
      >
        {reviewLeave && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-slate-50 dark:bg-white/[0.03] p-4 border border-slate-200 dark:border-white/10 space-y-1.5">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {reviewLeave.employeeName} ({reviewLeave.department})
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                Type: <strong>{reviewLeave.leaveType} Leave</strong> • <strong>{reviewLeave.daysCount} Working Days</strong>
              </p>
              <p className="text-slate-500">
                Period: {formatDate(reviewLeave.startDate)} to {formatDate(reviewLeave.endDate)}
              </p>
              <p className="text-slate-700 dark:text-slate-200 pt-1">
                Reason: &ldquo;{reviewLeave.reason}&rdquo;
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-300">HR Decision</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReviewerDecision("APPROVED")}
                  className={`rounded-xl py-2 px-3 font-bold border transition-all cursor-pointer ${
                    reviewerDecision === "APPROVED"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "border-slate-200 dark:border-white/10 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Approve Leave
                </button>
                <button
                  type="button"
                  onClick={() => setReviewerDecision("REJECTED")}
                  className={`rounded-xl py-2 px-3 font-bold border transition-all cursor-pointer ${
                    reviewerDecision === "REJECTED"
                      ? "bg-red-600 text-white border-red-600"
                      : "border-slate-200 dark:border-white/10 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Reject Application
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-300">Reviewer Notes (Optional)</label>
              <textarea
                rows={3}
                placeholder="Add handover verification remarks or notes for employee..."
                value={reviewerNotes}
                onChange={(e) => setReviewerNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121217] p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
              />
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: EMPLOYEE FULL PROFILE & INTERNAL VAULT */}
      <Modal
        isOpen={Boolean(selectedEmployee)}
        onClose={() => setSelectedEmployee(null)}
        title={selectedEmployee ? `${selectedEmployee.fullName} — Staff Record` : "Staff Profile"}
        description="Unified employee file, emergency details, and internal contract vault."
        maxWidth="4xl"
      >
        {selectedEmployee && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] p-4 border border-slate-200 dark:border-white/10">
              <div>
                <p className="text-slate-400">Employee ID</p>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">{selectedEmployee.employeeNumber}</p>
              </div>
              <div>
                <p className="text-slate-400">Department</p>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">{selectedEmployee.department}</p>
              </div>
              <div>
                <p className="text-slate-400">Employment</p>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">{selectedEmployee.employmentType.replace("_", " ")}</p>
              </div>
              <div>
                <p className="text-slate-400">Leave Balance</p>
                <p className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {selectedEmployee.annualLeaveBalance - selectedEmployee.usedLeaveDays} Days
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-slate-900 dark:text-white">Contact &amp; Location Details</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-600 dark:text-slate-300">
                <p className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-[#ED2618]" />
                  <span>{selectedEmployee.workEmail}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-[#ED2618]" />
                  <span>{selectedEmployee.phone}</span>
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-[#ED2618]" />
                  <span>{selectedEmployee.location}</span>
                </p>
                <p className="flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-[#ED2618]" />
                  <span>{selectedEmployee.emergencyContact || "No emergency contact listed"}</span>
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-white/10">
              <h4 className="font-bold text-slate-900 dark:text-white">
                9-Point Onboarding Documentation Checklist
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  ["BIODATA", "Employee Biodata"],
                  ["CV", "CV / Resume"],
                  ["QUALIFICATIONS", "Qualifications"],
                  ["IDENTIFICATION", "Identification"],
                  ["GUARANTOR", "Guarantor Forms"],
                  ["CONTRACT", "Employment Contract"],
                  ["NEXT_OF_KIN", "Next of Kin"],
                  ["BANK_PENSION", "Bank & Pension"],
                  ["EMERGENCY_CONTACT", "Emergency Contact"],
                ].map(([cat, label]) => {
                  const hasDoc = (selectedEmployee.documents || []).some(
                    (d) => (d.category || "").toUpperCase() === cat
                  );
                  return (
                    <div
                      key={cat}
                      className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                        hasDoc
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "border-slate-200 dark:border-white/10 text-slate-400"
                      }`}
                    >
                      <span>{label}</span>
                      <span>{hasDoc ? "✓" : "Missing"}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-slate-900 dark:text-white">
                  Internal Vault Documents ({selectedEmployee.documents?.length || 0})
                </h4>
                {(hrScope?.isHr || hrScope?.isManagement || hrScope?.isSuperAdmin) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch("/api/hr/onboarding-link", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ employeeId: selectedEmployee.id }),
                        });
                        const d = await res.json();
                        if (!res.ok) {
                          toastError("Link Error", d.error || "Could not generate onboarding link.");
                          return;
                        }
                        toastSuccess(
                          "Onboarding Vault Link Emailed",
                          d.emailSent
                            ? `Dispatched encrypted vault link to ${selectedEmployee.workEmail} (check Mailpit in dev). IT has been notified.`
                            : "Vault link generated, but SMTP delivery failed."
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#ED2618] text-white px-3 py-1.5 text-xs font-bold hover:bg-red-700 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" /> Send Onboarding Vault Link
                    </button>
                    <button
                      type="button"
                    onClick={() => {
                      const empAny = selectedEmployee as any;
                      setEditEmpForm({
                        fullName: selectedEmployee.fullName || "",
                        department: selectedEmployee.department || "Operations",
                        jobTitle: selectedEmployee.jobTitle || "",
                        dateOfBirth: formatBirthdayMonthDay(empAny.dateOfBirth),
                        startDate: selectedEmployee.startDate
                          ? new Date(selectedEmployee.startDate).toISOString().slice(0, 10)
                          : "",
                        monthlyGross: String(
                          empAny.monthlyGross || (empAny.baseSalary || 0) + (empAny.allowances || 0) || ""
                        ),
                        employmentCategory: empAny.employmentCategory || "STAFF",
                        bankName: empAny.bankName || "",
                        bankAccountNumber: empAny.bankAccountNumber || "",
                        pfaName: empAny.pfaName || "",
                        pensionPin: empAny.pensionPin || "",
                        taxId: empAny.taxId || "",
                        annualRentPaid: String(empAny.annualRentPaid || ""),
                        annualLeaveBalance: String(selectedEmployee.annualLeaveBalance ?? 20),
                      });
                      setEditEmpOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white dark:text-slate-900 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit Profile, Birthday &amp; Salary
                  </button>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                {selectedEmployee.documents?.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 p-3 bg-white dark:bg-[#15161c]"
                  >
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 text-[#ED2618]" />
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{doc.title}</p>
                        <p className="text-[10px] text-slate-400">{doc.category.replace("_", " ")}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <a
                        href={doc.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[#ED2618] hover:underline"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download</span>
                      </a>
                      {(hrScope?.isHr || hrScope?.isManagement) && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDoc({ id: doc.id, title: doc.title })}
                          className="inline-flex items-center gap-1 font-bold text-slate-400 hover:text-red-500 cursor-pointer"
                          title="Delete document"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {(hrScope?.isHr || hrScope?.isManagement) && (
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/10">
                <span className="text-[11px] text-slate-400">
                  Remove this staff record permanently if created in error.
                </span>
                <Button
                  size="xs"
                  variant="danger"
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => setConfirmDeleteStaff(selectedEmployee)}
                >
                  Delete Staff Record
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* EDIT EMPLOYEE PROFILE, BIRTHDAY & COMPENSATION MODAL */}
      <Modal
        isOpen={editEmpOpen && Boolean(selectedEmployee)}
        onClose={() => setEditEmpOpen(false)}
        title={`Edit Staff Record — ${selectedEmployee?.fullName || ""}`}
        description="Update Birthday, Job Title, Compensation, Bank, PFA, RSA PIN, and Annual Rent for NTA 2025 Payroll & Automated Celebrations."
        maxWidth="2xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!selectedEmployee) return;
            setSavingEmpEdit(true);
            try {
              const res = await fetch("/api/hr/employees", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  id: selectedEmployee.id,
                  ...editEmpForm,
                  monthlyGross: editEmpForm.monthlyGross ? Number(editEmpForm.monthlyGross) : undefined,
                  annualRentPaid: editEmpForm.annualRentPaid ? Number(editEmpForm.annualRentPaid) : 0,
                  annualLeaveBalance: Number(editEmpForm.annualLeaveBalance) || 20,
                }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || "Failed to update employee");
              if (data.queuedForHrApproval) {
                toastSuccess(
                  "Queued for HR Manager",
                  "Profile update submitted to the HR Manager Approval Queue."
                );
              } else {
                toastSuccess("Staff Record Updated", "Changes saved to employee directory.");
              }
              setEditEmpOpen(false);
              setSelectedEmployee(null);
              fetchData();
            } catch (err: any) {
              toastError("Update Failed", err.message);
            } finally {
              setSavingEmpEdit(false);
            }
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="font-bold">Full Name</span>
              <input
                type="text"
                required
                value={editEmpForm.fullName}
                onChange={(e) => setEditEmpForm((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Job Title</span>
              <input
                type="text"
                required
                value={editEmpForm.jobTitle}
                onChange={(e) => setEditEmpForm((p) => ({ ...p, jobTitle: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Department</span>
              <input
                type="text"
                required
                value={editEmpForm.department}
                onChange={(e) => setEditEmpForm((p) => ({ ...p, department: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Category</span>
              <select
                value={editEmpForm.employmentCategory}
                onChange={(e) =>
                  setEditEmpForm((p) => ({ ...p, employmentCategory: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="STAFF">Regular Staff (PAYE / Pension)</option>
                <option value="CONTRACT">Contract Staff (WHT)</option>
              </select>
            </label>
            <div className="block space-y-1">
              <span className="font-bold">Birthday (Month &amp; Day Only)</span>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={editEmpForm.dateOfBirth ? editEmpForm.dateOfBirth.split("-")[0] || "" : ""}
                  onChange={(e) => {
                    const m = e.target.value;
                    const d = editEmpForm.dateOfBirth.split("-")[1] || "01";
                    setEditEmpForm((p) => ({ ...p, dateOfBirth: m ? `${m}-${d}` : "" }));
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2.5 py-2"
                >
                  <option value="">Month</option>
                  {BIRTHDAY_MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <select
                  value={editEmpForm.dateOfBirth ? editEmpForm.dateOfBirth.split("-")[1] || "" : ""}
                  onChange={(e) => {
                    const d = e.target.value;
                    const m = editEmpForm.dateOfBirth.split("-")[0] || "01";
                    setEditEmpForm((p) => ({ ...p, dateOfBirth: d ? `${m}-${d}` : "" }));
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2.5 py-2"
                >
                  <option value="">Day</option>
                  {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")).map((d) => (
                    <option key={d} value={d}>
                      {Number(d)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label className="block space-y-1">
              <span className="font-bold">Start Date (Work Anniversary)</span>
              <input
                type="date"
                value={editEmpForm.startDate}
                onChange={(e) => setEditEmpForm((p) => ({ ...p, startDate: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Monthly Gross Salary (₦)</span>
              <input
                type="number"
                min={0}
                value={editEmpForm.monthlyGross}
                onChange={(e) => setEditEmpForm((p) => ({ ...p, monthlyGross: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Annual Rent Paid (₦ — 20% Relief)</span>
              <input
                type="number"
                min={0}
                value={editEmpForm.annualRentPaid}
                onChange={(e) => setEditEmpForm((p) => ({ ...p, annualRentPaid: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Bank Name</span>
              <input
                type="text"
                value={editEmpForm.bankName}
                onChange={(e) => setEditEmpForm((p) => ({ ...p, bankName: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">Account Number</span>
              <input
                type="text"
                value={editEmpForm.bankAccountNumber}
                onChange={(e) =>
                  setEditEmpForm((p) => ({ ...p, bankAccountNumber: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">PFA Name</span>
              <input
                type="text"
                value={editEmpForm.pfaName}
                onChange={(e) => setEditEmpForm((p) => ({ ...p, pfaName: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">RSA PIN / TIN</span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="RSA PIN"
                  value={editEmpForm.pensionPin}
                  onChange={(e) => setEditEmpForm((p) => ({ ...p, pensionPin: e.target.value }))}
                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2.5 py-2 font-mono"
                />
                <input
                  type="text"
                  placeholder="TIN"
                  value={editEmpForm.taxId}
                  onChange={(e) => setEditEmpForm((p) => ({ ...p, taxId: e.target.value }))}
                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-2.5 py-2 font-mono"
                />
              </div>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-white/10">
            <button
              type="button"
              onClick={() => setEditEmpOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEmpEdit}
              className="px-4 py-2 rounded-xl bg-[#ED2618] text-white font-bold hover:bg-red-700 disabled:opacity-60"
            >
              {savingEmpEdit ? "Saving..." : "Save Staff Record"}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: SMART DOCUMENT EXTRACTION & BULK ONBOARDING */}
      <Modal
        isOpen={isSmartImportOpen}
        onClose={() => setIsSmartImportOpen(false)}
        title="Smart Staff Import (PDF / Excel / CSV)"
        description="Upload a staff roster spreadsheet (.xlsx, .csv) or a CV/offer letter (.pdf) — Dexta extracts employee details automatically so you don't have to type them manually."
        maxWidth="2xl"
      >
        <div className="space-y-4 text-xs">
          <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-white/[0.02] p-6 cursor-pointer hover:border-[#ED2618] transition-colors">
            <Upload className="h-7 w-7 text-[#ED2618] mb-2" />
            <span className="font-bold text-slate-900 dark:text-white">
              {extractingFile ? "Extracting employee details..." : "Click to choose a PDF, Excel (.xlsx/.xls), or CSV file"}
            </span>
            <span className="text-[11px] text-slate-400 mt-1">
              Supports staff lists, CVs, biodata forms, and offer letters (max 10MB)
            </span>
            <input
              type="file"
              accept=".pdf,.xlsx,.xls,.csv,.txt"
              className="hidden"
              disabled={extractingFile}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setExtractingFile(true);
                try {
                  const fd = new FormData();
                  fd.append("file", file);
                  const res = await fetch("/api/hr/employees/extract-document", {
                    method: "POST",
                    body: fd,
                  });
                  const data = await res.json();
                  if (!res.ok) throw new Error(data.error || "Could not extract details");
                  setExtractedRows(data.extracted || []);
                  setExtractedFileName(data.fileName || file.name);
                  toastSuccess("Details Extracted", `Found ${data.count} staff record(s) from ${file.name}.`);
                } catch (err: any) {
                  toastError("Extraction Failed", err.message);
                } finally {
                  setExtractingFile(false);
                }
              }}
            />
          </label>

          {extractedRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="font-bold text-slate-900 dark:text-white">
                  Extracted Preview ({extractedRows.length} from {extractedFileName})
                </p>
                <span className="text-[11px] text-slate-400">You can edit any field before importing</span>
              </div>
              <div className="overflow-x-auto max-h-64 rounded-xl border border-slate-200 dark:border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-white/[0.03] text-slate-500 font-bold border-b border-slate-200 dark:border-white/10">
                    <tr>
                      <th className="py-2 px-3">Full Name</th>
                      <th className="py-2 px-3">Work Email</th>
                      <th className="py-2 px-3">Department</th>
                      <th className="py-2 px-3">Job Title</th>
                      <th className="py-2 px-3">Salary (₦)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                    {extractedRows.map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 px-2">
                          <input
                            value={row.fullName}
                            onChange={(e) => {
                              const next = [...extractedRows];
                              next[idx] = { ...row, fullName: e.target.value };
                              setExtractedRows(next);
                            }}
                            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121217] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            value={row.workEmail}
                            onChange={(e) => {
                              const next = [...extractedRows];
                              next[idx] = { ...row, workEmail: e.target.value };
                              setExtractedRows(next);
                            }}
                            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121217] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            value={row.department}
                            onChange={(e) => {
                              const next = [...extractedRows];
                              next[idx] = { ...row, department: e.target.value };
                              setExtractedRows(next);
                            }}
                            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121217] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            value={row.jobTitle}
                            onChange={(e) => {
                              const next = [...extractedRows];
                              next[idx] = { ...row, jobTitle: e.target.value };
                              setExtractedRows(next);
                            }}
                            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121217] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            value={row.baseSalary || 0}
                            onChange={(e) => {
                              const next = [...extractedRows];
                              next[idx] = { ...row, baseSalary: Number(e.target.value) || 0 };
                              setExtractedRows(next);
                            }}
                            className="w-24 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121217] px-2 py-1 text-xs"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button size="sm" variant="ghost" type="button" onClick={() => setIsSmartImportOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  type="button"
                  isLoading={importingRows}
                  onClick={async () => {
                    setImportingRows(true);
                    try {
                      const res = await fetch("/api/hr/employees/bulk-import", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          employees: extractedRows,
                          sourceFileName: extractedFileName,
                        }),
                      });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data.error || "Import failed");
                      toastSuccess(
                        "Import Complete",
                        `Onboarded ${data.createdCount} staff member(s)${
                          data.skippedCount ? ` (${data.skippedCount} duplicate(s) skipped)` : ""
                        }.`
                      );
                      setIsSmartImportOpen(false);
                      fetchData();
                    } catch (err: any) {
                      toastError("Import Failed", err.message);
                    } finally {
                      setImportingRows(false);
                    }
                  }}
                >
                  Import &amp; Onboard ({extractedRows.length})
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Bulk Send Onboarding Vault Links Modal */}
      <Modal
        isOpen={bulkOnboardingOpen}
        onClose={() => !sendingBulkOnboarding && setBulkOnboardingOpen(false)}
        title="Bulk Send 5-Day Onboarding Vault Links"
        description="Issue encrypted, OTP-protected onboarding vault links to existing or new staff in one batch so they can submit their credentials, Biodata, Bank/PFA/TIN, and celebration dates."
        maxWidth="md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              size="sm"
              variant="ghost"
              disabled={sendingBulkOnboarding}
              onClick={() => setBulkOnboardingOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              isLoading={sendingBulkOnboarding}
              onClick={async () => {
                setSendingBulkOnboarding(true);
                try {
                  const res = await fetch("/api/hr/onboarding-link", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "send_bulk",
                      onlyMissingDocs: bulkOnlyIncomplete,
                    }),
                  });
                  const d = await res.json();
                  if (!res.ok) {
                    toastError("Bulk Dispatch Failed", d.error || "Could not send onboarding links.");
                    return;
                  }
                  toastSuccess(
                    "Bulk Onboarding Links Sent",
                    `Dispatched ${d.sentCount} email(s) (${d.skippedCount} skipped, ${d.failedCount} failed). IT Security has been notified.`
                  );
                  setBulkOnboardingOpen(false);
                } catch {
                  toastError("Bulk Dispatch Failed", "Network error while sending onboarding links.");
                } finally {
                  setSendingBulkOnboarding(false);
                }
              }}
            >
              Dispatch Links Now
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
          <p>
            Every recipient receives a Dexta-branded email with their unique <strong>5-day</strong> onboarding link protected by one-time email OTP and AES-256-GCM vault encryption.
          </p>
          <div className="space-y-2 pt-1">
            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
              <input
                type="radio"
                name="bulkOnboardingTarget"
                checked={bulkOnlyIncomplete}
                onChange={() => setBulkOnlyIncomplete(true)}
                className="mt-0.5"
              />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  Staff Missing Documents or Incomplete Onboarding (Recommended)
                </p>
                <p className="text-[11px] text-slate-500">
                  Skips staff who already accepted the NDPA policy, saved bank details, and uploaded 4+ documents.
                </p>
              </div>
            </label>
            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
              <input
                type="radio"
                name="bulkOnboardingTarget"
                checked={!bulkOnlyIncomplete}
                onChange={() => setBulkOnlyIncomplete(false)}
                className="mt-0.5"
              />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  All Active Staff ({employees.length})
                </p>
                <p className="text-[11px] text-slate-500">
                  Issues or refreshes a 5-day onboarding vault link for every active employee to update records.
                </p>
              </div>
            </label>
          </div>
        </div>
      </Modal>

      {/* Confirm Delete HR Document Modal */}
      <Modal
        isOpen={Boolean(confirmDeleteDoc)}
        onClose={() => !isDeletingHrItem && setConfirmDeleteDoc(null)}
        title="Delete Staff Document?"
        description="This permanently removes the document from the employee's vault."
        maxWidth="sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              size="sm"
              variant="ghost"
              disabled={isDeletingHrItem}
              onClick={() => setConfirmDeleteDoc(null)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              isLoading={isDeletingHrItem}
              onClick={async () => {
                if (!confirmDeleteDoc) return;
                setIsDeletingHrItem(true);
                try {
                  const res = await fetch(`/api/hr/documents?id=${encodeURIComponent(confirmDeleteDoc.id)}`, {
                    method: "DELETE",
                  });
                  if (!res.ok) {
                    toastError("Delete Failed", "Could not delete document.");
                    return;
                  }
                  toastSuccess("Document Deleted", `"${confirmDeleteDoc.title}" removed from vault.`);
                  setSelectedEmployee((prev) =>
                    prev
                      ? { ...prev, documents: prev.documents.filter((d) => d.id !== confirmDeleteDoc.id) }
                      : null
                  );
                  setConfirmDeleteDoc(null);
                  fetchData();
                } finally {
                  setIsDeletingHrItem(false);
                }
              }}
            >
              Delete Document
            </Button>
          </div>
        }
      >
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Document: <strong className="text-slate-900 dark:text-white">{confirmDeleteDoc?.title}</strong>
        </p>
      </Modal>

      {/* Confirm Delete Staff Record Modal */}
      <Modal
        isOpen={Boolean(confirmDeleteStaff)}
        onClose={() => !isDeletingHrItem && setConfirmDeleteStaff(null)}
        title="Delete Staff Record?"
        description="Permanently removes this staff profile and associated HR records."
        maxWidth="sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              size="sm"
              variant="ghost"
              disabled={isDeletingHrItem}
              onClick={() => setConfirmDeleteStaff(null)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              isLoading={isDeletingHrItem}
              onClick={async () => {
                if (!confirmDeleteStaff) return;
                setIsDeletingHrItem(true);
                try {
                  const res = await fetch(`/api/hr/employees?id=${encodeURIComponent(confirmDeleteStaff.id)}`, {
                    method: "DELETE",
                  });
                  if (!res.ok) {
                    const d = await res.json().catch(() => ({}));
                    toastError("Delete Failed", d.error || "Could not delete staff record.");
                    return;
                  }
                  toastSuccess("Staff Record Deleted", `${confirmDeleteStaff.fullName} has been removed.`);
                  setConfirmDeleteStaff(null);
                  setSelectedEmployee(null);
                  fetchData();
                } finally {
                  setIsDeletingHrItem(false);
                }
              }}
            >
              Delete Staff Record
            </Button>
          </div>
        }
      >
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Staff Member:{" "}
          <strong className="text-slate-900 dark:text-white">
            {confirmDeleteStaff?.fullName} ({confirmDeleteStaff?.employeeNumber})
          </strong>
        </p>
      </Modal>
    </div>
  );
}

