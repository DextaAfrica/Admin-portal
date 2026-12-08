import {
  resolveUserCapabilities,
  ROLE_BLUEPRINTS,
  RoleBlueprintId,
} from "./rbac";

export interface WorkspaceRoutingInput {
  role?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  seniorityLevel?: string | null;
  primaryWorkspace?: string | null;
  assignedModules?: string | null;
}

/**
 * Infers the primaryWorkspace and default assignedModules from roleBlueprint / department / jobTitle
 * when IT or Super Admin provisions a team profile.
 */
export function resolveDefaultWorkspaceAndModules(input: {
  department?: string | null;
  jobTitle?: string | null;
  role?: string | null;
  seniorityLevel?: string | null;
  primaryWorkspace?: string | null;
  roleBlueprint?: string | null;
  assignedModules?: string[] | null;
}): {
  primaryWorkspace: string;
  assignedModules: string;
  positionTier: string;
  roleBlueprint: string;
  permissionsJSON: string;
} {
  const explicitBpCandidate =
    input.roleBlueprint && input.roleBlueprint in ROLE_BLUEPRINTS
      ? ROLE_BLUEPRINTS[input.roleBlueprint as RoleBlueprintId]
      : null;
  const normDept = (value?: string | null) => {
    const v = (value || "").toUpperCase().replace(/[ _-]+/g, " ").trim();
    if (["HR", "HUMAN RESOURCES", "PEOPLE"].includes(v)) return "HR";
    if (["FINANCE", "ACCOUNTS", "ACCOUNTING"].includes(v)) return "FINANCE";
    if (["IT", "IT GOVERNANCE", "TECHNOLOGY"].includes(v)) return "IT";
    if (["ENGINEERING", "ARCHITECTURE", "PROJECTS"].includes(v)) return "PROJECTS";
    if (["SALES", "COMMERCIAL"].includes(v)) return "COMMERCIAL";
    return v;
  };
  const explicitBp = explicitBpCandidate && normDept(explicitBpCandidate.department) === normDept(input.department)
    ? explicitBpCandidate
    : null;

  const caps = explicitBp
    ? { blueprint: explicitBp }
    : resolveUserCapabilities({
        role: input.role,
        department: input.department,
        jobTitle: input.jobTitle,
        seniorityLevel: input.seniorityLevel,
        primaryWorkspace: input.primaryWorkspace,
      });

  const workspace = caps.blueprint.primaryWorkspace;
  const modules =
    Array.isArray(input.assignedModules) && input.assignedModules.length > 0
      ? input.assignedModules
      : caps.blueprint.assignedModules;

  return {
    primaryWorkspace: workspace,
    assignedModules: JSON.stringify(modules),
    positionTier: caps.blueprint.positionTier,
    roleBlueprint: caps.blueprint.id,
    permissionsJSON: JSON.stringify(caps.blueprint.permissions),
  };
}

/**
 * Resolves the unique home dashboard route for a signed-in user based on their
 * provisioned role blueprint, position tier, department, and job title.
 */
export function resolveUserHomeDashboard(user: WorkspaceRoutingInput): string {
  return resolveUserCapabilities(user).homeRoute;
}

export function describeWorkspaceLabel(user: WorkspaceRoutingInput): string {
  return resolveUserCapabilities(user).dashboardTitle;
}
