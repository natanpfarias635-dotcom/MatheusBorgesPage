"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Plus,
  Save,
  Search,
  Trash2,
  Utensils,
  Calendar,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import {
  FOME_OPTIONS,
  INTENSITY_LABELS,
  MEAL_TYPE_LABELS,
  formatWeeklyCheckinPlainText,
} from "@/lib/constants";
import { formatDateBR, formatDateTimeBR, getTodayIsoDate } from "@/lib/week";

interface FoodSearchItem {
  id: string;
  name: string;
  category: string;
  source?: string;
  baseUnit?: string;
  kcalPer100g: number;
  proteinGPer100g: number;
  carbsGPer100g: number;
  fatGPer100g: number;
  portions: { id: string; label: string; gramsEquivalent: number; isDefault: boolean }[];
}

interface DraftDietItem {
  foodId: string;
  portionId: string;
  foodName: string;
  portionLabel: string;
  quantity: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  notes?: string;
}

interface DraftDietMeal {
  mealType: string;
  suggestedTime: string;
  title: string;
  instructions: string;
  items: DraftDietItem[];
}

interface PatientDetailPayload {
  patient: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    heightCm: number | null;
    initialWeightKg: number | null;
    targetWeightKg: number | null;
    protocolName: string;
    currentDoseMg: number | null;
    planName: string;
  };
  activeGoal: {
    dailyKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    waterMl: number;
    notes: string | null;
  } | null;
  activeDiet: {
    id: string;
    title: string;
    version: number;
    generalNotes: string | null;
    meals: {
      id: string;
      mealType: string;
      suggestedTime: string;
      title: string;
      instructions: string | null;
      totals: { kcal: number; proteinG: number; carbsG: number; fatG: number };
      items: {
        id: string;
        foodId: string;
        portionId: string;
        foodName: string;
        portionLabel: string;
        quantity: number;
        kcal: number;
        proteinG: number;
        carbsG: number;
        fatG: number;
        notes: string | null;
      }[];
    }[];
  } | null;
  checkins: {
    id: string;
    weekKey: string;
    submittedAt: string;
    currentWeightKg: number;
    weightDeltaKg: number | null;
    medicationDoseMg: number | null;
    hungerControlScore: number;
    hungerControlLabel: string | null;
    dietAdherencePct: number;
    dietFollowLabel: string | null;
    dietDifficulties: string | null;
    workoutDays: number;
    workoutPerformanceScore: number;
    workoutPerformanceNotes: string | null;
    avgWaterMl: number;
    bowelStatus: string;
    bowelOptions: string[];
    bowelDaysWithout: number | null;
    bowelNotes: string | null;
    sideEffectsNone: boolean;
    sideEffects: Record<string, string | number>;
    sideEffectsOtherText: string | null;
    sideEffectsOtherIntensity: string | null;
    injectionSiteHadReaction: boolean;
    injectionSiteReaction: string;
    injectionSiteNotes: string | null;
    weekRating: number;
    patientQuestions: string | null;
    clinicalAlertLevel: string;
    reviewedByDoctorAt: string | null;
    doctorInternalNotes: string | null;
  }[];
  nutritionHistory: {
    logDate: string;
    totalKcal: number;
    goalKcalSnapshot: number;
    totalProteinG: number;
    totalWaterMl: number;
  }[];
  selectedDayLog: {
    logDate: string;
    totalKcal: number;
    goalKcalSnapshot: number;
    totalProteinG: number;
    goalProteinSnapshot: number;
    totalCarbsG: number;
    totalFatG: number;
    totalWaterMl: number;
    goalWaterSnapshot: number;
    meals: {
      id: string;
      mealType: string;
      loggedTime: string | null;
      status: string;
      items: {
        id: string;
        foodNameSnapshot: string;
        portionLabelSnapshot: string;
        quantity: number;
        kcal: number;
        proteinG: number;
        carbsG: number;
        fatG: number;
      }[];
    }[];
  } | null;
  selectedDate: string;
}

const DEFAULT_DIET_MEALS: DraftDietMeal[] = [
  { mealType: "BREAKFAST", suggestedTime: "07:30", title: "Café da Manhã", instructions: "", items: [] },
  { mealType: "LUNCH", suggestedTime: "12:30", title: "Almoço", instructions: "", items: [] },
  { mealType: "AFTERNOON_SNACK", suggestedTime: "16:30", title: "Café da Tarde", instructions: "", items: [] },
  { mealType: "DINNER", suggestedTime: "20:00", title: "Janta", instructions: "", items: [] },
  { mealType: "SNACK_EXTRA", suggestedTime: "21:30", title: "Lanches / Ceia", instructions: "", items: [] },
];

