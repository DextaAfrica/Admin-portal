import { prisma } from "@/lib/prisma";

export interface ChatAttachmentMeta {
  type: "VOICE" | "VIDEO" | "FILE" | "MEETING";
  url: string;
  durationSec?: number;
  fileName?: string;
  roomId?: string;
  title?: string;
  callMode?: "VIDEO" | "AUDIO";
}

export interface ChannelChatMeta {
  pinnedMessageId?: string | null;
  reactions: Record<string, Record<string, string[]>>;
  replies: Record<string, { id: string; senderName: string; body: string }>;
  attachments?: Record<string, ChatAttachmentMeta>;
  edited?: Record<string, string>;
  starred?: Record<string, string[]>;
  typing: Record<string, { name: string; at: number }>;
}

const EMPTY_META: ChannelChatMeta = {
  pinnedMessageId: null,
  reactions: {},
  replies: {},
  attachments: {},
  edited: {},
  starred: {},
  typing: {},
};

export async function getChannelChatMeta(channelId: string): Promise<ChannelChatMeta> {
  const row = await prisma.systemSetting
    .findUnique({ where: { key: `CHAT_META_${channelId}` } })
    .catch(() => null);
  if (!row?.value) return { ...EMPTY_META, reactions: {}, replies: {}, typing: {} };
  try {
    const parsed = JSON.parse(row.value);
    const now = Date.now();
    const typing: Record<string, { name: string; at: number }> = {};
    if (parsed.typing && typeof parsed.typing === "object") {
      for (const [uid, info] of Object.entries(parsed.typing as Record<string, { name: string; at: number }>)) {
        if (info && now - info.at < 6500) {
          typing[uid] = info;
        }
      }
    }
    return {
      pinnedMessageId: parsed.pinnedMessageId || null,
      reactions: parsed.reactions || {},
      replies: parsed.replies || {},
      attachments: parsed.attachments || {},
      edited: parsed.edited || {},
      starred: parsed.starred || {},
      typing,
    };
  } catch {
    return { ...EMPTY_META, reactions: {}, replies: {}, attachments: {}, edited: {}, starred: {}, typing: {} };
  }
}

export async function saveChannelChatMeta(
  channelId: string,
  meta: ChannelChatMeta
): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: `CHAT_META_${channelId}` },
    create: {
      key: `CHAT_META_${channelId}`,
      value: JSON.stringify(meta),
      description: `Chat metadata (reactions, replies, pins, typing) for channel ${channelId}`,
    },
    update: { value: JSON.stringify(meta) },
  });
}

