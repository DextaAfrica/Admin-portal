import nodemailer from "nodemailer";
import { prisma } from "../prisma";

const smtpHost = process.env.SMTP_HOST || "127.0.0.1";
const smtpPort = Number(process.env.SMTP_PORT) || 1025;
const smtpUser = process.env.SMTP_USER || "";
const smtpPass = process.env.SMTP_PASS || "";
const emailFrom = process.env.EMAIL_FROM || "Dexta Africa <communications@dextaafrica.com>";
const defaultReplyTo =
  process.env.EMAIL_REPLY_TO ||
  (emailFrom.toLowerCase().includes("no-reply") || emailFrom.toLowerCase().includes("noreply")
    ? "communications@dextaafrica.com"
    : undefined);

// Internal relays (Postfix, Mailpit, local daemon) do NOT require authentication credentials
const isInternalRelay =
  smtpHost === "127.0.0.1" ||
  smtpHost === "localhost" ||
  smtpHost === "mailpit" ||
  smtpHost === "postfix" ||
  smtpPort === 1025 ||
  (!smtpUser && !smtpPass);

export const isEmailConfigured = Boolean(smtpHost && (isInternalRelay || (smtpUser && smtpPass)));

export const emailTransporter = isEmailConfigured
  ? isInternalRelay
    ? nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: false,
        ignoreTLS: true,
        pool: true,
        maxConnections: 3,
        maxMessages: 50,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      })
    : nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        pool: true,
        maxConnections: 3,
        maxMessages: 50,
        rateDelta: 1000,
        rateLimit: 5,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      })
  : null;

/**
 * Guarantees all relative asset and link paths (e.g. /images/..., /api/storage/...)
 * are converted to absolute public URLs using the configured application domain.
 * This ensures email clients (Gmail, Apple Mail, Outlook) render images crisply.
 */
