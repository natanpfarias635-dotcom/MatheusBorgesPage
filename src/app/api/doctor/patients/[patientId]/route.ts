import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireDoctorPatientAccess,
  requireRole,
} from "@/lib/rbac";
import { calculateItemMacros, round1 } from "@/lib/nutrition";
import { getTodayIsoDate } from "@/lib/week";

export async function GET(
  request: Request,
  context: { params: Promise<{ patientId: string }> }
) {
  try {
    const session = await requireRole(["DOCTOR"]);
    if (!session.doctorId) throw new HttpError(403, "Perfil médico inválido.");

    const { patientId } = await context.params;

    // ISOLAMENTO ESTRITO: garante que este paciente está vinculado ao médico autenticado!
    await requireDoctorPatientAccess(session.doctorId, patientId);

    const { searchParams } = new URL(request.url);
    const logDate = searchParams.get("date") || getTodayIsoDate();

    const [patient, goals, activeDiet, checkins, recentLogs, selectedDayLog] =
      await Promise.all([
        prisma.patientProfile.findUnique({
          where: { id: patientId },
          include: {
            user: { select: { fullName: true, email: true, phone: true } },
            subscriptions: {
              include: { plan: true },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        }),
        prisma.nutritionGoal.findMany({
          where: { patientId },
          orderBy: { effectiveFrom: "desc" },
          take: 5,
        }),
        prisma.dietPlan.findFirst({
          where: { patientId, status: "ACTIVE" },
          include: {
            meals: {
              orderBy: { displayOrder: "asc" },
              include: {
                items: { include: { food: true, portion: true } },
              },
            },
          },
          orderBy: { version: "desc" },
        }),
        prisma.weeklyCheckin.findMany({
          where: { patientId },
          include: {
            emailOutbox: {
              select: {
                id: true,
                toEmail: true,
                status: true,
                subject: true,
                sentAt: true,
              },
            },
          },
          orderBy: { submittedAt: "desc" },
        }),
        prisma.dailyNutritionLog.findMany({
          where: { patientId },
          orderBy: { logDate: "desc" },
          take: 14,
        }),
        prisma.dailyNutritionLog.findUnique({
          where: { patientId_logDate: { patientId, logDate } },
          include: {
            meals: {
              orderBy: { displayOrder: "asc" },
              include: { items: { orderBy: { createdAt: "asc" } } },
            },
            waterLogs: { orderBy: { loggedAt: "desc" } },
          },
        }),
      ]);

    if (!patient) throw new HttpError(404, "Paciente não encontrado.");

    const formattedDiet = activeDiet
      ? {
          id: activeDiet.id,
          title: activeDiet.title,
          version: activeDiet.version,
          generalNotes: activeDiet.generalNotes,
          publishedAt: activeDiet.publishedAt,
          meals: activeDiet.meals.map((meal) => {
            const items = meal.items.map((i) => ({
              id: i.id,
              foodId: i.foodId,
              portionId: i.portionId,
              foodName: i.food.name,
              portionLabel: i.portion.label,
              quantity: i.quantity,
              notes: i.notes,
              ...calculateItemMacros(
                i.food,
                i.portion.gramsEquivalent,
                i.quantity
              ),
            }));
            return {
              id: meal.id,
              mealType: meal.mealType,
              suggestedTime: meal.suggestedTime,
              title: meal.title,
              instructions: meal.instructions,
              totals: {
                kcal: round1(items.reduce((s, x) => s + x.kcal, 0)),
                proteinG: round1(items.reduce((s, x) => s + x.proteinG, 0)),
                carbsG: round1(items.reduce((s, x) => s + x.carbsG, 0)),
                fatG: round1(items.reduce((s, x) => s + x.fatG, 0)),
              },
              items,
            };
          }),
        }
      : null;

    return NextResponse.json({
      patient: {
        id: patient.id,
        fullName: patient.user.fullName,
        email: patient.user.email,
        phone: patient.user.phone,
        heightCm: patient.heightCm,
        initialWeightKg: patient.initialWeightKg,
        targetWeightKg: patient.targetWeightKg,
        protocolName: patient.protocolName,
        currentDoseMg: patient.currentDoseMg,
        protocolStartDate: patient.protocolStartDate,
        planName: patient.subscriptions[0]?.plan.name ?? "Sem assinatura",
      },
      activeGoal: goals.find((g) => g.effectiveTo === null) ?? goals[0] ?? null,
      goalHistory: goals,
      activeDiet: formattedDiet,
      checkins: checkins.map((c) => {
        let bowelOptions: string[] = [];
        if (c.bowelOptionsJson) {
          try {
            bowelOptions = JSON.parse(c.bowelOptionsJson);
          } catch {
            bowelOptions = [];
          }
        } else {
          if (c.bowelStatus === "NORMAL") bowelOptions = ["Normal"];
          else if (c.bowelStatus === "DIARRHEA") bowelOptions = ["Diarreia"];
          else bowelOptions = ["Ressecadas"];
        }
        return {
          ...c,
          bowelOptions,
          sideEffects: JSON.parse(c.sideEffectsJson || "{}") as Record<
            string,
            string | number
          >,
          injectionSiteHadReaction:
            c.injectionSiteHadReaction || c.injectionSiteReaction !== "NONE",
        };
      }),
      nutritionHistory: recentLogs.reverse(),
      selectedDayLog,
      selectedDate: logDate,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
