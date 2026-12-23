import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireRole } from "@/lib/rbac";
import { requireCommunityResponsibilityConsent } from "@/lib/community-responsibility.server";

const reportSchema = z.object({
  targetType: z.enum(["POST", "COMMENT"]).default("POST"),
  postId: z.string().optional().nullable(),
  commentId: z.string().optional().nullable(),
  reason: z.string().min(4, "Descreva brevemente o motivo da denúncia.").max(400),
});

export async function POST(request: Request) {
  try {
    const session = await requireRole(["PATIENT", "DOCTOR", "ADMIN"]);
    await requireCommunityResponsibilityConsent(session.userId);
    const body = await request.json();
    const data = reportSchema.parse(body);

    const report = await prisma.communityReport.create({
      data: {
        targetType: data.targetType,
        postId: data.postId ?? null,
        commentId: data.commentId ?? null,
        reporterUserId: session.userId,
        reason: data.reason.trim(),
      },
    });

    // Notifica administradores sobre denúncia na comunidade
    const admins = await prisma.user.findMany({
      where: { role: "ADMIN", status: "ACTIVE" },
      select: { id: true },
    });

    if (admins.length > 0) {
      await prisma.notification.createMany({
        data: admins.map((a) => ({
          recipientUserId: a.id,
          type: "COMMUNITY_REPORT",
          severity: "WARNING",
          title: "Nova denúncia na Comunidade",
          body: `Motivo informado: "${data.reason.trim()}"`,
          actionUrl: "/admin",
          metadataJson: JSON.stringify({ reportId: report.id }),
        })),
      });
    }

    return NextResponse.json(
      { message: "Denúncia registrada para análise da equipe de moderação.", report },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