export async function generateDextaBotReply(
  rawPrompt: string,
  user: { id: string; fullName?: string | null; email: string; department?: string | null }
): Promise<string> {
  const q = rawPrompt.replace(/@dexta/gi, "").trim().toLowerCase();
  const firstName = (user.fullName || "Colleague").split(" ")[0];

  const [emp, pendingLeaves, payrollRuns, allStaff, kpiCount] = await Promise.all([
    prisma.employeeProfile
      .findFirst({
        where: { OR: [{ userId: user.id }, { workEmail: user.email.toLowerCase() }] },
        select: {
          employeeNumber: true,
          department: true,
          jobTitle: true,
          annualLeaveBalance: true,
          usedLeaveDays: true,
        },
      })
      .catch(() => null),
    prisma.leaveRequest.count({ where: { status: "PENDING" } }).catch(() => 0),
    prisma.payrollRun.findMany({ orderBy: { period: "desc" }, take: 1 }).catch(() => []),
    prisma.employeeProfile
      .findMany({
        where: { status: { in: ["ACTIVE", "PROBATION", "ON_LEAVE", "ONBOARDING"] } },
        select: { fullName: true, department: true, jobTitle: true, employeeNumber: true },
        orderBy: { fullName: "asc" },
      })
      .catch(() => []),
    prisma.performanceKPI.count().catch(() => 0),
  ]);

  if (/staff|team|directory|colleague|who|synced|people|department/.test(q)) {
    const preview = allStaff
      .slice(0, 12)
      .map((s) => `• ${s.fullName} (${s.employeeNumber}) — ${s.jobTitle} • ${s.department}`)
      .join("\n");
    return `Hi ${firstName}! **${allStaff.length}** active staff profiles are synced across User Accounts & HR Directory:\n${preview || "• No staff profiles found."}${allStaff.length > 12 ? `\n...and ${allStaff.length - 12} more.` : ""}`;
  }

  if (/kpi|performance|appraisal|score/.test(q)) {
    return `Hi ${firstName}! **KPI & Performance Monitor** status:\n• Active KPIs tracked: **${kpiCount}** across **${allStaff.length}** synced staff.\n• Covers all departments including HR, Finance, IT, Operations, and Sales.\n• Open HR → Performance & Exit → **1. Performance Monitor** to view live scorecards or apply role KPI templates.`;
  }

  if (/leave|holiday|vacation|balance|off/.test(q)) {
    if (emp) {
      const remaining = Math.max(0, (emp.annualLeaveBalance || 20) - (emp.usedLeaveDays || 0));
      return `Hi ${firstName}! Here is your live Leave Summary:\n• Annual Allowance: ${emp.annualLeaveBalance} days\n• Used: ${emp.usedLeaveDays} days\n• Remaining Balance: ${remaining} days\n\nThere are currently ${pendingLeaves} pending leave request(s) in the HR queue. You can apply or review requests under HR → Leave Management.`;
    }
    return `Hi ${firstName}! There are currently ${pendingLeaves} pending leave request(s) in HR. Open HR → Leave Management to submit or review a leave form.`;
  }

  if (/payroll|salary|payslip|tax|paye|pension/.test(q)) {
    const latest = payrollRuns[0];
    const runLine = latest
      ? `Latest Payroll Run: **${latest.title}** (${latest.period}) — Status: **${latest.status.replace(/_/g, " ")}**.`
      : "No payroll run has been created for this period yet.";
    return `Hi ${firstName}! Here is the live Payroll status:\n• ${runLine}\n• Engine: Nigeria Tax Act 2025 (40/20/15/10/5/10 split, 8%/10% PRA PenCom, 1% NSITF, 20% Rent Relief up to ₦500k).\n• Open HR → Payroll to edit Monthly Inputs, generate the Schedule PDF, or send to Accounts.`;
  }

  if (/onboard|vault|document|ndpa|link/.test(q)) {
    return `Hi ${firstName}! About the Encrypted Onboarding Vault:\n• Links stay active for **5 days** and are protected by 6-digit email OTP + AES-256-GCM encryption.\n• Staff can upload multiple credentials per category (B.Sc/HND, NYSC, Professional Certs) and submit for automated integrity scanning.\n• HR can dispatch links in bulk from HR → Staff Directory → Bulk Send Onboarding Links.`;
  }

  if (/biometric|attendance|clock|scanner/.test(q)) {
    return `Hi ${firstName}! Biometric Attendance Sync is active:\n• Open HR → Attendance & Time → **Biometric Scanner Sync** to register your ZKTeco/Hikvision scanner, map staff badge IDs, or import \`.dat\`/\`.csv\` logs.\n• Punches after 09:15 WAT are automatically flagged \`LATE\`.`;
  }

  if (/draft|announce|memo|broadcast/.test(q)) {
    return `Here is a quick announcement draft you can copy & send:\n\n"Dear Team,\nPlease be reminded to complete your monthly updates and verify your personnel records on the Dexta Africa Portal before Friday at 5:00 PM WAT. Thank you for your cooperation!\n— ${user.fullName || "Management"}"`;
  }

  return `Hello ${firstName}! I'm **Dexta AI Assistant**, your workspace bot.\nYou can ask me about:\n• **Leave balance** ("What is my leave balance?")\n• **Payroll status** ("Check payroll status")\n• **Onboarding Vault** ("How do 5-day onboarding links work?")\n• **Biometric Attendance** ("How to sync the biometric scanner?")\n• **Announcements** ("Draft a team announcement")\n\nTip: Mention \`@dexta\` in any team channel to summon me there too!`;
}
