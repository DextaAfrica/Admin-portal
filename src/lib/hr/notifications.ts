import { prisma } from "@/lib/prisma";
import { sendWebPushToUsers } from "@/lib/notifications/web-push";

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
 * Dispatches a fail-safe in-app + off-session Web Push notification to a user or department
 * using DashboardNotification so HR, Payroll, Leave, Onboarding, Approvals, and IT alerts
 * reach staff devices even when logged out.
 */
export async function dispatchHrNotification(payload: HrNotificationPayload): Promise<void> {
  try {
    const dept = (payload.department || "ALL").toUpperCase();
    const link = payload.link || "/hr";

    await prisma.dashboardNotification.create({
      data: {
        userId: payload.userId ?? null,
        department: dept,
        title: payload.title,
        message: payload.message,
        type: payload.type || "SYSTEM_ALERT",
        link,
        metadata: payload.metadata ? JSON.stringify(payload.metadata) : null,
      },
    });

    if (payload.userId) {
      await sendWebPushToUsers([payload.userId], {
        title: payload.title,
        body: payload.message,
        url: link,
        tag: `dexta-${payload.type || "alert"}`,
      }).catch(() => {});
    } else {
      const targetUsers = await prisma.user.findMany({
        where: {
          status: "ACTIVE",
          role: { notIn: ["CLIENT", "INVESTOR", "PARTNER"] },
          ...(dept !== "ALL" ? { department: dept } : {}),
        },
        select: { id: true },
      });
      if (targetUsers.length > 0) {
        await sendWebPushToUsers(
          targetUsers.map((u) => u.id),
          {
            title: payload.title,
            body: payload.message,
            url: link,
            tag: `dexta-${dept}-${payload.type || "alert"}`,
          }
        ).catch(() => {});
      }
    }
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
