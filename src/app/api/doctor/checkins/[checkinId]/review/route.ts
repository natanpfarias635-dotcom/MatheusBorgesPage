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

const reviewSchema = z.object({
  doctorInternalNotes: z.string().max(1500).optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ checkinId: string }> }
) {
  try {
    const session = await requireRole(["DOCTOR"]);
    if (!session.doctorId) throw new HttpError(403, "Perfil médico inválido.");

    const { checkinId } = await context.params;
    const checkin = await prisma.weeklyCheckin.findUnique({
      where: { id: checkinId },
      select: { id: true, patientId: true },
    });

    if (!checkin) throw new HttpError(404, "Questionário não encontrado.");

    await requireDoctorPatientAccess(session.doctorId, checkin.patientId);

    const body = await request.json();
    const data = reviewSchema.parse(body);

    const updated = await prisma.weeklyCheckin.update({
      where: { id: checkinId },
      data: {
        reviewedByDoctorAt: new Date(),
        doctorInternalNotes: data.doctorInternalNotes?.trim() || null,
      },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: "DOCTOR_REVIEWED_CHECKIN",
      resourceType: "WeeklyCheckin",
      resourceId: checkinId,
      metadata: { patientId: checkin.patientId },
    });

    return NextResponse.json({ checkin: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
