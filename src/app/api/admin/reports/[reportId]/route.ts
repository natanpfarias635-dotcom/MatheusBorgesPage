import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const reviewReportSchema = z.object({
  decision: z.enum(["KEEP", "REMOVE", "REMOVE_AND_MUTE"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ reportId: string }> }
) {
  try {
    const session = await requireRole(["ADMIN"]);
    const { reportId } = await context.params;
    const body = await request.json();
    const { decision } = reviewReportSchema.parse(body);

    const report = await prisma.communityReport.findUnique({
      where: { id: reportId },
      include: { post: true },
    });
    if (!report) throw new HttpError(404, "Denúncia não encontrada.");

    await prisma.$transaction(async (tx) => {
      await tx.communityReport.update({
        where: { id: reportId },
        data: {
          status:
            decision === "KEEP" ? "REVIEWED_KEPT" : "REVIEWED_REMOVED",
          reviewedByUserId: session.userId,
          reviewedAt: new Date(),
        },
      });

      if (decision !== "KEEP" && report.postId) {
        await tx.communityPost.update({
          where: { id: report.postId },
          data: { status: "HIDDEN_BY_MOD" },
        });
      }

      if (decision === "REMOVE_AND_MUTE" && report.post?.authorPatientId) {
        await tx.patientProfile.update({
          where: { id: report.post.authorPatientId },
          data: { communityIsMuted: true },
        });
      }
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: `ADMIN_MODERATION_${decision}`,
      resourceType: "CommunityReport",
      resourceId: reportId,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
