import { prisma } from "@/lib/prisma";
import { compileTemplate, sendEmail } from "./dispatcher";
import { ensureEmailCampaignsSchema } from "./campaign-schema";

export interface BatchConfig {
  mode: "count" | "size";
  batchCount: number;
  batchSize: number;
  delaySeconds: number;
  manualStep?: boolean;
}

export interface ResolvedRecipient {
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  company: string;
  category: string;
}

export const DEFAULT_BATCH_CONFIG: BatchConfig = {
  mode: "count",
  batchCount: 3,
  batchSize: 50,
  delaySeconds: 30,
  manualStep: false,
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientSmtpError(errMsg: string): boolean {
  const lower = errMsg.toLowerCase();
  return (
    lower.includes("timeout") ||
    lower.includes("econnreset") ||
    lower.includes("etimedout") ||
    lower.includes("421") ||
    lower.includes("450") ||
    lower.includes("451") ||
    lower.includes("452") ||
    lower.includes("rate") ||
    lower.includes("too many")
  );
}

/**
 * Splits recipients evenly into N batches (when mode === "count")
 * or into chunks of max M recipients (when mode === "size").
 */
export function partitionRecipients<T>(
  recipients: T[],
  config: BatchConfig
): T[][] {
  if (recipients.length === 0) return [];

  if (config.mode === "size") {
    const size = Math.max(1, Math.min(500, Math.floor(config.batchSize || 50)));
    const chunks: T[][] = [];
    for (let i = 0; i < recipients.length; i += size) {
      chunks.push(recipients.slice(i, i + size));
    }
    return chunks;
  }

  // mode === "count": evenly distribute across N batches
  const count = Math.max(
    1,
    Math.min(recipients.length, Math.floor(config.batchCount || 1))
  );
  const chunks: T[][] = [];
  const baseSize = Math.floor(recipients.length / count);
  const remainder = recipients.length % count;
  let offset = 0;

  for (let i = 0; i < count; i++) {
    const len = baseSize + (i < remainder ? 1 : 0);
    if (len > 0) {
      chunks.push(recipients.slice(offset, offset + len));
      offset += len;
    }
  }
  return chunks;
}

function inferFirstNameFromEmail(email: string): string {
  const local = email.split("@")[0] || "";
  const cleaned = local.replace(/\d+$/g, "");
  const parts = cleaned.split(/[._-]+/).filter((p) => p.length >= 2);
  if (parts.length >= 2) {
    return parts[0].charAt(0).toUpperCase() + parts[0].slice(1).toLowerCase();
  }
  return "Partner";
}

export async function resolveCampaignRecipients(
  targetCategory?: string,
  customRecipients?: Array<{
    email: string;
    fullName?: string;
    firstName?: string;
    lastName?: string;
    company?: string;
    category?: string;
  }>
): Promise<ResolvedRecipient[]> {
  const recipientMap = new Map<string, ResolvedRecipient>();

  const tokens = (targetCategory || "ALL")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  const hasNone = tokens.includes("NONE") || tokens.includes("CUSTOM_LIST");
  const hasAll = !hasNone && (tokens.length === 0 || tokens.includes("ALL"));

  if (!hasNone) {
    const formSlugs = tokens
      .filter((t) => t.startsWith("FORM:"))
      .map((t) => t.replace("FORM:", "").trim())
      .filter(Boolean);
    const categories = tokens.filter((t) => !t.startsWith("FORM:") && t !== "ALL");

    // 1. Query AudienceSubscriber directory for ALL or selected categories
    if (hasAll || categories.length > 0) {
      const whereClause: any = { status: "SUBSCRIBED" };
      if (!hasAll) {
        whereClause.category = categories.length === 1 ? categories[0] : { in: categories };
      }

      const subscribers = await prisma.audienceSubscriber.findMany({
        where: whereClause,
      });

      for (const sub of subscribers) {
        if (sub.email) {
          const cleanEmail = sub.email.trim().toLowerCase();
          const fallbackFirst = inferFirstNameFromEmail(cleanEmail);
          recipientMap.set(cleanEmail, {
            email: cleanEmail,
            firstName: sub.firstName || sub.company || fallbackFirst,
            lastName: sub.lastName || "",
            fullName:
              [sub.firstName, sub.lastName].filter(Boolean).join(" ") ||
              sub.company ||
              fallbackFirst,
            company: sub.company || "Partner",
            category: sub.category || "General",
          });
        }
      }
    }

    // 2. Query selected Registration Forms
    for (const formSlug of formSlugs) {
      const form = await prisma.customForm.findUnique({
        where: { slug: formSlug },
        include: { submissions: true },
      });
      if (form) {
        for (const sub of form.submissions) {
          if (sub.email && !recipientMap.has(sub.email.trim().toLowerCase())) {
            const cleanEmail = sub.email.trim().toLowerCase();
            const parts = (sub.fullName || "").trim().split(/\s+/);
            const fallbackFirst = inferFirstNameFromEmail(cleanEmail);
            recipientMap.set(cleanEmail, {
              email: cleanEmail,
              firstName: parts[0] || sub.fullName || fallbackFirst,
              lastName: parts.slice(1).join(" ") || "",
              fullName: sub.fullName || fallbackFirst,
              company: sub.company || "Partner",
              category: sub.category || "Attendee",
            });
          }
        }
      }
    }

    // 3. Fallback/inclusion of form submissions when targeting ALL
    if (hasAll) {
      const submissions = await prisma.formSubmission.findMany({
        select: { email: true, fullName: true, company: true, category: true },
      });
      for (const sub of submissions) {
        if (sub.email && !recipientMap.has(sub.email.trim().toLowerCase())) {
          const cleanEmail = sub.email.trim().toLowerCase();
          const parts = (sub.fullName || "").trim().split(/\s+/);
          const fallbackFirst = inferFirstNameFromEmail(cleanEmail);
          recipientMap.set(cleanEmail, {
            email: cleanEmail,
            firstName: parts[0] || sub.fullName || fallbackFirst,
            lastName: parts.slice(1).join(" ") || "",
            fullName: sub.fullName || fallbackFirst,
            company: sub.company || "Partner",
            category: sub.category || "Attendee",
          });
        }
      }
    }
  }

  // 4. Additively merge any uploaded/pasted/external custom recipients (enriching missing names from DB)
  if (customRecipients && Array.isArray(customRecipients) && customRecipients.length > 0) {
    const missingNameEmails = customRecipients
      .filter((item) => item.email && item.email.includes("@") && !item.firstName && !item.fullName)
      .map((item) => item.email.trim().toLowerCase());

    const dbNameLookup = new Map<string, { firstName?: string; lastName?: string; fullName?: string; company?: string }>();
    if (missingNameEmails.length > 0) {
      const [subs, forms, users] = await Promise.all([
        prisma.audienceSubscriber.findMany({
          where: { email: { in: missingNameEmails } },
          select: { email: true, firstName: true, lastName: true, company: true },
        }),
        prisma.formSubmission.findMany({
          where: { email: { in: missingNameEmails } },
          select: { email: true, fullName: true, company: true },
        }),
        prisma.user.findMany({
          where: { email: { in: missingNameEmails } },
          select: { email: true, fullName: true },
        }),
      ]);
      for (const u of users) {
        if (u.email && u.fullName) dbNameLookup.set(u.email.toLowerCase(), { fullName: u.fullName });
      }
      for (const f of forms) {
        if (f.email && f.fullName) dbNameLookup.set(f.email.toLowerCase(), { fullName: f.fullName, company: f.company || undefined });
      }
      for (const s of subs) {
        if (s.email && (s.firstName || s.lastName || s.company)) {
          dbNameLookup.set(s.email.toLowerCase(), {
            firstName: s.firstName || undefined,
            lastName: s.lastName || undefined,
            company: s.company || undefined,
          });
        }
      }
    }

    for (const item of customRecipients) {
      if (item.email && item.email.includes("@")) {
        const cleanEmail = item.email.trim().toLowerCase();
        const existing = recipientMap.get(cleanEmail);
        const dbMatch = dbNameLookup.get(cleanEmail);
        const resolvedFullName =
          item.fullName ||
          [item.firstName, item.lastName].filter(Boolean).join(" ") ||
          dbMatch?.fullName ||
          [dbMatch?.firstName, dbMatch?.lastName].filter(Boolean).join(" ") ||
          dbMatch?.company ||
          existing?.fullName;

        const parts = (resolvedFullName || "").trim().split(/\s+/).filter(Boolean);
        const fallbackFirst = inferFirstNameFromEmail(cleanEmail);
        const resolvedFirst =
          item.firstName ||
          dbMatch?.firstName ||
          parts[0] ||
          existing?.firstName ||
          fallbackFirst;

        recipientMap.set(cleanEmail, {
          email: cleanEmail,
          firstName: resolvedFirst,
          lastName: item.lastName || dbMatch?.lastName || parts.slice(1).join(" ") || existing?.lastName || "",
          fullName: resolvedFullName || resolvedFirst,
          company: item.company || dbMatch?.company || existing?.company || "Partner",
          category: item.category || existing?.category || "Custom List",
        });
      }
    }
  }

  return Array.from(recipientMap.values());
}

/**
 * Creates persistent batches and dispatches Batch #1 immediately.
 * Subsequent batches are scheduled at `delaySeconds` intervals (or held for manual trigger).
 */
export async function startBatchedCampaign(
  campaignId: string,
  targetCategory?: string,
  customRecipients?: Array<any>,
  rawConfig?: Partial<BatchConfig>
) {
  await ensureEmailCampaignsSchema();

  const campaign = await prisma.emailCampaign.findUnique({
    where: { id: campaignId },
    include: { batches: { select: { id: true, status: true } } },
  });
  if (!campaign) throw new Error("Campaign not found");

  // Idempotency guard: if this campaign is already actively dispatching with
  // pending/sending batches, return the live state instead of wiping & re-sending.
  const hasActiveBatches = campaign.batches.some(
    (b) => b.status === "PENDING" || b.status === "SENDING"
  );
  if (campaign.status === "SENDING" && hasActiveBatches) {
    kickCampaignWorker(campaignId);
    return getCampaignBatchStatus(campaignId);
  }

  const recipients = await resolveCampaignRecipients(targetCategory, customRecipients);
  if (recipients.length === 0) {
    throw new Error(
      "No eligible email recipients found in the selected target group."
    );
  }

  const config: BatchConfig = {
    mode: rawConfig?.mode === "size" ? "size" : "count",
    batchCount: Number(rawConfig?.batchCount) > 0 ? Number(rawConfig?.batchCount) : 1,
    batchSize: Number(rawConfig?.batchSize) > 0 ? Number(rawConfig?.batchSize) : 50,
    delaySeconds:
      typeof rawConfig?.delaySeconds === "number" && rawConfig.delaySeconds >= 0
        ? rawConfig.delaySeconds
        : 30,
    manualStep: Boolean(rawConfig?.manualStep),
  };

  const chunks = partitionRecipients(recipients, config);
  const now = Date.now();

  // Clear any prior uncompleted batch plan if re-dispatching
  await prisma.$transaction(async (tx) => {
    await tx.emailCampaignBatch.deleteMany({ where: { campaignId } });

    await tx.emailCampaign.update({
      where: { id: campaignId },
      data: {
        status: "SENDING",
        recipientCount: recipients.length,
        totalBatches: chunks.length,
        completedBatches: 0,
        sentCount: 0,
        failedCount: 0,
        batchConfig: JSON.stringify(config),
      },
    });

    for (let idx = 0; idx < chunks.length; idx++) {
      const chunk = chunks[idx];
      const scheduledFor =
        idx === 0
          ? new Date(now)
          : config.manualStep
          ? null
          : new Date(now + idx * config.delaySeconds * 1000);

      const batch = await tx.emailCampaignBatch.create({
        data: {
          campaignId,
          batchNumber: idx + 1,
          status: "PENDING",
          totalCount: chunk.length,
          scheduledFor,
        },
      });

      await tx.emailCampaignRecipient.createMany({
        data: chunk.map((rec) => ({
          campaignId,
          batchId: batch.id,
          email: rec.email,
          firstName: rec.firstName,
          lastName: rec.lastName,
          fullName: rec.fullName,
          company: rec.company,
          category: rec.category,
          status: "PENDING",
        })),
      });
    }
  });

  // Dispatch Batch #1 asynchronously via guarded worker so HTTP/2 returns immediately
  kickCampaignWorker(campaignId);

  return getCampaignBatchStatus(campaignId);
}

/**
 * Executes a single PENDING batch with per-recipient checkpointing,
 * jitter throttling, and automatic transient retry.
 */
export async function executeBatch(batchId: string) {
  // Atomic claim: prevents duplicate execution under concurrent polling or cron workers
  const claimed = await prisma.emailCampaignBatch.updateMany({
    where: { id: batchId, status: "PENDING" },
    data: { status: "SENDING", startedAt: new Date() },
  });
  if (claimed.count === 0) {
    return null;
  }

  const batch = await prisma.emailCampaignBatch.findUnique({
    where: { id: batchId },
    include: {
      campaign: true,
      recipients: { where: { status: "PENDING" } },
    },
  });
  if (!batch || !batch.campaign) {
    throw new Error("Batch not found");
  }

  if (batch.recipients.length === 0) {
    await syncCampaignProgress(batch.campaignId);
    return batch;
  }

  const escapeVar = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const portalUrl = process.env.NEXT_PUBLIC_APP_URL || "https://admin.dextaafrica.com";
  let batchSent = 0;
  let batchFailed = 0;
  let lastError = "";
  let abortedStatus: "CANCELLED" | "PAUSED" | null = null;

  for (let i = 0; i < batch.recipients.length; i++) {
    // Mid-flight kill-switch / pause check before every single email
    const liveCampaign = await prisma.emailCampaign.findUnique({
      where: { id: batch.campaignId },
      select: { status: true },
    });
    if (liveCampaign?.status === "CANCELLED") {
      abortedStatus = "CANCELLED";
      break;
    }
    if (liveCampaign?.status === "PAUSED") {
      abortedStatus = "PAUSED";
      break;
    }

    const rec = batch.recipients[i];
    const unsubscribeLink = `${portalUrl}/unsubscribe?email=${encodeURIComponent(rec.email)}`;
    const personalizedHtml = compileTemplate(batch.campaign.contentHtml, {
      firstName: escapeVar(rec.firstName || "Partner"),
      lastName: escapeVar(rec.lastName || ""),
      fullName: escapeVar(rec.fullName || rec.firstName || "Partner"),
      company: escapeVar(rec.company || "Partner"),
      category: escapeVar(rec.category || "General"),
      portalUrl,
      unsubscribeLink,
    });

    let delivered = false;
    let messageId: string | undefined;
    let errMsg = "";
    let attempts = rec.attempts;

    // Up to 2 automatic retries on transient SMTP/network errors
    const isPrimaryInboxMode = batch.campaign.contentHtml.includes("DEXTA_PRIMARY_INBOX");
    for (let attempt = 1; attempt <= 3; attempt++) {
      attempts++;
      const res = await sendEmail({
        to: rec.email,
        subject: batch.campaign.subject,
        html: personalizedHtml,
        replyTo: process.env.EMAIL_REPLY_TO || "communications@dextaafrica.com",
        ...(isPrimaryInboxMode
          ? { includeBulkHeaders: false }
          : { unsubscribeUrl: unsubscribeLink, includeBulkHeaders: true }),
      });
      if (res.success) {
        delivered = true;
        messageId = res.messageId;
        break;
      }
      errMsg = res.error || "SMTP delivery failed";
      if (!isTransientSmtpError(errMsg) || attempt === 3) {
        break;
      }
      await sleep(600 * attempt);
    }

    if (delivered) {
      batchSent++;
      await prisma.emailCampaignRecipient.update({
        where: { id: rec.id },
        data: {
          status: "SENT",
          messageId: messageId || null,
          error: null,
          attempts,
          sentAt: new Date(),
        },
      });
    } else {
      batchFailed++;
      lastError = errMsg;
      await prisma.emailCampaignRecipient.update({
        where: { id: rec.id },
        data: {
          status: "FAILED",
          error: errMsg,
          attempts,
        },
      });
    }

    // Live progress checkpoint so the UI task bar updates smoothly mid-batch
    await prisma.emailCampaign.update({
      where: { id: batch.campaignId },
      data: {
        sentCount: { increment: delivered ? 1 : 0 },
        failedCount: { increment: delivered ? 0 : 1 },
      },
    }).catch(() => {});

    // Small randomized micro-jitter (120–280ms) to avoid burst flagging
    if (i < batch.recipients.length - 1) {
      await sleep(120 + Math.floor(Math.random() * 160));
    }
  }

  if (abortedStatus === "CANCELLED") {
    await prisma.emailCampaignRecipient.updateMany({
      where: { batchId: batch.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
  }

  // Recompute batch totals from DB
  const [sentTotal, failedTotal] = await Promise.all([
    prisma.emailCampaignRecipient.count({ where: { batchId: batch.id, status: "SENT" } }),
    prisma.emailCampaignRecipient.count({ where: { batchId: batch.id, status: "FAILED" } }),
  ]);

  const batchStatus = abortedStatus
    ? abortedStatus
    : failedTotal === 0
    ? "COMPLETED"
    : sentTotal === 0
    ? "FAILED"
    : "PARTIAL";

  await prisma.emailCampaignBatch.update({
    where: { id: batch.id },
    data: {
      status: batchStatus,
      sentCount: sentTotal,
      failedCount: failedTotal,
      completedAt: abortedStatus === "PAUSED" ? null : new Date(),
      lastError: lastError || null,
    },
  });

  await syncCampaignProgress(batch.campaignId);
  return { batchSent, batchFailed, batchStatus };
}

export async function syncCampaignProgress(campaignId: string) {
  const existing = await prisma.emailCampaign.findUnique({
    where: { id: campaignId },
    select: { status: true },
  });

  const batches = await prisma.emailCampaignBatch.findMany({
    where: { campaignId },
    orderBy: { batchNumber: "asc" },
  });

  const totalBatches = batches.length;
  const completedBatches = batches.filter((b) =>
    ["COMPLETED", "PARTIAL", "FAILED", "CANCELLED"].includes(b.status)
  ).length;
  const sentCount = batches.reduce((acc, b) => acc + b.sentCount, 0);
  const failedCount = batches.reduce((acc, b) => acc + b.failedCount, 0);
  const hasPending = batches.some((b) => b.status === "PENDING" || b.status === "SENDING");
  const hasPaused = batches.some((b) => b.status === "PAUSED");

  let status = "SENDING";
  if (existing?.status === "CANCELLED") {
    status = "CANCELLED";
  } else if (hasPaused && !hasPending) {
    status = "PAUSED";
  } else if (!hasPending) {
    if (failedCount === 0) status = "SENT";
    else if (sentCount === 0) status = "FAILED";
    else status = "PARTIAL";
  }

  return prisma.emailCampaign.update({
    where: { id: campaignId },
    data: {
      status,
      totalBatches,
      completedBatches,
      sentCount,
      failedCount,
      recipientCount: sentCount > 0 ? sentCount : undefined,
      sentAt: status === "SENT" || status === "PARTIAL" ? new Date() : undefined,
    },
  });
}

export async function processNextBatch(campaignId: string, forceImmediate = false) {
  const campaign = await prisma.emailCampaign.findUnique({
    where: { id: campaignId },
  });
  if (!campaign || campaign.status === "PAUSED") return null;

  const now = new Date();
  const nextBatch = await prisma.emailCampaignBatch.findFirst({
    where: {
      campaignId,
      status: "PENDING",
      ...(forceImmediate
        ? {}
        : {
            scheduledFor: { lte: now },
          }),
    },
    orderBy: { batchNumber: "asc" },
  });

  if (!nextBatch) return null;
  return executeBatch(nextBatch.id);
}

const activeCampaignKicks = new Set<string>();

/**
 * Triggers non-blocking background execution of the next batch for a campaign,
 * deduplicating concurrent kicks for the same campaign ID.
 */
export function kickCampaignWorker(campaignId: string, forceImmediate = true): void {
  if (activeCampaignKicks.has(campaignId)) return;
  activeCampaignKicks.add(campaignId);

  void processNextBatch(campaignId, forceImmediate)
    .catch((err) => {
      console.error(`[Campaign Batch Engine] Worker error for ${campaignId}:`, err);
    })
    .finally(() => {
      activeCampaignKicks.delete(campaignId);
    });
}

/**
 * Recovers batches left in SENDING state for >5 minutes (e.g. after a container
 * restart or crash) back to PENDING so remaining PENDING recipients resume safely.
 */
export async function recoverStaleBatches(staleMinutes = 5): Promise<number> {
  if (!(prisma as any)?.emailCampaignBatch) return 0;
  const cutoff = new Date(Date.now() - staleMinutes * 60 * 1000);
  const res = await prisma.emailCampaignBatch.updateMany({
    where: {
      status: "SENDING",
      startedAt: { lt: cutoff },
    },
    data: { status: "PENDING" },
  });
  if (res.count > 0) {
    console.warn(`[Campaign Batch Engine] Recovered ${res.count} stale SENDING batch(es) back to PENDING.`);
  }
  return res.count;
}

export async function processAllDueCampaignBatches() {
  if (!(prisma as any)?.emailCampaignBatch) return [];
  await ensureEmailCampaignsSchema();
  await recoverStaleBatches(5);

  const now = new Date();
  const dueBatches = await prisma.emailCampaignBatch.findMany({
    where: {
      status: "PENDING",
      scheduledFor: { lte: now },
      campaign: { status: "SENDING" },
    },
    orderBy: { scheduledFor: "asc" },
    take: 5,
  });

  const results = [];
  for (const batch of dueBatches) {
    results.push(await executeBatch(batch.id));
  }
  return results;
}

export async function pauseCampaignBatches(campaignId: string) {
  await prisma.emailCampaignBatch.updateMany({
    where: { campaignId, status: "PENDING" },
    data: { status: "PAUSED" },
  });
  await prisma.emailCampaign.update({
    where: { id: campaignId },
    data: { status: "PAUSED" },
  });
  return getCampaignBatchStatus(campaignId);
}

/**
 * Immediately halts a live or paused campaign dispatch. Any in-flight batch
 * aborts before the next recipient, and all remaining PENDING recipients are
 * marked CANCELLED so zero additional emails are sent.
 */
export async function cancelCampaignBatches(campaignId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.emailCampaign.update({
      where: { id: campaignId },
      data: { status: "CANCELLED" },
    });
    await tx.emailCampaignBatch.updateMany({
      where: {
        campaignId,
        status: { in: ["PENDING", "SENDING", "PAUSED"] },
      },
      data: { status: "CANCELLED", completedAt: new Date() },
    });
    await tx.emailCampaignRecipient.updateMany({
      where: { campaignId, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
  });
  return getCampaignBatchStatus(campaignId);
}

export async function resumeCampaignBatches(campaignId: string) {
  const campaign = await prisma.emailCampaign.findUnique({ where: { id: campaignId } });
  const config: BatchConfig = campaign?.batchConfig
    ? JSON.parse(campaign.batchConfig)
    : DEFAULT_BATCH_CONFIG;

  const pausedBatches = await prisma.emailCampaignBatch.findMany({
    where: { campaignId, status: "PAUSED" },
    orderBy: { batchNumber: "asc" },
  });

  const now = Date.now();
  for (let i = 0; i < pausedBatches.length; i++) {
    await prisma.emailCampaignBatch.update({
      where: { id: pausedBatches[i].id },
      data: {
        status: "PENDING",
        scheduledFor: config.manualStep
          ? null
          : new Date(now + i * config.delaySeconds * 1000),
      },
    });
  }

  await prisma.emailCampaign.update({
    where: { id: campaignId },
    data: { status: "SENDING" },
  });

  if (pausedBatches.length > 0 && !config.manualStep) {
    void processNextBatch(campaignId, true).catch((err) => {
      console.error(`[Campaign Batch Engine] Background resume error for ${campaignId}:`, err);
    });
  }

  return getCampaignBatchStatus(campaignId);
}

export async function retryFailedCampaignRecipients(campaignId: string) {
  const failedRecipients = await prisma.emailCampaignRecipient.findMany({
    where: { campaignId, status: "FAILED" },
  });
  if (failedRecipients.length === 0) {
    return getCampaignBatchStatus(campaignId);
  }

  const batchIds = Array.from(new Set(failedRecipients.map((r) => r.batchId)));
  await prisma.emailCampaignRecipient.updateMany({
    where: { campaignId, status: "FAILED" },
    data: { status: "PENDING", error: null },
  });

  await prisma.emailCampaignBatch.updateMany({
    where: { id: { in: batchIds } },
    data: { status: "PENDING", scheduledFor: new Date(), lastError: null },
  });

  await prisma.emailCampaign.update({
    where: { id: campaignId },
    data: { status: "SENDING" },
  });

  void processNextBatch(campaignId, true).catch((err) => {
    console.error(`[Campaign Batch Engine] Background retry error for ${campaignId}:`, err);
  });
  return getCampaignBatchStatus(campaignId);
}

export async function getCampaignBatchStatus(campaignId: string) {
  const campaign = await prisma.emailCampaign.findUnique({
    where: { id: campaignId },
    include: {
      batches: {
        orderBy: { batchNumber: "asc" },
      },
    },
  });
  if (!campaign) throw new Error("Campaign not found");

  return {
    campaign,
    batches: campaign.batches,
    batchConfig: campaign.batchConfig
      ? (JSON.parse(campaign.batchConfig) as BatchConfig)
      : null,
  };
}
