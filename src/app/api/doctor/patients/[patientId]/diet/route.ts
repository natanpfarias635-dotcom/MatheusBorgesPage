import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireDoctorPatientAccess,
  requireRole,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const dietSchema = z.object({
  title: z.string().min(3, "Informe um título para o plano alimentar.").max(140),
  generalNotes: z.string().max(1200).optional().nullable(),
  meals: z
    .array(
      z.object({
        mealType: z.string().min(2),
        suggestedTime: z.string().min(2).max(10),
        title: z.string().min(2).max(80),
        instructions: z.string().max(400).optional().nullable(),
        items: z.array(
          z.object({
            foodId: z.string().min(1),
            portionId: z.string().min(1),
            quantity: z.coerce.number().positive(),
            notes: z.string().max(200).optional().nullable(),
          })
        ),
      })
    )
    .min(1, "Adicione ao menos uma refeição na dieta programada."),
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
    const data = dietSchema.parse(body);

    const patient = await prisma.patientProfile.findUnique({
      where: { id: patientId },
      select: { userId: true },
    });
    if (!patient) throw new HttpError(404, "Paciente não encontrado.");

    const latestPlan = await prisma.dietPlan.findFirst({
      where: { patientId },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const nextVersion = (latestPlan?.version ?? 0) + 1;

    const createdPlan = await prisma.$transaction(async (tx) => {
      await tx.dietPlan.updateMany({
        where: { patientId, status: "ACTIVE" },
        data: { status: "ARCHIVED" },
      });

      const plan = await tx.dietPlan.create({
        data: {
          patientId,
          doctorId: session.doctorId!,
          title: data.title.trim(),
          version: nextVersion,
          status: "ACTIVE",
          generalNotes: data.generalNotes?.trim() || null,
          publishedAt: new Date(),
          meals: {
            create: data.meals.map((m, idx) => ({
              mealType: m.mealType,
              suggestedTime: m.suggestedTime,
              title: m.title.trim(),
              instructions: m.instructions?.trim() || null,
              displayOrder: idx + 1,
              items: {
                create: m.items.map((item) => ({
                  foodId: item.foodId,
                  portionId: item.portionId,
                  quantity: item.quantity,
                  notes: item.notes?.trim() || null,
                })),
              },
            })),
          },
        },
        include: {
          meals: {
            orderBy: { displayOrder: "asc" },
            include: { items: { include: { food: true, portion: true } } },
          },
        },
      });

      await tx.notification.create({
        data: {
          recipientUserId: patient.userId,
          type: "DIET_UPDATED",
          severity: "INFO",
          title: `Nova dieta programada disponível (v${nextVersion})`,
          body: `${session.fullName} publicou "${data.title.trim()}" na sua Aba Nutricional.`,
          actionUrl: "/paciente/nutricao",
        },
      });

      return plan;
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: "DOCTOR_PUBLISHED_DIET_PLAN",
      resourceType: "DietPlan",
      resourceId: createdPlan.id,
      metadata: { patientId, version: nextVersion },
    });

    return NextResponse.json({ dietPlan: createdPlan }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
