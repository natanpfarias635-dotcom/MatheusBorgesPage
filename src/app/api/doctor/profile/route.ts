import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const updateDoctorSelfSchema = z.object({
  notificationEmail: z
    .string()
    .trim()
    .email("Informe um e-mail válido para recebimento dos questionários."),
  notifyOnCheckinEmail: z.boolean(),
  specialty: z.string().min(3).max(120).optional(),
  bio: z.string().max(800).optional().nullable(),
});

export async function GET() {
  try {
    const session = await requireRole(["DOCTOR"]);
    if (!session.doctorId) {
      throw new HttpError(403, "Perfil médico não encontrado.");
    }

    const profile = await prisma.doctorProfile.findUnique({
      where: { id: session.doctorId },
      include: {
        user: { select: { fullName: true, email: true, phone: true } },
        _count: {
          select: { patientLinks: { where: { status: "ACTIVE" } } },
        },
      },
    });

    if (!profile) {
      throw new HttpError(404, "Perfil médico não encontrado.");
    }

    return NextResponse.json({
      profile: {
        id: profile.id,
        fullName: profile.user.fullName,
        loginEmail: profile.user.email,
        crm: `${profile.crm}-${profile.crmUf}`,
        specialty: profile.specialty,
        bio: profile.bio,
        notificationEmail: profile.notificationEmail,
        notifyOnCheckinEmail: profile.notifyOnCheckinEmail,
        activePatientsCount: profile._count.patientLinks,
      },
      emailDeliveryMode: process.env.RESEND_API_KEY?.trim()
        ? "RESEND_LIVE"
        : "OUTBOX_SIMULATED",
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireRole(["DOCTOR"]);
    if (!session.doctorId) {
      throw new HttpError(403, "Perfil médico não encontrado.");
    }

    const body = await request.json();
    const data = updateDoctorSelfSchema.parse(body);

    const updated = await prisma.doctorProfile.update({
      where: { id: session.doctorId },
      data: {
        notificationEmail: data.notificationEmail.toLowerCase().trim(),
        notifyOnCheckinEmail: data.notifyOnCheckinEmail,
        ...(data.specialty ? { specialty: data.specialty.trim() } : {}),
        ...(data.bio !== undefined ? { bio: data.bio?.trim() || null } : {}),
      },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: "DOCTOR_UPDATED_EMAIL_SETTINGS",
      resourceType: "DoctorProfile",
      resourceId: session.doctorId,
      metadata: {
        notificationEmail: updated.notificationEmail,
        notifyOnCheckinEmail: updated.notifyOnCheckinEmail,
      },
    });

    return NextResponse.json({
      message: "Configurações de e-mail atualizadas com sucesso.",
      profile: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
