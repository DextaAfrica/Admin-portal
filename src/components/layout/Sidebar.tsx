"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  HardDrive,
  Mail,
  Users,
  FileCode2,
  Radio,
  ShieldCheck,
  FileText,
  UserCheck,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Home,
  X,
  Building2,
  MessageSquare,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Landmark,
  KeyRound,
  HardHat,
  Check,
  Send,
  Layers,
  DollarSign,
  Banknote,
  Calendar,
  BarChart3,
  Link2,
  Crown,
  Compass,
  Cpu,
  Sliders,
  GraduationCap,
  Award,
  Receipt,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DextaLogo } from "@/components/ui/DextaLogo";
import { resolveUserCapabilities } from "@/lib/auth/rbac";

export type PortalType = "operations" | "systems" | "executive" | "hr" | "finance" | "crm" | "clan" | "client_portal";

interface NavItem {
  title: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
  tabId?: string;
}

interface NavSection {
  label: string;
  items: NavItem[];
}

interface PortalConfig {
  id: PortalType;
  title: string;
  shortTitle: string;
  badge: string;
  subdomain: string;
  description: string;
  icon: React.ElementType;
  sections: NavSection[];
}

// 1. Operations Desk Navigation (Dedicated, Streamlined Workflow)
const OPERATIONS_NAV: NavSection[] = [
  {
    label: "Operations Desk",
    items: [
      { title: "GM Operational Command", href: "/dashboard/gm", icon: Compass },
      { title: "Operations Dashboard", href: "/dashboard", tabId: "operations", icon: LayoutDashboard },
      { title: "Visitor Management", href: "/visitors", icon: UserCheck },
      { title: "Internal Messages", href: "/messages", icon: MessageSquare },
      { title: "Dexta Clan Academy", href: "/clan", icon: GraduationCap },
      { title: "Certificate Studio", href: "/certificates", icon: Award },
      { title: "Projects & Milestones", href: "/projects", icon: Building2 },
      { title: "Legal & Compliance", href: "/legal", icon: ShieldCheck },
      { title: "Reports & Dossiers", href: "/reports", icon: FileText },
      { title: "Inter-Dept Clearances", href: "/dashboard?tab=approvals", tabId: "approvals", icon: CheckCircle2 },
    ],
  },
];

// 2. Systems IT Command Navigation (Streamlined, Professional & Comprehensive)
const SYSTEMS_NAV: NavSection[] = [
  {
    label: "Main",
    items: [
      { title: "Dashboard", href: "/dashboard?tab=systems", tabId: "systems", icon: LayoutDashboard },
      { title: "Access & Team Onboarding", href: "/access-keys", icon: KeyRound },
      { title: "Visitor Management", href: "/visitors", icon: UserCheck },
      { title: "Team Members", href: "/users", icon: Users },
      { title: "Document Storage", href: "/storage", icon: HardDrive },
      { title: "Clearances & Approvals", href: "/dashboard?tab=approvals", tabId: "approvals", icon: CheckCircle2 },
      { title: "Internal Messages", href: "/messages", icon: MessageSquare },
    ],
  },
  {
    label: "Email & Broadcasts",
    items: [
      { title: "Dexta Clan Academy", href: "/clan", icon: GraduationCap },
      { title: "Certificate Studio", href: "/certificates", icon: Award },
      { title: "Registration & Forms", href: "/forms", icon: Link2 },
      { title: "Email Campaigns", href: "/marketing/campaigns", icon: Send },
      { title: "Audience & Contacts", href: "/marketing/audience", icon: Users },
      { title: "Company Broadcasts", href: "/dashboard?tab=communications", tabId: "communications", icon: Mail },
    ],
  },
  {
    label: "Website & Editorial",
    items: [
      { title: "Website Content", href: "/content", icon: FileCode2 },
      { title: "News & Articles", href: "/journal", icon: BookOpen },
      { title: "Career Openings", href: "/careers", icon: Briefcase },
    ],
  },
  {
    label: "Settings & Records",
    items: [
      { title: "Security Policies", href: "/it", icon: ShieldCheck },
      { title: "Production Approvals", href: "/it?tab=production", icon: Cpu },
      { title: "Dashboard Provisioning", href: "/it?tab=dashboards", icon: Sliders },
      { title: "Activity Logs", href: "/audit-logs", icon: FileText },
    ],
  },
];

