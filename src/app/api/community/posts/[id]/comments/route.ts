import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";

const commentSchema = z.object({
  content: z
    .string()
    .min(2, "Escreva um comentário.")
    .max(600, "Máximo de 600 caracteres."),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["PATIENT", "DOCTOR", "ADMIN"]);
    const { id: postId } = await context.params;
    const body = await request.json();
    const { content } = commentSchema.parse(body);

    if (session.role === "PATIENT" && session.patientId) {
      const profile = await prisma.patientProfile.findUnique({
        where: { id: session.patientId },
        select: { communityIsMuted: true },
      });
      if (profile?.communityIsMuted) {
        throw new HttpError(
          403,
          "Seu perfil está temporariamente silenciado pela moderação."
        );
      }
    }

    const post = await prisma.communityPost.findUnique({
      where: { id: postId },
      select: { id: true, status: true },
    });
    if (!post || post.status !== "PUBLISHED") {
      throw new HttpError(404, "Publicação não encontrada.");
    }

    const comment = await prisma.communityComment.create({
      data: {
        postId,
        authorUserId: session.userId,
        content: content.trim(),
      },
    });

    return NextResponse.json({ comment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