export function ensureAbsoluteEmailUrls(
  html: string,
  baseUrl = process.env.OPS_APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://ops.dextaafrica.com"
): string {
  if (!html) return "";
  const cleanBase = baseUrl.replace(/\/+$/, "");

  return html
    .replace(/(src|href|poster)=(["'])\/(?!\/)/gi, `$1=$2${cleanBase}/`)
    .replace(/url\((["']?)\/(?!\/)/gi, `url($1${cleanBase}/`);
}

export function compileTemplate(html: string, variables: Record<string, string>): string {
  let result = html;
  for (const [key, val] of Object.entries(variables)) {
    const regex = new RegExp(`{{\\s*${key}\\s*}}`, "g");
    result = result.replace(regex, val);
  }
  return ensureAbsoluteEmailUrls(result, variables.portalUrl);
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<\/(p|div|h[1-6]|tr|li)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractBareEmail(address: string): string {
  const match = address.match(/<([^>]+)>/);
  return (match ? match[1] : address).trim().toLowerCase();
}

async function resolveSynchronizedRecipients(to: string | string[]): Promise<string> {
  const rawList = (Array.isArray(to) ? to : to.split(","))
    .map((item) => item.trim())
    .filter(Boolean);

  if (rawList.length === 0) return "";

  const bareEmails = Array.from(new Set(rawList.map(extractBareEmail).filter(Boolean)));
  if (bareEmails.length === 0) return rawList.join(", ");

  const syncKeys = bareEmails.map((email) => `EMAIL_SYNC:${email}`);
  const syncMap = new Map<string, { targetEmail: string; mode: "REDIRECT" | "COPY" }>();

  try {
    const rows = await prisma.systemSetting.findMany({
      where: { key: { in: syncKeys } },
      select: { key: true, value: true },
    });
    for (const row of rows) {
      const sourceEmail = row.key.replace(/^EMAIL_SYNC:/, "").toLowerCase();
      try {
        const parsed = JSON.parse(row.value);
        const targetEmail = typeof parsed?.targetEmail === "string" ? parsed.targetEmail.trim() : "";
        const mode = parsed?.mode === "COPY" ? "COPY" : "REDIRECT";
        if (targetEmail && targetEmail.includes("@")) {
          syncMap.set(sourceEmail, { targetEmail, mode });
        }
      } catch {
        // Fallback if plain email string was stored
        if (row.value && row.value.includes("@")) {
          syncMap.set(sourceEmail, { targetEmail: row.value.trim(), mode: "REDIRECT" });
        }
      }
    }
  } catch {
    // Non-fatal: fall back to original recipients if DB lookup fails
    return rawList.join(", ");
  }

  if (syncMap.size === 0) return rawList.join(", ");

  const resolved: string[] = [];
  const seen = new Set<string>();

  for (const original of rawList) {
    const bare = extractBareEmail(original);
    const rule = syncMap.get(bare);
    if (!rule) {
      if (!seen.has(bare)) {
        seen.add(bare);
        resolved.push(original);
      }
      continue;
    }

    const targetBare = rule.targetEmail.toLowerCase();
    if (rule.mode === "COPY") {
      if (!seen.has(bare)) {
        seen.add(bare);
        resolved.push(original);
      }
      if (!seen.has(targetBare)) {
        seen.add(targetBare);
        resolved.push(rule.targetEmail);
      }
    } else {
      if (!seen.has(targetBare)) {
        seen.add(targetBare);
        resolved.push(rule.targetEmail);
      }
    }
  }

  return resolved.join(", ");
}

export async function sendEmail({
  to,
  subject,
  html,
  replyTo,
  unsubscribeUrl,
  includeBulkHeaders = false,
  attachments,
}: {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
  unsubscribeUrl?: string;
  includeBulkHeaders?: boolean;
  attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const recipients = await resolveSynchronizedRecipients(to);

  if (!emailTransporter || !isEmailConfigured) {
    const err = "SMTP dispatcher is not configured. Please verify SMTP_HOST and SMTP_PORT in environment variables.";
    console.error(`[Email Dispatcher Error] ${err}`);
    return { success: false, error: err };
  }

  try {
    // Strip internal studio metadata comments before transmission so emails stay lightweight
    const cleanedHtml = html.replace(/<!--\s*DEXTA_STUDIO_STATE:[\s\S]*?-->/g, "").trim();
    const finalHtml = ensureAbsoluteEmailUrls(cleanedHtml);
    const plainText = htmlToPlainText(finalHtml);
    const headers: Record<string, string> = {};
    if (includeBulkHeaders && unsubscribeUrl) {
      headers["List-Unsubscribe"] = `<${unsubscribeUrl}>`;
      headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
    }
    const resolvedReplyTo = replyTo || defaultReplyTo;
    const info = await emailTransporter.sendMail({
      from: emailFrom,
      ...(resolvedReplyTo ? { replyTo: resolvedReplyTo } : {}),
      to: recipients,
      subject,
      text: plainText,
      html: finalHtml,
      ...(Object.keys(headers).length > 0 ? { headers } : {}),
      ...(attachments && attachments.length > 0 ? { attachments } : {}),
    });
    console.log(`[Email Dispatcher] Dispatched email to "${recipients}" via SMTP on ${smtpHost}:${smtpPort} (Message ID: ${info.messageId})`);
    return { success: true, messageId: info.messageId };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "SMTP send failed";
    console.error(`[Email Dispatcher SMTP Error] Delivery to "${recipients}" failed:`, err);
    return { success: false, error: errorMsg };
  }
}

export async function dispatchCampaign(
  campaignId: string,
  targetCategory?: string,
  customRecipients?: Array<{
    email: string;
    fullName?: string;
    firstName?: string;
    lastName?: string;
    company?: string;
    category?: string;
  }>
) {
  const campaign = await prisma.emailCampaign.findUnique({
    where: { id: campaignId },
  });

  if (!campaign) throw new Error("Campaign not found");

  // Build target recipient list from Custom List, Form Submissions, or Audience Directory
  const recipientMap = new Map<string, {
    email: string;
    firstName: string;
    lastName: string;
    fullName: string;
    company: string;
    category: string;
  }>();

  // 1. If explicit custom list was attached or fetched from external link
  if (customRecipients && Array.isArray(customRecipients) && customRecipients.length > 0) {
    const missingEmails = customRecipients
      .filter((item) => item.email && item.email.includes("@") && !item.firstName && !item.fullName)
      .map((item) => item.email.trim().toLowerCase());

    const dbNameLookup = new Map<string, { firstName?: string; lastName?: string; fullName?: string; company?: string }>();
    if (missingEmails.length > 0) {
      const [subs, forms] = await Promise.all([
        prisma.audienceSubscriber.findMany({
          where: { email: { in: missingEmails } },
          select: { email: true, firstName: true, lastName: true, company: true },
        }),
        prisma.formSubmission.findMany({
          where: { email: { in: missingEmails } },
          select: { email: true, fullName: true, company: true },
        }),
      ]);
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
        const dbMatch = dbNameLookup.get(cleanEmail);
        const resolvedFull =
          item.fullName ||
          [item.firstName, item.lastName].filter(Boolean).join(" ") ||
          dbMatch?.fullName ||
          [dbMatch?.firstName, dbMatch?.lastName].filter(Boolean).join(" ") ||
          dbMatch?.company;
        const parts = (resolvedFull || "").trim().split(/\s+/).filter(Boolean);
        const localParts = cleanEmail.split("@")[0].replace(/\d+$/g, "").split(/[._-]+/).filter((p) => p.length >= 2);
        const inferredFirst = localParts.length >= 2 ? localParts[0].charAt(0).toUpperCase() + localParts[0].slice(1).toLowerCase() : "Partner";
        const first = item.firstName || dbMatch?.firstName || parts[0] || inferredFirst;
        recipientMap.set(cleanEmail, {
          email: cleanEmail,
          firstName: first,
          lastName: item.lastName || dbMatch?.lastName || parts.slice(1).join(" ") || "",
          fullName: resolvedFull || first,
          company: item.company || dbMatch?.company || "Partner",
          category: item.category || "Custom List",
        });
      }
    }
  } else if (targetCategory && targetCategory.startsWith("FORM:")) {
    // 2. If targeting a specific form/registration link: targetCategory = "FORM:<slug>"
    const formSlug = targetCategory.replace("FORM:", "").trim();
    const form = await prisma.customForm.findUnique({
      where: { slug: formSlug },
      include: { submissions: true },
    });
    if (form) {
      for (const sub of form.submissions) {
        if (sub.email) {
          const parts = (sub.fullName || "").trim().split(/\s+/);
          recipientMap.set(sub.email.toLowerCase(), {
            email: sub.email.toLowerCase(),
            firstName: parts[0] || sub.fullName || "Valued Partner",
            lastName: parts.slice(1).join(" ") || "",
            fullName: sub.fullName || "Valued Partner",
            company: sub.company || "Partner",
            category: sub.category || "Attendee",
          });
        }
      }
    }
  } else {
    // 3. Query AudienceSubscriber directory
    const whereClause: any = { status: "SUBSCRIBED" };
    if (targetCategory && targetCategory !== "ALL") {
      whereClause.category = targetCategory;
    }

    const subscribers = await prisma.audienceSubscriber.findMany({
      where: whereClause,
    });

    for (const sub of subscribers) {
      if (sub.email) {
        recipientMap.set(sub.email.toLowerCase(), {
          email: sub.email.toLowerCase(),
          firstName: sub.firstName || sub.company || "Valued Partner",
          lastName: sub.lastName || "",
          fullName: [sub.firstName, sub.lastName].filter(Boolean).join(" ") || sub.company || "Valued Partner",
          company: sub.company || "Partner",
          category: sub.category || "General",
        });
      }
    }

    // 4. If target is ALL and audience has few/no records, also include unique FormSubmission contacts
    if (!targetCategory || targetCategory === "ALL") {
      const submissions = await prisma.formSubmission.findMany({
        select: { email: true, fullName: true, company: true, category: true },
      });
      for (const sub of submissions) {
        if (sub.email && !recipientMap.has(sub.email.toLowerCase())) {
          const parts = (sub.fullName || "").trim().split(/\s+/);
          recipientMap.set(sub.email.toLowerCase(), {
            email: sub.email.toLowerCase(),
            firstName: parts[0] || sub.fullName || "Valued Partner",
            lastName: parts.slice(1).join(" ") || "",
            fullName: sub.fullName || "Valued Partner",
            company: sub.company || "Partner",
            category: sub.category || "Attendee",
          });
        }
      }
    }
  }

  const recipients = Array.from(recipientMap.values());

  if (recipients.length === 0) {
    throw new Error(
      "No eligible email recipients found in the selected target group. Please ensure subscribers are active or attach a custom recipient list before broadcasting."
    );
  }

  await prisma.emailCampaign.update({
    where: { id: campaignId },
    data: {
      status: "SENDING",
      recipientCount: recipients.length,
    },
  });

  const portalUrl = process.env.OPS_APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://ops.dextaafrica.com";

  let successfulDispatches = 0;
  let lastError = "";

  for (const rec of recipients) {
    const personalizedHtml = compileTemplate(campaign.contentHtml, {
      firstName: rec.firstName,
      lastName: rec.lastName,
      fullName: rec.fullName,
      company: rec.company,
      category: rec.category,
      portalUrl,
      unsubscribeLink: `${portalUrl}/unsubscribe?email=${encodeURIComponent(rec.email)}`,
    });

    try {
      const sendRes = await sendEmail({
        to: rec.email,
        subject: campaign.subject,
        html: personalizedHtml,
      });
      if (sendRes.success) {
        successfulDispatches++;
      } else if (sendRes.error) {
        lastError = sendRes.error;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "SMTP transport failure";
      console.error(`Failed to dispatch to ${rec.email}:`, err);
    }
  }

  if (successfulDispatches === 0 && recipients.length > 0) {
    await prisma.emailCampaign.update({
      where: { id: campaignId },
      data: { status: "FAILED" },
    });
    throw new Error(
      `Delivery failed for all ${recipients.length} recipients: ${lastError || "SMTP service unavailable"}. Please verify your SMTP server configuration in environment settings.`
    );
  }

  return prisma.emailCampaign.update({
    where: { id: campaignId },
    data: {
      status: "SENT",
      sentAt: new Date(),
      recipientCount: successfulDispatches,
    },
  });
}

