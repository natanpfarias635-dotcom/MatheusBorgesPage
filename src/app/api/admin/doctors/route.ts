import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const createDoctorSchema = z.object({
  fullName: z.string().trim().min(3, "Informe o nome completo do médico."),
  email: z.string().trim().email("Informe um e-mail de acesso válido."),
  phone: z.string().trim().max(40).optional().nullable(),
  password: z.string().min(8, "A senha deve ter no mínimo 8 caracteres."),
  crm: z.string().trim().min(3, "Informe o número do CRM."),
  crmUf: z.string().trim().length(2, "Informe a UF do CRM com 2 letras."),
  specialty: z.string().trim().min(3, "Informe a especialidade."),
  bio: z.string().trim().max(600).optional().nullable(),
  notificationEmail: z
    .string()
    .trim()
    .email("Informe um e-mail válido para recebimento dos questionários.")
    .optional()
    .or(z.literal("")),
  notifyOnCheckinEmail: z.boolean().default(true),
});

export async function POST(request: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await request.json();
    const data = createDoctorSchema.parse(body);

    const email = data.email.toLowerCase().trim();
    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) {
      throw new HttpError(409, "Já existe um usuário com este e-mail.");
    }

    const notificationEmail = (data.notificationEmail?.trim() || email)
      .toLowerCase()
      .trim();

    const passwordHash = await hashPassword(data.password);
    const created = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: "DOCTOR",
        fullName: data.fullName.trim(),
        phone: data.phone?.trim() || null,
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        doctorProfile: {
          create: {
            crm: data.crm.trim(),
            crmUf: data.crmUf.toUpperCase(),
            specialty: data.specialty.trim(),
            bio: data.bio?.trim() || null,
            notificationEmail,
            notifyOnCheckinEmail: data.notifyOnCheckinEmail,
          },
        },
      },
      include: { doctorProfile: true },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: "ADMIN_CREATED_DOCTOR",
      resourceType: "DoctorProfile",
      resourceId: created.doctorProfile?.id,
    });

    return NextResponse.json({ doctor: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
