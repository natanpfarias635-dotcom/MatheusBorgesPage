import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireDoctorPatientAccess,
  requireRole,
} from "@/lib/rbac";
import { getTodayIsoDate } from "@/lib/week";
import { recordAuditLog } from "@/lib/audit";

const goalSchema = z.object({
  dailyKcal: z.coerce.number().int().min(800).max(5000),
  proteinG: z.coerce.number().int().min(30).max(400),
  carbsG: z.coerce.number().int().min(0).max(700),
  fatG: z.coerce.number().int().min(15).max(250),
  waterMl: z.coerce.number().int().min(1000).max(6000),
  notes: z.string().max(600).optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ patientId: string }> }
) {
  try {
    const session = await requireRole(["DOCTOR"]);
    if (!session.doctorId) throw new HttpError(403, "Perfil médico inválido.");

    const { patientId } = await context.params;
    await requireDoctorPatientAccess(session.doctorId, patientId);

    const body = await request.json();
    const data = goalSchema.parse(body);

    const patient = await prisma.patientProfile.findUnique({
      where: { id: patientId },
      select: { userId: true },
    });
    if (!patient) throw new HttpError(404, "Paciente não encontrado.");

    const today = getTodayIsoDate();

    const newGoal = await prisma.$transaction(async (tx) => {
      await tx.nutritionGoal.updateMany({
        where: { patientId, effectiveTo: null },
        data: { effectiveTo: new Date() },
      });

      const created = await tx.nutritionGoal.create({
        data: {
          patientId,
          doctorId: session.doctorId!,
          dailyKcal: data.dailyKcal,
          proteinG: data.proteinG,
          carbsG: data.carbsG,
          fatG: data.fatG,
          waterMl: data.waterMl,
          notes: data.notes?.trim() || null,
        },
      });

      // Atualiza snapshot do diário de hoje se já existir
      await tx.dailyNutritionLog.updateMany({
        where: { patientId, logDate: today },
        data: {
          goalKcalSnapshot: data.dailyKcal,
          goalProteinSnapshot: data.proteinG,
          goalCarbsSnapshot: data.carbsG,
          goalFatSnapshot: data.fatG,
          goalWaterSnapshot: data.waterMl,
        },
      });

      await tx.notification.create({
        data: {
          recipientUserId: patient.userId,
          type: "GOALS_UPDATED",
          severity: "INFO",
          title: "Suas metas diárias foram atualizadas",
          body: `${session.fullName} atualizou sua meta para ${data.dailyKcal} kcal · ${data.proteinG}g P · ${(data.waterMl / 1000).toFixed(1)}L água.`,
          actionUrl: "/paciente/nutricao",
        },
      });

      return created;
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: "DOCTOR_UPDATED_PATIENT_GOALS",
      resourceType: "NutritionGoal",
      resourceId: newGoal.id,
      metadata: { patientId, dailyKcal: data.dailyKcal },
    });

    return NextResponse.json({ goal: newGoal }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
