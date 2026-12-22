import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const linkSchema = z.object({
  patientId: z.string().min(1),
  doctorId: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await request.json();
    const { patientId, doctorId } = linkSchema.parse(body);

    const [patient, doctor] = await Promise.all([
      prisma.patientProfile.findUnique({
        where: { id: patientId },
        include: { user: { select: { fullName: true } } },
      }),
      prisma.doctorProfile.findUnique({
        where: { id: doctorId },
        include: { user: { select: { id: true, fullName: true } } },
      }),
    ]);

    if (!patient || !doctor) {
      throw new HttpError(404, "Médico ou paciente não encontrado.");
    }

    const link = await prisma.$transaction(async (tx) => {
      await tx.doctorPatientLink.updateMany({
        where: { patientId, status: "ACTIVE" },
        data: { status: "ENDED", endedAt: new Date() },
      });

      const created = await tx.doctorPatientLink.create({
        data: {
          patientId,
          doctorId,
          status: "ACTIVE",
          assignedByAdminId: session.userId,
        },
      });

      await tx.notification.create({
        data: {
          recipientUserId: doctor.user.id,
          type: "PATIENT_ASSIGNED",
          severity: "INFO",
          title: `Paciente vinculado: ${patient.user.fullName}`,
          body: `${patient.user.fullName} agora faz parte da sua carteira clínica.`,
          actionUrl: `/medico/pacientes/${patient.id}`,
        },
      });

      return created;
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: "ADMIN_UPDATED_DOCTOR_PATIENT_LINK",
      resourceType: "DoctorPatientLink",
      resourceId: link.id,
      metadata: { patientId, doctorId },
    });

    return NextResponse.json({
      message: `${patient.user.fullName} vinculado(a) a ${doctor.user.fullName}.`,
      link,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
