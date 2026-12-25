import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import {
  getOrCreateVapidKeys,
  getUserPushSubscriptions,
  saveUserPushSubscriptions,
} from "@/lib/notifications/web-push";

export const dynamic = "force-dynamic";

function isSafePushEndpoint(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === "::1" ||
      host === "0.0.0.0"
    ) {
      return null;
    }
    return u.toString();
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const [vapid, subs] = await Promise.all([
      getOrCreateVapidKeys(),
      getUserPushSubscriptions(user.id),
    ]);

    return NextResponse.json({
      publicKey: vapid.publicKeyB64,
      subscribedCount: subs.length,
    });
  } catch (err: unknown) {
    console.error("GET /api/notifications/push error:", err);
    return NextResponse.json(
      { error: "Failed to load push config" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const sub = body.subscription;
    const safeEndpoint = isSafePushEndpoint(sub?.endpoint);
    if (!safeEndpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
      return NextResponse.json({ error: "Invalid or disallowed Web Push subscription endpoint" }, { status: 400 });
    }

    const existing = await getUserPushSubscriptions(user.id);
    const filtered = existing.filter((s) => s.endpoint !== safeEndpoint);
    filtered.push({
      endpoint: safeEndpoint,
      keys: {
        p256dh: String(sub.keys.p256dh).slice(0, 256),
        auth: String(sub.keys.auth).slice(0, 256),
      },
      userAgent: req.headers.get("user-agent") || undefined,
      createdAt: new Date().toISOString(),
    });

    await saveUserPushSubscriptions(user.id, filtered.slice(-5));
    return NextResponse.json({ success: true, subscribedCount: filtered.length });
  } catch (err: unknown) {
    console.error("POST /api/notifications/push error:", err);
    return NextResponse.json(
      { error: "Failed to save push subscription" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const endpoint = req.nextUrl.searchParams.get("endpoint");
    if (!endpoint) return NextResponse.json({ error: "endpoint required" }, { status: 400 });

    const existing = await getUserPushSubscriptions(user.id);
    await saveUserPushSubscriptions(
      user.id,
      existing.filter((s) => s.endpoint !== endpoint)
    );
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to remove subscription" }, { status: 500 });
  }
}
