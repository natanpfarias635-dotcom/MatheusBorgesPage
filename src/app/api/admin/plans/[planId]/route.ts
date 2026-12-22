import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireRole } from "@/lib/rbac";

const updatePlanSchema = z.object({
  priceCents: z.coerce.number().int().min(1000).optional(),
  isActive: z.boolean().optional(),
  isHighlighted: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ planId: string }> }
) {
  try {
    await requireRole(["ADMIN"]);
    const { planId } = await context.params;
    const body = await request.json();
    const data = updatePlanSchema.parse(body);

    const updated = await prisma.plan.update({
      where: { id: planId },
      data,
    });

    return NextResponse.json({ plan: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
