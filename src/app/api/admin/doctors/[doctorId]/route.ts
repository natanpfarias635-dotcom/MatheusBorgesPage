import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const updateDoctorSchema = z.object({
  notificationEmail: z
    .string()
    .trim()
    .email("Informe um e-mail válido para receber os questionários.")
    .optional(),
  notifyOnCheckinEmail: z.boolean().optional(),
  specialty: z.string().min(3).max(120).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ doctorId: string }> }
) {
  try {
    const session = await requireRole(["ADMIN"]);
    const { doctorId } = await context.params;
    const body = await request.json();
    const data = updateDoctorSchema.parse(body);

    const existing = await prisma.doctorProfile.findUnique({
      where: { id: doctorId },
      include: { user: { select: { fullName: true } } },
    });
    if (!existing) {
      throw new HttpError(404, "Médico não encontrado.");
    }

    const updated = await prisma.doctorProfile.update({
      where: { id: doctorId },
      data: {
        ...(data.notificationEmail
          ? { notificationEmail: data.notificationEmail.toLowerCase().trim() }
          : {}),
        ...(data.notifyOnCheckinEmail !== undefined
          ? { notifyOnCheckinEmail: data.notifyOnCheckinEmail }
          : {}),
        ...(data.specialty ? { specialty: data.specialty.trim() } : {}),
      },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: "ADMIN_UPDATED_DOCTOR_EMAIL_SETTINGS",
      resourceType: "DoctorProfile",
      resourceId: doctorId,
      metadata: {
        notificationEmail: updated.notificationEmail,
        notifyOnCheckinEmail: updated.notifyOnCheckinEmail,
      },
    });

    return NextResponse.json({
      message: `Configurações de e-mail de ${existing.user.fullName} atualizadas.`,
      doctor: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
