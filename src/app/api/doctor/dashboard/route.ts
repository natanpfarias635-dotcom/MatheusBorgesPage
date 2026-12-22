import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { getWeekInfo } from "@/lib/week";

export async function GET() {
  try {
    const session = await requireRole(["DOCTOR"]);
    if (!session.doctorId) {
      throw new HttpError(403, "Perfil médico não encontrado.");
    }

    const week = getWeekInfo();

    const [doctor, links, unreadCount, recentNotifications, recentEmails] =
      await Promise.all([
        prisma.doctorProfile.findUnique({
          where: { id: session.doctorId },
          include: { user: { select: { fullName: true, email: true } } },
        }),
        prisma.doctorPatientLink.findMany({
          where: { doctorId: session.doctorId, status: "ACTIVE" },
          include: {
            patient: {
              include: {
                user: { select: { fullName: true, email: true, phone: true } },
                nutritionGoals: {
                  where: { effectiveTo: null },
                  orderBy: { effectiveFrom: "desc" },
                  take: 1,
                },
                weeklyCheckins: {
                  orderBy: { submittedAt: "desc" },
                  take: 2,
                },
                dailyNutritionLogs: {
                  orderBy: { logDate: "desc" },
                  take: 7,
                },
                subscriptions: {
                  where: { status: "ACTIVE" },
                  include: { plan: { select: { name: true } } },
                  take: 1,
                },
              },
            },
          },
          orderBy: { startedAt: "desc" },
        }),
        prisma.notification.count({
          where: { recipientUserId: session.userId, readAt: null },
        }),
        prisma.notification.findMany({
          where: { recipientUserId: session.userId },
          orderBy: { createdAt: "desc" },
          take: 8,
        }),
        prisma.emailOutbox.findMany({
          where: {
            relatedCheckin: {
              doctorId: session.doctorId,
            },
          },
          orderBy: { createdAt: "desc" },
          take: 6,
          select: {
            id: true,
            toEmail: true,
            subject: true,
            status: true,
            createdAt: true,
            sentAt: true,
            relatedCheckinId: true,
          },
        }),
      ]);

    const patients = links.map((link) => {
      const p = link.patient;
      const latestCheckin = p.weeklyCheckins[0] ?? null;
      const hasCurrentWeekCheckin = latestCheckin?.weekKey === week.weekKey;
      const avgKcal =
        p.dailyNutritionLogs.length > 0
          ? Math.round(
              p.dailyNutritionLogs.reduce((s, l) => s + l.totalKcal, 0) /
                p.dailyNutritionLogs.length
            )
          : null;

      return {
        patientId: p.id,
        fullName: p.user.fullName,
        email: p.user.email,
        phone: p.user.phone,
        protocolName: p.protocolName,
        currentDoseMg: p.currentDoseMg,
        planName: p.subscriptions[0]?.plan.name ?? "Sem assinatura ativa",
        initialWeightKg: p.initialWeightKg,
        targetWeightKg: p.targetWeightKg,
        latestWeightKg: latestCheckin?.currentWeightKg ?? p.initialWeightKg,
        weightDeltaKg: latestCheckin?.weightDeltaKg ?? null,
        activeGoal: p.nutritionGoals[0] ?? null,
        avgDailyKcal7d: avgKcal,
        latestCheckin: latestCheckin
          ? {
              id: latestCheckin.id,
              weekKey: latestCheckin.weekKey,
              submittedAt: latestCheckin.submittedAt,
              dietAdherencePct: latestCheckin.dietAdherencePct,
              weekRating: latestCheckin.weekRating,
              clinicalAlertLevel: latestCheckin.clinicalAlertLevel,
              reviewedByDoctorAt: latestCheckin.reviewedByDoctorAt,
              hasQuestions: Boolean(latestCheckin.patientQuestions),
            }
          : null,
        currentWeekSubmitted: hasCurrentWeekCheckin,
      };
    });

    const pendingReviews = patients.filter(
      (p) => p.latestCheckin && !p.latestCheckin.reviewedByDoctorAt
    ).length;
    const highAlerts = patients.filter(
      (p) => p.latestCheckin?.clinicalAlertLevel === "HIGH" && !p.latestCheckin.reviewedByDoctorAt
    ).length;
    const missingCurrentWeek = patients.filter(
      (p) => !p.currentWeekSubmitted
    ).length;

    return NextResponse.json({
      doctor: doctor
        ? {
            id: doctor.id,
            fullName: doctor.user.fullName,
            crm: `${doctor.crm}-${doctor.crmUf}`,
            specialty: doctor.specialty,
            notificationEmail: doctor.notificationEmail,
            avatarUrl: doctor.avatarUrl,
          }
        : null,
      weekLabel: week.label,
      kpis: {
        totalLinkedPatients: patients.length,
        pendingReviews,
        highAlerts,
        missingCurrentWeek,
        unreadNotifications: unreadCount,
      },
      patients,
      recentNotifications,
      recentEmails,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
