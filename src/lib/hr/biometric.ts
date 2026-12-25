import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";

export interface BiometricDevice {
  id: string;
  name: string;
  vendor: string;
  location: string;
  apiKey: string;
  active: boolean;
  lastSyncAt?: string | null;
  totalSynced: number;
  createdAt: string;
}

export interface BiometricPunchInput {
  biometricUserId?: string;
  employeeNumber?: string;
  workEmail?: string;
  timestamp: string | Date;
  punchType?: "IN" | "OUT" | "AUTO";
}

const DEVICES_KEY = "BIOMETRIC_DEVICES_CONFIG";
const USER_MAP_KEY = "BIOMETRIC_USER_MAP";

export async function getBiometricDevices(): Promise<BiometricDevice[]> {
  const row = await prisma.systemSetting
    .findUnique({ where: { key: DEVICES_KEY } })
    .catch(() => null);
  if (!row?.value) return [];
  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveBiometricDevices(devices: BiometricDevice[]): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: DEVICES_KEY },
    create: {
      key: DEVICES_KEY,
      value: JSON.stringify(devices),
      description: "Registered biometric attendance scanners and API keys",
    },
    update: { value: JSON.stringify(devices) },
  });
}

export async function getBiometricUserMap(): Promise<Record<string, string>> {
  const row = await prisma.systemSetting
    .findUnique({ where: { key: USER_MAP_KEY } })
    .catch(() => null);
  if (!row?.value) return {};
  try {
    const parsed = JSON.parse(row.value);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveBiometricUserMap(map: Record<string, string>): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: USER_MAP_KEY },
    create: {
      key: USER_MAP_KEY,
      value: JSON.stringify(map),
      description: "Mapping of Biometric Scanner User ID -> EmployeeProfile ID",
    },
    update: { value: JSON.stringify(map) },
  });
}

export function generateDeviceApiKey(): string {
  return `bio_${crypto.randomBytes(18).toString("hex")}`;
}

function formatLagosDate(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.APP_TIMEZONE || "Africa/Lagos",
  }).format(d);
}

function isLagosLate(d: Date): boolean {
  const tz = process.env.APP_TIMEZONE || "Africa/Lagos";
  const hr = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(d)
  );
  const min = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: tz, minute: "2-digit" }).format(d)
  );
  return hr > 9 || (hr === 9 && min > 15);
}

export async function processBiometricPunches(params: {
  sourceLabel: string;
  punches: BiometricPunchInput[];
}): Promise<{
  processed: number;
  unmatched: Array<{ ref: string; timestamp: string }>;
}> {
  await ensureHrSchema();
  const [employees, userMap] = await Promise.all([
    prisma.employeeProfile.findMany({
      where: { status: { in: ["ACTIVE", "PROBATION", "ON_LEAVE", "ONBOARDING"] } },
      select: { id: true, employeeNumber: true, workEmail: true, fullName: true },
    }),
    getBiometricUserMap(),
  ]);

  const byId = new Map(employees.map((e) => [e.id, e]));
  const byNumber = new Map(employees.map((e) => [e.employeeNumber.toUpperCase(), e]));
  const byEmail = new Map(employees.map((e) => [e.workEmail.toLowerCase(), e]));

  let processed = 0;
  const unmatched: Array<{ ref: string; timestamp: string }> = [];

  for (const punch of params.punches) {
    const ts = new Date(punch.timestamp);
    if (Number.isNaN(ts.getTime())) continue;

    const bioId = String(punch.biometricUserId || "").trim();
    const empNum = String(punch.employeeNumber || "").trim().toUpperCase();
    const email = String(punch.workEmail || "").trim().toLowerCase();

    const mappedEmpId = bioId ? userMap[bioId] : undefined;
    const emp =
      (mappedEmpId ? byId.get(mappedEmpId) : undefined) ||
      (empNum ? byNumber.get(empNum) : undefined) ||
      (bioId ? byNumber.get(bioId.toUpperCase()) : undefined) ||
      (email ? byEmail.get(email) : undefined);

    if (!emp) {
      unmatched.push({
        ref: bioId || empNum || email || "UNKNOWN",
        timestamp: ts.toISOString(),
      });
      continue;
    }

    const dateStr = formatLagosDate(ts);
    const existing = await prisma.attendanceRecord.findUnique({
      where: { employeeId_date: { employeeId: emp.id, date: dateStr } },
    });

    const punchType = punch.punchType || "AUTO";

    if (!existing) {
      await prisma.attendanceRecord.create({
        data: {
          employeeId: emp.id,
          date: dateStr,
          clockInAt: punchType === "OUT" ? null : ts,
          clockOutAt: punchType === "OUT" ? ts : null,
          status: punchType === "OUT" ? "PRESENT" : isLagosLate(ts) ? "LATE" : "PRESENT",
          recordedBy: params.sourceLabel,
        },
      });
      processed += 1;
      continue;
    }

    // Update clock-in / clock-out cleanly
    const nextClockIn =
      punchType === "IN"
        ? existing.clockInAt && existing.clockInAt < ts
          ? existing.clockInAt
          : ts
        : existing.clockInAt || ts;

    const nextClockOut =
      punchType === "OUT" || (punchType === "AUTO" && existing.clockInAt && ts > existing.clockInAt)
        ? existing.clockOutAt && existing.clockOutAt > ts
          ? existing.clockOutAt
          : ts
        : existing.clockOutAt;

    await prisma.attendanceRecord.update({
      where: { id: existing.id },
      data: {
        clockInAt: nextClockIn,
        clockOutAt: nextClockOut,
        status: nextClockIn && isLagosLate(nextClockIn) ? "LATE" : existing.status,
        recordedBy: params.sourceLabel,
      },
    });
    processed += 1;
  }

  return { processed, unmatched };
}

/**
 * Parses ZKTeco attlog.dat (tab-separated) or CSV biometric exports.
 */
export function parseBiometricLogFile(text: string): BiometricPunchInput[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const punches: BiometricPunchInput[] = [];
  for (const line of lines) {
    // Skip CSV header rows
    if (/^(pin|user|employee|id|biometric)/i.test(line)) continue;
    const parts = line.includes("\t") ? line.split("\t") : line.split(",");
    if (parts.length < 2) continue;

    const idPart = parts[0].trim();
    const timePart = parts[1].trim();
    const statePart = (parts[2] || "").trim();
    const punchType: "IN" | "OUT" | "AUTO" =
      statePart === "1" || /^out$/i.test(statePart)
        ? "OUT"
        : statePart === "0" || /^in$/i.test(statePart)
          ? "IN"
          : "AUTO";

    if (!idPart || !timePart) continue;
    punches.push({
      biometricUserId: idPart,
      employeeNumber: idPart,
      timestamp: timePart,
      punchType,
    });
  }
  return punches;
}
