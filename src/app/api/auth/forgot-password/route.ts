import { NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/rbac";
import { queuePasswordResetEmail } from "@/lib/email";

const forgotSchema = z.object({
  email: z.string().email("Informe um e-mail válido."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email } = forgotSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });

    let devPreviewLink: string | undefined;

    if (user && user.status === "ACTIVE") {
      const token = crypto.randomBytes(24).toString("hex");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          token,
          expiresAt,
        },
      });

      const appUrl =
        process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      const resetUrl = `${appUrl}/redefinir-senha?token=${token}`;
      await queuePasswordResetEmail(user.email, user.fullName, resetUrl);

      if (!process.env.RESEND_API_KEY?.trim()) {
        devPreviewLink = `/redefinir-senha?token=${token}`;
      }
    }

    // Sempre resposta neutra para não vazar se o e-mail existe (LGPD / OWASP)
    return NextResponse.json({
      message:
        "Se o e-mail informado estiver cadastrado, enviamos um link seguro para redefinição de senha.",
      devPreviewLink,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
