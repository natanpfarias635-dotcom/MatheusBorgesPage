import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";

const patchNotificationSchema = z.object({
  action: z.enum(["MARK_READ", "MARK_ALL_READ"]),
  notificationId: z.string().optional(),
});

export async function GET() {
  try {
    const session = await requireRole(["DOCTOR"]);
    if (!session.doctorId) throw new HttpError(403, "Perfil médico inválido.");

    const [notifications, emails] = await Promise.all([
      prisma.notification.findMany({
        where: { recipientUserId: session.userId },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.emailOutbox.findMany({
        where: {
          relatedCheckin: {
            doctorId: session.doctorId,
          },
        },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    return NextResponse.json({ notifications, emails });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireRole(["DOCTOR"]);
    const body = await request.json();
    const data = patchNotificationSchema.parse(body);

    if (data.action === "MARK_ALL_READ") {
      await prisma.notification.updateMany({
        where: { recipientUserId: session.userId, readAt: null },
        data: { readAt: new Date() },
      });
    } else if (data.notificationId) {
      await prisma.notification.updateMany({
        where: {
          id: data.notificationId,
          recipientUserId: session.userId,
        },
        data: { readAt: new Date() },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
