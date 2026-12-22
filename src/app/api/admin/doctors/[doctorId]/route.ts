import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const updateDoctorSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(3, "Informe o nome completo com pelo menos 3 caracteres.")
    .max(120)
    .optional(),
  email: z
    .string()
    .trim()
    .email("Informe um e-mail de acesso válido.")
    .optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional(),
  password: z
    .string()
    .min(8, "A nova senha deve ter no mínimo 8 caracteres.")
    .optional()
    .or(z.literal("")),
  crm: z.string().trim().min(3, "Informe o número do CRM.").max(20).optional(),
  crmUf: z
    .string()
    .trim()
    .length(2, "Informe a UF do CRM com 2 letras.")
    .optional(),
  specialty: z
    .string()
    .trim()
    .min(3, "Informe a especialidade.")
    .max(120)
    .optional(),
  bio: z.string().trim().max(600).nullable().optional(),
  notificationEmail: z
    .string()
    .trim()
    .email("Informe um e-mail válido para receber os questionários.")
    .optional(),
  notifyOnCheckinEmail: z.boolean().optional(),
});

const deleteDoctorSchema = z.object({
  reassignToDoctorId: z.string().trim().nullable().optional(),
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
      include: {
        user: { select: { id: true, fullName: true, email: true, status: true } },
      },
    });
    if (!existing) {
      throw new HttpError(404, "Médico não encontrado.");
    }

    const normalizedEmail = data.email?.toLowerCase().trim();
    if (normalizedEmail && normalizedEmail !== existing.user.email) {
      const emailTaken = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (emailTaken && emailTaken.id !== existing.userId) {
        throw new HttpError(409, "Já existe outro usuário cadastrado com este e-mail.");
      }
    }

    const newPasswordHash =
      data.password && data.password.trim().length > 0
        ? await hashPassword(data.password)
        : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const userData: {
        fullName?: string;
        email?: string;
        phone?: string | null;
        status?: string;
        passwordHash?: string;
      } = {};

      if (data.fullName !== undefined) userData.fullName = data.fullName;
      if (normalizedEmail !== undefined) userData.email = normalizedEmail;
      if (data.phone !== undefined) userData.phone = data.phone?.trim() || null;
      if (data.status !== undefined) userData.status = data.status;
      if (newPasswordHash) userData.passwordHash = newPasswordHash;

      if (Object.keys(userData).length > 0) {
        await tx.user.update({
          where: { id: existing.userId },
          data: userData,
        });
      }

      return tx.doctorProfile.update({
        where: { id: doctorId },
        data: {
          ...(data.crm !== undefined ? { crm: data.crm } : {}),
          ...(data.crmUf !== undefined ? { crmUf: data.crmUf.toUpperCase() } : {}),
          ...(data.specialty !== undefined ? { specialty: data.specialty } : {}),
          ...(data.bio !== undefined ? { bio: data.bio?.trim() || null } : {}),
          ...(data.notificationEmail !== undefined
            ? { notificationEmail: data.notificationEmail.toLowerCase().trim() }
            : {}),
          ...(data.notifyOnCheckinEmail !== undefined
            ? { notifyOnCheckinEmail: data.notifyOnCheckinEmail }
            : {}),
        },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              status: true,
            },
          },
        },
      });
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: "ADMIN_UPDATED_DOCTOR",
      resourceType: "DoctorProfile",
      resourceId: doctorId,
      metadata: {
        fullName: updated.user.fullName,
        email: updated.user.email,
        crm: `${updated.crm}-${updated.crmUf}`,
        status: updated.user.status,
        notificationEmail: updated.notificationEmail,
        notifyOnCheckinEmail: updated.notifyOnCheckinEmail,
        passwordChanged: Boolean(newPasswordHash),
      },
    });

    return NextResponse.json({
      message: `Cadastro de ${updated.user.fullName} atualizado com sucesso.`,
      doctor: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ doctorId: string }> }
) {
  try {
    const session = await requireRole(["ADMIN"]);
    const { doctorId } = await context.params;

    const { searchParams } = new URL(request.url);
    let reassignToDoctorId: string | null =
      searchParams.get("reassignToDoctorId") || null;

    try {
      const text = await request.text();
      if (text) {
        const parsed = deleteDoctorSchema.parse(JSON.parse(text));
        if (parsed.reassignToDoctorId !== undefined) {
          reassignToDoctorId = parsed.reassignToDoctorId || null;
        }
      }
    } catch {
      // Corpo vazio ou inválido é tratado apenas se necessário
    }

    const existing = await prisma.doctorProfile.findUnique({
      where: { id: doctorId },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        _count: {
          select: {
            patientLinks: { where: { status: "ACTIVE" } },
            dietPlans: true,
            nutritionGoals: true,
          },
        },
      },
    });

    if (!existing) {
      throw new HttpError(404, "Médico não encontrado.");
    }

    if (reassignToDoctorId) {
      if (reassignToDoctorId === doctorId) {
        throw new HttpError(
          400,
          "Selecione um médico diferente para transferir os pacientes."
        );
      }
      const targetDoctor = await prisma.doctorProfile.findUnique({
        where: { id: reassignToDoctorId },
        include: { user: { select: { fullName: true } } },
      });
      if (!targetDoctor) {
        throw new HttpError(404, "Médico de destino para transferência não encontrado.");
      }
    }

    await prisma.$transaction(async (tx) => {
      if (reassignToDoctorId) {
        const activeLinks = await tx.doctorPatientLink.findMany({
          where: { doctorId, status: "ACTIVE" },
          select: { id: true, patientId: true },
        });

        for (const link of activeLinks) {
          const alreadyLinked = await tx.doctorPatientLink.findFirst({
            where: {
              doctorId: reassignToDoctorId,
              patientId: link.patientId,
              status: "ACTIVE",
            },
          });
          if (!alreadyLinked) {
            await tx.doctorPatientLink.update({
              where: { id: link.id },
              data: {
                doctorId: reassignToDoctorId,
                assignedByAdminId: session.userId,
              },
            });
          } else {
            await tx.doctorPatientLink.update({
              where: { id: link.id },
              data: { status: "ENDED", endedAt: new Date() },
            });
          }
        }

        // Preserva metas nutricionais, dietas programadas e vínculo dos check-ins ao transferir
        await tx.nutritionGoal.updateMany({
          where: { doctorId },
          data: { doctorId: reassignToDoctorId },
        });
        await tx.dietPlan.updateMany({
          where: { doctorId },
          data: { doctorId: reassignToDoctorId },
        });
        await tx.weeklyCheckin.updateMany({
          where: { doctorId },
          data: { doctorId: reassignToDoctorId },
        });
      }

      // Exclui o usuário (cascateia DoctorProfile e registros auxiliares)
      await tx.user.delete({
        where: { id: existing.userId },
      });
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: "ADMIN_DELETED_DOCTOR",
      resourceType: "DoctorProfile",
      resourceId: doctorId,
      metadata: {
        deletedFullName: existing.user.fullName,
        deletedEmail: existing.user.email,
        deletedCrm: `${existing.crm}-${existing.crmUf}`,
        previousActivePatients: existing._count.patientLinks,
        reassignedToDoctorId: reassignToDoctorId ?? null,
      },
    });

    return NextResponse.json({
      message: reassignToDoctorId
        ? `Cadastro de ${existing.user.fullName} excluído e pacientes/dietas transferidos com sucesso.`
        : `Cadastro de ${existing.user.fullName} excluído com sucesso.`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
