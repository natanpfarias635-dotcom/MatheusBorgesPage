import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { TACO_FOODS, normalizeSearchText, type SeedPortion } from "./taco-foods";

interface CompactCatalogFood {
  n: string;
  cat: string;
  src: "TACO" | "TBCA";
  code: string;
  k: number;
  p: number;
  c: number;
  f: number;
  fb: number;
  na: number;
  u: "g" | "ml";
}

function buildSmartPortions(
  name: string,
  category: string,
  baseUnit: "g" | "ml"
): SeedPortion[] {
  const n = normalizeSearchText(name);

  if (baseUnit === "ml") {
    return [
      { label: "Copo americano (200ml)", gramsEquivalent: 200, isDefault: true },
      { label: "Xícara / Dose (150ml)", gramsEquivalent: 150 },
      { label: "Porção (100ml)", gramsEquivalent: 100 },
      { label: "Mililitros (1ml)", gramsEquivalent: 1 },
    ];
  }

  if (category === "Proteínas") {
    return [
      { label: "Porção / Filé médio (100g)", gramsEquivalent: 100, isDefault: true },
      { label: "Porção / Filé grande (150g)", gramsEquivalent: 150 },
      { label: "Colher de sopa (25g)", gramsEquivalent: 25 },
      { label: "Gramas (1g)", gramsEquivalent: 1 },
    ];
  }

  if (category === "Ovos e Laticínios") {
    if (n.includes("queijo") || n.includes("requeijao") || n.includes("manteiga")) {
      return [
        { label: "Fatia / Colher (30g)", gramsEquivalent: 30, isDefault: true },
        { label: "Porção (100g)", gramsEquivalent: 100 },
        { label: "Gramas (1g)", gramsEquivalent: 1 },
      ];
    }
    if (n.includes("iogurte") || n.includes("coalhada")) {
      return [
        { label: "Pote individual (170g)", gramsEquivalent: 170, isDefault: true },
        { label: "Porção (100g)", gramsEquivalent: 100 },
        { label: "Gramas (1g)", gramsEquivalent: 1 },
      ];
    }
    return [
      { label: "Unidade / Porção (50g)", gramsEquivalent: 50, isDefault: true },
      { label: "Porção (100g)", gramsEquivalent: 100 },
      { label: "Gramas (1g)", gramsEquivalent: 1 },
    ];
  }

  if (category === "Gorduras Boas e Castanhas") {
    if (
      n.includes("oleo") ||
      n.includes("azeite") ||
      n.includes("manteiga") ||
      n.includes("margarina") ||
      n.includes("banha")
    ) {
      return [
        { label: "Colher de sopa (10g)", gramsEquivalent: 10, isDefault: true },
        { label: "Colher de chá (5g)", gramsEquivalent: 5 },
        { label: "Gramas (1g)", gramsEquivalent: 1 },
      ];
    }
    return [
      { label: "Porção / Punhado (20g)", gramsEquivalent: 20, isDefault: true },
      { label: "Colher de sopa (15g)", gramsEquivalent: 15 },
      { label: "Porção (100g)", gramsEquivalent: 100 },
      { label: "Gramas (1g)", gramsEquivalent: 1 },
    ];
  }

  if (category === "Frutas") {
    return [
      { label: "Unidade / Porção média (100g)", gramsEquivalent: 100, isDefault: true },
      { label: "Porção pequena (50g)", gramsEquivalent: 50 },
      { label: "Gramas (1g)", gramsEquivalent: 1 },
    ];
  }

  if (category === "Verduras e Legumes") {
    return [
      { label: "Porção média (100g)", gramsEquivalent: 100, isDefault: true },
      { label: "Colher de sopa (25g)", gramsEquivalent: 25 },
      { label: "Gramas (1g)", gramsEquivalent: 1 },
    ];
  }

  if (category === "Carboidratos e Grãos") {
    if (
      n.includes("pao") ||
      n.includes("torrada") ||
      n.includes("biscoito") ||
      n.includes("bolacha") ||
      n.includes("bolo")
    ) {
      return [
        { label: "Fatia / Unidade (50g)", gramsEquivalent: 50, isDefault: true },
        { label: "Porção pequena (30g)", gramsEquivalent: 30 },
        { label: "Porção (100g)", gramsEquivalent: 100 },
        { label: "Gramas (1g)", gramsEquivalent: 1 },
      ];
    }
    if (
      n.includes("feijao") ||
      n.includes("lentilha") ||
      n.includes("grao de bico") ||
      n.includes("ervilha")
    ) {
      return [
        { label: "Concha média (85g)", gramsEquivalent: 85, isDefault: true },
        { label: "Colher de sopa (25g)", gramsEquivalent: 25 },
        { label: "Porção (100g)", gramsEquivalent: 100 },
        { label: "Gramas (1g)", gramsEquivalent: 1 },
      ];
    }
    return [
      { label: "Porção média (100g)", gramsEquivalent: 100, isDefault: true },
      { label: "Colher de sopa (25g)", gramsEquivalent: 25 },
      { label: "Gramas (1g)", gramsEquivalent: 1 },
    ];
  }

  if (category === "Suplementos e Bebidas") {
    return [
      { label: "Medida / Porção (30g)", gramsEquivalent: 30, isDefault: true },
      { label: "Porção (100g)", gramsEquivalent: 100 },
      { label: "Gramas (1g)", gramsEquivalent: 1 },
    ];
  }

  return [
    { label: "Porção individual (30g)", gramsEquivalent: 30, isDefault: true },
    { label: "Porção média (100g)", gramsEquivalent: 100 },
    { label: "Gramas (1g)", gramsEquivalent: 1 },
  ];
}