// 3. MD / CEO Executive Command Navigation
const EXECUTIVE_NAV: NavSection[] = [
  {
    label: "Executive Strategic Cockpits",
    items: [
      { title: "MD / CEO Strategic Cockpit", href: "/dashboard/executive", icon: Crown, badge: "Fortune 500" },
      { title: "GM Operational Command", href: "/dashboard/gm", icon: Compass, badge: "GM Suite" },
      { title: "MD / CEO Command Suite", href: "/dashboard?tab=overview", tabId: "overview", icon: LayoutDashboard, badge: "CEO" },
      { title: "Internal Messages", href: "/messages", icon: MessageSquare, badge: "Comms" },
      { title: "Executive Reports & Charts", href: "/reports", icon: BarChart3, badge: "BI" },
    ],
  },
  {
    label: "Sovereign Capital & Treasury",
    items: [
      { title: "Sovereign Deals Pipeline", href: "/crm", icon: Briefcase, badge: "Pipeline" },
      { title: "Enterprise Treasury & Inflow", href: "/dashboard?tab=treasury", tabId: "treasury", icon: Landmark, badge: "Ledger" },
      { title: "Dexta Clan Fellows", href: "/clan", icon: GraduationCap, badge: "Academy" },
      { title: "Landmark Developments", href: "/portfolio", icon: Building2 },
    ],
  },
  {
    label: "Enterprise Governance",
    items: [
      { title: "Clearance Authorizations", href: "/dashboard?tab=approvals", tabId: "approvals", icon: CheckCircle2, badge: "Clearance" },
      { title: "Accounting & ERP Books", href: "/accounting", icon: Landmark, badge: "ERP" },
      { title: "Corporate Dispatch & Broadcast", href: "/dashboard?tab=dispatch", tabId: "dispatch", icon: Mail, badge: "Broadcast" },
      { title: "Email Campaigns & Scheduling", href: "/marketing", icon: Send, badge: "Marketing" },
      { title: "Workforce & Culture", href: "/hr", icon: Users },
    ],
  },
  {
    label: "Infrastructure & Audit",
    items: [
      { title: "Create Staff & Access Keys", href: "/access-keys", icon: KeyRound, badge: "Onboarding" },
      { title: "Systems & IT Security", href: "/it", icon: ShieldCheck },
      { title: "Dashboard Provisioning", href: "/it?tab=dashboards", icon: Sliders, badge: "Signatures" },
      { title: "Executive Team Directory", href: "/users", icon: UserCheck },
      { title: "Global Compliance Logs", href: "/audit-logs", icon: FileText },
    ],
  },
];

// 4. People & HR Operations Navigation (Standalone, Non-Technical)
const HR_NAV: NavSection[] = [
  {
    label: "Home",
    items: [
      { title: "Overview", href: "/hr?tab=overview", tabId: "overview", icon: LayoutDashboard },
      { title: "My Profile & Leave", href: "/hr?tab=self_service", tabId: "self_service", icon: UserCheck },
      { title: "Messages", href: "/messages", icon: MessageSquare, badge: "Comms" },
    ],
  },
  {
    label: "People",
    items: [
      { title: "Employees", href: "/hr?tab=directory", tabId: "directory", icon: Users, badge: "Staff" },
      { title: "Attendance & Time", href: "/hr?tab=attendance", tabId: "attendance", icon: CheckCircle2 },
      { title: "Leave Management", href: "/hr?tab=leave", tabId: "leave", icon: Calendar },
      { title: "Documents", href: "/hr?tab=documents", tabId: "documents", icon: FileText },
    ],
  },
  {
    label: "Pay & Growth",
    items: [
      { title: "Payroll", href: "/hr?tab=payroll", tabId: "payroll", icon: Banknote },
      { title: "Hiring & Applicants", href: "/hr?tab=recruitment", tabId: "recruitment", icon: Briefcase },
      { title: "Job Openings", href: "/careers", icon: Compass },
      { title: "Performance & Exit", href: "/hr?tab=performance", tabId: "performance", icon: Award },
      { title: "Reports", href: "/hr?tab=reports", tabId: "reports", icon: BarChart3 },
    ],
  },
];

