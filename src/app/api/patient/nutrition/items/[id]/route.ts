import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recalculateDailyLogTotals } from "@/lib/nutrition";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["PATIENT"]);
    if (!session.patientId) throw new HttpError(403, "Perfil inválido.");

    const { id } = await context.params;
    const item = await prisma.foodLogItem.findUnique({
      where: { id },
      include: { meal: { include: { dailyLog: true } } },
    });

    if (!item) throw new HttpError(404, "Item não encontrado.");
    if (item.meal.dailyLog.patientId !== session.patientId) {
      throw new HttpError(403, "Acesso negado a este registro alimentar.");
    }

    const dailyLogId = item.meal.dailyLogId;
    await prisma.foodLogItem.delete({ where: { id } });

    const updated = await recalculateDailyLogTotals(dailyLogId);
    return NextResponse.json({ dailyLog: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
