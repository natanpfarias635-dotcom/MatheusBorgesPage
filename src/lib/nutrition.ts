import { prisma } from "./db";
import { MEAL_TYPE_OPTIONS } from "./constants";

export function normalizeSearchText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function calculateItemMacros(
  food: {
    kcalPer100g: number;
    proteinGPer100g: number;
    carbsGPer100g: number;
    fatGPer100g: number;
  },
  gramsEquivalent: number,
  quantity: number
) {
  const totalGrams = round1(gramsEquivalent * quantity);
  const factor = totalGrams / 100;
  return {
    totalGrams,
    kcal: round1(food.kcalPer100g * factor),
    proteinG: round1(food.proteinGPer100g * factor),
    carbsG: round1(food.carbsGPer100g * factor),
    fatG: round1(food.fatGPer100g * factor),
  };
}

export async function getActiveNutritionGoal(patientId: string) {
  const goal = await prisma.nutritionGoal.findFirst({
    where: { patientId, effectiveTo: null },
    orderBy: { effectiveFrom: "desc" },
  });
  return (
    goal ?? {
      id: null,
      dailyKcal: 1600,
      proteinG: 120,
      carbsG: 150,
      fatG: 55,
      waterMl: 2500,
      notes: "Meta padrão inicial — aguarde personalização do seu médico.",
    }
  );
}

/**
 * Garante que exista um registro de diário alimentar para o paciente na data especificada,
 * capturando snapshot das metas vigentes naquele dia e inicializando as refeições padrão.
 */
export async function ensureDailyNutritionLog(
  patientId: string,
  logDate: string
) {
  let log = await prisma.dailyNutritionLog.findUnique({
    where: { patientId_logDate: { patientId, logDate } },
    include: {
      meals: {
        orderBy: { displayOrder: "asc" },
        include: { items: { orderBy: { createdAt: "asc" } } },
      },
      waterLogs: { orderBy: { loggedAt: "desc" } },
    },
  });

  if (!log) {
    const goal = await getActiveNutritionGoal(patientId);
    log = await prisma.dailyNutritionLog.create({
      data: {
        patientId,
        logDate,
        goalKcalSnapshot: goal.dailyKcal,
        goalProteinSnapshot: goal.proteinG,
        goalCarbsSnapshot: goal.carbsG,
        goalFatSnapshot: goal.fatG,
        goalWaterSnapshot: goal.waterMl,
        meals: {
          create: MEAL_TYPE_OPTIONS.map((m) => ({
            mealType: m.key,
            loggedTime: null,
            status: "CONSUMED",
            displayOrder: m.order,
          })),
        },
      },
      include: {
        meals: {
          orderBy: { displayOrder: "asc" },
          include: { items: { orderBy: { createdAt: "asc" } } },
        },
        waterLogs: { orderBy: { loggedAt: "desc" } },
      },
    });
  } else {
    // Garante que todas as 6 categorias de refeição existam no dia
    const existingTypes = new Set(log.meals.map((m) => m.mealType));
    const missing = MEAL_TYPE_OPTIONS.filter((m) => !existingTypes.has(m.key));
    if (missing.length > 0) {
      await prisma.foodLogMeal.createMany({
        data: missing.map((m) => ({
          dailyLogId: log!.id,
          mealType: m.key,
          loggedTime: null,
          status: "CONSUMED",
          displayOrder: m.order,
        })),
      });
      log = await prisma.dailyNutritionLog.findUnique({
        where: { id: log.id },
        include: {
          meals: {
            orderBy: { displayOrder: "asc" },
            include: { items: { orderBy: { createdAt: "asc" } } },
          },
          waterLogs: { orderBy: { loggedAt: "desc" } },
        },
      });
    }
  }

  return log!;
}

/**
 * Recalcula todos os totais de calorias, macros e água de um DailyNutritionLog.
 */
export async function recalculateDailyLogTotals(dailyLogId: string) {
  const [meals, waterLogs] = await Promise.all([
    prisma.foodLogMeal.findMany({
      where: { dailyLogId },
      include: { items: true },
    }),
    prisma.waterLog.findMany({
      where: { dailyLogId },
    }),
  ]);

  let totalKcal = 0;
  let totalProteinG = 0;
  let totalCarbsG = 0;
  let totalFatG = 0;

  for (const meal of meals) {
    if (meal.status === "SKIPPED") continue;
    for (const item of meal.items) {
      totalKcal += item.kcal;
      totalProteinG += item.proteinG;
      totalCarbsG += item.carbsG;
      totalFatG += item.fatG;
    }
  }

  const totalWaterMl = waterLogs.reduce((acc, w) => acc + w.amountMl, 0);

  return prisma.dailyNutritionLog.update({
    where: { id: dailyLogId },
    data: {
      totalKcal: round1(totalKcal),
      totalProteinG: round1(totalProteinG),
      totalCarbsG: round1(totalCarbsG),
      totalFatG: round1(totalFatG),
      totalWaterMl,
    },
    include: {
      meals: {
        orderBy: { displayOrder: "asc" },
        include: { items: { orderBy: { createdAt: "asc" } } },
      },
      waterLogs: { orderBy: { loggedAt: "desc" } },
    },
  });
}
