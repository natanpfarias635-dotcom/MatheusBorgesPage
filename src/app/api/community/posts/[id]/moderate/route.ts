import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import { requireCommunityResponsibilityConsent } from "@/lib/community-responsibility.server";

const moderateSchema = z.object({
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
    const { status } = moderateSchema.parse(body);

    const post = await prisma.communityPost.findUnique({
      where: { id },
      select: {
        id: true,
        authorPatientId: true,
        authorUserId: true,
        authorUser: { select: { role: true } },
      },
    });
    if (!post) throw new HttpError(404, "Publicação não encontrada.");

    const isOwnPost = Boolean(
      (session.patientId && post.authorPatientId === session.patientId) ||
        (post.authorUserId && post.authorUserId === session.userId)
    );

    // Paciente só pode excluir a própria publicação
    if (session.role === "PATIENT") {
      if (!isOwnPost || status !== "DELETED") {
        throw new HttpError(403, "Você só pode excluir suas próprias publicações.");
      }
    }

    // Médico pode moderar publicações de pacientes e gerenciar a própria publicação
    if (session.role === "DOCTOR" && !isOwnPost && !post.authorPatientId) {
      throw new HttpError(
        403,
        "Você não pode moderar publicações de outros membros da equipe."
      );
    }

    const updated = await prisma.communityPost.update({
      where: { id },
      data: { status },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: `COMMUNITY_POST_${status}`,
      resourceType: "CommunityPost",
      resourceId: id,
    });

    return NextResponse.json({ post: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
