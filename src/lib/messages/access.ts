import crypto from "crypto";

export function canAccessChannel(
  channel: any,
  user: { id: string; role?: string | null; department?: string | null }
): boolean {
  if (!channel) return false;
  const role = (user.role || "").toUpperCase();
  const dept = (user.department || "OPERATIONS").toUpperCase();
  const isExec =
    (role === "SUPER_ADMIN" && dept === "EXECUTIVE") ||
    role === "MD" ||
    role === "CEO" ||
    dept === "EXECUTIVE";

  if (channel.type === "DIRECT") {
    try {
      const participants: string[] = JSON.parse(channel.participantIds || "[]");
      return participants.includes(user.id);
    } catch {
      return false;
    }
  }

  if (isExec) return true;
  if (channel.slug === "general" || channel.slug === "it-support") return true;

  if (dept === "IT") {
    return channel.department === "IT" || channel.slug === "general";
  }

  return (channel.department || "").toUpperCase() === dept;
}

export function encryptChatBody(plainText: string): string {
  // Lazy import avoided; callers use encryptVaultText with "enc:v1:" prefix
  return plainText;
}

function getRsvpSecret(): string {
  return process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "dexta-meeting-rsvp-secret-v1";
}

export function signMeetingRsvpToken(roomId: string, userId: string): string {
  const payload = Buffer.from(JSON.stringify({ roomId, userId })).toString("base64url");
  const sig = crypto.createHmac("sha256", getRsvpSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyMeetingRsvpToken(token: string): { roomId: string; userId: string } | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = crypto.createHmac("sha256", getRsvpSecret()).update(payload).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}
