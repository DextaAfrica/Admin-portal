export interface WorkspaceRoutingInput {
  role?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  primaryWorkspace?: string | null;
  assignedModules?: string | null;
}

const DEFAULT_MODULES_BY_WORKSPACE: Record<string, string[]> = {
  hr: ["hr", "storage"],
  crm: ["crm", "forms", "storage"],
  clan: ["clan", "forms", "campaigns", "storage"],
  finance: ["finance", "reports", "storage"],
  systems: ["systems", "users", "forms", "storage"],
  executive: ["dashboard", "hr", "crm", "finance", "projects", "reports", "storage"],
  operations: ["operations", "projects", "visitors", "storage"],
};

/**
 * Infers the primaryWorkspace and default assignedModules from department/jobTitle/role
 * when IT provisions a team profile.
 */
export function resolveDefaultWorkspaceAndModules(input: {
  department?: string | null;
  jobTitle?: string | null;
  role?: string | null;
  primaryWorkspace?: string | null;
  assignedModules?: string[] | null;
}): { primaryWorkspace: string; assignedModules: string } {
  const dept = (input.department || "").toUpperCase();
  const title = (input.jobTitle || "").toUpperCase();
  const role = (input.role || "").toUpperCase();
  const explicitWs = (input.primaryWorkspace || "").toLowerCase().trim();

  let workspace = explicitWs;
  if (!workspace) {
    if (dept === "HR" || dept === "HUMAN RESOURCES" || role === "HR_MANAGER" || title.includes("HR") || title.includes("HUMAN RESOURCES")) {
      workspace = "hr";
    } else if (dept === "COMMERCIAL" || title.includes("SALES") || title.includes("COMMERCIAL") || title.includes("CRM")) {
      workspace = "crm";
    } else if (title.includes("CLAN") || title.includes("ACADEMY")) {
      workspace = "clan";
    } else if (dept === "FINANCE" || dept === "ACCOUNTS" || title.includes("FINANCE") || title.includes("TREASURY")) {
      workspace = "finance";
    } else if (dept === "IT" || role === "IT_ADMIN" || title.includes("SYSTEMS")) {
      workspace = "systems";
    } else if (dept === "EXECUTIVE" || role === "SUPER_ADMIN" || title.includes("CEO") || title.includes("MANAGING DIRECTOR") || title.includes("GENERAL MANAGER")) {
      workspace = "executive";
    } else {
      workspace = "operations";
    }
  }

  const modules =
    Array.isArray(input.assignedModules) && input.assignedModules.length > 0
      ? input.assignedModules
      : DEFAULT_MODULES_BY_WORKSPACE[workspace] || DEFAULT_MODULES_BY_WORKSPACE.operations;

  return {
    primaryWorkspace: workspace,
    assignedModules: JSON.stringify(modules),
  };
}

/**
 * Resolves the unique home dashboard route for a signed-in user based on their
 * provisioned workspace, department, role, and job title.
 */
export function resolveUserHomeDashboard(user: WorkspaceRoutingInput): string {
  const ws = (user.primaryWorkspace || "").toLowerCase().trim();
  const dept = (user.department || "").toUpperCase();
  const role = (user.role || "").toUpperCase();
  const title = (user.jobTitle || "").toUpperCase();

  // Explicit workspace assignment takes highest priority
  if (ws === "hr") return "/hr";
  if (ws === "crm") return "/crm-portal";
  if (ws === "clan") return "/clan";
  if (ws === "finance") return "/reports";
  if (ws === "systems") return "/it";
  if (ws === "operations") return "/dashboard?tab=operations";

  // Role/Department/Title-based fallback
  if (title.includes("CEO") || title.includes("MANAGING DIRECTOR") || title === "MD") {
    return "/dashboard/md";
  }
  if (title.includes("GENERAL MANAGER") || title === "GM") {
    return "/dashboard/gm";
  }
  if (dept === "HR" || dept === "HUMAN RESOURCES" || role === "HR_MANAGER" || title.includes("HR") || title.includes("HUMAN RESOURCES")) {
    return "/hr";
  }
  if (dept === "COMMERCIAL" || title.includes("SALES") || title.includes("COMMERCIAL")) {
    return "/crm-portal";
  }
  if (dept === "FINANCE" || dept === "ACCOUNTS") {
    return "/reports";
  }
  if (dept === "IT" || role === "IT_ADMIN") {
    return "/it";
  }

  return "/dashboard";
}

export function describeWorkspaceLabel(user: WorkspaceRoutingInput): string {
  const route = resolveUserHomeDashboard(user);
  switch (route) {
    case "/hr":
      return "People & HR Command Center";
    case "/crm-portal":
      return "Dexta CRM Sales Desk";
    case "/clan":
      return "Dexta Clan Academy Desk";
    case "/reports":
      return "Finance & Treasury Desk";
    case "/it":
      return "Systems IT Command";
    case "/dashboard/md":
      return "Executive MD Suite";
    case "/dashboard/gm":
      return "General Manager Desk";
    case "/dashboard?tab=operations":
      return "Operations Fleet Desk";
    default:
      return "Executive Operations Workspace";
  }
}
