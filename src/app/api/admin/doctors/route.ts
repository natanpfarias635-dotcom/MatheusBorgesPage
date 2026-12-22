import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const createDoctorSchema = z.object({
  fullName: z.string().min(3),
  email: z.string().email(),
  password: z.string().min(8),
  crm: z.string().min(3),
  crmUf: z.string().length(2),
  specialty: z.string().min(3),
  notificationEmail: z.string().email().optional(),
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

    const passwordHash = await hashPassword(data.password);
    const created = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: "DOCTOR",
        fullName: data.fullName.trim(),
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        doctorProfile: {
          create: {
            crm: data.crm.trim(),
            crmUf: data.crmUf.toUpperCase(),
            specialty: data.specialty.trim(),
            notificationEmail: (data.notificationEmail || email)
              .toLowerCase()
              .trim(),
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