// 5. Finance & Accounts Treasury Navigation (Zero-Duplication, 4-View ERP)
const FINANCE_NAV: NavSection[] = [
  {
    label: "Accounting & Treasury",
    items: [
      { title: "Command Overview", href: "/accounting?view=overview", tabId: "overview", icon: BarChart3, badge: "ERP" },
      { title: "Books & Journals", href: "/accounting?view=books", tabId: "books", icon: BookOpen },
      { title: "Payables & Receivables", href: "/accounting?view=operations", tabId: "operations", icon: Receipt },
      { title: "Management Reports", href: "/accounting?view=reports", tabId: "reports", icon: FileText, badge: "P&L/BS" },
      { title: "Treasury & Liquidity", href: "/dashboard?tab=treasury", tabId: "treasury", icon: Landmark },
    ],
  },
  {
    label: "Disbursements & Clearances",
    items: [
      { title: "Payroll Approvals", href: "/hr?tab=payroll", tabId: "payroll", icon: Banknote, badge: "Payroll" },
      { title: "Disbursement Clearances", href: "/dashboard?tab=approvals", tabId: "approvals", icon: CheckCircle2, badge: "Payouts" },
      { title: "Sovereign Deals Pipeline", href: "/crm", icon: Briefcase, badge: "Deals" },
      { title: "Financial Audit Trail", href: "/audit-logs", icon: ShieldCheck },
    ],
  },
  {
    label: "Comms & Self-Service",
    items: [
      { title: "Internal Messages", href: "/messages", icon: MessageSquare, badge: "Comms" },
      { title: "Inter-Office Dispatch", href: "/dashboard?tab=dispatch", tabId: "dispatch", icon: Mail },
      { title: "My Leave & Payslips", href: "/hr?tab=self_service", tabId: "self_service", icon: UserCheck, badge: "Leave" },
      { title: "Finance Team Directory", href: "/users", icon: Users },
    ],
  },
];

const CRM_NAV: NavSection[] = [
  {
    label: "CRM Sales & Account Desk",
    items: [
      { title: "My CRM Pipeline", href: "/crm", icon: Briefcase, badge: "Isolated" },
      { title: "Internal Messages", href: "/messages", icon: MessageSquare, badge: "Comms" },
      { title: "Forms & Lead Intake", href: "/forms", icon: Link2 },
      { title: "My Leave & Payslips", href: "/hr?tab=self_service", tabId: "self_service", icon: UserCheck },
      { title: "My Cloud Storage", href: "/storage", icon: HardDrive },
    ],
  },
];

const CLAN_NAV: NavSection[] = [
  {
    label: "Dexta Clan Academy Desk",
    items: [
      { title: "Dexta Clan Cohorts", href: "/clan", icon: GraduationCap, badge: "Academy" },
      { title: "Internal Messages", href: "/messages", icon: MessageSquare, badge: "Comms" },
      { title: "Registration Forms", href: "/forms", icon: Link2 },
      { title: "Email Campaigns", href: "/marketing/campaigns", icon: Send },
      { title: "My Leave & Payslips", href: "/hr?tab=self_service", tabId: "self_service", icon: UserCheck },
      { title: "My Cloud Storage", href: "/storage", icon: HardDrive },
    ],
  },
];

