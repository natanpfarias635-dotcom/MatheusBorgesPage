import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import { requireCommunityResponsibilityConsent } from "@/lib/community-responsibility.server";

const moderateCommentSchema = z.object({
  status: z.enum(["PUBLISHED", "HIDDEN_BY_MOD", "DELETED"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["DOCTOR", "ADMIN", "PATIENT"]);
    await requireCommunityResponsibilityConsent(session.userId);
    const { id } = await context.params;
    const body = await request.json();
    const { status } = moderateCommentSchema.parse(body);

    const comment = await prisma.communityComment.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, role: true } },
      },
    });
    if (!comment) throw new HttpError(404, "Comentário não encontrado.");

    const isOwnComment = comment.authorUserId === session.userId;

    if (session.role === "PATIENT") {
      if (!isOwnComment || status !== "DELETED") {
        throw new HttpError(403, "Você só pode excluir seus próprios comentários.");
      }
    }

    if (
      session.role === "DOCTOR" &&
      !isOwnComment &&
      comment.author.role !== "PATIENT"
    ) {
      throw new HttpError(
        403,
        "Você não pode moderar comentários de outros membros da equipe."
      );
    }

    const updated = await prisma.communityComment.update({
      where: { id },
      data: { status },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: `COMMUNITY_COMMENT_${status}`,
      resourceType: "CommunityComment",
      resourceId: id,
    });

    return NextResponse.json({ comment: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
