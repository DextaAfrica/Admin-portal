"use client";

import * as React from "react";
import {
  UserPlus,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  Trash2,
  Search,
  Users,
  CheckCircle2,
  PauseCircle,
  Pencil,
  Eye,
  KeyRound,
  Building2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input, PasswordInput } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatDate, formatRoleLabel, getInitials } from "@/lib/utils";
import { validateCorporateEmail, validatePhoneNumber } from "@/lib/validation/contact";

interface UserItem {
  id: string;
  email: string;
  fullName: string;
  role: string;
  department?: string;
  seniorityLevel?: string;
  jobTitle?: string | null;
  primaryWorkspace?: string | null;
  assignedModules?: string | null;
  status: string;
  twoFactorEnabled: boolean;
  lastLoginAt?: string | null;
  lastActiveAt?: string | null;
  isOnline?: boolean;
  createdAt?: string | null;
  _count: { sessions: number };
}

function formatLastSignIn(
  value?: string | null,
  nowMs?: number | null
): { primary: string; secondary: string | null } {
  if (!value) return { primary: "Never signed in", secondary: null };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { primary: "Never signed in", secondary: null };

  const exact = date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  if (nowMs == null) {
    return { primary: formatDate(value), secondary: exact };
  }

  const diffMs = Math.max(0, nowMs - date.getTime());
  const diffMins = Math.floor(diffMs / 60000);
  let relative: string;
  if (diffMins < 1) relative = "Just now";
  else if (diffMins < 60) relative = `${diffMins}m ago`;
  else if (diffMins < 1440) relative = `${Math.floor(diffMins / 60)}h ago`;
  else if (diffMins < 10080) relative = `${Math.floor(diffMins / 1440)}d ago`;
  else relative = formatDate(value);

  return { primary: relative, secondary: exact };
}

function getDisplayRole(u: UserItem): string {
  const raw = (u.jobTitle || "").trim();
  const dept = (u.department || "").toUpperCase();
  const role = (u.role || "").toUpperCase();
  if (raw && !(dept === "IT" && raw.toLowerCase() === "operations manager")) {
    return raw;
  }
  if (dept === "IT") return role === "SUPER_ADMIN" ? "IT Super Administrator" : "IT Administrator";
  if (dept === "EXECUTIVE") return "Executive Director";
  if (dept === "HR") return "People & Culture";
  if (dept === "FINANCE") return "Finance & Accounts";
  return formatRoleLabel(u.role);
}

function parseModules(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((m) => typeof m === "string" && !m.startsWith("perm:")) : [];
  } catch {
    return [];
  }
}

