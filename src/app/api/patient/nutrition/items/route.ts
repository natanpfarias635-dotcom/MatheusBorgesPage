import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import {
  calculateItemMacros,
  ensureDailyNutritionLog,
  recalculateDailyLogTotals,
} from "@/lib/nutrition";

const addItemSchema = z.object({
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealType: z.string().min(2),
  foodId: z.string().min(1),
  portionId: z.string().min(1),
  quantity: z.coerce.number().positive("A quantidade deve ser maior que zero.").max(5000),
  loggedTime: z.string().max(10).optional().nullable(),
});

export async function POST(request: Request) {
  try {
    const session = await requireRole(["PATIENT"]);
    if (!session.patientId) throw new HttpError(403, "Perfil inválido.");

    const body = await request.json();
    const data = addItemSchema.parse(body);

    const [dailyLog, food, portion] = await Promise.all([
      ensureDailyNutritionLog(session.patientId, data.logDate),
      prisma.food.findUnique({ where: { id: data.foodId } }),
      prisma.foodPortion.findUnique({ where: { id: data.portionId } }),
    ]);

    if (!food || !portion || portion.foodId !== food.id) {
      throw new HttpError(404, "Alimento ou medida caseira inválida.");
    }

    if (!food.isGlobal && food.createdByUserId !== session.userId) {
      throw new HttpError(403, "Você não tem acesso a este alimento privado.");
    }

    const meal = dailyLog.meals.find((m) => m.mealType === data.mealType);
    if (!meal) throw new HttpError(404, "Refeição não encontrada.");

    const calc = calculateItemMacros(
      food,
      portion.gramsEquivalent,
      data.quantity
    );

    const nowTime =
      data.loggedTime ||
      meal.loggedTime ||
      new Date().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      });

    await prisma.$transaction([
      prisma.foodLogMeal.update({
        where: { id: meal.id },
        data: { status: "CONSUMED", skippedReason: null, loggedTime: nowTime },
      }),
      prisma.foodLogItem.create({
        data: {
          foodLogMealId: meal.id,
          foodId: food.id,
          portionId: portion.id,
          foodNameSnapshot: food.name,
          portionLabelSnapshot: portion.label,
          quantity: data.quantity,
          ...calc,
        },
      }),
    ]);

    const updated = await recalculateDailyLogTotals(dailyLog.id);
    return NextResponse.json({ dailyLog: updated }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
