import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ensureHrSchema } from "@/lib/hr/schema";
import { resolveHrScope } from "@/lib/hr/access";
import { backendApi } from "@/lib/backend-api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user } = await getCurrentSession();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureHrSchema();
    const scope = resolveHrScope(user);

    const myProfile = await prisma.employeeProfile.findFirst({
      where: {
        OR: [{ userId: user.id }, { workEmail: user.email.toLowerCase() }],
      },
      include: {
        documents: { orderBy: { createdAt: "desc" } },
        history: { orderBy: { effectiveDate: "desc" }, take: 20 },
      },
    });

    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: process.env.APP_TIMEZONE || "Africa/Lagos",
    }).format(new Date());

    if (!scope.isHr && !scope.isManagement && !scope.isFinance && !scope.isManager) {
      // Employee Self-Service overview
      const [myLeaves, myTodayAttendance, myPayslips, myKpis, myCases] = await Promise.all([
        prisma.leaveRequest.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
          take: 20,
        }),
        myProfile
          ? prisma.attendanceRecord.findUnique({
              where: { employeeId_date: { employeeId: myProfile.id, date: today } },
            })
          : null,
        myProfile
          ? prisma.payrollItem.findMany({
              where: {
                employeeId: myProfile.id,
                payrollRun: { status: { in: ["APPROVED_FOR_PAYMENT", "PAID"] } },
              },
              include: { payrollRun: { select: { period: true, title: true, status: true, paidAt: true } } },
              orderBy: { createdAt: "desc" },
            })
          : [],
        myProfile
          ? prisma.performanceKPI.findMany({
              where: { employeeId: myProfile.id },
              orderBy: { createdAt: "desc" },
            })
          : [],
        myProfile
          ? prisma.disciplinaryCase.findMany({
              where: { employeeId: myProfile.id },
              orderBy: { createdAt: "desc" },
            })
          : [],
      ]);

      return NextResponse.json({
        scope,
        myProfile,
        today,
        selfService: {
          myLeaves,
          myTodayAttendance,
          myPayslips,
          myKpis,
          myCases,
        },
      });
    }

    const now = new Date();
    const fourteenDaysFromNow = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const [
      totalEmployees,
      activeEmployees,
      probationEmployees,
      onboardingEmployees,
      pendingRequisitions,
      openCandidates,
      pendingLeaves,
      todayAttendance,
      pendingPayroll,
      openCases,
      upcomingCompliance,
      employeesByDept,
      leaveGroup,
      candidateGroup,
      probationDueCount,
      recentPayrolls,
      goAnalytics,
    ] = await Promise.all([
      prisma.employeeProfile.count(),
      prisma.employeeProfile.count({ where: { status: "ACTIVE" } }),
      prisma.employeeProfile.count({ where: { status: "PROBATION" } }),
      prisma.employeeProfile.count({ where: { status: "ONBOARDING" } }),
      prisma.manpowerRequisition.count({
        where: { status: { in: ["PENDING_HR_REVIEW", "PENDING_MANAGEMENT_APPROVAL"] } },
      }),
      prisma.jobCandidate.count({
        where: { stage: { notIn: ["HIRED", "REJECTED"] } },
      }),
      prisma.leaveRequest.count({
        where: { status: { in: ["PENDING_MANAGER", "MANAGER_RECOMMENDED", "PENDING"] } },
      }),
      prisma.attendanceRecord.findMany({ where: { date: today } }),
      prisma.payrollRun.count({
        where: { status: { in: ["DRAFT", "PENDING_MANAGEMENT_APPROVAL", "APPROVED_FOR_PAYMENT"] } },
      }),
      prisma.disciplinaryCase.count({
        where: { status: { not: "CLOSED" } },
      }),
      prisma.hRComplianceRecord.count({
        where: { status: { in: ["UPCOMING", "OVERDUE"] } },
      }),
      prisma.employeeProfile.groupBy({
        by: ["department"],
        _count: { id: true },
      }),
      prisma.leaveRequest.groupBy({
        by: ["leaveType"],
        _count: { id: true },
      }),
      prisma.jobCandidate.groupBy({
        by: ["stage"],
        _count: { id: true },
      }),
      prisma.employeeProfile.count({
        where: {
          status: "PROBATION",
          probationEndDate: { lte: fourteenDaysFromNow },
        },
      }),
      prisma.payrollRun.findMany({
        orderBy: { period: "asc" },
        take: 6,
        select: { period: true, totalNet: true, totalGross: true, status: true },
      }),
      backendApi.hr.analytics().catch(() => null),
    ]);

    const attendanceBreakdown = [
      { status: "PRESENT", count: todayAttendance.filter((a) => a.status === "PRESENT").length },
      { status: "LATE", count: todayAttendance.filter((a) => a.status === "LATE").length },
      { status: "ABSENT", count: Math.max(0, activeEmployees - todayAttendance.length) },
      { status: "REMOTE", count: todayAttendance.filter((a) => a.status === "REMOTE").length },
    ];

    const leaveByCategory = leaveGroup.map((l) => ({
      category: l.leaveType,
      count: l._count.id,
    }));

    const stageOrder = ["APPLIED", "SHORTLISTED", "INTERVIEWED", "OFFERED", "HIRED", "REJECTED"];
    const candidateMap = new Map(candidateGroup.map((c) => [c.stage, c._count.id]));
    const recruitmentFunnel = stageOrder.map((stage) => ({
      stage,
      count: candidateMap.get(stage) || 0,
    }));

    const localDeptBreakdown = employeesByDept.map((d) => ({
      department: d.department,
      count: d._count.id,
    }));

    const goData = goAnalytics?.data;
    const departmentBreakdown =
      localDeptBreakdown.length > 0
        ? localDeptBreakdown
        : Array.isArray(goData?.byDepartment)
          ? goData.byDepartment.map((d: any) => ({ department: d.department, count: d.count }))
          : [];

    const canSeePayroll = scope.canRunPayroll || scope.isManagement || scope.isFinance;
    const payrollTrend = !canSeePayroll
      ? []
      : recentPayrolls.length > 0
        ? recentPayrolls.map((p) => ({
            period: p.period,
            totalNet: p.totalNet,
            totalGross: p.totalGross,
          }))
        : Array.isArray(goData?.payrollTrend)
          ? goData.payrollTrend
          : [];

    return NextResponse.json({
      scope,
      myProfile,
      today,
      metrics: {
        totalEmployees,
        activeEmployees,
        probationEmployees,
        onboardingEmployees,
        probationDueCount,
        pendingRequisitions,
        openCandidates,
        pendingLeaves,
        presentToday: todayAttendance.filter((a) => a.status === "PRESENT" || a.status === "LATE").length,
        lateToday: todayAttendance.filter((a) => a.status === "LATE").length,
        pendingPayroll: canSeePayroll ? pendingPayroll : 0,
        openCases,
        upcomingCompliance,
        departmentBreakdown,
        attendanceBreakdown,
        leaveByCategory,
        recruitmentFunnel,
        payrollTrend,
        goSynced: Boolean(goData),
      },
    });
  } catch (err: unknown) {
    console.error("HR overview error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load HR overview" },
      { status: 500 }
    );
  }
}
