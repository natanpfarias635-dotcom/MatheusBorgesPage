import { NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/rbac";
import { normalizeSearchText, round1 } from "@/lib/nutrition";

interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_pt?: string;
  brands?: string;
  categories_tags?: string[];
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, unknown>;
}

export interface ExternalFoodResult {
  sourceCode: string;
  barcode: string;
  name: string;
  brand: string | null;
  category: string;
  source: "OPEN_FOOD_FACTS";
  kcalPer100g: number;
  proteinGPer100g: number;
  carbsGPer100g: number;
  fatGPer100g: number;
  fiberGPer100g: number;
  sodiumMgPer100g: number;
  baseUnit: "g" | "ml";
  portions: { label: string; gramsEquivalent: number; isDefault?: boolean }[];
}

function toNum(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function inferCategory(name: string, tags: string[] = []): string {
  const joined = normalizeSearchText(`${name} ${tags.join(" ")}`);
  if (
    joined.includes("whey") ||
    joined.includes("protein") ||
    joined.includes("suplement") ||
    joined.includes("bebida") ||
    joined.includes("suco") ||
    joined.includes("refrigerante") ||
    joined.includes("agua") ||
    joined.includes("cafe") ||
    joined.includes("cha")
  ) {
    return "Suplementos e Bebidas";
  }
  if (
    joined.includes("iogurte") ||
    joined.includes("yogurt") ||
    joined.includes("leite") ||
    joined.includes("queijo") ||
    joined.includes("requeijao") ||
    joined.includes("dairy") ||
    joined.includes("ovo")
  ) {
    return "Ovos e Laticínios";
  }
  if (
    joined.includes("frango") ||
    joined.includes("carne") ||
    joined.includes("peixe") ||
    joined.includes("atum") ||
    joined.includes("meat") ||
    joined.includes("fish")
  ) {
    return "Proteínas";
  }
  if (
    joined.includes("pao") ||
    joined.includes("arroz") ||
    joined.includes("aveia") ||
    joined.includes("macarrao") ||
    joined.includes("cereal") ||
    joined.includes("granola") ||
    joined.includes("tapioca") ||
    joined.includes("feijao")
  ) {
    return "Carboidratos e Grãos";
  }
  if (
    joined.includes("castanha") ||
    joined.includes("amendoim") ||
    joined.includes("azeite") ||
    joined.includes("oleo") ||
    joined.includes("chia") ||
    joined.includes("linhaca")
  ) {
    return "Gorduras Boas e Castanhas";
  }
  if (joined.includes("fruta") || joined.includes("fruit")) {
    return "Frutas";
  }
  if (joined.includes("legume") || joined.includes("verdura") || joined.includes("vegetable")) {
    return "Verduras e Legumes";
  }
  return "Extras e Beliscos";
}

function formatOffProduct(p: OffProduct): ExternalFoodResult | null {
  const rawName = (p.product_name_pt || p.product_name || "").trim();
  const code = String(p.code || "").trim();
  if (!rawName || !code) return null;

  const nut = p.nutriments || {};
  let kcal = toNum(nut["energy-kcal_100g"]);
  if (kcal === null) {
    const kj = toNum(nut["energy-kj_100g"]) ?? toNum(nut["energy_100g"]);
    if (kj !== null) kcal = kj / 4.184;
  }
  if (kcal === null || kcal < 0 || kcal > 950) return null;

  const protein = Math.min(100, Math.max(0, toNum(nut["proteins_100g"]) ?? 0));
  const carbs = Math.min(100, Math.max(0, toNum(nut["carbohydrates_100g"]) ?? 0));
  const fat = Math.min(100, Math.max(0, toNum(nut["fat_100g"]) ?? 0));
  const fiber = Math.min(100, Math.max(0, toNum(nut["fiber_100g"]) ?? 0));
  const sodiumG = toNum(nut["sodium_100g"]) ?? (toNum(nut["salt_100g"]) ?? 0) * 0.4;
  const sodiumMg = Math.min(50000, Math.max(0, sodiumG * 1000));

  const brand = p.brands ? p.brands.split(",")[0].trim() : null;
  const displayName =
    brand && !normalizeSearchText(rawName).includes(normalizeSearchText(brand))
      ? `${rawName} (${brand})`
      : rawName;

  const category = inferCategory(displayName, p.categories_tags || []);
  const servingStr = (p.serving_size || "").trim();
  const isMl =
    /\bml\b/i.test(servingStr) ||
    (category === "Suplementos e Bebidas" &&
      /(suco|bebida|refrigerante|agua|leite|energetico|isotonico|shake pronto)/i.test(
        normalizeSearchText(displayName)
      ));
  const baseUnit: "g" | "ml" = isMl ? "ml" : "g";

  const servingQty = toNum(p.serving_quantity);
  const portions: { label: string; gramsEquivalent: number; isDefault?: boolean }[] = [];

  if (servingQty && servingQty > 1 && servingQty <= 1000) {
    const cleanLabel = servingStr
      ? servingStr.slice(0, 48)
      : `Porção do rótulo (${Math.round(servingQty)}${baseUnit})`;
    portions.push({
      label: cleanLabel.includes(String(Math.round(servingQty)))
        ? cleanLabel
        : `${cleanLabel} (${Math.round(servingQty)}${baseUnit})`,
      gramsEquivalent: round1(servingQty),
      isDefault: true,
    });
  }

  portions.push({
    label: `Porção padrão (100${baseUnit})`,
    gramsEquivalent: 100,
    isDefault: portions.length === 0,
  });

  portions.push({
    label: baseUnit === "ml" ? "Mililitros (1ml)" : "Gramas (1g)",
    gramsEquivalent: 1,
    isDefault: false,
  });

  return {
    sourceCode: `OFF-${code}`,
    barcode: code,
    name: displayName.slice(0, 150),
    brand: brand ? brand.slice(0, 90) : null,
    category,
    source: "OPEN_FOOD_FACTS",
    kcalPer100g: round1(kcal),
    proteinGPer100g: round1(protein),
    carbsGPer100g: round1(carbs),
    fatGPer100g: round1(fat),
    fiberGPer100g: round1(fiber),
    sodiumMgPer100g: round1(sodiumMg),
    baseUnit,
    portions,
  };
}

export async function GET(request: Request) {
  try {
    await requireRole(["PATIENT", "DOCTOR", "ADMIN"]);
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();

    if (q.length < 2) {
      return NextResponse.json({ foods: [], query: q });
    }

    const isBarcode = /^\d{8,14}$/.test(q);
    const headers = {
      "User-Agent": "DrMatheusBorgesConsultoria/1.0 (contato@matheusborges.med.br)",
      Accept: "application/json",
    };

    if (isBarcode) {
      const url = `https://br.openfoodfacts.org/api/v2/product/${encodeURIComponent(
        q
      )}.json?fields=code,product_name,product_name_pt,brands,categories_tags,serving_size,serving_quantity,nutriments`;

      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok) {
        return NextResponse.json({
          foods: [],
          warning: "Não foi possível consultar o Open Food Facts agora.",
        });
      }

      const json = (await res.json()) as { status?: number; product?: OffProduct };
      const formatted = json.product ? formatOffProduct(json.product) : null;
      return NextResponse.json({
        foods: formatted ? [formatted] : [],
        query: q,
      });
    }

    const params = new URLSearchParams({
      search_terms: q,
      search_simple: "1",
      action: "process",
      json: "1",
      page_size: "24",
      fields:
        "code,product_name,product_name_pt,brands,categories_tags,serving_size,serving_quantity,nutriments",
    });

    const res = await fetch(
      `https://br.openfoodfacts.org/cgi/search.pl?${params.toString()}`,
      {
        headers,
        signal: AbortSignal.timeout(8500),
      }
    );

    if (!res.ok) {
      return NextResponse.json({
        foods: [],
        warning: "Serviço Open Food Facts temporariamente indisponível.",
      });
    }

    const json = (await res.json()) as { products?: OffProduct[] };
    const seen = new Set<string>();
    const foods: ExternalFoodResult[] = [];

    for (const prod of json.products || []) {
      const item = formatOffProduct(prod);
      if (!item) continue;
      if (seen.has(item.sourceCode)) continue;
      seen.add(item.sourceCode);
      foods.push(item);
      if (foods.length >= 20) break;
    }

    return NextResponse.json({ foods, query: q });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      return NextResponse.json({
        foods: [],
        warning: "A busca online demorou demais. Tente novamente em instantes.",
      });
    }
    return handleApiError(error);
  }
}
