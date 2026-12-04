import { NextResponse } from "next/server";

export interface GuardUser {
  id: string;
  role?: string | null;
  department?: string | null;
  primaryWorkspace?: string | null;
}

export function getNormalizedUserContext(user: GuardUser) {
  const role = (user.role || "").toUpperCase();
  const department = (user.department || "").toUpperCase();
  const workspace = (user.primaryWorkspace || "").toUpperCase();
  const isSuperOrExec =
    role === "SUPER_ADMIN" || role === "MD" || role === "CEO" || department === "EXECUTIVE";

  return { role, department, workspace, isSuperOrExec };
}

/**
 * Checks whether the authenticated user belongs to Executive/SuperAdmin
 * or one of the allowed departments/workspaces. Returns a 403 NextResponse if denied.
 */
export function requireDepartmentAccess(
  user: GuardUser,
  allowedDepartments: string[],
  errorMessage = "Forbidden: Insufficient department clearance."
): NextResponse | null {
  const ctx = getNormalizedUserContext(user);
  if (ctx.isSuperOrExec) return null;

  const allowed = allowedDepartments.map((d) => d.toUpperCase());
  if (
    allowed.includes(ctx.department) ||
    allowed.includes(ctx.workspace) ||
    allowed.includes(ctx.role)
  ) {
    return null;
  }

  return NextResponse.json({ error: errorMessage }, { status: 403 });
}
