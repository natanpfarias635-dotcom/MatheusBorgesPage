import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import {
  ensureDailyNutritionLog,
  recalculateDailyLogTotals,
} from "@/lib/nutrition";

const addWaterSchema = z.object({
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amountMl: z.coerce.number().int().min(50).max(2000),
});

export async function POST(request: Request) {
  try {
    const session = await requireRole(["PATIENT"]);
    if (!session.patientId) throw new HttpError(403, "Perfil inválido.");

    const body = await request.json();
    const data = addWaterSchema.parse(body);

    const dailyLog = await ensureDailyNutritionLog(
      session.patientId,
      data.logDate
    );

    await prisma.waterLog.create({
      data: {
        dailyLogId: dailyLog.id,
        amountMl: data.amountMl,
      },
    });

    const updated = await recalculateDailyLogTotals(dailyLog.id);
    return NextResponse.json({ dailyLog: updated }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
