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
