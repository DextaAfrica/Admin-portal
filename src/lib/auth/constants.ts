export const SESSION_COOKIE_NAME = "dexta_session_token";
export const SESSION_DURATION_DAYS = 7;
export function getSessionCookieName(host?: string | null) {
  const hostname = (host || "").split(":")[0].toLowerCase();
  if (hostname.startsWith("ops.")) return "dexta_ops_session_token";
  if (hostname.startsWith("admin.")) return "dexta_admin_session_token";
  return SESSION_COOKIE_NAME;
}

