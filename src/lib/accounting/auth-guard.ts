import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";

export function canApproveAccounting(user: {
  role?: string | null;
  roleBlueprint?: string | null;
  department?: string | null;
  seniorityLevel?: string | null;
  jobTitle?: string | null;
}): boolean {
  const role = String(user.role || "").toUpperCase();
  const blueprint = String(user.roleBlueprint || "").toUpperCase();
  const seniority = String(user.seniorityLevel || "").toUpperCase();
  const dept = String(user.department || "").toUpperCase();
  const title = String(user.jobTitle || "").toUpperCase();

  if (blueprint === "FINANCE_OFFICER" || blueprint === "PAYROLL_OFFICER") {
    return false;
  }

  const isManagerTitle =
    title.includes("CHIEF FINANCIAL") ||
    title.includes("CFO") ||
    title.includes("FINANCE CONTROLLER") ||
    title.includes("HEAD OF FINANCE") ||
    title.includes("ACCOUNT MANAGER") ||
    title.includes("FINANCE MANAGER") ||
    title.includes("DIRECTOR");

  return (
    role === "SUPER_ADMIN" ||
    role === "ADMIN" ||
    blueprint === "FINANCE_MANAGER" ||
    dept === "EXECUTIVE" ||
    seniority === "EXECUTIVE" ||
    isManagerTitle ||
    (dept === "FINANCE" && (seniority === "SENIOR" || seniority === "EXECUTIVE" || role === "ADMIN"))
  );
}

export async function requireAccountingAccess(allowOperationsForRequisition = false) {
  const { user } = await getCurrentSession();
  if (!user) {
    return {
      user: null,
      canApprove: false,
      denied: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const role = String(user.role || "").toUpperCase();
  const dept = String(user.department || "").toUpperCase();
  const isFinanceOrExec =
    role === "SUPER_ADMIN" ||
    role === "ADMIN" ||
    role === "AUDITOR" ||
    dept === "FINANCE" ||
    dept === "EXECUTIVE" ||
    dept === "IT";

  const isOpsAllowed =
    allowOperationsForRequisition &&
    (dept === "OPERATIONS" || dept === "HR" || dept === "ARCHITECTURE" || dept === "SALES");

  if (!isFinanceOrExec && !isOpsAllowed) {
    return {
      user: null,
      canApprove: false,
      denied: NextResponse.json(
        { error: "Forbidden: Accounting & ERP access requires Finance, Executive, or Admin clearance." },
        { status: 403 }
      ),
    };
  }

  return { user, canApprove: canApproveAccounting(user), denied: null };
}