export async function syncExpandedFoodCatalog(
  prisma: PrismaClient,
  options?: { quiet?: boolean }
) {
  const quiet = Boolean(options?.quiet);
  const catalogPath = path.join(process.cwd(), "prisma", "data", "expanded-foods.json");
  if (!fs.existsSync(catalogPath)) {
    throw new Error(`Arquivo de catálogo não encontrado: ${catalogPath}`);
  }

  const expanded: CompactCatalogFood[] = JSON.parse(
    fs.readFileSync(catalogPath, "utf8")
  );

  const existing = await prisma.food.findMany({
    where: { isGlobal: true },
    select: { name: true, sourceCode: true },
  });

  const existingCodes = new Set(
    existing.map((e) => e.sourceCode).filter((c): c is string => Boolean(c))
  );
  const existingNames = new Set(existing.map((e) => normalizeSearchText(e.name)));

  const foodRows: {
    id: string;
    name: string;
    searchName: string;
    brand: string | null;
    category: string;
    source: string;
    sourceCode: string | null;
    isGlobal: boolean;
    kcalPer100g: number;
    proteinGPer100g: number;
    carbsGPer100g: number;
    fatGPer100g: number;
    fiberGPer100g: number;
    sodiumMgPer100g: number;
    baseUnit: string;
  }[] = [];

  const portionRows: {
    foodId: string;
    label: string;
    gramsEquivalent: number;
    isDefault: boolean;
  }[] = [];

  // 1. Garante itens curados (caso algum esteja faltando)
  for (const f of TACO_FOODS) {
    const norm = normalizeSearchText(f.name);
    if ((f.sourceCode && existingCodes.has(f.sourceCode)) || existingNames.has(norm)) {
      continue;
    }
    const id = `food_${crypto.randomUUID().replace(/-/g, "")}`;
    existingNames.add(norm);
    if (f.sourceCode) existingCodes.add(f.sourceCode);

    foodRows.push({
      id,
      name: f.name,
      searchName: normalizeSearchText(`${f.name} ${f.category} ${f.brand ?? ""}`),
      brand: f.brand ?? null,
      category: f.category,
      source: f.source,
      sourceCode: f.sourceCode ?? null,
      isGlobal: true,
      kcalPer100g: f.kcalPer100g,
      proteinGPer100g: f.proteinGPer100g,
      carbsGPer100g: f.carbsGPer100g,
      fatGPer100g: f.fatGPer100g,
      fiberGPer100g: f.fiberGPer100g,
      sodiumMgPer100g: f.sodiumMgPer100g ?? 0,
      baseUnit: f.baseUnit ?? "g",
    });

    for (const p of f.portions) {
      portionRows.push({
        foodId: id,
        label: p.label,
        gramsEquivalent: p.gramsEquivalent,
        isDefault: Boolean(p.isDefault),
      });
    }
  }

  // 2. Insere base ampliada TACO completa + TBCA/USP
  for (const item of expanded) {
    const norm = normalizeSearchText(item.n);
    if (existingCodes.has(item.code) || existingNames.has(norm)) {
      continue;
    }
    const id = `food_${crypto.randomUUID().replace(/-/g, "")}`;
    existingNames.add(norm);
    existingCodes.add(item.code);

    foodRows.push({
      id,
      name: item.n,
      searchName: normalizeSearchText(`${item.n} ${item.cat} ${item.src}`),
      brand: null,
      category: item.cat,
      source: item.src,
      sourceCode: item.code,
      isGlobal: true,
      kcalPer100g: item.k,
      proteinGPer100g: item.p,
      carbsGPer100g: item.c,
      fatGPer100g: item.f,
      fiberGPer100g: item.fb,
      sodiumMgPer100g: item.na,
      baseUnit: item.u,
    });

    const portions = buildSmartPortions(item.n, item.cat, item.u);
    for (const p of portions) {
      portionRows.push({
        foodId: id,
        label: p.label,
        gramsEquivalent: p.gramsEquivalent,
        isDefault: Boolean(p.isDefault),
      });
    }
  }

  if (foodRows.length === 0) {
    if (!quiet) {
      console.log(`Catálogo já sincronizado (${existing.length} alimentos globais).`);
    }
    return { inserted: 0, totalGlobal: existing.length };
  }

  const CHUNK_FOODS = 250;
  for (let i = 0; i < foodRows.length; i += CHUNK_FOODS) {
    await prisma.food.createMany({
      data: foodRows.slice(i, i + CHUNK_FOODS),
    });
  }

  const CHUNK_PORTIONS = 500;
  for (let i = 0; i < portionRows.length; i += CHUNK_PORTIONS) {
    await prisma.foodPortion.createMany({
      data: portionRows.slice(i, i + CHUNK_PORTIONS),
    });
  }

  const totalGlobal = existing.length + foodRows.length;
  if (!quiet) {
    console.log(
      `Catálogo sincronizado: +${foodRows.length} alimentos e +${portionRows.length} medidas caseiras (total global: ${totalGlobal}).`
    );
  }
  return { inserted: foodRows.length, totalGlobal };
}

// Execução direta via CLI (`npm run db:sync-foods`)
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith("sync-foods.ts") ||
    process.argv[1].endsWith("sync-foods.js"));

if (isDirectRun) {
  const prisma = new PrismaClient();
  syncExpandedFoodCatalog(prisma)
    .then(async () => {
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error("Erro ao sincronizar catálogo de alimentos:", err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