export default function DoctorPatientDetailPage() {
  const params = useParams<{ patientId: string }>();
  const patientId = params.patientId;

  const [data, setData] = useState<PatientDetailPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"OVERVIEW" | "CHECKINS" | "DIET" | "LOG">("OVERVIEW");
  const [auditDate, setAuditDate] = useState(getTodayIsoDate());
  const [feedback, setFeedback] = useState<string | null>(null);

  // Notas de revisão de check-in
  const [notesByCheckin, setNotesByCheckin] = useState<Record<string, string>>({});

  // Form Metas
  const [dailyKcal, setDailyKcal] = useState("1500");
  const [proteinG, setProteinG] = useState("120");
  const [carbsG, setCarbsG] = useState("140");
  const [fatG, setFatG] = useState("50");
  const [waterMl, setWaterMl] = useState("2500");
  const [goalNotes, setGoalNotes] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);

  // Construtor de Dieta Programada
  const [dietTitle, setDietTitle] = useState("Plano Nutricional Individualizado");
  const [dietGeneralNotes, setDietGeneralNotes] = useState("");
  const [draftMeals, setDraftMeals] = useState<DraftDietMeal[]>(DEFAULT_DIET_MEALS);
  const [savingDiet, setSavingDiet] = useState(false);

  // Modal de busca de alimento para inserir na dieta prescrita
  const [pickerMealIndex, setPickerMealIndex] = useState<number | null>(null);
  const [foodQuery, setFoodQuery] = useState("");
  const [foodResults, setFoodResults] = useState<FoodSearchItem[]>([]);
  const [pickedFood, setPickedFood] = useState<FoodSearchItem | null>(null);
  const [pickedPortionId, setPickedPortionId] = useState("");
  const [pickedQty, setPickedQty] = useState("1");

  const loadPatient = useCallback(
    async (dateStr: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/doctor/patients/${patientId}?date=${dateStr}`);
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "Não foi possível carregar este paciente.");
          setData(null);
          return;
        }
        setData(json);

        // Preenche notas dos check-ins
        const noteMap: Record<string, string> = {};
        for (const c of json.checkins || []) {
          noteMap[c.id] = c.doctorInternalNotes || "";
        }
        setNotesByCheckin(noteMap);

        // Preenche metas
        if (json.activeGoal) {
          setDailyKcal(String(json.activeGoal.dailyKcal));
          setProteinG(String(json.activeGoal.proteinG));
          setCarbsG(String(json.activeGoal.carbsG));
          setFatG(String(json.activeGoal.fatG));
          setWaterMl(String(json.activeGoal.waterMl));
          setGoalNotes(json.activeGoal.notes || "");
        }

        // Preenche dieta rascunho a partir da ativa
        if (json.activeDiet) {
          setDietTitle(json.activeDiet.title);
          setDietGeneralNotes(json.activeDiet.generalNotes || "");
          setDraftMeals(
            json.activeDiet.meals.map((m: NonNullable<PatientDetailPayload["activeDiet"]>["meals"][number]) => ({
              mealType: m.mealType,
              suggestedTime: m.suggestedTime,
              title: m.title,
              instructions: m.instructions || "",
              items: m.items.map((it) => ({
                foodId: it.foodId,
                portionId: it.portionId,
                foodName: it.foodName,
                portionLabel: it.portionLabel,
                quantity: it.quantity,
                kcal: it.kcal,
                proteinG: it.proteinG,
                carbsG: it.carbsG,
                fatG: it.fatG,
                notes: it.notes || "",
              })),
            }))
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [patientId]
  );

  useEffect(() => {
    loadPatient(auditDate);
  }, [auditDate, loadPatient]);

  useEffect(() => {
    if (pickerMealIndex === null) return;
    const t = setTimeout(async () => {
      const res = await fetch(`/api/foods?q=${encodeURIComponent(foodQuery)}`);
      const json = await res.json();
      if (res.ok) setFoodResults(json.foods || []);
    }, 150);
    return () => clearTimeout(t);
  }, [pickerMealIndex, foodQuery]);

  async function handleReviewCheckin(checkinId: string) {
    const res = await fetch(`/api/doctor/checkins/${checkinId}/review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        doctorInternalNotes: notesByCheckin[checkinId] || "",
      }),
    });
    if (res.ok) {
      setFeedback("Check-in marcado como revisado e anotação clínica salva.");
      await loadPatient(auditDate);
    }
  }

  async function handleSaveGoals(e: React.FormEvent) {
    e.preventDefault();
    setSavingGoal(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/doctor/patients/${patientId}/goals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dailyKcal: Number(dailyKcal),
          proteinG: Number(proteinG),
          carbsG: Number(carbsG),
          fatG: Number(fatG),
          waterMl: Number(waterMl),
          notes: goalNotes,
        }),
      });
      if (res.ok) {
        setFeedback("Metas diárias atualizadas! O paciente já foi notificado.");
        await loadPatient(auditDate);
      }
    } finally {
      setSavingGoal(false);
    }
  }

  function handleConfirmAddFoodToDiet(e: React.FormEvent) {
    e.preventDefault();
    if (pickerMealIndex === null || !pickedFood || !pickedPortionId) return;
    const portion = pickedFood.portions.find((p) => p.id === pickedPortionId);
    if (!portion) return;
    const qty = Number(pickedQty) || 1;
    const factor = (portion.gramsEquivalent * qty) / 100;

    const newItem: DraftDietItem = {
      foodId: pickedFood.id,
      portionId: portion.id,
      foodName: pickedFood.name,
      portionLabel: portion.label,
      quantity: qty,
      kcal: Math.round(pickedFood.kcalPer100g * factor * 10) / 10,
      proteinG: Math.round(pickedFood.proteinGPer100g * factor * 10) / 10,
      carbsG: Math.round(pickedFood.carbsGPer100g * factor * 10) / 10,
      fatG: Math.round(pickedFood.fatGPer100g * factor * 10) / 10,
    };

    setDraftMeals((prev) =>
      prev.map((m, idx) =>
        idx === pickerMealIndex ? { ...m, items: [...m.items, newItem] } : m
      )
    );
    setPickerMealIndex(null);
    setPickedFood(null);
    setFoodQuery("");
    setPickedQty("1");
  }

  async function handlePublishDiet() {
    setSavingDiet(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/doctor/patients/${patientId}/diet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: dietTitle,
          generalNotes: dietGeneralNotes,
          meals: draftMeals.map((m) => ({
            mealType: m.mealType,
            suggestedTime: m.suggestedTime,
            title: m.title,
            instructions: m.instructions,
            items: m.items.map((it) => ({
              foodId: it.foodId,
              portionId: it.portionId,
              quantity: it.quantity,
              notes: it.notes,
            })),
          })),
        }),
      });
      if (res.ok) {
        setFeedback("Nova versão da dieta programada publicada para o paciente!");
        await loadPatient(auditDate);
      }
    } finally {
      setSavingDiet(false);
    }
  }

  if (loading) return <div className="card">Carregando prontuário do paciente...</div>;

  if (error || !data) {
    return (
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="alert alert-danger">{error || "Paciente não encontrado."}</div>
        <div>
          <Link href="/medico" className="btn btn-secondary btn-sm">
            <ArrowLeft size={16} /> Voltar aos meus pacientes
          </Link>
        </div>
      </div>
    );
  }

  const { patient, checkins } = data;
  const totalDraftKcal = Math.round(
    draftMeals.reduce(
      (sum, m) => sum + m.items.reduce((s, it) => s + it.kcal, 0),
      0
    )
  );
  const totalDraftP = Math.round(
    draftMeals.reduce(
      (sum, m) => sum + m.items.reduce((s, it) => s + it.proteinG, 0),
      0
    )
  );
  const totalDraftC = Math.round(
    draftMeals.reduce(
      (sum, m) => sum + m.items.reduce((s, it) => s + it.carbsG, 0),
      0
    )
  );
  const totalDraftF = Math.round(
    draftMeals.reduce(
      (sum, m) => sum + m.items.reduce((s, it) => s + it.fatG, 0),
      0
    )
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div>
        <Link href="/medico" className="btn btn-ghost btn-sm" style={{ paddingLeft: 0, marginBottom: 8 }}>
          <ArrowLeft size={16} /> Voltar aos meus pacientes
        </Link>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <h1 className="page-title">{patient.fullName}</h1>
            <p className="page-subtitle">
              {patient.protocolName}
              {patient.currentDoseMg ? ` · Dose ${patient.currentDoseMg} mg` : ""} ·{" "}
              {patient.planName} · {patient.email}
            </p>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <span className="badge badge-brand">
              Inicial: {patient.initialWeightKg ?? "—"} kg
            </span>
            <span className="badge badge-neutral">
              Meta: {patient.targetWeightKg ?? "—"} kg
            </span>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="alert alert-success">
          <span>{feedback}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFeedback(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Abas do Prontuário */}
      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === "OVERVIEW" ? "active" : ""}`}
          onClick={() => setTab("OVERVIEW")}
        >
          <Activity size={16} /> Visão Geral & Evolução
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "CHECKINS" ? "active" : ""}`}
          onClick={() => setTab("CHECKINS")}
        >
          <ClipboardCheck size={16} /> Questionários Semanais ({checkins.length})
        </button>
        <button
          type="button"
          id="tab-doctor-diet"
          className={`tab-btn ${tab === "DIET" ? "active" : ""}`}
          onClick={() => setTab("DIET")}
        >
          <Utensils size={16} /> Metas & Dieta Programada
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "LOG" ? "active" : ""}`}
          onClick={() => setTab("LOG")}
        >
          <Calendar size={16} /> Diário Alimentar do Paciente
        </button>
      </div>

      {/* ABA 1: EVOLUÇÃO */}
      {tab === "OVERVIEW" && (
        <div className="grid-2">
          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 14 }}>
              Curva de Peso (Check-ins Semanais)
            </h2>
            {checkins.length === 0 ? (
              <p className="hint">Nenhum questionário semanal enviado ainda.</p>
            ) : (
              <div style={{ width: "100%", height: 250 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={[...checkins].reverse().map((c) => ({
                      week: c.weekKey,
                      peso: c.currentWeightKg,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e8e4dc" vertical={false} />
                    <XAxis dataKey="week" tick={{ fontSize: 12 }} />
                    <YAxis domain={["dataMin - 2", "dataMax + 2"]} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v) => [`${v} kg`, "Peso"]} />
                    <Line type="monotone" dataKey="peso" stroke="#1e4d40" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 14 }}>
              Consumo Calórico Diário vs. Meta
            </h2>
            {data.nutritionHistory.length === 0 ? (
              <p className="hint">O paciente ainda não registrou refeições no diário.</p>
            ) : (
              <div style={{ width: "100%", height: 250 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.nutritionHistory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e8e4dc" vertical={false} />
                    <XAxis
                      dataKey="logDate"
                      tickFormatter={(d) => String(d).slice(5).split("-").reverse().join("/")}
                      tick={{ fontSize: 12 }}
                    />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v) => [`${v} kcal`, "Consumido"]} />
                    {data.activeGoal && (
                      <ReferenceLine
                        y={data.activeGoal.dailyKcal}
                        stroke="#b85d3b"
                        strokeDasharray="4 4"
                      />
                    )}
                    <Bar dataKey="totalKcal" fill="#1e4d40" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ABA 2: QUESTIONÁRIOS SEMANAIS */}
      {tab === "CHECKINS" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {checkins.length === 0 ? (
            <div className="card">Este paciente ainda não enviou questionários semanais.</div>
          ) : (
            checkins.map((c) => {
              const hungerLabel =
                c.hungerControlLabel ||
                FOME_OPTIONS.find((f) => f.score === c.hungerControlScore)?.label ||
                `${c.hungerControlScore}/5`;
              const dietLabel =
                c.dietFollowLabel ||
                (c.dietAdherencePct >= 90
                  ? "Sim"
                  : c.dietAdherencePct >= 60
                  ? "Na maior parte dos dias"
                  : "Não");

              const bowelText =
                c.bowelOptions && c.bowelOptions.length > 0
                  ? c.bowelOptions
                      .map((op) => {
                        if (op === "Sem evacuar") {
                          const d = c.bowelDaysWithout ?? "__";
                          return `Fiquei sem evacuar por ${d} ${Number(d) === 1 ? "dia" : "dias"}`;
                        }
                        return op;
                      })
                      .join(" · ")
                  : "Normal";

              const sideEffectSummary: string[] = [];
              if (!c.sideEffectsNone) {
                for (const [k, v] of Object.entries(c.sideEffects || {})) {
                  if (typeof v === "number") {
                    if (v > 0) sideEffectSummary.push(`${k}: ${INTENSITY_LABELS[v] || v}`);
                  } else {
                    sideEffectSummary.push(`${k}${v ? `: ${v}` : ""}`);
                  }
                }
                if (c.sideEffectsOtherText?.trim()) {
                  sideEffectSummary.push(
                    `Outro (${c.sideEffectsOtherText.trim()})${
                      c.sideEffectsOtherIntensity ? `: ${c.sideEffectsOtherIntensity}` : ""
                    }`
                  );
                }
              }

              return (
                <article key={c.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div className="card-header" style={{ marginBottom: 0 }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <h3 style={{ fontSize: 22 }}>{c.weekKey}</h3>
                        {c.clinicalAlertLevel === "HIGH" && (
                          <span className="badge badge-danger">
                            <AlertTriangle size={12} /> Alerta Clínico
                          </span>
                        )}
                        {c.reviewedByDoctorAt ? (
                          <span className="badge badge-success">
                            <CheckCircle2 size={12} /> Revisado em {formatDateBR(c.reviewedByDoctorAt)}
                          </span>
                        ) : (
                          <span className="badge badge-warning">Pendente de revisão</span>
                        )}
                      </div>
                      <span className="hint">
                        Enviado em {formatDateTimeBR(c.submittedAt)}
                        {c.medicationDoseMg ? ` · Dose ${c.medicationDoseMg} mg` : ""}
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                      <div style={{ textAlign: "right" }}>
                        <div className="serif-title tabular" style={{ fontSize: 28 }}>
                          {c.currentWeightKg.toFixed(1).replace(".", ",")} kg
                        </div>
                        {c.weightDeltaKg !== null && (
                          <span
                            className="mono"
                            style={{
                              fontSize: 13,
                              color: c.weightDeltaKg <= 0 ? "var(--success)" : "var(--accent)",
                            }}
                          >
                            {c.weightDeltaKg > 0 ? "+" : ""}
                            {c.weightDeltaKg.toFixed(1).replace(".", ",")} kg
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          const txt = formatWeeklyCheckinPlainText({
                            dateLabel: formatDateBR(c.submittedAt),
                            weightKg: c.currentWeightKg,
                            hungerLabel,
                            dietLabel,
                            dietDifficulties: c.dietDifficulties,
                            workoutDays: c.workoutDays,
                            workoutPerformanceNotes: c.workoutPerformanceNotes,
                            waterLiters: (c.avgWaterMl / 1000).toFixed(1),
                            bowelOptions: c.bowelOptions || [],
                            bowelDaysWithout: c.bowelDaysWithout,
                            sideEffectsNone: c.sideEffectsNone,
                            sideEffectsSelected: c.sideEffects,
                            sideEffectsOtherText: c.sideEffectsOtherText,
                            sideEffectsOtherIntensity: c.sideEffectsOtherIntensity,
                            injectionSiteHadReaction: c.injectionSiteHadReaction,
                            injectionSiteNotes: c.injectionSiteNotes,
                            weekRating: c.weekRating,
                            patientQuestions: c.patientQuestions,
                          });
                          navigator.clipboard?.writeText(txt);
                          setFeedback(`Resumo de ${c.weekKey} copiado para a área de transferência.`);
                        }}
                      >
                        <Copy size={14} /> Copiar
                      </button>
                    </div>
                  </div>

                  <div className="grid-4" style={{ gap: 10 }}>
                    <div className="card-subtle" style={{ padding: 12 }}>
                      <span className="hint">2. Fome</span>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{hungerLabel}</div>
                    </div>
                    <div className="card-subtle" style={{ padding: 12 }}>
                      <span className="hint">3. Dieta</span>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{dietLabel}</div>
                    </div>
                    <div className="card-subtle" style={{ padding: 12 }}>
                      <span className="hint">4–5. Treinos · Água</span>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>
                        {c.workoutDays}d · {(c.avgWaterMl / 1000).toFixed(1).replace(".", ",")}L/dia
                      </div>
                    </div>
                    <div className="card-subtle" style={{ padding: 12 }}>
                      <span className="hint">9. Nota da semana</span>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{c.weekRating}/10</div>
                    </div>
                  </div>

                  <div style={{ fontSize: 14, display: "flex", flexDirection: "column", gap: 6 }}>
                    <div>
                      <strong>6. Intestino:</strong> {bowelText}
                      {c.bowelNotes ? ` — ${c.bowelNotes}` : ""}
                    </div>
                    <div>
                      <strong>7. Colaterais:</strong>{" "}
                      {c.sideEffectsNone || sideEffectSummary.length === 0
                        ? "Nenhum efeito relatado"
                        : sideEffectSummary.join(" · ")}
                    </div>
                    <div>
                      <strong>8. Aplicação anterior:</strong>{" "}
                      {c.injectionSiteHadReaction
                        ? `Sim, houve reação${c.injectionSiteNotes ? ` — ${c.injectionSiteNotes}` : ""}`
                        : "Não"}
                    </div>
                    {c.workoutPerformanceNotes && (
                      <div>
                        <strong>Rendimento nos treinos:</strong> {c.workoutPerformanceNotes}
                      </div>
                    )}
                    {c.dietDifficulties && (
                      <div>
                        <strong>Dificuldades na dieta:</strong> {c.dietDifficulties}
                      </div>
                    )}
                    {c.patientQuestions && (
                      <div className="alert alert-info" style={{ marginTop: 4 }}>
                        <span>
                          <strong>10. Dúvida do paciente:</strong> {c.patientQuestions}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Conduta / Nota privada do médico */}
                  <div
                    style={{
                      borderTop: "1px solid var(--border-subtle)",
                      paddingTop: 14,
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <label className="label">Anotação clínica privada do médico</label>
                    <textarea
                      className="textarea"
                      style={{ minHeight: 70 }}
                      value={notesByCheckin[c.id] || ""}
                      onChange={(e) =>
                        setNotesByCheckin((prev) => ({ ...prev, [c.id]: e.target.value }))
                      }
                      placeholder="Registre sua conduta clínica, ajuste de dose ou orientações..."
                    />
                    <div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleReviewCheckin(c.id)}
                      >
                        <CheckCircle2 size={14} /> Salvar anotação e marcar como revisado
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* ABA 3: METAS INDIVIDUAIS & DIETA PROGRAMADA */}
      {tab === "DIET" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          {/* Metas Diárias */}
          <form onSubmit={handleSaveGoals} className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div>
                <h2 className="card-title">Metas Diárias Individuais</h2>
                <p className="card-subtitle">
                  Atualiza imediatamente o Dashboard Calórico do paciente
                </p>
              </div>
            </div>

            <div className="grid-4">
              <div className="field">
                <label className="label" htmlFor="goal-kcal">Meta Calórica (kcal)</label>
                <input
                  id="goal-kcal"
                  type="number"
                  className="input"
                  required
                  value={dailyKcal}
                  onChange={(e) => setDailyKcal(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="goal-p">Proteínas (g)</label>
                <input
                  id="goal-p"
                  type="number"
                  className="input"
                  required
                  value={proteinG}
                  onChange={(e) => setProteinG(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="goal-c">Carboidratos (g)</label>
                <input
                  id="goal-c"
                  type="number"
                  className="input"
                  required
                  value={carbsG}
                  onChange={(e) => setCarbsG(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="goal-f">Gorduras (g)</label>
                <input
                  id="goal-f"
                  type="number"
                  className="input"
                  required
                  value={fatG}
                  onChange={(e) => setFatG(e.target.value)}
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label className="label" htmlFor="goal-water">Meta de Hidratação (ml/dia)</label>
                <input
                  id="goal-water"
                  type="number"
                  step={100}
                  className="input"
                  required
                  value={waterMl}
                  onChange={(e) => setWaterMl(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="goal-notes">Observações das metas</label>
                <input
                  id="goal-notes"
                  className="input"
                  value={goalNotes}
                  onChange={(e) => setGoalNotes(e.target.value)}
                  placeholder="Ex.: Priorizar proteína em todas as refeições..."
                />
              </div>
            </div>

            <div>
              <button
                type="submit"
                id="save-goals-btn"
                className="btn btn-primary"
                disabled={savingGoal}
              >
                <Save size={16} /> {savingGoal ? "Salvando..." : "Salvar metas individuais"}
              </button>
            </div>
          </form>

          {/* Construtor de Dieta Programada */}
          <section className="card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div>
                <h2 className="card-title">Programação de Dieta (Banco TACO / TBCA)</h2>
                <p className="card-subtitle">
                  {data.activeDiet
                    ? `Versão ativa atual: v${data.activeDiet.version}`
                    : "Nenhuma dieta publicada ainda"}
                </p>
              </div>
              <div style={{ textAlign: "right" }}>
                <span className="hint">Soma atual do cardápio</span>
                <div className="mono" style={{ fontWeight: 700, fontSize: 16, color: "var(--brand)" }}>
                  {totalDraftKcal} kcal · P {totalDraftP}g · C {totalDraftC}g · G {totalDraftF}g
                </div>
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label className="label">Título do Plano Alimentar</label>
                <input
                  className="input"
                  value={dietTitle}
                  onChange={(e) => setDietTitle(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="label">Orientações Gerais da Dieta</label>
                <input
                  className="input"
                  value={dietGeneralNotes}
                  onChange={(e) => setDietGeneralNotes(e.target.value)}
                  placeholder="Mastigação, substituições, horários..."
                />
              </div>
            </div>

            {draftMeals.map((meal, mealIdx) => {
              const mKcal = Math.round(meal.items.reduce((s, i) => s + i.kcal, 0));
              return (
                <div key={meal.mealType} className="meal-block">
                  <div className="meal-block-header">
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <strong>{meal.title}</strong>
                      <input
                        type="time"
                        className="input"
                        style={{ width: 105, padding: "4px 8px", fontSize: 12 }}
                        value={meal.suggestedTime}
                        onChange={(e) =>
                          setDraftMeals((prev) =>
                            prev.map((x, idx) =>
                              idx === mealIdx ? { ...x, suggestedTime: e.target.value } : x
                            )
                          )
                        }
                      />
                      <span className="mono" style={{ fontSize: 12, color: "var(--ink-secondary)" }}>
                        {mKcal} kcal
                      </span>
                    </div>

                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => {
                        setPickerMealIndex(mealIdx);
                        setPickedFood(null);
                      }}
                    >
                      <Plus size={14} /> Adicionar alimento
                    </button>
                  </div>

                  {meal.items.length === 0 ? (
                    <div style={{ padding: "12px 16px", fontSize: 13, color: "var(--ink-muted)" }}>
                      Sem alimentos programados nesta refeição.
                    </div>
                  ) : (
                    meal.items.map((item, itemIdx) => (
                      <div key={`${item.foodId}-${itemIdx}`} className="meal-item-row">
                        <div>
                          <strong style={{ fontSize: 14 }}>{item.foodName}</strong>
                          <div className="hint">
                            {item.quantity}x {item.portionLabel}
                          </div>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <span className="mono" style={{ fontSize: 13 }}>
                            {Math.round(item.kcal)} kcal · P {item.proteinG}g
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: 5 }}
                            onClick={() =>
                              setDraftMeals((prev) =>
                                prev.map((x, idx) =>
                                  idx === mealIdx
                                    ? {
                                        ...x,
                                        items: x.items.filter((_, j) => j !== itemIdx),
                                      }
                                    : x
                                )
                              )
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              );
            })}

            <div>
              <button
                type="button"
                id="publish-diet-btn"
                className="btn btn-primary btn-lg"
                disabled={savingDiet}
                onClick={handlePublishDiet}
              >
                <Save size={16} />
                {savingDiet
                  ? "Publicando dieta..."
                  : "Publicar dieta programada para o paciente"}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ABA 4: AUDITORIA DO DIÁRIO ALIMENTAR REAL DO PACIENTE */}
      {tab === "LOG" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <label className="label" htmlFor="doctor-audit-date">
              Data do diário:
            </label>
            <input
              id="doctor-audit-date"
              type="date"
              className="input"
              style={{ width: 170 }}
              value={auditDate}
              onChange={(e) => setAuditDate(e.target.value)}
            />
          </div>

          {!data.selectedDayLog ? (
            <div className="card">
              Nenhum registro alimentar lançado pelo paciente em{" "}
              {auditDate.split("-").reverse().join("/")}.
            </div>
          ) : (
            <>
              <div className="grid-4">
                <div className="stat-card">
                  <span className="stat-label">Calorias Consumidas</span>
                  <span className="stat-value tabular">
                    {Math.round(data.selectedDayLog.totalKcal)} /{" "}
                    {data.selectedDayLog.goalKcalSnapshot}
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Proteína</span>
                  <span className="stat-value tabular">
                    {Math.round(data.selectedDayLog.totalProteinG)}g /{" "}
                    {data.selectedDayLog.goalProteinSnapshot}g
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Carbo / Gordura</span>
                  <span className="stat-value tabular" style={{ fontSize: 22 }}>
                    {Math.round(data.selectedDayLog.totalCarbsG)}g /{" "}
                    {Math.round(data.selectedDayLog.totalFatG)}g
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Hidratação</span>
                  <span className="stat-value tabular">
                    {(data.selectedDayLog.totalWaterMl / 1000).toFixed(2)}L
                  </span>
                </div>
              </div>

              {data.selectedDayLog.meals.map((meal) => (
                <article key={meal.id} className="meal-block">
                  <div className="meal-block-header">
                    <strong>
                      {MEAL_TYPE_LABELS[meal.mealType] || meal.mealType}
                      {meal.loggedTime ? ` · ${meal.loggedTime}` : ""}
                    </strong>
                    {meal.status === "SKIPPED" ? (
                      <span className="badge badge-warning">Pulou esta refeição</span>
                    ) : (
                      <span className="mono" style={{ fontSize: 13 }}>
                        {Math.round(meal.items.reduce((s, i) => s + i.kcal, 0))} kcal
                      </span>
                    )}
                  </div>
                  {meal.items.length === 0 ? (
                    <div style={{ padding: "12px 16px", fontSize: 13, color: "var(--ink-muted)" }}>
                      Sem itens lançados.
                    </div>
                  ) : (
                    meal.items.map((it) => (
                      <div key={it.id} className="meal-item-row">
                        <div>
                          <strong>{it.foodNameSnapshot}</strong>
                          <div className="hint">
                            {it.quantity}x {it.portionLabelSnapshot}
                          </div>
                        </div>
                        <span className="mono" style={{ fontSize: 13 }}>
                          {Math.round(it.kcal)} kcal · P {it.proteinG}g
                        </span>
                      </div>
                    ))
                  )}
                </article>
              ))}
            </>
          )}
        </div>
      )}

      {/* Modal Selecionar Alimento para Dieta Programada */}
      {pickerMealIndex !== null && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPickerMealIndex(null);
          }}
        >
          <div className="modal-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <h2 className="card-title">
                Inserir alimento em {draftMeals[pickerMealIndex]?.title}
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setPickerMealIndex(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ position: "relative" }}>
              <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--ink-muted)" }} />
              <input
                className="input"
                style={{ paddingLeft: 34 }}
                placeholder="Pesquisar na tabela TACO/TBCA..."
                value={foodQuery}
                onChange={(e) => setFoodQuery(e.target.value)}
                autoFocus
              />
            </div>

            <div
              style={{
                maxHeight: 200,
                overflowY: "auto",
                border: "1px solid var(--border-subtle)",
                borderRadius: "var(--radius-sm)",
              }}
            >
              {foodResults.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setPickedFood(f);
                    const def = f.portions.find((p) => p.isDefault) || f.portions[0];
                    setPickedPortionId(def?.id || "");
                    setPickedQty("1");
                  }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "9px 12px",
                    border: "none",
                    borderBottom: "1px solid var(--border-subtle)",
                    background:
                      pickedFood?.id === f.id ? "var(--brand-soft)" : "var(--bg-surface)",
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
                      {f.category}
                      {f.source ? ` · ${f.source}` : ""}
                    </div>
                  </div>
                  <span className="mono" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                    {f.kcalPer100g} kcal/100{f.baseUnit || "g"}
                  </span>
                </button>
              ))}
            </div>

            {pickedFood && (
              <form
                onSubmit={handleConfirmAddFoodToDiet}
                className="card-subtle"
                style={{ display: "flex", flexDirection: "column", gap: 12 }}
              >
                <strong>{pickedFood.name}</strong>
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label className="label">Medida caseira</label>
                    <select
                      className="select"
                      value={pickedPortionId}
                      onChange={(e) => setPickedPortionId(e.target.value)}
                    >
                      {pickedFood.portions.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="label">Quantidade</label>
                    <input
                      type="number"
                      step="any"
                      min="0.1"
                      className="input"
                      value={pickedQty}
                      onChange={(e) => setPickedQty(e.target.value)}
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary btn-sm">
                  Inserir na refeição
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
