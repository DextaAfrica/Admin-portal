import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { resolveHrScope } from "@/lib/hr/access";
import { ensureHrSchema } from "@/lib/hr/schema";
import {
  generateDeviceApiKey,
  getBiometricDevices,
  getBiometricUserMap,
  parseBiometricLogFile,
  processBiometricPunches,
  saveBiometricDevices,
  saveBiometricUserMap,
} from "@/lib/hr/biometric";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isIt && !scope.isManagement && !scope.isSuperAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await ensureHrSchema();
    const [devices, userMap, employees] = await Promise.all([
      getBiometricDevices(),
      getBiometricUserMap(),
      prisma.employeeProfile.findMany({
        where: { status: { in: ["ACTIVE", "PROBATION", "ON_LEAVE", "ONBOARDING"] } },
        select: { id: true, employeeNumber: true, fullName: true, department: true },
        orderBy: { fullName: "asc" },
      }),
    ]);

    return NextResponse.json({ devices, userMap, employees });
  } catch (err: unknown) {
    console.error("GET /api/hr/attendance/biometric error:", err);
    return NextResponse.json(
      { error: "Failed to load biometric configuration" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isIt && !scope.isManagement && !scope.isSuperAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await ensureHrSchema();
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!file || !(file instanceof File)) {
        return NextResponse.json({ error: "Biometric log file (.dat / .csv) is required" }, { status: 400 });
      }
      if (file.size === 0 || file.size > 5 * 1024 * 1024) {
        return NextResponse.json({ error: "Log file must be between 1 byte and 5 MB." }, { status: 413 });
      }
      const text = await file.text();
      const punches = parseBiometricLogFile(text).slice(0, 10000);
      if (punches.length === 0) {
        return NextResponse.json(
          { error: "No valid punch rows found in uploaded file." },
          { status: 400 }
        );
      }
      const result = await processBiometricPunches({
        sourceLabel: `BIOMETRIC_IMPORT:${file.name}`,
        punches,
      });
      return NextResponse.json({ success: true, ...result, totalRows: punches.length });
    }

    const body = await req.json();
    const action = String(body.action || "");

    if (action === "register_device") {
      const name = String(body.name || "").trim();
      if (!name) return NextResponse.json({ error: "Device name is required" }, { status: 400 });

      const devices = await getBiometricDevices();
      const newDevice = {
        id: `dev_${crypto.randomBytes(4).toString("hex")}`,
        name,
        vendor: String(body.vendor || "ZKTeco / Generic TCP").trim(),
        location: String(body.location || "Main Office Reception").trim(),
        apiKey: generateDeviceApiKey(),
        active: true,
        lastSyncAt: null,
        totalSynced: 0,
        createdAt: new Date().toISOString(),
      };
      await saveBiometricDevices([newDevice, ...devices]);
      return NextResponse.json({ success: true, device: newDevice }, { status: 201 });
    }

    if (action === "map_employee") {
      const biometricUserId = String(body.biometricUserId || "").trim();
      const employeeId = String(body.employeeId || "").trim();
      if (!biometricUserId || !employeeId) {
        return NextResponse.json(
          { error: "biometricUserId and employeeId are required" },
          { status: 400 }
        );
      }
      const map = await getBiometricUserMap();
      map[biometricUserId] = employeeId;
      await saveBiometricUserMap(map);
      return NextResponse.json({ success: true, userMap: map });
    }

    if (action === "remove_mapping") {
      const biometricUserId = String(body.biometricUserId || "").trim();
      const map = await getBiometricUserMap();
      delete map[biometricUserId];
      await saveBiometricUserMap(map);
      return NextResponse.json({ success: true, userMap: map });
    }

    if (action === "test_punch") {
      const employeeId = String(body.employeeId || "").trim();
      const emp = employeeId
        ? await prisma.employeeProfile.findUnique({ where: { id: employeeId } })
        : await prisma.employeeProfile.findFirst({ orderBy: { createdAt: "asc" } });
      if (!emp) {
        return NextResponse.json({ error: "No staff profile found to test." }, { status: 404 });
      }
      const result = await processBiometricPunches({
        sourceLabel: `BIOMETRIC:${String(body.deviceName || "Office Scanner")}`,
        punches: [
          {
            employeeNumber: emp.employeeNumber,
            timestamp: new Date().toISOString(),
            punchType: "AUTO",
          },
        ],
      });
      return NextResponse.json({ success: true, ...result, employeeName: emp.fullName });
    }

    return NextResponse.json({ error: "Unsupported biometric action" }, { status: 400 });
  } catch (err: unknown) {
    console.error("POST /api/hr/attendance/biometric error:", err);
    return NextResponse.json(
      { error: "Biometric operation failed" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const scope = resolveHrScope(user);
    if (!scope.isHr && !scope.isIt && !scope.isManagement && !scope.isSuperAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const deviceId = req.nextUrl.searchParams.get("deviceId");
    if (!deviceId) return NextResponse.json({ error: "deviceId is required" }, { status: 400 });

    const devices = await getBiometricDevices();
    await saveBiometricDevices(devices.filter((d) => d.id !== deviceId));
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("DELETE /api/hr/attendance/biometric error:", err);
    return NextResponse.json(
      { error: "Failed to remove device" },
      { status: 500 }
    );
  }
}
