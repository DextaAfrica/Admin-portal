import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import {
  getBiometricDevices,
  processBiometricPunches,
  saveBiometricDevices,
  type BiometricPunchInput,
} from "@/lib/hr/biometric";
import { logAuditEvent } from "@/lib/auth/audit";

export const dynamic = "force-dynamic";

function constantTimeKeyMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const apiKey = (req.headers.get("x-biometric-key") || bearer).trim();

    if (!apiKey) {
      return NextResponse.json(
        { error: "Missing x-biometric-key or Bearer token" },
        { status: 401 }
      );
    }

    const devices = await getBiometricDevices();
    const device = devices.find((d) => d.active && constantTimeKeyMatch(d.apiKey, apiKey));
    if (!device) {
      return NextResponse.json(
        { error: "Invalid or inactive biometric device key" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const rawEvents: BiometricPunchInput[] = Array.isArray(body.events)
      ? body.events
      : body.timestamp
        ? [body]
        : [];

    if (rawEvents.length === 0) {
      return NextResponse.json(
        { error: "Provide timestamp or events[] array" },
        { status: 400 }
      );
    }
    if (rawEvents.length > 500) {
      return NextResponse.json(
        { error: "Batch size exceeds maximum of 500 events per request." },
        { status: 413 }
      );
    }

    const result = await processBiometricPunches({
      sourceLabel: `BIOMETRIC:${device.name}`,
      punches: rawEvents,
    });

    const updatedDevices = devices.map((d) =>
      d.id === device.id
        ? {
            ...d,
            lastSyncAt: new Date().toISOString(),
            totalSynced: (d.totalSynced || 0) + result.processed,
          }
        : d
    );
    await saveBiometricDevices(updatedDevices);

    await logAuditEvent({
      actorId: device.id,
      actorEmail: `biometric-${device.id}@device.dextaafrica.com`,
      action: "HR_BIOMETRIC_PUNCH_INGESTED",
      entity: "AttendanceRecord",
      entityId: device.id,
      metadata: {
        deviceName: device.name,
        processed: result.processed,
        unmatchedCount: result.unmatched.length,
      },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      device: device.name,
      processed: result.processed,
      unmatched: result.unmatched,
    });
  } catch (err: unknown) {
    console.error("POST /api/hr/attendance/biometric/ingest error:", err);
    return NextResponse.json(
      { error: "Biometric ingest failed" },
      { status: 500 }
    );
  }
}