const PORTALS: Record<PortalType, PortalConfig> = {
  operations: {
    id: "operations",
    title: "Operations Workspace",
    shortTitle: "Operations",
    badge: "Operations",
    subdomain: "ops.dextaafrica.org",
    description: "Ongoing projects, site progress, logistics, and field operations",
    icon: HardHat,
    sections: OPERATIONS_NAV,
  },
  systems: {
    id: "systems",
    title: "Systems IT Portal",
    shortTitle: "Systems IT",
    badge: "Admin",
    subdomain: "admin.dextafrica.org",
    description: "User accounts, platform security, and company storage",
    icon: ShieldCheck,
    sections: SYSTEMS_NAV,
  },
  executive: {
    id: "executive",
    title: "MD / CEO Executive Suite",
    shortTitle: "Executive",
    badge: "CEO Level",
    subdomain: "dextaafrica.org",
    description: "Sovereign capital, treasury balance, and cross-department clearance",
    icon: Landmark,
    sections: EXECUTIVE_NAV,
  },
  hr: {
    id: "hr",
    title: "People & Culture Desk",
    shortTitle: "People & HR",
    badge: "HR & People",
    subdomain: "dextaafrica.org",
    description: "Workforce directory, attendance, leaves, and staff dispatch",
    icon: Users,
    sections: HR_NAV,
  },
  finance: {
    id: "finance",
    title: "Finance & Accounts Desk",
    shortTitle: "Finance & Accounts",
    badge: "Treasury",
    subdomain: "dextaafrica.org",
    description: "Capital inflows, project disbursements, financial ledgers, and escrow",
    icon: Landmark,
    sections: FINANCE_NAV,
  },
  crm: {
    id: "crm",
    title: "Dexta CRM Sales Desk",
    shortTitle: "CRM Desk",
    badge: "CRM",
    subdomain: "admin.dextaafrica.com",
    description: "Dedicated client pipeline, deal stages, and personal account management",
    icon: Briefcase,
    sections: CRM_NAV,
  },
  clan: {
    id: "clan",
    title: "Dexta Clan Academy Desk",
    shortTitle: "Clan Academy",
    badge: "Academy",
    subdomain: "admin.dextaafrica.com",
    description: "Cohort lifecycle, candidate admissions, and certification reports",
    icon: GraduationCap,
    sections: CLAN_NAV,
  },
  client_portal: {
    id: "client_portal",
    title: "Dexta Client & Investor Portal",
    shortTitle: "Client Portal",
    badge: "CLIENT",
    subdomain: "ops.dextaafrica.com",
    description: "Isolated client property tracking, documents, and concierge support",
    icon: Building2,
    sections: [
      {
        label: "Client Workspace",
        items: [
          { title: "My Portal Overview", href: "/client-portal", icon: LayoutDashboard },
          { title: "Account & Security", href: "/security", icon: ShieldCheck },
        ],
      },
    ],
  },
};

