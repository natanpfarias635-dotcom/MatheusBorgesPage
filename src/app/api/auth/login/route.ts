import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  getRoleHomePath,
  setSessionCookie,
  verifyPassword,
  type UserRole,
} from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const loginSchema = z.object({
  email: z.string().email("Informe um e-mail válido."),
  password: z.string().min(1, "Informe sua senha."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password } = loginSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: {
        doctorProfile: { select: { id: true } },
        patientProfile: { select: { id: true } },
      },
    });

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new HttpError(401, "E-mail ou senha incorretos.");
    }

    if (user.status !== "ACTIVE") {
      throw new HttpError(
        403,
        "Esta conta está suspensa ou inativa. Entre em contato com a clínica."
      );
    }

    const role = user.role as UserRole;
    await setSessionCookie({
      userId: user.id,
      email: user.email,
      role,
      fullName: user.fullName,
      doctorId: user.doctorProfile?.id ?? null,
      patientId: user.patientProfile?.id ?? null,
    });

    await recordAuditLog({
      actorUserId: user.id,
      action: "AUTH_LOGIN",
      resourceType: "User",
      resourceId: user.id,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role,
      },
      redirectTo: getRoleHomePath(role),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
