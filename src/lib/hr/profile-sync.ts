import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";

let lastSyncMs = 0;
const SYNC_TTL_MS = 30_000;

const EXTERNAL_ROLES = new Set(["CLIENT", "INVESTOR", "PARTNER"]);

/**
 * Ensures every active internal User account has a linked EmployeeProfile
 * and links any existing EmployeeProfile matching by email.
 */
export async function syncUsersAndEmployeeProfiles(force = false): Promise<{
  linked: number;
  created: number;
}> {
  const now = Date.now();
  if (!force && now - lastSyncMs < SYNC_TTL_MS) {
    return { linked: 0, created: 0 };
  }
  lastSyncMs = now;

  await ensureHrSchema();

  const [users, profiles] = await Promise.all([
    prisma.user.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        department: true,
        jobTitle: true,
        phone: true,
        primaryWorkspace: true,
        createdAt: true,
      },
    }),
    prisma.employeeProfile.findMany({
      select: {
        id: true,
        userId: true,
        workEmail: true,
        employeeNumber: true,
      },
    }),
  ]);

  const byUserId = new Map(profiles.filter((p) => p.userId).map((p) => [p.userId!, p]));
  const byEmail = new Map(profiles.map((p) => [p.workEmail.toLowerCase(), p]));
  const usedNumbers = new Set(profiles.map((p) => p.employeeNumber));

  let linked = 0;
  let created = 0;

  for (const u of users) {
    const roleUpper = (u.role || "").toUpperCase();
    if (EXTERNAL_ROLES.has(roleUpper) || u.primaryWorkspace === "client") {
      continue;
    }

    const emailLower = u.email.toLowerCase();
    const existing = byUserId.get(u.id) || byEmail.get(emailLower);

    if (existing) {
      if (existing.userId !== u.id) {
        await prisma.employeeProfile
          .update({
            where: { id: existing.id },
            data: { userId: u.id },
          })
          .catch(() => {});
        linked += 1;
      }
      continue;
    }

    const deptPrefix = (u.department || "OPS").slice(0, 3).toUpperCase().replace(/[^A-Z]/g, "X");
    let empNum = `DXT-${deptPrefix}-${crypto.randomInt(100, 999)}`;
    while (usedNumbers.has(empNum)) {
      empNum = `DXT-${deptPrefix}-${crypto.randomInt(100, 999)}`;
    }
    usedNumbers.add(empNum);

    try {
      await prisma.employeeProfile.create({
        data: {
          userId: u.id,
          employeeNumber: empNum,
          fullName: u.fullName || u.email,
          workEmail: emailLower,
          phone: u.phone || "+234 800 000 0000",
          department: u.department || "Operations",
          jobTitle: u.jobTitle || "Staff",
          employmentType: "FULL_TIME",
          employmentCategory: "STAFF",
          status: "ACTIVE",
          startDate: u.createdAt || new Date(),
        },
      });
      created += 1;
    } catch {
      // ignore race conditions on unique email/userId
    }
  }

  return { linked, created };
}