export function Sidebar({
  user,
}: {
  user?: {
    fullName: string;
    email: string;
    role: string;
    department?: string;
    seniorityLevel?: string;
    jobTitle?: string | null;
    primaryWorkspace?: string | null;
    assignedModules?: string | null;
  };
}) {
  const pathname = usePathname();
  const [isCollapsed, setIsCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [activeTabSearch, setActiveTabSearch] = React.useState<string>("");
  // Track current hostname for SUPER_ADMIN portal routing
  const [currentHost, setCurrentHost] = React.useState<string>("");

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      setCurrentHost(window.location.hostname.toLowerCase());
    }
  }, []);

  // Determine portal STRICTLY from authenticated account department & role
  // Zero dropdown switcher; zero localStorage manipulation.
  const dept = (user?.department || "").toUpperCase();
  const role = (user?.role || "").toUpperCase();
  const workspace = (user?.primaryWorkspace || "").toLowerCase();
  const userCaps = React.useMemo(() => resolveUserCapabilities(user || {}), [user]);

  const activePortal: PortalType = React.useMemo(() => {
    const isAdminHost =
      currentHost.startsWith("admin.") ||
      currentHost.includes("admin.dextaafrica") ||
      currentHost.includes("admin.localhost");

    if (dept === "EXECUTIVE" || userCaps.blueprint.department === "EXECUTIVE") {
      // SUPER_ADMIN on admin.* → Systems IT portal (not Executive cockpit)
      // SUPER_ADMIN on ops.* or root → Executive cockpit
      return isAdminHost ? "systems" : "executive";
    }
    if (
      dept === "CLIENT" ||
      dept === "INVESTOR" ||
      workspace === "client_portal" ||
      userCaps.blueprint.division === "CLIENT_PORTAL"
    ) {
      return "client_portal";
    }
    if (workspace === "crm") return "crm";
    if (workspace === "clan") return "clan";
    if (dept === "FINANCE" || dept === "ACCOUNTING" || dept === "ACCOUNTS" || workspace === "finance") {
      return "finance";
    }
    if (dept === "IT" || workspace === "systems") {
      return "systems";
    }
    if (dept === "HR" || dept === "HUMAN RESOURCES" || workspace === "hr" || userCaps.blueprint.division === "HUMAN_RESOURCES") {
      return "hr";
    }
    // Operations Manager & Operations Fleet
    return "operations";
  }, [dept, workspace, currentHost, userCaps.blueprint.division, userCaps.blueprint.department]);

  // Sync activeTab from URL search parameters (?tab=...)
  React.useEffect(() => {
    if (typeof window === "undefined") return;

    const updateSearch = () => {
      const params = new URLSearchParams(window.location.search);
      setActiveTabSearch(params.get("tab") || "");
    };
    updateSearch();
    window.addEventListener("popstate", updateSearch);
    return () => window.removeEventListener("popstate", updateSearch);
  }, []);

  // Listen for mobile menu toggle triggered from Header
  React.useEffect(() => {
    const handleToggle = () => setMobileOpen((prev) => !prev);
    window.addEventListener("dexta:toggle-sidebar", handleToggle);
    return () => window.removeEventListener("dexta:toggle-sidebar", handleToggle);
  }, []);

  // Automatically close mobile drawer on route change
  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleNavItemClick = (item: NavItem) => {
    if (item.tabId && (pathname === "/dashboard" || (pathname === "/hr" && item.href.startsWith("/hr")))) {
      window.dispatchEvent(new CustomEvent("dexta:switch-tab", { detail: item.tabId }));
      setActiveTabSearch(item.tabId === "dispatch" ? "communications" : item.tabId);
    }
    setMobileOpen(false);
  };

  const handleLogout = () => {
    setMobileOpen(false);
    window.dispatchEvent(new CustomEvent("dexta:prompt-signout"));
  };

  const currentConfig = PORTALS[activePortal] || PORTALS.operations;
  const CurrentIcon = currentConfig.icon;

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden animate-fade-in"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 lg:static lg:z-30 flex flex-col border-r border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0c0d12] transition-all duration-300 select-none",
          isCollapsed ? "lg:w-20" : "lg:w-64",
          mobileOpen
            ? "translate-x-0 w-72 shadow-2xl"
            : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-slate-200/80 dark:border-white/[0.08] px-4">
          {!isCollapsed ? (
            <Link href="/" className="flex items-center py-1" title="Visit Dexta Africa Home">
              <DextaLogo className="h-9 w-auto" />
            </Link>
          ) : (
            <Link
              href="/"
              className="mx-auto flex items-center justify-center"
              title="Visit Dexta Africa Home"
            >
              <DextaLogo onlyMark className="h-7 w-auto" />
            </Link>
          )}

          {/* Desktop Collapse Button */}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className={cn(
              "hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer",
              isCollapsed && "lg:hidden"
            )}
            title="Collapse sidebar"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          {/* Mobile Close Drawer Button */}
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-slate-700 dark:hover:text-white cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isCollapsed && (
          <div className="hidden lg:flex justify-center py-2 border-b border-slate-200/60 dark:border-white/[0.05]">
            <button
              onClick={() => setIsCollapsed(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] cursor-pointer"
              title="Expand sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Verified Directorate & Enterprise Role Badge (Locked to Authenticated Account) */}
        <div className="border-b border-slate-200/80 dark:border-white/[0.08] p-3 bg-slate-50/60 dark:bg-white/[0.02]">
          {!isCollapsed ? (
            <div className="flex items-center gap-2.5 px-1 py-0.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-100 dark:bg-red-500/15 text-[#ED2618] border border-red-200 dark:border-red-500/25">
                <CurrentIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {currentConfig.shortTitle}
                  </span>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-500/20 text-[#ED2618] dark:text-red-400 uppercase tracking-wider">
                    {currentConfig.badge}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 truncate font-mono mt-0.5">
                  {currentConfig.subdomain}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex justify-center" title={`${currentConfig.title} (${currentConfig.subdomain})`}>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-100 dark:bg-red-500/15 text-[#ED2618] border border-red-200 dark:border-red-500/25">
                <CurrentIcon className="h-4 w-4" />
              </div>
            </div>
          )}
        </div>

        {/* Dynamic Navigation Sections per Dashboard */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {currentConfig.sections.map((section, sIdx) => (
            <div key={sIdx} className="space-y-1">
              {!isCollapsed && (
                <h5 className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
                  {section.label}
                </h5>
              )}
              {section.items
                .filter((item) => {
                  if (role === "SUPER_ADMIN") return true;
                  if (item.href === "/dashboard/gm" || item.href === "/dashboard/executive") {
                    return userCaps.positionTier === "EXECUTIVE";
                  }
                  if (item.href === "/legal") {
                    return userCaps.has("legal.manage_contracts") || userCaps.has("legal.compliance_audit") || userCaps.positionTier === "EXECUTIVE";
                  }
                  if (item.href === "/dashboard?tab=approvals") {
                    return userCaps.isManagerOrAbove;
                  }
                  if (item.href === "/access-keys" || item.href === "/users") {
                    return userCaps.has("it.provision_users");
                  }
                  return true;
                })
                .map((item) => {
                const Icon = item.icon;
                
                // Active route evaluation (including tab parameter matching)
                let isActive = false;
                if (item.href === "/") {
                  isActive = pathname === "/";
                } else if (item.tabId && item.href.startsWith("/hr")) {
                  isActive = pathname === "/hr" && (activeTabSearch === item.tabId || (!activeTabSearch && item.tabId === "overview"));
                } else if (item.tabId) {
                  isActive = pathname === "/dashboard" && (activeTabSearch === item.tabId || (!activeTabSearch && item.tabId === "overview"));
                } else {
                  isActive = pathname === item.href || pathname.startsWith(item.href + "/");
                }

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => handleNavItemClick(item)}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium transition-all",
                      isActive
                        ? "bg-red-50 dark:bg-red-500/10 text-[#ED2618] dark:text-red-400 font-semibold"
                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-white/[0.04] hover:text-slate-900 dark:hover:text-white",
                      isCollapsed && "lg:justify-center lg:px-0"
                    )}
                    title={isCollapsed ? item.title : undefined}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-[#ED2618] shadow-sm" />
                    )}

                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-colors",
                        isActive
                          ? "text-[#ED2618] dark:text-red-400"
                          : "text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200"
                      )}
                    />

                    {(!isCollapsed || mobileOpen) && (
                      <span className="flex-1 truncate">{item.title}</span>
                    )}

                    {(!isCollapsed || mobileOpen) && item.badge && (
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider",
                          isActive
                            ? "bg-red-200/60 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                            : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-400"
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>

        {/* User Profile & Full-Width Sign Out Button Footer */}
        <div className="border-t border-slate-200/80 dark:border-white/[0.08] p-3 space-y-2">
          {(!isCollapsed || mobileOpen) && (
            <div className="flex items-center gap-2.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] px-3 py-2 overflow-hidden border border-slate-100 dark:border-white/[0.05]">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-100 dark:bg-red-500/15 text-[#ED2618] dark:text-red-400 font-bold text-xs border border-red-200 dark:border-red-500/20">
                {user?.fullName?.charAt(0) || "A"}
              </div>
              <div className="overflow-hidden min-w-0">
                <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                  {user?.fullName || "Team Member"}
                </p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] text-slate-400 truncate">
                    {user?.department || "Dexta"}
                  </span>
                  {user?.jobTitle && (
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-300 truncate">
                      &bull;{" "}
                      {user?.department?.toUpperCase() === "IT" &&
                      user.jobTitle.toLowerCase() === "operations manager"
                        ? "IT Administrator"
                        : user.jobTitle}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            title="Sign Out of Workspace"
            className={cn(
              "flex w-full items-center justify-center gap-2 rounded-xl border border-red-200/80 dark:border-red-500/20 bg-red-50/70 dark:bg-red-500/10 px-3 py-2.5 text-xs font-bold text-[#ED2618] dark:text-red-400 hover:bg-[#ED2618] hover:text-white dark:hover:bg-[#ED2618] dark:hover:text-white transition-all cursor-pointer",
              isCollapsed && !mobileOpen && "px-0"
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {(!isCollapsed || mobileOpen) && (
              <span>Sign Out</span>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
