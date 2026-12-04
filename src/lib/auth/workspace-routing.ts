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
} {
  const explicitBp =
    input.roleBlueprint && input.roleBlueprint in ROLE_BLUEPRINTS
      ? ROLE_BLUEPRINTS[input.roleBlueprint as RoleBlueprintId]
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

  const workspace = input.primaryWorkspace?.toLowerCase().trim() || caps.blueprint.primaryWorkspace;
  const modules =
    Array.isArray(input.assignedModules) && input.assignedModules.length > 0
      ? input.assignedModules
      : caps.blueprint.assignedModules;

  return {
    primaryWorkspace: workspace,
    assignedModules: JSON.stringify(modules),
    positionTier: caps.blueprint.positionTier,
    roleBlueprint: caps.blueprint.id,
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
