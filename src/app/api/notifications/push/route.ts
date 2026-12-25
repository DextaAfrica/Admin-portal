import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import {
  getOrCreateVapidKeys,
  getUserPushSubscriptions,
  saveUserPushSubscriptions,
} from "@/lib/notifications/web-push";

export const dynamic = "force-dynamic";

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
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load push config" },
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
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
      return NextResponse.json({ error: "Invalid Web Push subscription" }, { status: 400 });
    }

    const existing = await getUserPushSubscriptions(user.id);
    const filtered = existing.filter((s) => s.endpoint !== sub.endpoint);
    filtered.push({
      endpoint: String(sub.endpoint),
      keys: {
        p256dh: String(sub.keys.p256dh),
        auth: String(sub.keys.auth),
      },
      userAgent: req.headers.get("user-agent") || undefined,
      createdAt: new Date().toISOString(),
    });

    await saveUserPushSubscriptions(user.id, filtered.slice(-5));
    return NextResponse.json({ success: true, subscribedCount: filtered.length });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save push subscription" },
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
