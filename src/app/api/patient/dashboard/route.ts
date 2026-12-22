import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  getActiveDoctorForPatient,
  handleApiError,
  HttpError,
  requireRole,
} from "@/lib/rbac";
import { ensureDailyNutritionLog, getActiveNutritionGoal } from "@/lib/nutrition";
import { getTodayIsoDate, getWeekInfo } from "@/lib/week";

export async function GET() {
  try {
    const session = await requireRole(["PATIENT"]);
    if (!session.patientId) {
      throw new HttpError(403, "Perfil de paciente não encontrado.");
    }

    const patientId = session.patientId;
    const today = getTodayIsoDate();
    const week = getWeekInfo();

    const [patient, activeDoctor, activeGoal, todayLog, recentLogs, checkins, notifications] =
      await Promise.all([
        prisma.patientProfile.findUnique({
          where: { id: patientId },
          include: {
            user: { select: { fullName: true, email: true, phone: true } },
            subscriptions: {
              where: { status: "ACTIVE" },
              include: { plan: true },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        }),
        getActiveDoctorForPatient(patientId),
        getActiveNutritionGoal(patientId),
        ensureDailyNutritionLog(patientId, today),
        prisma.dailyNutritionLog.findMany({
          where: { patientId },
          orderBy: { logDate: "desc" },
          take: 7,
        }),
        prisma.weeklyCheckin.findMany({
          where: { patientId },
          orderBy: { submittedAt: "desc" },
          take: 12,
        }),
        prisma.notification.findMany({
          where: { recipientUserId: session.userId },
          orderBy: { createdAt: "desc" },
          take: 5,
        }),
      ]);

    const currentWeekCheckin = checkins.find((c) => c.weekKey === week.weekKey);
    const latestWeight =
      checkins[0]?.currentWeightKg ?? patient?.initialWeightKg ?? null;
    const totalWeightLoss =
      latestWeight !== null && patient?.initialWeightKg
        ? Math.round((latestWeight - patient.initialWeightKg) * 10) / 10
        : null;

    return NextResponse.json({
      patient: {
        id: patient?.id,
        fullName: patient?.user.fullName,
        communityDisplayName: patient?.communityDisplayName,
        protocolName: patient?.protocolName,
        currentDoseMg: patient?.currentDoseMg,
        initialWeightKg: patient?.initialWeightKg,
        targetWeightKg: patient?.targetWeightKg,
        latestWeightKg: latestWeight,
        totalWeightLossKg: totalWeightLoss,
        activePlanName: patient?.subscriptions[0]?.plan.name ?? "Sem plano ativo",
      },
      doctor: activeDoctor
        ? {
            fullName: activeDoctor.user.fullName,
            crm: `${activeDoctor.crm}-${activeDoctor.crmUf}`,
            specialty: activeDoctor.specialty,
            avatarUrl: activeDoctor.avatarUrl,
          }
        : null,
      weekStatus: {
        weekKey: week.weekKey,
        weekLabel: week.label,
        submitted: Boolean(currentWeekCheckin),
        submittedAt: currentWeekCheckin?.submittedAt ?? null,
      },
      goal: activeGoal,
      today: {
        logDate: todayLog.logDate,
        totalKcal: todayLog.totalKcal,
        totalProteinG: todayLog.totalProteinG,
        totalCarbsG: todayLog.totalCarbsG,
        totalFatG: todayLog.totalFatG,
        totalWaterMl: todayLog.totalWaterMl,
        goalKcal: todayLog.goalKcalSnapshot,
        goalProteinG: todayLog.goalProteinSnapshot,
        goalCarbsG: todayLog.goalCarbsSnapshot,
        goalFatG: todayLog.goalFatSnapshot,
        goalWaterMl: todayLog.goalWaterSnapshot,
        remainingKcal: Math.round(todayLog.goalKcalSnapshot - todayLog.totalKcal),
      },
      calorieHistory: recentLogs.reverse().map((l) => ({
        date: l.logDate,
        kcal: Math.round(l.totalKcal),
        goal: l.goalKcalSnapshot,
        protein: Math.round(l.totalProteinG),
        waterMl: l.totalWaterMl,
      })),
      weightHistory: [...checkins].reverse().map((c) => ({
        weekKey: c.weekKey,
        weight: c.currentWeightKg,
        adherence: c.dietAdherencePct,
        rating: c.weekRating,
      })),
      notifications,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
