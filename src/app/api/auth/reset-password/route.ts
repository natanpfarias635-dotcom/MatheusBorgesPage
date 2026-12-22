import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const resetSchema = z.object({
  token: z.string().min(10, "Token inválido."),
  newPassword: z
    .string()
    .min(8, "A nova senha deve ter pelo menos 8 caracteres."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { token, newPassword } = resetSchema.parse(body);

    const record = await prisma.passwordResetToken.findUnique({
      where: { token },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new HttpError(
        400,
        "Este link de redefinição expirou ou já foi utilizado."
      );
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);

    await recordAuditLog({
      actorUserId: record.userId,
      action: "AUTH_PASSWORD_RESET",
      resourceType: "User",
      resourceId: record.userId,
    });

    return NextResponse.json({
      message: "Senha redefinida com sucesso. Você já pode fazer login.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
