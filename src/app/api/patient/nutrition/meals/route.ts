import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import {
  calculateItemMacros,
  ensureDailyNutritionLog,
  recalculateDailyLogTotals,
} from "@/lib/nutrition";

const mealPatchSchema = z.object({
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealType: z.string().min(2),
  action: z.enum(["UPDATE_META", "APPLY_PRESCRIBED"]).default("UPDATE_META"),
  loggedTime: z.string().max(10).optional().nullable(),
  status: z.enum(["CONSUMED", "SKIPPED"]).optional(),
  skippedReason: z.string().max(240).optional().nullable(),
});

export async function PATCH(request: Request) {
  try {
    const session = await requireRole(["PATIENT"]);
    if (!session.patientId) throw new HttpError(403, "Perfil inválido.");

    const body = await request.json();
    const data = mealPatchSchema.parse(body);

    const dailyLog = await ensureDailyNutritionLog(
      session.patientId,
      data.logDate
    );

    const meal = dailyLog.meals.find((m) => m.mealType === data.mealType);
    if (!meal) {
      throw new HttpError(404, "Refeição não encontrada.");
    }

    if (data.action === "APPLY_PRESCRIBED") {
      const activeDiet = await prisma.dietPlan.findFirst({
        where: { patientId: session.patientId, status: "ACTIVE" },
        include: {
          meals: {
            where: { mealType: data.mealType },
            include: { items: { include: { food: true, portion: true } } },
          },
        },
        orderBy: { version: "desc" },
      });

      const dietMeal = activeDiet?.meals[0];
      if (!dietMeal || dietMeal.items.length === 0) {
        throw new HttpError(
          404,
          "Não há itens programados pelo médico para esta refeição."
        );
      }

      await prisma.$transaction(async (tx) => {
        await tx.foodLogMeal.update({
          where: { id: meal.id },
          data: {
            status: "CONSUMED",
            skippedReason: null,
            loggedTime:
              data.loggedTime || meal.loggedTime || dietMeal.suggestedTime,
          },
        });

        for (const item of dietMeal.items) {
          const calc = calculateItemMacros(
            item.food,
            item.portion.gramsEquivalent,
            item.quantity
          );
          await tx.foodLogItem.create({
            data: {
              foodLogMealId: meal.id,
              foodId: item.foodId,
              portionId: item.portionId,
              foodNameSnapshot: item.food.name,
              portionLabelSnapshot: item.portion.label,
              quantity: item.quantity,
              ...calc,
            },
          });
        }
      });
    } else {
      await prisma.foodLogMeal.update({
        where: { id: meal.id },
        data: {
          ...(data.loggedTime !== undefined
            ? { loggedTime: data.loggedTime || null }
            : {}),
          ...(data.status ? { status: data.status } : {}),
          ...(data.skippedReason !== undefined
            ? { skippedReason: data.skippedReason || null }
            : {}),
        },
      });
    }

    const updated = await recalculateDailyLogTotals(dailyLog.id);
    return NextResponse.json({ dailyLog: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
