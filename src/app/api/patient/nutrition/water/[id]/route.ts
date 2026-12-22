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
    const entry = await prisma.waterLog.findUnique({
      where: { id },
      include: { dailyLog: true },
    });

    if (!entry) throw new HttpError(404, "Registro de água não encontrado.");
    if (entry.dailyLog.patientId !== session.patientId) {
      throw new HttpError(403, "Acesso negado.");
    }

    const dailyLogId = entry.dailyLogId;
    await prisma.waterLog.delete({ where: { id } });

    const updated = await recalculateDailyLogTotals(dailyLogId);
    return NextResponse.json({ dailyLog: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
