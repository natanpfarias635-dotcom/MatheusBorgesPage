import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { requireCommunityResponsibilityConsent } from "@/lib/community-responsibility.server";

const commentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(2, "Escreva um comentário com pelo menos 2 caracteres.")
    .max(600, "Máximo de 600 caracteres."),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["PATIENT", "DOCTOR", "ADMIN"]);
    await requireCommunityResponsibilityConsent(session.userId);
    const { id: postId } = await context.params;
    const body = await request.json();
    const { content } = commentSchema.parse(body);

    let commenterLabel = session.fullName;

    if (session.role === "PATIENT" && session.patientId) {
      const profile = await prisma.patientProfile.findUnique({
        where: { id: session.patientId },
        select: { communityIsMuted: true, communityDisplayName: true },
      });
      if (profile?.communityIsMuted) {
        throw new HttpError(
          403,
          "Seu perfil está temporariamente silenciado pela moderação."
        );
      }
      // Privacidade LGPD: em notificações da comunidade, usar apenas o apelido do paciente
      commenterLabel = profile?.communityDisplayName || "Participante";
    }

    const post = await prisma.communityPost.findUnique({
      where: { id: postId },
      select: {
        id: true,
        status: true,
        authorUserId: true,
        author: {
          select: {
            userId: true,
          },
        },
        authorUser: {
          select: {
            id: true,
            role: true,
          },
        },
      },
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

    // Notifica o autor da publicação quando outra pessoa (ex.: médico, admin ou colega) comenta
    const recipientUserId = post.authorUserId ?? post.author?.userId ?? null;
    if (recipientUserId && recipientUserId !== session.userId) {
      const recipientRole = post.author
        ? "PATIENT"
        : post.authorUser?.role || "DOCTOR";
      const actionUrl =
        recipientRole === "ADMIN"
          ? "/admin/comunidade"
          : recipientRole === "DOCTOR"
          ? "/medico/comunidade"
          : "/paciente/comunidade";

      const snippet =
        content.trim().length > 140
          ? `${content.trim().slice(0, 137)}...`
          : content.trim();

      await prisma.notification.create({
        data: {
          recipientUserId,
          type: "COMMUNITY_COMMENT",
          severity: "INFO",
          title: `${commenterLabel} comentou na sua publicação`,
          body: `"${snippet}"`,
          actionUrl,
          metadataJson: JSON.stringify({
            postId,
            commentId: comment.id,
            commenterRole: session.role,
          }),
        },
      });
    }

    return NextResponse.json({ comment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
