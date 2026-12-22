import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import {
  calculateItemMacros,
  ensureDailyNutritionLog,
  getActiveNutritionGoal,
  round1,
} from "@/lib/nutrition";
import { getTodayIsoDate } from "@/lib/week";

export async function GET(request: Request) {
  try {
    const session = await requireRole(["PATIENT"]);
    if (!session.patientId) throw new HttpError(403, "Perfil inválido.");

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date") || getTodayIsoDate();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      throw new HttpError(400, "Data inválida. Use o formato YYYY-MM-DD.");
    }

    const [dailyLog, activeGoal, activeDiet, recentLogs] = await Promise.all([
      ensureDailyNutritionLog(session.patientId, dateParam),
      getActiveNutritionGoal(session.patientId),
      prisma.dietPlan.findFirst({
        where: { patientId: session.patientId, status: "ACTIVE" },
        include: {
          doctor: { include: { user: { select: { fullName: true } } } },
          meals: {
            orderBy: { displayOrder: "asc" },
            include: {
              items: {
                include: { food: true, portion: true },
              },
            },
          },
        },
        orderBy: { version: "desc" },
      }),
      prisma.dailyNutritionLog.findMany({
        where: { patientId: session.patientId },
        orderBy: { logDate: "desc" },
        take: 14,
      }),
    ]);

    const prescribedDietFormatted = activeDiet
      ? {
          id: activeDiet.id,
          title: activeDiet.title,
          version: activeDiet.version,
          generalNotes: activeDiet.generalNotes,
          doctorName: activeDiet.doctor.user.fullName,
          publishedAt: activeDiet.publishedAt,
          meals: activeDiet.meals.map((meal) => {
            const items = meal.items.map((item) => {
              const calc = calculateItemMacros(
                item.food,
                item.portion.gramsEquivalent,
                item.quantity
              );
              return {
                id: item.id,
                foodId: item.foodId,
                portionId: item.portionId,
                foodName: item.food.name,
                portionLabel: item.portion.label,
                quantity: item.quantity,
                notes: item.notes,
                ...calc,
              };
            });
            return {
              id: meal.id,
              mealType: meal.mealType,
              suggestedTime: meal.suggestedTime,
              title: meal.title,
              instructions: meal.instructions,
              totals: {
                kcal: round1(items.reduce((s, i) => s + i.kcal, 0)),
                proteinG: round1(items.reduce((s, i) => s + i.proteinG, 0)),
                carbsG: round1(items.reduce((s, i) => s + i.carbsG, 0)),
                fatG: round1(items.reduce((s, i) => s + i.fatG, 0)),
              },
              items,
            };
          }),
        }
      : null;

    return NextResponse.json({
      date: dateParam,
      goal: activeGoal,
      dailyLog,
      prescribedDiet: prescribedDietFormatted,
      history: recentLogs.reverse().map((l) => ({
        logDate: l.logDate,
        totalKcal: Math.round(l.totalKcal),
        goalKcal: l.goalKcalSnapshot,
        totalProteinG: Math.round(l.totalProteinG),
        goalProteinG: l.goalProteinSnapshot,
        totalCarbsG: Math.round(l.totalCarbsG),
        totalFatG: Math.round(l.totalFatG),
        totalWaterMl: l.totalWaterMl,
        goalWaterMl: l.goalWaterSnapshot,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
