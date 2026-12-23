import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireRole } from "@/lib/rbac";
import { normalizeSearchText } from "@/lib/nutrition";

const createFoodSchema = z.object({
  name: z.string().min(2, "Informe o nome do alimento.").max(160),
  brand: z.string().max(100).optional().nullable(),
  category: z.string().min(2),
  source: z
    .enum(["CLINIC_CUSTOM", "PATIENT_CUSTOM", "OPEN_FOOD_FACTS"])
    .optional(),
  sourceCode: z.string().max(64).optional().nullable(),
  kcalPer100g: z.coerce.number().min(0).max(950),
  proteinGPer100g: z.coerce.number().min(0).max(100),
  carbsGPer100g: z.coerce.number().min(0).max(100),
  fatGPer100g: z.coerce.number().min(0).max(100),
  fiberGPer100g: z.coerce.number().min(0).max(100).default(0),
  sodiumMgPer100g: z.coerce.number().min(0).max(50000).default(0),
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

function tokenizeQuery(normalized: string): string[] {
  return normalized
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 1)
    .slice(0, 6);
}

function relevanceScore(
  food: { name: string; searchName: string; source: string; sourceCode: string | null },
  normalizedQuery: string,
  tokens: string[]
): number {
  const normName = normalizeSearchText(food.name);
  let score = 0;

  if (normName === normalizedQuery) score += 1000;
  else if (normName.startsWith(normalizedQuery)) score += 600;
  else if (normName.includes(normalizedQuery)) score += 300;

  // Bônus se todas as palavras aparecem no próprio nome (não só na categoria)
  if (tokens.every((t) => normName.includes(t))) score += 150;
  if (tokens.length > 0 && normName.startsWith(tokens[0])) score += 120;

  // Prioridade de fonte: itens curados / TACO primeiro, depois TBCA e demais
  if (food.source === "TACO") score += 60;
  else if (food.source === "CLINIC_CUSTOM") score += 50;
  else if (food.source === "PATIENT_CUSTOM") score += 45;
  else if (food.source === "OPEN_FOOD_FACTS") score += 35;
  else if (food.source === "TBCA") score += 25;

  // Nomes mais curtos e diretos sobem no ranking (ex.: "Banana prata" antes de receitas longas)
  score -= Math.min(normName.length, 100) * 0.5;

  return score;
}

export async function GET(request: Request) {
  try {
    const session = await requireRole(["PATIENT", "DOCTOR", "ADMIN"]);
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") || "";
    const category = searchParams.get("category") || "";
    const source = searchParams.get("source") || "";
    const limit = Math.min(100, Math.max(10, Number(searchParams.get("limit")) || 60));
    const offset = Math.max(0, Number(searchParams.get("offset")) || 0);

    const normalized = normalizeSearchText(q);
    const tokens = normalized ? tokenizeQuery(normalized) : [];

    const visibilityFilter =
      session.role === "PATIENT"
        ? { OR: [{ isGlobal: true }, { createdByUserId: session.userId }] }
        : {};

    const where = {
      ...visibilityFilter,
      ...(category && category !== "ALL" ? { category } : {}),
      ...(source && source !== "ALL" ? { source } : {}),
      ...(tokens.length > 0
        ? {
            AND: tokens.map((token) => ({
              searchName: {
                contains: token,
              },
            })),
          }
        : {}),
    };

    const [total, rawFoods] = await Promise.all([
      prisma.food.count({ where }),
      prisma.food.findMany({
        where,
        include: {
          portions: {
            orderBy: [{ isDefault: "desc" }, { gramsEquivalent: "desc" }],
          },
        },
        orderBy: [{ isGlobal: "desc" }, { name: "asc" }],
        // Quando há termo de busca, trazemos um pool maior para ordenar por relevância
        ...(tokens.length > 0 && offset === 0
          ? { take: Math.max(limit * 3, 180) }
          : { skip: offset, take: limit }),
      }),
    ]);

    const foods =
      tokens.length > 0 && offset === 0
        ? [...rawFoods]
            .sort(
              (a, b) =>
                relevanceScore(b, normalized, tokens) -
                relevanceScore(a, normalized, tokens)
            )
            .slice(0, limit)
        : rawFoods;

    return NextResponse.json({
      foods,
      total,
      hasMore: offset + foods.length < total,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRole(["PATIENT", "DOCTOR", "ADMIN"]);
    const body = await request.json();
    const data = createFoodSchema.parse(body);

    const isExternalImport = data.source === "OPEN_FOOD_FACTS";
    const isClinicGlobal =
      isExternalImport || session.role === "DOCTOR" || session.role === "ADMIN";

    // Evita duplicar produtos já importados do Open Food Facts pelo código de barras
    if (isExternalImport && data.sourceCode) {
      const existing = await prisma.food.findFirst({
        where: { source: "OPEN_FOOD_FACTS", sourceCode: data.sourceCode },
        include: {
          portions: {
            orderBy: [{ isDefault: "desc" }, { gramsEquivalent: "desc" }],
          },
        },
      });
      if (existing) {
        return NextResponse.json({ food: existing, alreadyExisted: true });
      }
    }

    const hasGramPortion = data.portions.some((p) => p.gramsEquivalent === 1);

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

    const resolvedSource = isExternalImport
      ? "OPEN_FOOD_FACTS"
      : isClinicGlobal
      ? "CLINIC_CUSTOM"
      : "PATIENT_CUSTOM";

    const food = await prisma.food.create({
      data: {
        name: data.name.trim(),
        searchName: normalizeSearchText(
          `${data.name} ${data.category} ${data.brand ?? ""} ${resolvedSource}`
        ),
        brand: data.brand?.trim() || null,
        category: data.category,
        source: resolvedSource,
        sourceCode: data.sourceCode?.trim() || null,
        createdByUserId: session.userId,
        isGlobal: isClinicGlobal,
        kcalPer100g: data.kcalPer100g,
        proteinGPer100g: data.proteinGPer100g,
        carbsGPer100g: data.carbsGPer100g,
        fatGPer100g: data.fatGPer100g,
        fiberGPer100g: data.fiberGPer100g,
        sodiumMgPer100g: data.sodiumMgPer100g,
        baseUnit: data.baseUnit,
        portions: {
          create: portionsToCreate,
        },
      },
      include: {
        portions: {
          orderBy: [{ isDefault: "desc" }, { gramsEquivalent: "desc" }],
        },
      },
    });

    return NextResponse.json({ food }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
