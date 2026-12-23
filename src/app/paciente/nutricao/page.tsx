"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CopyCheck,
  Download,
  Droplets,
  Globe,
  Plus,
  Search,
  SkipForward,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from "recharts";
import {
  FOOD_CATEGORIES,
  MEAL_TYPE_LABELS,
  MEAL_TYPE_OPTIONS,
} from "@/lib/constants";
import { getTodayIsoDate } from "@/lib/week";

interface FoodPortion {
  id: string;
  label: string;
  gramsEquivalent: number;
  isDefault: boolean;
}

interface FoodItem {
  id: string;
  name: string;
  brand: string | null;
  category: string;
  source: string;
  kcalPer100g: number;
  proteinGPer100g: number;
  carbsGPer100g: number;
  fatGPer100g: number;
  baseUnit: string;
  portions: FoodPortion[];
}

interface LogItem {
  id: string;
  foodNameSnapshot: string;
  portionLabelSnapshot: string;
  quantity: number;
  totalGrams: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

interface LogMeal {
  id: string;
  mealType: string;
  loggedTime: string | null;
  status: string;
  skippedReason: string | null;
  items: LogItem[];
}

interface NutritionPayload {
  date: string;
  goal: {
    dailyKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    waterMl: number;
    notes: string | null;
  };
  dailyLog: {
    id: string;
    logDate: string;
    goalKcalSnapshot: number;
    goalProteinSnapshot: number;
    goalCarbsSnapshot: number;
    goalFatSnapshot: number;
    goalWaterSnapshot: number;
    totalKcal: number;
    totalProteinG: number;
    totalCarbsG: number;
    totalFatG: number;
    totalWaterMl: number;
    meals: LogMeal[];
    waterLogs: { id: string; amountMl: number; loggedAt: string }[];
  };
  prescribedDiet: {
    id: string;
    title: string;
    version: number;
    generalNotes: string | null;
    doctorName: string;
    meals: {
      id: string;
      mealType: string;
      suggestedTime: string;
      title: string;
      instructions: string | null;
      totals: { kcal: number; proteinG: number; carbsG: number; fatG: number };
      items: {
        id: string;
        foodName: string;
        portionLabel: string;
        quantity: number;
        totalGrams: number;
        kcal: number;
        proteinG: number;
        carbsG: number;
        fatG: number;
        notes: string | null;
      }[];
    }[];
  } | null;
  history: {
    logDate: string;
    totalKcal: number;
    goalKcal: number;
    totalProteinG: number;
    goalProteinG: number;
    totalCarbsG: number;
    totalFatG: number;
    totalWaterMl: number;
    goalWaterMl: number;
  }[];
}

function shiftDate(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate()
  ).padStart(2, "0")}`;
}

function pct(val: number, goal: number): number {
  if (!goal) return 0;
  return Math.min(100, Math.round((val / goal) * 100));
}

export default function PatientNutritionPage() {
  const [selectedDate, setSelectedDate] = useState(getTodayIsoDate());
  const [data, setData] = useState<NutritionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"DIARY" | "DIET" | "HISTORY">("DIARY");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modal Adicionar Alimento / Buscar Marcas Online / Criar Alimento Personalizado
  const [activeMealModal, setActiveMealModal] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<"SEARCH" | "EXTERNAL" | "CUSTOM">("SEARCH");
  const [foodQuery, setFoodQuery] = useState("");
  const [foodCategory, setFoodCategory] = useState("ALL");
  const [foodSource, setFoodSource] = useState("ALL");
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [foodsTotal, setFoodsTotal] = useState<number>(0);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [selectedPortionId, setSelectedPortionId] = useState<string>("");
  const [quantity, setQuantity] = useState<string>("1");

  // Busca online Open Food Facts Brasil
  const [externalQuery, setExternalQuery] = useState("");
  const [externalLoading, setExternalLoading] = useState(false);
  const [externalWarning, setExternalWarning] = useState<string | null>(null);
  const [externalFoods, setExternalFoods] = useState<
    {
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
    }[]
  >([]);

  // Novo alimento personalizado
  const [customName, setCustomName] = useState("");
  const [customBrand, setCustomBrand] = useState("");
  const [customCat, setCustomCat] = useState<string>("Proteínas");
  const [customKcal, setCustomKcal] = useState("");
  const [customP, setCustomP] = useState("");
  const [customC, setCustomC] = useState("");
  const [customF, setCustomF] = useState("");
  const [customPortionLabel, setCustomPortionLabel] = useState("Porção / Unidade");
  const [customPortionGrams, setCustomPortionGrams] = useState("100");
  const [customWater, setCustomWater] = useState("250");

  const loadDay = useCallback(async (dateStr: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/patient/nutrition?date=${dateStr}`);
      const json = await res.json();
      if (res.ok) setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDay(selectedDate);
  }, [selectedDate, loadDay]);

  const searchFoods = useCallback(async (q: string, cat: string, src: string) => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (cat !== "ALL") params.set("category", cat);
    if (src !== "ALL") params.set("source", src);
    const res = await fetch(`/api/foods?${params.toString()}`);
    const json = await res.json();
    if (res.ok) {
      setFoods(json.foods || []);
      setFoodsTotal(typeof json.total === "number" ? json.total : (json.foods || []).length);
    }
  }, []);

  useEffect(() => {
    if (!activeMealModal || modalMode !== "SEARCH") return;
    const t = setTimeout(() => {
      searchFoods(foodQuery, foodCategory, foodSource);
    }, 180);
    return () => clearTimeout(t);
  }, [activeMealModal, modalMode, foodQuery, foodCategory, foodSource, searchFoods]);

  async function handleSearchExternal(e: React.FormEvent) {
    e.preventDefault();
    if (externalQuery.trim().length < 2) return;
    setExternalLoading(true);
    setExternalWarning(null);
    try {
      const res = await fetch(
        `/api/foods/external?q=${encodeURIComponent(externalQuery.trim())}`
      );
      const json = await res.json();
      if (res.ok) {
        setExternalFoods(json.foods || []);
        if (json.warning) setExternalWarning(json.warning);
      } else {
        setExternalWarning(json.error || "Não foi possível consultar marcas online.");
      }
    } finally {
      setExternalLoading(false);
    }
  }

  async function handleImportExternalFood(
    ext: (typeof externalFoods)[number]
  ) {
    setBusyAction(`import-${ext.sourceCode}`);
    try {
      const res = await fetch("/api/foods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: ext.name,
          brand: ext.brand,
          category: ext.category,
          source: "OPEN_FOOD_FACTS",
          sourceCode: ext.sourceCode,
          kcalPer100g: ext.kcalPer100g,
          proteinGPer100g: ext.proteinGPer100g,
          carbsGPer100g: ext.carbsGPer100g,
          fatGPer100g: ext.fatGPer100g,
          fiberGPer100g: ext.fiberGPer100g,
          sodiumMgPer100g: ext.sodiumMgPer100g,
          baseUnit: ext.baseUnit,
          portions: ext.portions,
        }),
      });
      const json = await res.json();
      if (res.ok && json.food) {
        setSelectedFood(json.food);
        const def =
          json.food.portions.find((p: FoodPortion) => p.isDefault) ||
          json.food.portions[0];
        setSelectedPortionId(def?.id || "");
        setQuantity("1");
        setModalMode("SEARCH");
        setFoodQuery(ext.name.slice(0, 30));
        setFeedback(`Produto "${ext.name}" importado e selecionado!`);
      }
    } finally {
      setBusyAction(null);
    }
  }

  function openAddModal(mealType: string) {
    setActiveMealModal(mealType);
    setModalMode("SEARCH");
    setSelectedFood(null);
    setFoodQuery("");
    setFoodCategory("ALL");
    setFoodSource("ALL");
    setExternalQuery("");
    setExternalFoods([]);
    setExternalWarning(null);
    setQuantity("1");
  }

  async function handleAddFoodItem(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMealModal || !selectedFood || !selectedPortionId) return;
    setBusyAction("add-item");
    try {
      const res = await fetch("/api/patient/nutrition/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logDate: selectedDate,
          mealType: activeMealModal,
          foodId: selectedFood.id,
          portionId: selectedPortionId,
          quantity: Number(quantity) || 1,
        }),
      });
      const json = await res.json();
      if (res.ok && data) {
        setData({ ...data, dailyLog: json.dailyLog });
        setActiveMealModal(null);
        setFeedback(`Adicionado: ${selectedFood.name}`);
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCreateCustomFood(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("create-food");
    try {
      const res = await fetch("/api/foods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: customName,
          brand: customBrand || null,
          category: customCat,
          kcalPer100g: Number(customKcal),
          proteinGPer100g: Number(customP),
          carbsGPer100g: Number(customC),
          fatGPer100g: Number(customF),
          portions: [
            {
              label: `${customPortionLabel} (${customPortionGrams}g)`,
              gramsEquivalent: Number(customPortionGrams),
              isDefault: true,
            },
          ],
        }),
      });
      const json = await res.json();
      if (res.ok && json.food) {
        setSelectedFood(json.food);
        setSelectedPortionId(json.food.portions[0]?.id || "");
        setQuantity("1");
        setModalMode("SEARCH");
        setCustomName("");
        setCustomBrand("");
        setCustomKcal("");
        setCustomP("");
        setCustomC("");
        setCustomF("");
        setFeedback("Alimento personalizado salvo e selecionado!");
        searchFoods("", "ALL", "ALL");
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeleteItem(itemId: string) {
    setBusyAction(itemId);
    try {
      const res = await fetch(`/api/patient/nutrition/items/${itemId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (res.ok && data) {
        setData({ ...data, dailyLog: json.dailyLog });
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleMealUpdate(
    mealType: string,
    patch: {
      action?: "UPDATE_META" | "APPLY_PRESCRIBED";
      loggedTime?: string;
      status?: "CONSUMED" | "SKIPPED";
      skippedReason?: string;
    }
  ) {
    setBusyAction(`meal-${mealType}`);
    try {
      const res = await fetch("/api/patient/nutrition/meals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logDate: selectedDate,
          mealType,
          ...patch,
        }),
      });
      const json = await res.json();
      if (res.ok && data) {
        setData({ ...data, dailyLog: json.dailyLog });
        if (patch.action === "APPLY_PRESCRIBED") {
          setFeedback(`Itens da dieta programada copiados para ${MEAL_TYPE_LABELS[mealType]}!`);
        }
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAddWater(amountMl: number) {
    setBusyAction("water");
    try {
      const res = await fetch("/api/patient/nutrition/water", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logDate: selectedDate, amountMl }),
      });
      const json = await res.json();
      if (res.ok && data) {
        setData({ ...data, dailyLog: json.dailyLog });
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeleteWater(waterId: string) {
    setBusyAction(waterId);
    try {
      const res = await fetch(`/api/patient/nutrition/water/${waterId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (res.ok && data) {
        setData({ ...data, dailyLog: json.dailyLog });
      }
    } finally {
      setBusyAction(null);
    }
  }

  // Preview de macros no modal
  const selectedPortion = selectedFood?.portions.find((p) => p.id === selectedPortionId);
  const previewGrams = selectedPortion
    ? selectedPortion.gramsEquivalent * (Number(quantity) || 0)
    : 0;
  const previewFactor = previewGrams / 100;

  if (loading || !data) {
    return <div className="card">Carregando sua Aba Nutricional...</div>;
  }

  const log = data.dailyLog;
  const remainingKcal = Math.round(log.goalKcalSnapshot - log.totalKcal);
  const overKcal = remainingKcal < 0;
  const prescribedMealTypes = new Set(
    data.prescribedDiet?.meals.map((m) => m.mealType) || []
  );

  async function handleCopyDailySummary() {
    const brDate = selectedDate.split("-").reverse().join("/");
    const lines: string[] = [];
    lines.push(`Diário Nutricional (${brDate})`);
    lines.push(
      `Resumo: ${Math.round(log.totalKcal)} / ${log.goalKcalSnapshot} kcal · Proteína ${Math.round(
        log.totalProteinG
      )}g · Carbo ${Math.round(log.totalCarbsG)}g · Gordura ${Math.round(log.totalFatG)}g`
    );
    lines.push("");

    for (const slot of MEAL_TYPE_OPTIONS) {
      const meal = log.meals.find((m) => m.mealType === slot.key);
      lines.push(slot.label);
      if (meal?.status === "SKIPPED") {
        lines.push(
          slot.key === "SNACK_EXTRA"
            ? "Não comi/bebi nada entre as refeições."
            : "Pulei"
        );
      } else if (!meal || meal.items.length === 0) {
        lines.push("(não informado)");
      } else {
        if (meal.loggedTime) lines.push(`Horário: ${meal.loggedTime}`);
        for (const it of meal.items) {
          lines.push(
            `• ${it.quantity}x ${it.portionLabelSnapshot} de ${it.foodNameSnapshot} (${Math.round(
              it.kcal
            )} kcal)`
          );
        }
      }
      lines.push("");
    }

    lines.push(`Água ao longo do dia: ${(log.totalWaterMl / 1000).toFixed(2).replace(".", ",")} L`);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setFeedback("Diário alimentar do dia copiado!");
    } catch {
      setFeedback("Não foi possível copiar automaticamente.");
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      {/* Cabeçalho + Seletor de Data */}
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Aba Nutricional Inteligente</h1>
          <p className="page-subtitle">
            Banco TACO/TBCA com medidas caseiras, dieta programada e saldo calórico em tempo real
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSelectedDate((d) => shiftDate(d, -1))}
            aria-label="Dia anterior"
          >
            <ChevronLeft size={16} />
          </button>
          <div style={{ position: "relative" }}>
            <input
              id="nutrition-date-picker"
              type="date"
              className="input"
              style={{ padding: "7px 12px", width: 158 }}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSelectedDate((d) => shiftDate(d, 1))}
            aria-label="Próximo dia"
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => setSelectedDate(getTodayIsoDate())}
          >
            Hoje
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleCopyDailySummary}
          >
            <Copy size={14} /> Copiar diário
          </button>
        </div>
      </div>

      {feedback && (
        <div className="alert alert-success" style={{ padding: "10px 14px" }}>
          <span>{feedback}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setFeedback(null)}
            style={{ padding: 4 }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Dashboard Demonstrativo Calórico em Tempo Real */}
      <section className="card">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(220px, 1fr) 2fr",
            gap: 28,
            alignItems: "center",
          }}
          className="nutri-summary-grid"
        >
          <div>
            <span className="stat-label">Calorias Consumidas vs. Meta</span>
            <div
              className="serif-title tabular"
              style={{ fontSize: 38, marginTop: 4, lineHeight: 1.05 }}
            >
              {Math.round(log.totalKcal)}
              <span
                style={{
                  fontSize: 16,
                  fontFamily: "var(--font-sans)",
                  color: "var(--ink-muted)",
                }}
              >
                {" "}
                / {log.goalKcalSnapshot} kcal
              </span>
            </div>
            <div
              style={{
                marginTop: 8,
                fontSize: 14,
                fontWeight: 600,
                color: overKcal ? "var(--accent)" : "var(--success)",
              }}
            >
              {overKcal
                ? `Excedente de ${Math.abs(remainingKcal)} kcal — ajuste leve na próxima refeição`
                : `Saldo calórico restante: ${remainingKcal} kcal`}
            </div>
            <div className="progress-track" style={{ marginTop: 12, height: 11 }}>
              <div
                className={`progress-fill ${overKcal ? "accent" : ""}`}
                style={{ width: `${pct(log.totalKcal, log.goalKcalSnapshot)}%` }}
              />
            </div>
          </div>

          <div className="grid-4" style={{ gap: 14 }}>
            <div className="card-subtle" style={{ padding: 14 }}>
              <span className="hint" style={{ fontWeight: 600 }}>Proteínas</span>
              <div className="mono" style={{ fontSize: 18, fontWeight: 700, margin: "4px 0" }}>
                {Math.round(log.totalProteinG)}g
              </div>
              <div className="hint">Meta: {log.goalProteinSnapshot}g</div>
              <div className="progress-track" style={{ marginTop: 8, height: 6 }}>
                <div
                  className="progress-fill"
                  style={{ width: `${pct(log.totalProteinG, log.goalProteinSnapshot)}%` }}
                />
              </div>
            </div>

            <div className="card-subtle" style={{ padding: 14 }}>
              <span className="hint" style={{ fontWeight: 600 }}>Carboidratos</span>
              <div className="mono" style={{ fontSize: 18, fontWeight: 700, margin: "4px 0" }}>
                {Math.round(log.totalCarbsG)}g
              </div>
              <div className="hint">Meta: {log.goalCarbsSnapshot}g</div>
              <div className="progress-track" style={{ marginTop: 8, height: 6 }}>
                <div
                  className="progress-fill accent"
                  style={{ width: `${pct(log.totalCarbsG, log.goalCarbsSnapshot)}%` }}
                />
              </div>
            </div>

            <div className="card-subtle" style={{ padding: 14 }}>
              <span className="hint" style={{ fontWeight: 600 }}>Gorduras</span>
              <div className="mono" style={{ fontSize: 18, fontWeight: 700, margin: "4px 0" }}>
                {Math.round(log.totalFatG)}g
              </div>
              <div className="hint">Meta: {log.goalFatSnapshot}g</div>
              <div className="progress-track" style={{ marginTop: 8, height: 6 }}>
                <div
                  className="progress-fill"
                  style={{
                    width: `${pct(log.totalFatG, log.goalFatSnapshot)}%`,
                    background: "hsl(36, 65%, 45%)",
                  }}
                />
              </div>
            </div>

            <div className="card-subtle" style={{ padding: 14 }}>
              <span className="hint" style={{ fontWeight: 600 }}>Água</span>
              <div className="mono" style={{ fontSize: 18, fontWeight: 700, margin: "4px 0" }}>
                {(log.totalWaterMl / 1000).toFixed(2)}L
              </div>
              <div className="hint">Meta: {(log.goalWaterSnapshot / 1000).toFixed(1)}L</div>
              <div className="progress-track" style={{ marginTop: 8, height: 6 }}>
                <div
                  className="progress-fill water"
                  style={{ width: `${pct(log.totalWaterMl, log.goalWaterSnapshot)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="tabs">
        <button
          type="button"
          id="tab-diary"
          className={`tab-btn ${tab === "DIARY" ? "active" : ""}`}
          onClick={() => setTab("DIARY")}
        >
          <Utensils size={16} /> Meu Diário Alimentar
        </button>
        <button
          type="button"
          id="tab-prescribed"
          className={`tab-btn ${tab === "DIET" ? "active" : ""}`}
          onClick={() => setTab("DIET")}
        >
          <Check size={16} /> Dieta Programada pelo Médico
        </button>
        <button
          type="button"
          id="tab-history"
          className={`tab-btn ${tab === "HISTORY" ? "active" : ""}`}
          onClick={() => setTab("HISTORY")}
        >
          <Calendar size={16} /> Histórico (14 dias)
        </button>
      </div>

      {/* ABA 1: DIÁRIO ALIMENTAR + ÁGUA */}
      {tab === "DIARY" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="alert alert-info" style={{ fontSize: 13 }}>
            <span>
              <strong>Como preencher seu diário alimentar:</strong> Anote o que você comeu e bebeu
              em cada refeição com horário e medidas caseiras (<strong>colher, copo, fatia, unidade ou gramas</strong>).
              Coma como de costume e, se pular alguma refeição, marque o botão <strong>&ldquo;Pulei&rdquo;</strong>.
            </span>
          </div>

          {/* Controle rápido de água */}
          <section className="card" style={{ padding: 18 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 14,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Droplets size={20} style={{ color: "hsl(200, 58%, 42%)" }} />
                <div>
                  <strong style={{ display: "block", fontSize: 15 }}>
                    Registro rápido de água · {log.totalWaterMl} ml / {log.goalWaterSnapshot} ml
                  </strong>
                  <span className="hint">
                    Manter hidratação ajuda a reduzir náusea e constipação durante o tratamento.
                  </span>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {[200, 300, 500].map((ml) => (
                  <button
                    key={ml}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busyAction === "water"}
                    onClick={() => handleAddWater(ml)}
                  >
                    + {ml} ml
                  </button>
                ))}
                <div style={{ display: "flex", gap: 4 }}>
                  <input
                    type="number"
                    className="input"
                    style={{ width: 80, padding: "6px 8px" }}
                    value={customWater}
                    onChange={(e) => setCustomWater(e.target.value)}
                    min={50}
                    max={2000}
                  />
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    disabled={busyAction === "water"}
                    onClick={() => handleAddWater(Number(customWater) || 250)}
                  >
                    + ml
                  </button>
                </div>
              </div>
            </div>

            {log.waterLogs.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
                {log.waterLogs.map((w) => (
                  <span
                    key={w.id}
                    className="badge badge-neutral"
                    style={{ gap: 6 }}
                  >
                    {w.amountMl} ml
                    <button
                      type="button"
                      onClick={() => handleDeleteWater(w.id)}
                      style={{
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                        padding: 0,
                        display: "inline-flex",
                      }}
                      title="Remover registro de água"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Refeições do dia */}
          {MEAL_TYPE_OPTIONS.map((slot) => {
            const meal = log.meals.find((m) => m.mealType === slot.key);
            const items = meal?.items || [];
            const isSkipped = meal?.status === "SKIPPED";
            const isSnackExtra = slot.key === "SNACK_EXTRA";
            const mealKcal = Math.round(items.reduce((s, i) => s + i.kcal, 0));
            const mealP = Math.round(items.reduce((s, i) => s + i.proteinG, 0));
            const hasPrescribed = prescribedMealTypes.has(slot.key);

            return (
              <article key={slot.key} className="meal-block">
                <div className="meal-block-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 16 }}>{slot.label}</strong>
                    {isSkipped ? (
                      <span className="badge badge-warning">
                        {isSnackExtra ? "Nada entre refeições" : "Refeição pulada"}
                      </span>
                    ) : (
                      <span className="mono" style={{ fontSize: 13, color: "var(--ink-secondary)" }}>
                        {mealKcal} kcal · {mealP}g P
                      </span>
                    )}

                    <label
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        fontSize: 12,
                        color: "var(--ink-muted)",
                      }}
                    >
                      <Clock size={13} />
                      <input
                        type="time"
                        className="input"
                        style={{ padding: "4px 8px", width: 105, fontSize: 12 }}
                        value={meal?.loggedTime || ""}
                        onChange={(e) =>
                          handleMealUpdate(slot.key, {
                            action: "UPDATE_META",
                            loggedTime: e.target.value,
                          })
                        }
                      />
                    </label>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    {hasPrescribed && !isSkipped && (
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        disabled={busyAction === `meal-${slot.key}`}
                        onClick={() =>
                          handleMealUpdate(slot.key, { action: "APPLY_PRESCRIBED" })
                        }
                      >
                        <CopyCheck size={14} /> Seguir dieta programada
                      </button>
                    )}

                    <button
                      type="button"
                      className={`btn btn-sm ${isSkipped ? "btn-primary" : "btn-ghost"}`}
                      disabled={busyAction === `meal-${slot.key}`}
                      onClick={() =>
                        handleMealUpdate(slot.key, {
                          action: "UPDATE_META",
                          status: isSkipped ? "CONSUMED" : "SKIPPED",
                          skippedReason: isSkipped
                            ? ""
                            : isSnackExtra
                            ? "Não comi nada entre refeições"
                            : "Pulei esta refeição",
                        })
                      }
                    >
                      <SkipForward size={14} />{" "}
                      {isSnackExtra
                        ? isSkipped
                          ? "Nada entre refeições ✓"
                          : "Não comi nada entre refeições"
                        : isSkipped
                        ? "Desmarcar pulei"
                        : "Pulei"}
                    </button>

                    {!isSkipped && (
                      <button
                        type="button"
                        id={`add-food-${slot.key}`}
                        className="btn btn-primary btn-sm"
                        onClick={() => openAddModal(slot.key)}
                      >
                        <Plus size={14} /> Adicionar alimento
                      </button>
                    )}
                  </div>
                </div>

                {isSkipped ? (
                  <div style={{ padding: "14px 18px", fontSize: 13, color: "var(--ink-muted)" }}>
                    {isSnackExtra
                      ? "Registrado: não comeu nem bebeu nada entre as refeições neste dia."
                      : "Refeição marcada como pulada neste dia. Não entra na soma calórica."}
                  </div>
                ) : items.length === 0 ? (
                  <div style={{ padding: "14px 18px", fontSize: 13, color: "var(--ink-muted)" }}>
                    Nenhum alimento registrado ainda em {slot.label}.
                  </div>
                ) : (
                  <div>
                    {items.map((item) => (
                      <div key={item.id} className="meal-item-row">
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14 }}>
                            {item.foodNameSnapshot}
                          </div>
                          <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                            {item.quantity}x {item.portionLabelSnapshot} ({item.totalGrams}g)
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                          <div style={{ textAlign: "right" }}>
                            <div className="mono" style={{ fontWeight: 700, fontSize: 14 }}>
                              {Math.round(item.kcal)} kcal
                            </div>
                            <div className="mono" style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                              P {item.proteinG}g · C {item.carbsG}g · G {item.fatG}g
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: 6 }}
                            disabled={busyAction === item.id}
                            onClick={() => handleDeleteItem(item.id)}
                            aria-label="Remover alimento"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* ABA 2: DIETA PROGRAMADA PELO MÉDICO */}
      {tab === "DIET" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {!data.prescribedDiet ? (
            <div className="card">
              Seu médico ainda não publicou uma dieta programada detalhada. Você já pode registrar
              seu diário seguindo suas metas diárias.
            </div>
          ) : (
            <>
              <div className="card">
                <div className="card-header" style={{ marginBottom: 10 }}>
                  <div>
                    <span className="badge badge-brand" style={{ marginBottom: 8 }}>
                      Versão {data.prescribedDiet.version} · Prescrita por{" "}
                      {data.prescribedDiet.doctorName}
                    </span>
                    <h2 style={{ fontSize: 26 }}>{data.prescribedDiet.title}</h2>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <span className="hint">Total planejado</span>
                    <div className="serif-title tabular" style={{ fontSize: 28 }}>
                      {Math.round(
                        data.prescribedDiet.meals.reduce((s, m) => s + m.totals.kcal, 0)
                      )}{" "}
                      kcal
                    </div>
                  </div>
                </div>
                {data.prescribedDiet.generalNotes && (
                  <div className="alert alert-info" style={{ fontSize: 13 }}>
                    <span>
                      <strong>Orientações médicas:</strong> {data.prescribedDiet.generalNotes}
                    </span>
                  </div>
                )}
              </div>

              {data.prescribedDiet.meals.map((meal) => (
                <article key={meal.id} className="meal-block">
                  <div className="meal-block-header">
                    <div>
                      <strong style={{ fontSize: 16 }}>
                        {meal.title} · <span className="mono">{meal.suggestedTime}</span>
                      </strong>
                      {meal.instructions && (
                        <div className="hint" style={{ marginTop: 2 }}>
                          {meal.instructions}
                        </div>
                      )}
                    </div>
                    <span className="mono" style={{ fontSize: 13, fontWeight: 600 }}>
                      {Math.round(meal.totals.kcal)} kcal · P {Math.round(meal.totals.proteinG)}g ·
                      C {Math.round(meal.totals.carbsG)}g · G {Math.round(meal.totals.fatG)}g
                    </span>
                  </div>
                  <div>
                    {meal.items.map((item) => (
                      <div key={item.id} className="meal-item-row">
                        <div>
                          <strong>{item.foodName}</strong>
                          <div className="hint">
                            {item.quantity}x {item.portionLabel} ({item.totalGrams}g)
                            {item.notes ? ` · ${item.notes}` : ""}
                          </div>
                        </div>
                        <div className="mono" style={{ fontSize: 13 }}>
                          {Math.round(item.kcal)} kcal
                        </div>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </>
          )}
        </div>
      )}

      {/* ABA 3: HISTÓRICO DOS DIAS ANTERIORES */}
      {tab === "HISTORY" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 14 }}>
              Calorias consumidas vs. Meta (últimos 14 dias)
            </h2>
            <div style={{ width: "100%", height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.history}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8e4dc" vertical={false} />
                  <XAxis
                    dataKey="logDate"
                    tickFormatter={(d) => String(d).slice(5).split("-").reverse().join("/")}
                    tick={{ fontSize: 12 }}
                  />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v) => [`${v} kcal`, "Consumido"]} />
                  <ReferenceLine y={data.goal.dailyKcal} stroke="#b85d3b" strokeDasharray="4 4" />
                  <Bar dataKey="totalKcal" fill="#1e4d40" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Calorias / Meta</th>
                  <th>Saldo</th>
                  <th>Proteína</th>
                  <th>Água</th>
                  <th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {[...data.history].reverse().map((h) => {
                  const saldo = h.goalKcal - h.totalKcal;
                  return (
                    <tr key={h.logDate}>
                      <td className="mono">
                        {h.logDate.split("-").reverse().join("/")}
                      </td>
                      <td className="mono">
                        <strong>{h.totalKcal}</strong> / {h.goalKcal} kcal
                      </td>
                      <td>
                        <span className={`badge ${saldo >= 0 ? "badge-success" : "badge-warning"}`}>
                          {saldo >= 0 ? `-${saldo} kcal` : `+${Math.abs(saldo)} kcal`}
                        </span>
                      </td>
                      <td className="mono">
                        {h.totalProteinG}g / {h.goalProteinG}g
                      </td>
                      <td className="mono">
                        {(h.totalWaterMl / 1000).toFixed(2)}L
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setSelectedDate(h.logDate);
                            setTab("DIARY");
                          }}
                        >
                          Abrir dia
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL BUSCA TACO/TBCA + MEDIDAS CASEIRAS + ALIMENTO PERSONALIZADO */}
      {activeMealModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveMealModal(null);
          }}
        >
          <div className="modal-panel">
            <div className="card-header" style={{ marginBottom: 14 }}>
              <div>
                <h2 className="card-title">
                  Adicionar em {MEAL_TYPE_LABELS[activeMealModal]}
                </h2>
                <p className="card-subtitle">
                  Base nutricional TACO/TBCA com medidas caseiras ou alimento personalizado
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setActiveMealModal(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="tabs" style={{ marginBottom: 16 }}>
              <button
                type="button"
                className={`tab-btn ${modalMode === "SEARCH" ? "active" : ""}`}
                onClick={() => setModalMode("SEARCH")}
              >
                <Search size={15} /> Banco TACO / TBCA
              </button>
              <button
                type="button"
                className={`tab-btn ${modalMode === "EXTERNAL" ? "active" : ""}`}
                onClick={() => setModalMode("EXTERNAL")}
              >
                <Globe size={15} /> Marcas &amp; Rótulos (Online)
              </button>
              <button
                type="button"
                className={`tab-btn ${modalMode === "CUSTOM" ? "active" : ""}`}
                onClick={() => setModalMode("CUSTOM")}
              >
                <Plus size={15} /> Personalizado
              </button>
            </div>

            {modalMode === "SEARCH" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 0.85fr", gap: 8 }}>
                  <input
                    id="food-search-input"
                    className="input"
                    placeholder="Buscar: frango grelhado, arroz, banana, whey..."
                    value={foodQuery}
                    onChange={(e) => setFoodQuery(e.target.value)}
                    autoFocus
                  />
                  <select
                    className="select"
                    value={foodCategory}
                    onChange={(e) => setFoodCategory(e.target.value)}
                  >
                    <option value="ALL">Todas as categorias</option>
                    {FOOD_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    className="select"
                    value={foodSource}
                    onChange={(e) => setFoodSource(e.target.value)}
                  >
                    <option value="ALL">Todas as fontes</option>
                    <option value="TACO">TACO (UNICAMP)</option>
                    <option value="TBCA">TBCA (USP)</option>
                    <option value="OPEN_FOOD_FACTS">Open Food Facts</option>
                    <option value="PATIENT_CUSTOM">Meus alimentos</option>
                  </select>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: "var(--ink-muted)" }}>
                  <span>
                    Mostrando <strong>{foods.length}</strong> de{" "}
                    <strong>{foodsTotal.toLocaleString("pt-BR")}</strong> alimentos
                  </span>
                  {foodsTotal > foods.length && (
                    <span>Digite mais palavras para refinar a busca</span>
                  )}
                </div>

                {/* Lista de resultados */}
                <div
                  style={{
                    maxHeight: 220,
                    overflowY: "auto",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: "var(--radius-sm)",
                  }}
                >
                  {foods.length === 0 ? (
                    <div style={{ padding: 16, fontSize: 13, color: "var(--ink-muted)" }}>
                      Nenhum alimento encontrado na base local. Experimente a aba{" "}
                      <strong>&ldquo;Marcas &amp; Rótulos (Online)&rdquo;</strong> ou cadastre em{" "}
                      <strong>&ldquo;Personalizado&rdquo;</strong>.
                    </div>
                  ) : (
                    foods.map((f) => {
                      const active = selectedFood?.id === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            setSelectedFood(f);
                            const def = f.portions.find((p) => p.isDefault) || f.portions[0];
                            setSelectedPortionId(def?.id || "");
                            setQuantity("1");
                          }}
                          style={{
                            width: "100%",
                            textAlign: "left",
                            padding: "10px 12px",
                            border: "none",
                            borderBottom: "1px solid var(--border-subtle)",
                            background: active ? "var(--brand-soft)" : "var(--bg-surface)",
                            cursor: "pointer",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 13 }}>{f.name}</div>
                            <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                              {f.category} · {f.source}
                            </div>
                          </div>
                          <span className="mono" style={{ fontSize: 12, color: "var(--brand)", whiteSpace: "nowrap" }}>
                            {f.kcalPer100g} kcal/100{f.baseUnit}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Seleção de medida caseira + quantidade */}
                {selectedFood && (
                  <form
                    onSubmit={handleAddFoodItem}
                    className="card-subtle"
                    style={{ display: "flex", flexDirection: "column", gap: 12 }}
                  >
                    <strong style={{ fontSize: 15 }}>{selectedFood.name}</strong>

                    <div className="grid-2" style={{ gap: 10 }}>
                      <div className="field">
                        <label className="label" htmlFor="portion-select">
                          Medida caseira
                        </label>
                        <select
                          id="portion-select"
                          className="select"
                          value={selectedPortionId}
                          onChange={(e) => setSelectedPortionId(e.target.value)}
                        >
                          {selectedFood.portions.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <label className="label" htmlFor="portion-qty">
                          Quantidade
                        </label>
                        <input
                          id="portion-qty"
                          type="number"
                          step="any"
                          min="0.1"
                          className="input"
                          value={quantity}
                          onChange={(e) => setQuantity(e.target.value)}
                        />
                      </div>
                    </div>

                    <div
                      className="mono"
                      style={{
                        fontSize: 13,
                        padding: "10px 12px",
                        background: "var(--bg-surface)",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--border-subtle)",
                      }}
                    >
                      Total ({Math.round(previewGrams)}
                      {selectedFood.baseUnit}):{" "}
                      <strong>{Math.round(selectedFood.kcalPer100g * previewFactor)} kcal</strong> ·
                      P {(selectedFood.proteinGPer100g * previewFactor).toFixed(1)}g · C{" "}
                      {(selectedFood.carbsGPer100g * previewFactor).toFixed(1)}g · G{" "}
                      {(selectedFood.fatGPer100g * previewFactor).toFixed(1)}g
                    </div>

                    <button
                      type="submit"
                      id="confirm-add-food-btn"
                      className="btn btn-primary"
                      disabled={busyAction === "add-item"}
                    >
                      <Plus size={16} />
                      {busyAction === "add-item" ? "Adicionando..." : "Adicionar ao diário"}
                    </button>
                  </form>
                )}
              </div>
            ) : modalMode === "EXTERNAL" ? (
              /* Busca online no Open Food Facts Brasil */
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <form onSubmit={handleSearchExternal} style={{ display: "flex", gap: 8 }}>
                  <input
                    className="input"
                    placeholder="Nome da marca/produto (ex.: YoPRO, Pão Pullman) ou código de barras..."
                    value={externalQuery}
                    onChange={(e) => setExternalQuery(e.target.value)}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={externalLoading || externalQuery.trim().length < 2}
                    style={{ whiteSpace: "nowrap" }}
                  >
                    <Search size={15} /> {externalLoading ? "Buscando..." : "Buscar"}
                  </button>
                </form>

                <p className="hint" style={{ margin: 0 }}>
                  Consulta a base colaborativa <strong>Open Food Facts Brasil</strong>. Ao importar um produto, ele fica salvo no banco com a porção do rótulo para uso imediato.
                </p>

                {externalWarning && (
                  <div className="alert alert-warning" style={{ fontSize: 13 }}>
                    {externalWarning}
                  </div>
                )}

                <div
                  style={{
                    maxHeight: 290,
                    overflowY: "auto",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: "var(--radius-sm)",
                  }}
                >
                  {externalLoading ? (
                    <div style={{ padding: 18, fontSize: 13, color: "var(--ink-muted)" }}>
                      Consultando Open Food Facts Brasil...
                    </div>
                  ) : externalFoods.length === 0 ? (
                    <div style={{ padding: 18, fontSize: 13, color: "var(--ink-muted)" }}>
                      Digite o nome de um produto industrializado ou código de barras (EAN) e clique em <strong>Buscar</strong>.
                    </div>
                  ) : (
                    externalFoods.map((ext) => (
                      <div
                        key={ext.sourceCode}
                        style={{
                          padding: "10px 12px",
                          borderBottom: "1px solid var(--border-subtle)",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>{ext.name}</div>
                          <div className="mono" style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                            {ext.kcalPer100g} kcal/100{ext.baseUnit} · P {ext.proteinGPer100g}g · C{" "}
                            {ext.carbsGPer100g}g · G {ext.fatGPer100g}g · EAN {ext.barcode}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          style={{ whiteSpace: "nowrap" }}
                          disabled={busyAction === `import-${ext.sourceCode}`}
                          onClick={() => handleImportExternalFood(ext)}
                        >
                          <Download size={14} />{" "}
                          {busyAction === `import-${ext.sourceCode}`
                            ? "Importando..."
                            : "Importar e usar"}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              /* Cadastro de Alimento Personalizado */
              <form
                onSubmit={handleCreateCustomFood}
                style={{ display: "flex", flexDirection: "column", gap: 12 }}
              >
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label className="label">Nome do alimento *</label>
                    <input
                      className="input"
                      required
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Ex.: Marmita Fit Frango c/ Abóbora"
                    />
                  </div>
                  <div className="field">
                    <label className="label">Marca (opcional)</label>
                    <input
                      className="input"
                      value={customBrand}
                      onChange={(e) => setCustomBrand(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label className="label">Categoria</label>
                  <select
                    className="select"
                    value={customCat}
                    onChange={(e) => setCustomCat(e.target.value)}
                  >
                    {FOOD_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid-4" style={{ gap: 8 }}>
                  <div className="field">
                    <label className="label">Kcal / 100g</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      className="input"
                      value={customKcal}
                      onChange={(e) => setCustomKcal(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="label">Prot (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      className="input"
                      value={customP}
                      onChange={(e) => setCustomP(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="label">Carb (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      className="input"
                      value={customC}
                      onChange={(e) => setCustomC(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="label">Gord (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      className="input"
                      value={customF}
                      onChange={(e) => setCustomF(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label className="label">Medida caseira padrão</label>
                    <input
                      className="input"
                      required
                      value={customPortionLabel}
                      onChange={(e) => setCustomPortionLabel(e.target.value)}
                      placeholder="Ex.: Embalagem / Colher / Fatia"
                    />
                  </div>
                  <div className="field">
                    <label className="label">Equivalente em gramas (g)</label>
                    <input
                      type="number"
                      required
                      className="input"
                      value={customPortionGrams}
                      onChange={(e) => setCustomPortionGrams(e.target.value)}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busyAction === "create-food"}
                >
                  Salvar alimento personalizado
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <style jsx>{`
        @media (max-width: 900px) {
          .nutri-summary-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}
