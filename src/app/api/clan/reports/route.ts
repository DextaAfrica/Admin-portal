import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CLAN_NO_STORE, ensureClanSchema, requireClanAccess } from "@/lib/clan/auth-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { denied } = await requireClanAccess();
    if (denied) return denied;

    await ensureClanSchema();

    const [cohorts, members] = await Promise.all([
      prisma.dextaClanCohort.findMany({ orderBy: { cohortNumber: "asc" } }),
      prisma.dextaClanMember.findMany(),
    ]);

    const totalCandidates = members.length;
    const selectedCount = members.filter((m) => m.status === "selected").length;
    const enrolledCount = members.filter((m) => m.status === "enrolled").length;
    const attendedCount = members.filter((m) => m.status === "attended").length;
    const certifiedCount = members.filter((m) => m.status === "certified").length;
    const pendingAppliedCount = members.filter((m) => m.status === "applied").length;
    const ndprConsentedCount = members.filter((m) => m.ndprConsent).length;
    const marketingConsentedCount = members.filter((m) => m.marketingConsent).length;

    const acceptanceRate =
      totalCandidates > 0
        ? Math.round(
            ((selectedCount + enrolledCount + attendedCount + certifiedCount) /
              totalCandidates) *
              100
          )
        : 0;

    const gradDenominator = enrolledCount + attendedCount + certifiedCount;
    const graduationRate =
      gradDenominator > 0 ? Math.round((certifiedCount / gradDenominator) * 100) : 0;

    const cohortPerformance = cohorts.map((c) => {
      const cm = members.filter((m) => m.cohortId === c.id);
      const avgAttendance =
        cm.length > 0
          ? Math.round(cm.reduce((s, m) => s + (m.attendanceScore || 0), 0) / cm.length)
          : 0;
      return {
        cohortNumber: c.cohortNumber,
        cohortName: c.name,
        theme: c.theme,
        cohortStatus: c.status,
        targetCapacity: c.targetCapacity,
        startDate: c.startDate,
        certificationDate: c.certificationDate,
        totalApplicants: cm.length,
        admittedCount: cm.filter((m) =>
          ["selected", "enrolled", "attended", "certified"].includes(m.status)
        ).length,
        graduatedCount: cm.filter((m) => m.status === "certified").length,
        avgAttendance,
      };
    });

    const brokerageMap = new Map<string, number>();
    const specMap = new Map<string, number>();
    for (const m of members) {
      const comp = (m.company || "").trim();
      if (comp) brokerageMap.set(comp, (brokerageMap.get(comp) || 0) + 1);
      const spec = (m.specialization || "").trim() || "General Practice";
      specMap.set(spec, (specMap.get(spec) || 0) + 1);
    }

    const topBrokerages = Array.from(brokerageMap.entries())
      .map(([company, count]) => ({ company, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const specializationBreakdown = Array.from(specMap.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);

    return NextResponse.json(
      {
        success: true,
        metrics: {
          totalCandidates,
          selectedCount,
          enrolledCount,
          attendedCount,
          certifiedCount,
          pendingAppliedCount,
          ndprConsentedCount,
          marketingConsentedCount,
          acceptanceRate,
          graduationRate,
        },
        cohortPerformance,
        topBrokerages,
        specializationBreakdown,
      },
      { headers: CLAN_NO_STORE }
    );
  } catch (err: unknown) {
    console.error("GET /api/clan/reports error:", err);
    return NextResponse.json(
      { error: "Failed to generate clan reports" },
      { status: 500, headers: CLAN_NO_STORE }
    );
  }
}
