import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

/**
 * Portabilidade LGPD (Art. 18, V da Lei nº 13.709/2018):
 * Permite ao paciente exportar todos os seus dados pessoais e de saúde em JSON.
 */
export async function GET() {
  try {
    const session = await requireRole(["PATIENT"]);
    if (!session.patientId) throw new HttpError(403, "Perfil inválido.");

    const [profile, consents, checkins, goals, logs] = await Promise.all([
      prisma.patientProfile.findUnique({
        where: { id: session.patientId },
        include: {
          user: {
            select: { fullName: true, email: true, phone: true, createdAt: true },
          },
        },
      }),
      prisma.userConsent.findMany({ where: { userId: session.userId } }),
      prisma.weeklyCheckin.findMany({
        where: { patientId: session.patientId },
        orderBy: { submittedAt: "desc" },
      }),
      prisma.nutritionGoal.findMany({
        where: { patientId: session.patientId },
        orderBy: { effectiveFrom: "desc" },
      }),
      prisma.dailyNutritionLog.findMany({
        where: { patientId: session.patientId },
        include: {
          meals: { include: { items: true } },
          waterLogs: true,
        },
        orderBy: { logDate: "desc" },
      }),
    ]);

    await recordAuditLog({
      actorUserId: session.userId,
      action: "LGPD_DATA_EXPORT",
      resourceType: "PatientProfile",
      resourceId: session.patientId,
    });

    const payload = {
      exportedAt: new Date().toISOString(),
      lgpdNotice:
        "Exportação de dados pessoais e de saúde conforme Art. 18 da LGPD (Lei nº 13.709/2018).",
      profile,
      consents,
      weeklyCheckins: checkins,
      nutritionGoals: goals,
      dailyNutritionLogs: logs,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="meus-dados-consultoria-lgpd.json"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
