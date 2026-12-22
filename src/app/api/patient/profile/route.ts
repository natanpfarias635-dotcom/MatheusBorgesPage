import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  getActiveDoctorForPatient,
  handleApiError,
  HttpError,
  requireRole,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const updateProfileSchema = z.object({
  communityDisplayName: z.string().min(2).max(40).optional(),
  phone: z.string().min(8).max(25).optional(),
  targetWeightKg: z.coerce.number().min(35).max(250).optional().nullable(),
  heightCm: z.coerce.number().min(120).max(230).optional().nullable(),
});

export async function GET() {
  try {
    const session = await requireRole(["PATIENT"]);
    if (!session.patientId) throw new HttpError(403, "Perfil inválido.");

    const [profile, doctor, consents] = await Promise.all([
      prisma.patientProfile.findUnique({
        where: { id: session.patientId },
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true, createdAt: true } },
          subscriptions: {
            include: { plan: true, payments: { orderBy: { createdAt: "desc" }, take: 6 } },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      }),
      getActiveDoctorForPatient(session.patientId),
      prisma.userConsent.findMany({
        where: { userId: session.userId },
        orderBy: { acceptedAt: "desc" },
      }),
    ]);

    return NextResponse.json({ profile, doctor, consents });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireRole(["PATIENT"]);
    if (!session.patientId) throw new HttpError(403, "Perfil inválido.");

    const body = await request.json();
    const data = updateProfileSchema.parse(body);

    await prisma.$transaction(async (tx) => {
      if (data.phone !== undefined) {
        await tx.user.update({
          where: { id: session.userId },
          data: { phone: data.phone.trim() },
        });
      }
      await tx.patientProfile.update({
        where: { id: session.patientId! },
        data: {
          ...(data.communityDisplayName
            ? { communityDisplayName: data.communityDisplayName.trim() }
            : {}),
          ...(data.targetWeightKg !== undefined
            ? { targetWeightKg: data.targetWeightKg }
            : {}),
          ...(data.heightCm !== undefined ? { heightCm: data.heightCm } : {}),
        },
      });
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: "PATIENT_PROFILE_UPDATED",
      resourceType: "PatientProfile",
      resourceId: session.patientId,
    });

    return NextResponse.json({ message: "Perfil atualizado com sucesso." });
  } catch (error) {
    return handleApiError(error);
  }
}
