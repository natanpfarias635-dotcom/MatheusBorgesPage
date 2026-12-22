import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const moderateSchema = z.object({
  status: z.enum(["PUBLISHED", "HIDDEN_BY_MOD", "DELETED"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["DOCTOR", "ADMIN", "PATIENT"]);
    const { id } = await context.params;
    const body = await request.json();
    const { status } = moderateSchema.parse(body);

    const post = await prisma.communityPost.findUnique({ where: { id } });
    if (!post) throw new HttpError(404, "Publicação não encontrada.");

    // Paciente só pode excluir o próprio post; Médico/Admin podem moderar qualquer post
    if (session.role === "PATIENT") {
      if (post.authorPatientId !== session.patientId || status !== "DELETED") {
        throw new HttpError(403, "Você só pode excluir suas próprias publicações.");
      }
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
