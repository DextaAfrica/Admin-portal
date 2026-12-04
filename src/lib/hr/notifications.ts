import { prisma } from "@/lib/prisma";

export interface HrNotificationPayload {
  userId?: string | null;
  department?: "HR" | "OPERATIONS" | "FINANCE" | "IT" | "EXECUTIVE" | "ALL" | string;
  title: string;
  message: string;
  type?:
    | "APPROVAL_REQUEST"
    | "APPROVAL_GRANTED"
    | "APPROVAL_REJECTED"
    | "SYSTEM_ALERT"
    | "TRANSACTION";
  link?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Dispatches a fail-safe in-app notification to a user or department
 * using DashboardNotification so HR workflow transitions notify IT, Finance,
 * Management, Line Managers, and Employees without blocking the primary action.
 */
export async function dispatchHrNotification(payload: HrNotificationPayload): Promise<void> {
  try {
    await prisma.dashboardNotification.create({
      data: {
        userId: payload.userId ?? null,
        department: (payload.department || "ALL").toUpperCase(),
        title: payload.title,
        message: payload.message,
        type: payload.type || "SYSTEM_ALERT",
        link: payload.link || "/hr",
        metadata: payload.metadata ? JSON.stringify(payload.metadata) : null,
      },
    });
  } catch (err) {
    console.warn("[HR Notification] Non-fatal dispatch error:", err);
  }
}

/**
 * Convenience helper to notify multiple departments in parallel (e.g. IT + Finance + Admin on offboarding).
 */
export async function dispatchHrDepartmentNotifications(
  departments: Array<"HR" | "OPERATIONS" | "FINANCE" | "IT" | "EXECUTIVE">,
  payload: Omit<HrNotificationPayload, "department">
): Promise<void> {
  await Promise.all(
    departments.map((department) =>
      dispatchHrNotification({
        ...payload,
        department,
      })
    )
  );
}
