import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireRole } from "@/lib/rbac";
import { normalizeSearchText } from "@/lib/nutrition";

const createFoodSchema = z.object({
  name: z.string().min(2, "Informe o nome do alimento.").max(120),
  brand: z.string().max(80).optional().nullable(),
  category: z.string().min(2),
  kcalPer100g: z.coerce.number().min(0).max(950),
  proteinGPer100g: z.coerce.number().min(0).max(100),
  carbsGPer100g: z.coerce.number().min(0).max(100),
  fatGPer100g: z.coerce.number().min(0).max(100),
  fiberGPer100g: z.coerce.number().min(0).max(100).default(0),
  baseUnit: z.enum(["g", "ml"]).default("g"),
  portions: z
    .array(
      z.object({
        label: z.string().min(1),
        gramsEquivalent: z.coerce.number().positive(),
        isDefault: z.boolean().optional(),
      })
    )
    .min(1, "Informe pelo menos uma medida caseira."),
});

export async function GET(request: Request) {
  try {
    const session = await requireRole(["PATIENT", "DOCTOR", "ADMIN"]);
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") || "";
    const category = searchParams.get("category") || "";
    const normalized = normalizeSearchText(q);

    const visibilityFilter =
      session.role === "PATIENT"
        ? { OR: [{ isGlobal: true }, { createdByUserId: session.userId }] }
        : {};

    const foods = await prisma.food.findMany({
      where: {
        ...visibilityFilter,
        ...(category && category !== "ALL" ? { category } : {}),
        ...(normalized
          ? {
              searchName: {
                contains: normalized,
              },
            }
          : {}),
      },
      include: {
        portions: {
          orderBy: [{ isDefault: "desc" }, { gramsEquivalent: "desc" }],
        },
      },
      orderBy: [{ isGlobal: "desc" }, { name: "asc" }],
      take: 60,
    });

    return NextResponse.json({ foods });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRole(["PATIENT", "DOCTOR", "ADMIN"]);
    const body = await request.json();
    const data = createFoodSchema.parse(body);

    const isClinicGlobal = session.role === "DOCTOR" || session.role === "ADMIN";
    const hasGramPortion = data.portions.some(
      (p) => p.gramsEquivalent === 1
    );

    const portionsToCreate = [
      ...data.portions.map((p, idx) => ({
        label: p.label.trim(),
        gramsEquivalent: p.gramsEquivalent,
        isDefault: idx === 0 ? true : Boolean(p.isDefault),
      })),
      ...(hasGramPortion
        ? []
        : [
            {
              label:
                data.baseUnit === "ml" ? "Mililitros (1ml)" : "Gramas (1g)",
              gramsEquivalent: 1,
              isDefault: false,
            },
          ]),
    ];

    const food = await prisma.food.create({
      data: {
        name: data.name.trim(),
        searchName: normalizeSearchText(
          `${data.name} ${data.category} ${data.brand ?? ""}`
        ),
        brand: data.brand?.trim() || null,
        category: data.category,
        source: isClinicGlobal ? "CLINIC_CUSTOM" : "PATIENT_CUSTOM",
        createdByUserId: session.userId,
        isGlobal: isClinicGlobal,
        kcalPer100g: data.kcalPer100g,
        proteinGPer100g: data.proteinGPer100g,
        carbsGPer100g: data.carbsGPer100g,
        fatGPer100g: data.fatGPer100g,
        fiberGPer100g: data.fiberGPer100g,
        baseUnit: data.baseUnit,
        portions: {
          create: portionsToCreate,
        },
      },
      include: { portions: true },
    });

    return NextResponse.json({ food }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
