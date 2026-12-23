import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { requireCommunityResponsibilityConsent } from "@/lib/community-responsibility.server";

const reactionSchema = z.object({
  reactionType: z.enum(["CLAP", "STRONG", "FIRE", "HEART"]),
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
    const { reactionType } = reactionSchema.parse(body);

    const post = await prisma.communityPost.findUnique({
      where: { id: postId },
      select: { id: true, status: true },
    });
    if (!post || post.status !== "PUBLISHED") {
      throw new HttpError(404, "Publicação não encontrada.");
    }

    const existing = await prisma.communityReaction.findUnique({
      where: {
        postId_userId_reactionType: {
          postId,
          userId: session.userId,
          reactionType,
        },
      },
    });

    if (existing) {
      await prisma.communityReaction.delete({ where: { id: existing.id } });
      return NextResponse.json({ toggled: "REMOVED" });
    }

    await prisma.communityReaction.create({
      data: { postId, userId: session.userId, reactionType },
    });
    return NextResponse.json({ toggled: "ADDED" }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