export default function UsersPage() {
  const { success: toastSuccess, error: toastError } = useToast();
  const [users, setUsers] = React.useState<UserItem[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [accessDenied, setAccessDenied] = React.useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = React.useState("");
  const [departmentFilter, setDepartmentFilter] = React.useState("ALL");
  const [quickFilter, setQuickFilter] = React.useState<"ALL" | "ACTIVE" | "PAUSED" | "MFA">("ALL");

  // Modals
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [nowMs, setNowMs] = React.useState<number | null>(null);
  const [inspectUser, setInspectUser] = React.useState<UserItem | null>(null);
  const [editUser, setEditUser] = React.useState<UserItem | null>(null);
  const [isSavingEdit, setIsSavingEdit] = React.useState(false);
  const [statusConfirmUser, setStatusConfirmUser] = React.useState<UserItem | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = React.useState(false);
  const [deleteConfirmUser, setDeleteConfirmUser] = React.useState<UserItem | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = React.useState("");
  const [isDeletingUser, setIsDeletingUser] = React.useState(false);

  // Invite form state
  const [email, setEmail] = React.useState("");
  const [fullName, setFullName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [role, setRole] = React.useState("STAFF");
  const [department, setDepartment] = React.useState("IT");
  const [seniorityLevel, setSeniorityLevel] = React.useState("SENIOR");
  const [jobTitle, setJobTitle] = React.useState("");
  const [primaryWorkspace, setPrimaryWorkspace] = React.useState("systems");
  const [selectedModules, setSelectedModules] = React.useState<string[]>(["systems", "users", "forms", "storage"]);

  // Edit form state
  const [editJobTitle, setEditJobTitle] = React.useState("");
  const [editDepartment, setEditDepartment] = React.useState("OPERATIONS");
  const [editSeniority, setEditSeniority] = React.useState("SENIOR");
  const [editRole, setEditRole] = React.useState("ADMIN");

  const generateRandomPassword = React.useCallback(() => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
    let pwd = "";
    for (let i = 0; i < 16; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return pwd;
  }, []);

  const openInviteModal = () => {
    setPassword(generateRandomPassword());
    setIsAddOpen(true);
  };

  const openEditModal = (u: UserItem) => {
    setEditUser(u);
    setEditJobTitle(u.jobTitle || getDisplayRole(u));
    setEditDepartment((u.department || "OPERATIONS").toUpperCase());
    setEditSeniority((u.seniorityLevel || "SENIOR").toUpperCase());
    setEditRole(["STAFF", "ADMIN", "AUDITOR"].includes((u.role || "").toUpperCase()) ? u.role.toUpperCase() : "ADMIN");
  };

  const fetchUsers = React.useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      if (res.status === 403) {
        setAccessDenied(true);
        setIsLoading(false);
        return;
      }
      const data = await res.json();
      if (res.ok) setUsers(data.users || []);
    } catch {
      if (!silent) toastError("Unable to Load", "Could not load team directory.");
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [toastError]);

  React.useEffect(() => {
    setNowMs(Date.now());
    fetchUsers();
    const timer = setInterval(() => {
      setNowMs(Date.now());
      fetchUsers(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [fetchUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();

    const emailCheck = validateCorporateEmail(email);
    if (!emailCheck.isValid) {
      toastError("Invalid Corporate Email", emailCheck.error || "Please enter a valid company email.");
      return;
    }

    if (phone.trim()) {
      const phoneCheck = validatePhoneNumber(phone);
      if (!phoneCheck.isValid) {
        toastError("Invalid Phone Format", phoneCheck.error || "Please enter a valid phone number.");
        return;
      }
    }

    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          fullName,
          phone: phone.trim() ? phone : undefined,
          password,
          role,
          department,
          seniorityLevel,
          jobTitle,
          primaryWorkspace,
          assignedModules: selectedModules,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toastSuccess("Team Member Added", `${fullName} has been provisioned and emailed.`);
        setIsAddOpen(false);
        setEmail("");
        setFullName("");
        setPhone("");
        setJobTitle("");
        fetchUsers();
      } else {
        toastError("Could Not Add Member", data.error || "Failed to add team member");
      }
    } catch {
      toastError("Connection Error", "Please check your connection and try again.");
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setIsSavingEdit(true);
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editUser.id,
          jobTitle: editJobTitle.trim(),
          department: editDepartment,
          seniorityLevel: editSeniority,
          role: editRole,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toastSuccess("Profile Updated", `${editUser.fullName}'s role and department were updated.`);
        setEditUser(null);
        setInspectUser(null);
        fetchUsers();
      } else {
        toastError("Update Failed", data.error || "Could not update member.");
      }
    } catch {
      toastError("Connection Error", "Could not update member.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleToggleStatus = async (user: UserItem) => {
    setIsUpdatingStatus(true);
    const nextStatus = user.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, status: nextStatus }),
      });
      if (res.ok) {
        toastSuccess(
          "Member Status Updated",
          `${user.fullName}'s access is now ${nextStatus === "ACTIVE" ? "Active" : "Paused"}.`
        );
        setStatusConfirmUser(null);
        setInspectUser(null);
        fetchUsers();
      } else {
        toastError("Update Failed", "Could not update member access.");
      }
    } catch {
      toastError("Connection Error", "Please check your connection and try again.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteConfirmUser) return;
    if (
      deleteConfirmInput.trim().toLowerCase() !== deleteConfirmUser.email.toLowerCase() &&
      deleteConfirmInput.trim().toUpperCase() !== "DELETE"
    ) {
      toastError(`Type "${deleteConfirmUser.email}" or "DELETE" to confirm.`);
      return;
    }
    setIsDeletingUser(true);
    try {
      const res = await fetch(`/api/users/${deleteConfirmUser.id}`, { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        toastSuccess("Account Deleted", data.message || `${deleteConfirmUser.fullName} removed.`);
        setDeleteConfirmUser(null);
        setInspectUser(null);
        setDeleteConfirmInput("");
        fetchUsers();
      } else {
        toastError("Delete Blocked", data.error || "Could not delete this account.");
      }
    } catch {
      toastError("Connection Error", "Could not delete account.");
    } finally {
      setIsDeletingUser(false);
    }
  };

  const departments = React.useMemo(() => {
    const set = new Set<string>();
    users.forEach((u) => {
      if (u.department) set.add(u.department.toUpperCase());
    });
    return Array.from(set).sort();
  }, [users]);

  const filteredUsers = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const matchesDept =
        departmentFilter === "ALL" || (u.department || "").toUpperCase() === departmentFilter;
      const matchesQuick =
        quickFilter === "ALL" ||
        (quickFilter === "ACTIVE" && u.status === "ACTIVE") ||
        (quickFilter === "PAUSED" && u.status !== "ACTIVE") ||
        (quickFilter === "MFA" && u.twoFactorEnabled);
      const matchesSearch =
        !q ||
        u.fullName.toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        getDisplayRole(u).toLowerCase().includes(q) ||
        (u.department || "").toLowerCase().includes(q);
      return matchesDept && matchesQuick && matchesSearch;
    });
  }, [users, searchQuery, departmentFilter, quickFilter]);

  const activeCount = users.filter((u) => u.status === "ACTIVE").length;
  const pausedCount = users.filter((u) => u.status !== "ACTIVE").length;
  const mfaCount = users.filter((u) => u.twoFactorEnabled).length;

  if (accessDenied) {
    return (
      <div className="space-y-6 animate-fade-in py-10">
        <div className="max-w-xl mx-auto rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0c0d12] p-8 text-center shadow-sm space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Executive &amp; Systems IT Governance Area
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Global team member administration and account provisioning are restricted to Systems IT Governance and Executive Directorates.
            </p>
          </div>
          <div className="pt-2">
            <a
              href="/dashboard"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#ED2618] hover:bg-red-700 text-white text-xs font-bold transition-all shadow-sm"
            >
              <span>Return to your dashboard &rarr;</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Premium Hero Header */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] p-5 sm:p-7 shadow-xs">
        <div className="pointer-events-none absolute -top-24 -right-24 h-60 w-60 rounded-full bg-[#ED2618]/[0.05] blur-3xl" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#ED2618]/10 border border-[#ED2618]/20 px-3 py-1 text-[11px] font-semibold text-[#ED2618]">
              <Users className="h-3.5 w-3.5" />
              Team Directory &amp; Access
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Team Members &amp; Responsibilities
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
              Inspect member profiles, update department roles, manage 2FA security, or pause access in one click.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => fetchUsers()}
              leftIcon={<RefreshCw className={isLoading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={openInviteModal}
              leftIcon={<UserPlus className="h-3.5 w-3.5" />}
            >
              Invite Team Member
            </Button>
          </div>
        </div>
      </div>

      {/* 4 Interactive KPI Filter Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setQuickFilter("ALL")}
          className={`p-5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
            quickFilter === "ALL"
              ? "border-[#ED2618]/40 bg-white dark:bg-[#0D1017] ring-1 ring-[#ED2618]/20"
              : "border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Members</span>
            <Users className="h-4 w-4 text-[#ED2618]" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 dark:text-white">
            {users.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setQuickFilter("ACTIVE")}
          className={`p-5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
            quickFilter === "ACTIVE"
              ? "border-emerald-500/40 bg-white dark:bg-[#0D1017] ring-1 ring-emerald-500/20"
              : "border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Active Access</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
            {activeCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setQuickFilter("MFA")}
          className={`p-5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
            quickFilter === "MFA"
              ? "border-blue-500/40 bg-white dark:bg-[#0D1017] ring-1 ring-blue-500/20"
              : "border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">2FA Protected</span>
            <ShieldCheck className="h-4 w-4 text-blue-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 dark:text-white">
            {mfaCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setQuickFilter("PAUSED")}
          className={`p-5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
            quickFilter === "PAUSED"
              ? "border-rose-500/40 bg-white dark:bg-[#0D1017] ring-1 ring-rose-500/20"
              : "border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Paused Access</span>
            <PauseCircle className="h-4 w-4 text-rose-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-slate-900 dark:text-white">
            {pausedCount}
          </div>
        </button>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] overflow-hidden shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 border-b border-slate-100 dark:border-white/[0.06]">
          <div className="relative flex-1 max-w-md">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, email, role, or department..."
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] pl-9 pr-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#ED2618]"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            {(quickFilter !== "ALL" || departmentFilter !== "ALL" || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setQuickFilter("ALL");
                  setDepartmentFilter("ALL");
                  setSearchQuery("");
                }}
                className="text-xs font-semibold text-[#ED2618] hover:underline cursor-pointer px-2"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-white/[0.06]">
          {filteredUsers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No team members match your filters.
            </div>
          ) : (
            filteredUsers.map((u) => (
              <div
                key={u.id}
                onClick={() => setInspectUser(u)}
                className="p-4 space-y-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50 dark:bg-red-500/15 text-[#ED2618] font-bold text-xs">
                      {getInitials(u.fullName)}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 dark:text-white truncate">{u.fullName}</p>
                      <p className="text-[11px] text-slate-500 truncate">{u.email}</p>
                    </div>
                  </div>
                  <Badge variant={u.status === "ACTIVE" ? "success" : "danger"}>
                    {u.status === "ACTIVE" ? "Active" : "Paused"}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                    {u.department || "OPERATIONS"}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    {getDisplayRole(u)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-slate-100 dark:border-white/[0.06] bg-slate-50/60 dark:bg-white/[0.02] text-slate-500 font-semibold">
              <tr>
                <th className="px-5 py-3.5">Team Member</th>
                <th className="px-5 py-3.5">Department</th>
                <th className="px-5 py-3.5">Role &amp; Tier</th>
                <th className="px-5 py-3.5">Security</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Last Sign-In</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-xs text-slate-400">
                    No team members match your current filters.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr
                    key={u.id}
                    onClick={() => setInspectUser(u)}
                    className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors cursor-pointer group"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50 dark:bg-red-500/15 text-[#ED2618] font-bold text-xs">
                          {getInitials(u.fullName)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white group-hover:text-[#ED2618] transition-colors">
                            {u.fullName}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-slate-200 uppercase">
                        {u.department || "OPERATIONS"}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {getDisplayRole(u)}
                        </p>
                        <p className="text-[10px] font-mono uppercase text-slate-400">
                          {u.seniorityLevel || "SENIOR"}
                        </p>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      {u.twoFactorEnabled ? (
                        <Badge variant="success" pulse className="gap-1">
                          <ShieldCheck className="h-3 w-3" />
                          2FA Active
                        </Badge>
                      ) : (
                        <Badge variant="warning" className="gap-1">
                          <ShieldAlert className="h-3 w-3" />
                          Standard
                        </Badge>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <Badge variant={u.status === "ACTIVE" ? "success" : "danger"}>
                        {u.status === "ACTIVE" ? "Active" : "Paused"}
                      </Badge>
                    </td>
                    <td className="px-5 py-4 text-slate-500" suppressHydrationWarning>
                      {(() => {
                        const signIn = formatLastSignIn(u.lastLoginAt, nowMs);
                        return (
                          <div className="space-y-0.5">
                            {u.isOnline ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Active now
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                                {signIn.primary}
                              </span>
                            )}
                            {signIn.secondary && (
                              <p className="text-[10px] font-mono text-slate-400">
                                {signIn.secondary}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-5 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setInspectUser(u)}
                          title="Inspect Member Profile"
                          className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          title="Edit Role & Department"
                          className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setStatusConfirmUser(u)}
                          title={u.status === "ACTIVE" ? "Pause Access" : "Restore Access"}
                          className="p-2 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors cursor-pointer"
                        >
                          <PauseCircle className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteConfirmInput("");
                            setDeleteConfirmUser(u);
                          }}
                          title="Delete Account"
                          className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: MEMBER PROFILE & ACCESS INSPECTOR */}
      <Modal
        isOpen={Boolean(inspectUser)}
        onClose={() => setInspectUser(null)}
        title={inspectUser?.fullName || "Team Member Profile"}
        description={inspectUser?.email || ""}
        maxWidth="lg"
        footer={
          inspectUser && (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  setDeleteConfirmInput("");
                  setDeleteConfirmUser(inspectUser);
                }}
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              >
                Delete Account
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setStatusConfirmUser(inspectUser)}
                >
                  {inspectUser.status === "ACTIVE" ? "Pause Access" : "Restore Access"}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => openEditModal(inspectUser)}
                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                >
                  Edit Role
                </Button>
              </div>
            </div>
          )
        }
      >
        {inspectUser && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06]">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Department</span>
                <span className="font-bold text-slate-900 dark:text-white mt-1 block">
                  {inspectUser.department || "OPERATIONS"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06]">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Role</span>
                <span className="font-bold text-slate-900 dark:text-white mt-1 block">
                  {getDisplayRole(inspectUser)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06]">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Clearance</span>
                <span className="font-bold text-slate-900 dark:text-white mt-1 block">
                  {inspectUser.seniorityLevel || "SENIOR"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06]">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Active Sessions</span>
                <span className="font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                  {inspectUser._count?.sessions ?? 0}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-[#ED2618]" />
                  Workspace &amp; Enabled Modules
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {inspectUser.primaryWorkspace || "default"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {parseModules(inspectUser.assignedModules).length > 0 ? (
                  parseModules(inspectUser.assignedModules).map((mod) => (
                    <span
                      key={mod}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200 uppercase"
                    >
                      {mod}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400">Standard role workspace access</span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
              <span className="flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" />
                2FA Protection: {inspectUser.twoFactorEnabled ? "Enabled" : "Not Enabled"}
              </span>
              <span suppressHydrationWarning>
                Last Sign-In:{" "}
                {inspectUser.isOnline
                  ? `Active now (${formatLastSignIn(inspectUser.lastLoginAt, nowMs).secondary || "Live session"})`
                  : formatLastSignIn(inspectUser.lastLoginAt, nowMs).secondary || "Never signed in"}
              </span>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 2: EDIT ROLE & DEPARTMENT */}
      <Modal
        isOpen={Boolean(editUser)}
        onClose={() => !isSavingEdit && setEditUser(null)}
        title={`Edit Role: ${editUser?.fullName || ""}`}
        description="Update department assignment, job title, and workspace clearance tier."
        maxWidth="md"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <Input
            label="Official Job Title"
            value={editJobTitle}
            onChange={(e) => setEditJobTitle(e.target.value)}
            placeholder="e.g. Finance Controller"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Department
              </label>
              <select
                value={editDepartment}
                onChange={(e) => setEditDepartment(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121217] px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="OPERATIONS">Operations</option>
                <option value="IT">Systems IT</option>
                <option value="FINANCE">Finance &amp; Accounts</option>
                <option value="HR">People &amp; HR</option>
                <option value="ARCHITECTURE">Architecture</option>
                <option value="MARKETING">Marketing</option>
                <option value="LEGAL">Legal &amp; Compliance</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Clearance Tier
              </label>
              <select
                value={editSeniority}
                onChange={(e) => setEditSeniority(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121217] px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="SENIOR">Senior Lead</option>
                <option value="MID">Specialist</option>
                <option value="JUNIOR">Associate</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Access Role
            </label>
            <select
              value={editRole}
              onChange={(e) => setEditRole(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121217] px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option value="ADMIN">Department Manager</option>
              <option value="STAFF">Team Specialist</option>
              <option value="AUDITOR">Read-Only Auditor</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button size="sm" variant="ghost" type="button" onClick={() => setEditUser(null)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" type="submit" isLoading={isSavingEdit}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 3: INVITE TEAM MEMBER */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="Invite a Team Member"
        description="Add a colleague to the Dexta Africa workspace and assign their department role."
        maxWidth="2xl"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Colleague's Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Chidinma Okafor"
              required
            />
            <Input
              label="Work Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@dextaafrica.com"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Direct Mobile Phone (Optional)"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+234 800 000 0000"
            />
            <Input
              label="Official Job Title"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="e.g. Project Operations Lead"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Temporary Welcome Password
              </label>
              <button
                type="button"
                onClick={() => setPassword(generateRandomPassword())}
                className="text-[11px] font-semibold text-[#ED2618] hover:underline cursor-pointer"
              >
                Generate Secure Password
              </button>
            </div>
            <PasswordInput
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Department
              </label>
              <select
                value={department}
                onChange={(e) => {
                  const next = e.target.value;
                  setDepartment(next);
                  setPrimaryWorkspace(
                    next === "IT" ? "systems" : next === "FINANCE" ? "finance" : next === "HR" ? "hr" : "operations"
                  );
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121217] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="IT">Systems IT</option>
                <option value="OPERATIONS">Operations</option>
                <option value="FINANCE">Finance</option>
                <option value="HR">People &amp; HR</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121217] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="ADMIN">Manager</option>
                <option value="STAFF">Specialist</option>
                <option value="AUDITOR">Auditor</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Clearance Tier
              </label>
              <select
                value={seniorityLevel}
                onChange={(e) => setSeniorityLevel(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121217] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="SENIOR">Senior</option>
                <option value="MID">Mid-Level</option>
                <option value="JUNIOR">Junior</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Enabled Modules
            </label>
            <div className="flex flex-wrap gap-1.5">
              {["systems", "users", "forms", "storage", "operations", "projects", "treasury", "campaigns"].map((mod) => {
                const active = selectedModules.includes(mod);
                return (
                  <button
                    key={mod}
                    type="button"
                    onClick={() =>
                      setSelectedModules((prev) =>
                        prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase border transition-colors cursor-pointer ${
                      active
                        ? "bg-[#ED2618] border-[#ED2618] text-white"
                        : "bg-white dark:bg-[#121217] border-slate-200 dark:border-white/10 text-slate-500"
                    }`}
                  >
                    {mod}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button size="sm" variant="ghost" type="button" onClick={() => setIsAddOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" type="submit">
              Add Team Member
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 4: PAUSE / RESTORE ACCESS */}
      <Modal
        isOpen={Boolean(statusConfirmUser)}
        onClose={() => setStatusConfirmUser(null)}
        title={
          statusConfirmUser?.status === "ACTIVE"
            ? "Pause Team Member Access?"
            : "Restore Team Member Access?"
        }
        description={
          statusConfirmUser?.status === "ACTIVE"
            ? "Please confirm before temporarily pausing this colleague's workspace sign-in access."
            : "Please confirm before restoring this colleague's workspace sign-in access."
        }
        maxWidth="sm"
        footer={
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setStatusConfirmUser(null)}
              disabled={isUpdatingStatus}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant={statusConfirmUser?.status === "ACTIVE" ? "danger" : "primary"}
              isLoading={isUpdatingStatus}
              onClick={() => statusConfirmUser && handleToggleStatus(statusConfirmUser)}
            >
              {statusConfirmUser?.status === "ACTIVE" ? "Yes, Pause Access" : "Yes, Restore Access"}
            </Button>
          </>
        }
      >
        {statusConfirmUser && (
          <div className="rounded-xl bg-slate-50 dark:bg-white/[0.03] p-3.5 border border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-slate-300">
            Team Member:{" "}
            <strong className="text-slate-900 dark:text-white">{statusConfirmUser.fullName}</strong> (
            {statusConfirmUser.email})
          </div>
        )}
      </Modal>

      {/* MODAL 5: PERMANENTLY DELETE ACCOUNT */}
      <Modal
        isOpen={Boolean(deleteConfirmUser)}
        onClose={() => !isDeletingUser && setDeleteConfirmUser(null)}
        title="Permanently Delete Staff Account"
        description="Removes this account and revokes all active sessions."
        maxWidth="md"
        footer={
          <>
            <Button
              size="sm"
              variant="ghost"
              disabled={isDeletingUser}
              onClick={() => setDeleteConfirmUser(null)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              isLoading={isDeletingUser}
              disabled={
                !deleteConfirmUser ||
                (deleteConfirmInput.trim().toLowerCase() !== deleteConfirmUser.email.toLowerCase() &&
                  deleteConfirmInput.trim().toUpperCase() !== "DELETE")
              }
              onClick={handleDeleteUser}
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            >
              Permanently Delete Account
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-300">
            <p className="font-bold">{deleteConfirmUser?.fullName}</p>
            <p className="font-mono text-[11px]">{deleteConfirmUser?.email}</p>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Type <span className="font-mono text-red-600">{deleteConfirmUser?.email}</span> or{" "}
              <span className="font-mono text-red-600">DELETE</span> to confirm:
            </label>
            <input
              type="text"
              value={deleteConfirmInput}
              onChange={(e) => setDeleteConfirmInput(e.target.value)}
              placeholder={deleteConfirmUser?.email || "DELETE"}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121217] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
