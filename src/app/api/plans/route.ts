import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/rbac";

export async function GET() {
  try {
    const plans = await prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: "asc" },
    });

    return NextResponse.json({
      plans: plans.map((p) => ({
        ...p,
        features: JSON.parse(p.featuresJson) as string[],
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
