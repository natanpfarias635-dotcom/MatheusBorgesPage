"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  History,
  Mail,
  RotateCcw,
  Send,
} from "lucide-react";
import {
  COLATERAIS_LIST,
  COLATERAL_INTENSIDADES,
  DIETA_OPTIONS,
  FOME_OPTIONS,
  INTENSITY_LABELS,
  INTESTINO_OPTIONS,
  REACAO_APLICACAO_TAGS,
  WATER_LITER_SHORTCUTS,
  formatWeeklyCheckinPlainText,
} from "@/lib/constants";
import { formatDateBR, formatDateTimeBR, getTodayIsoDate } from "@/lib/week";

interface CheckinItem {
  id: string;
  weekKey: string;
  submittedAt: string;
  currentWeightKg: number;
  weightDeltaKg: number | null;
  medicationDoseMg: number | null;
  hungerControlScore: number;
  hungerControlLabel: string;
  dietAdherencePct: number;
  dietFollowLabel: string;
  dietDifficulties: string | null;
  workoutDays: number;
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
}

interface CheckinsPayload {
  currentWeek: {
    weekKey: string;
    label: string;
    alreadySubmitted: boolean;
  };
  protocol: {
    protocolName: string;
    currentDoseMg: number | null;
  } | null;
  doctor: {
    fullName: string;
    crm: string;
    email: string;
  } | null;
  history: CheckinItem[];
}

interface DraftState {
  currentWeightKg: string;
  medicationDoseMg: string;
  lastInjectionDate: string;
  hungerControlLabel: string;
  dietFollowLabel: string;
  dietDifficulties: string;
  workoutDays: number | "";
  workoutPerformanceNotes: string;
  waterLiters: string;
  bowelOptions: string[];
  bowelDaysWithout: string;
  sideEffectsNone: boolean;
  sideEffectsSelected: Record<string, "" | "Leve" | "Moderada" | "Intensa">;
  sideEffectsOtherActive: boolean;
  sideEffectsOtherText: string;
  sideEffectsOtherIntensity: "" | "Leve" | "Moderada" | "Intensa";
  injectionSiteHadReaction: "" | "Não" | "Sim";
  injectionSiteNotes: string;
  weekRating: number | null;
  patientQuestions: string;
}

const DRAFT_STORAGE_KEY = "mb_mounjaro_weekly_draft_v2";

function createDefaultDraft(): DraftState {
  return {
    currentWeightKg: "",
    medicationDoseMg: "",
    lastInjectionDate: "",
    hungerControlLabel: "",
    dietFollowLabel: "",
    dietDifficulties: "",
    workoutDays: "",
    workoutPerformanceNotes: "",
    waterLiters: "",
    bowelOptions: [],
    bowelDaysWithout: "",
    sideEffectsNone: false,
    sideEffectsSelected: {},
    sideEffectsOtherActive: false,
    sideEffectsOtherText: "",
    sideEffectsOtherIntensity: "",
    injectionSiteHadReaction: "",
    injectionSiteNotes: "",
    weekRating: null,
    patientQuestions: "",
  };
}

function summarizeSideEffects(item: CheckinItem): string {
  if (item.sideEffectsNone) return "Nenhum";
  const list: string[] = [];
  for (const [key, val] of Object.entries(item.sideEffects || {})) {
    if (typeof val === "number") {
      if (val > 0) list.push(`${key} (${INTENSITY_LABELS[val] || val})`);
    } else {
      list.push(`${key}${val ? ` (${val})` : ""}`);
    }
  }
  if (item.sideEffectsOtherText?.trim()) {
    list.push(
      `Outro: ${item.sideEffectsOtherText.trim()}${
        item.sideEffectsOtherIntensity ? ` (${item.sideEffectsOtherIntensity})` : ""
      }`
    );
  }
  return list.length > 0 ? list.join(" · ") : "Nenhum";
}

function summarizeBowel(item: CheckinItem): string {
  if (!item.bowelOptions || item.bowelOptions.length === 0) return "Normal";
  return item.bowelOptions
    .map((op) => {
      if (op === "Sem evacuar") {
        const d = item.bowelDaysWithout ?? "__";
        return `Fiquei sem evacuar por ${d} ${Number(d) === 1 ? "dia" : "dias"}`;
      }
      return op;
    })
    .join(" · ");
}

export default function PatientWeeklyCheckinPage() {
  const [payload, setPayload] = useState<CheckinsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"FORM" | "HISTORY">("FORM");
  const [draft, setDraft] = useState<DraftState>(createDefaultDraft);
  const [draftLoaded, setDraftLoaded] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const [automationResult, setAutomationResult] = useState<{
    doctorName: string | null;
    doctorEmail: string | null;
    notificationCreated: boolean;
    emailStatus: string;
    alertLevel: string;
  } | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch("/api/patient/checkins");
      const data = (await res.json()) as CheckinsPayload;
      setPayload(data);

      // Restaura rascunho local ou preenche dose padrão do protocolo
      let restored = createDefaultDraft();
      try {
        const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) {
          restored = { ...restored, ...JSON.parse(raw) };
        }
      } catch {
        // ignore storage errors
      }
      if (!restored.medicationDoseMg && data.protocol?.currentDoseMg) {
        restored.medicationDoseMg = String(data.protocol.currentDoseMg);
      }
      setDraft(restored);
      setDraftLoaded(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // Auto-save rascunho no localStorage
  useEffect(() => {
    if (!draftLoaded) return;
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [draft, draftLoaded]);

  // Progresso das 10 perguntas (idêntico à lógica da página base)
  const completedCount = useMemo(() => {
    let count = 0;
    if (draft.currentWeightKg !== "") count++;
    if (draft.hungerControlLabel) count++;
    if (draft.dietFollowLabel) count++;
    if (draft.workoutDays !== "") count++;
    if (draft.waterLiters !== "") count++;
    if (draft.bowelOptions.length > 0) count++;
    const hasColat =
      draft.sideEffectsNone ||
      Object.keys(draft.sideEffectsSelected).length > 0 ||
      (draft.sideEffectsOtherActive && draft.sideEffectsOtherText.trim() !== "");
    if (hasColat) count++;
    if (draft.injectionSiteHadReaction !== "") count++;
    if (draft.weekRating !== null) count++;
    if (draft.patientQuestions.trim() !== "") count++;
    return count;
  }, [draft]);

  function toggleBowelOption(id: string) {
    setDraft((prev) => {
      const cur = new Set(prev.bowelOptions);
      let days = prev.bowelDaysWithout;
      if (id === "Normal") {
        if (cur.has("Normal")) {
          cur.delete("Normal");
        } else {
          cur.clear();
          cur.add("Normal");
          days = "";
        }
      } else {
        cur.delete("Normal");
        if (cur.has(id)) {
          cur.delete(id);
          if (id === "Sem evacuar") days = "";
        } else {
          cur.add(id);
        }
      }
      return { ...prev, bowelOptions: Array.from(cur), bowelDaysWithout: days };
    });
  }

  function toggleSideEffectNone() {
    setDraft((prev) => {
      const next = !prev.sideEffectsNone;
      return {
        ...prev,
        sideEffectsNone: next,
        ...(next
          ? {
              sideEffectsSelected: {},
              sideEffectsOtherActive: false,
              sideEffectsOtherText: "",
              sideEffectsOtherIntensity: "",
            }
          : {}),
      };
    });
  }

  function toggleSideEffectSymptom(sym: string) {
    setDraft((prev) => {
      const nextMap = { ...prev.sideEffectsSelected };
      if (Object.prototype.hasOwnProperty.call(nextMap, sym)) {
        delete nextMap[sym];
      } else {
        nextMap[sym] = "";
      }
      return {
        ...prev,
        sideEffectsNone: false,
        sideEffectsSelected: nextMap,
      };
    });
  }

  function setSymptomIntensity(
    sym: string,
    val: "Leve" | "Moderada" | "Intensa"
  ) {
    setDraft((prev) => ({
      ...prev,
      sideEffectsSelected: {
        ...prev.sideEffectsSelected,
        [sym]: prev.sideEffectsSelected[sym] === val ? "" : val,
      },
    }));
  }

  function appendInjectionTag(tag: string) {
    setDraft((prev) => {
      const cur = prev.injectionSiteNotes.trim();
      if (!cur) return { ...prev, injectionSiteNotes: tag };
      if (cur.toLowerCase().includes(tag.toLowerCase())) return prev;
      return { ...prev, injectionSiteNotes: `${cur}, ${tag.toLowerCase()}` };
    });
  }

  async function copyDraftText() {
    const text = formatWeeklyCheckinPlainText({
      dateLabel: formatDateBR(getTodayIsoDate()),
      weightKg: draft.currentWeightKg,
      hungerLabel: draft.hungerControlLabel,
      dietLabel: draft.dietFollowLabel,
      dietDifficulties: draft.dietDifficulties,
      workoutDays: draft.workoutDays,
      workoutPerformanceNotes: draft.workoutPerformanceNotes,
      waterLiters: draft.waterLiters,
      bowelOptions: draft.bowelOptions,
      bowelDaysWithout: draft.bowelDaysWithout,
      sideEffectsNone: draft.sideEffectsNone,
      sideEffectsSelected: draft.sideEffectsSelected,
      sideEffectsOtherText: draft.sideEffectsOtherActive ? draft.sideEffectsOtherText : null,
      sideEffectsOtherIntensity: draft.sideEffectsOtherActive
        ? draft.sideEffectsOtherIntensity
        : null,
      injectionSiteHadReaction: draft.injectionSiteHadReaction === "Sim",
      injectionSiteNotes: draft.injectionSiteNotes,
      weekRating: draft.weekRating,
      patientQuestions: draft.patientQuestions,
    });
    try {
      await navigator.clipboard.writeText(text);
      showToast("Respostas formatadas copiadas!");
    } catch {
      showToast("Não foi possível copiar automaticamente.");
    }
  }

  async function copyHistoryItem(item: CheckinItem) {
    const text = formatWeeklyCheckinPlainText({
      dateLabel: formatDateBR(item.submittedAt),
      weightKg: item.currentWeightKg,
      hungerLabel: item.hungerControlLabel,
      dietLabel: item.dietFollowLabel,
      dietDifficulties: item.dietDifficulties,
      workoutDays: item.workoutDays,
      workoutPerformanceNotes: item.workoutPerformanceNotes,
      waterLiters: (item.avgWaterMl / 1000).toFixed(1),
      bowelOptions: item.bowelOptions,
      bowelDaysWithout: item.bowelDaysWithout,
      sideEffectsNone: item.sideEffectsNone,
      sideEffectsSelected: item.sideEffects,
      sideEffectsOtherText: item.sideEffectsOtherText,
      sideEffectsOtherIntensity: item.sideEffectsOtherIntensity,
      injectionSiteHadReaction: item.injectionSiteHadReaction,
      injectionSiteNotes: item.injectionSiteNotes,
      weekRating: item.weekRating,
      patientQuestions: item.patientQuestions,
    });
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Resumo de ${item.weekKey} copiado!`);
    } catch {
      showToast("Não foi possível copiar automaticamente.");
    }
  }

  function handleClearForm() {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3500);
      return;
    }
    setConfirmClear(false);
    const fresh = createDefaultDraft();
    if (payload?.protocol?.currentDoseMg) {
      fresh.medicationDoseMg = String(payload.protocol.currentDoseMg);
    }
    setDraft(fresh);
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    showToast("Campos do questionário limpos.");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    // Validação amigável dos itens obrigatórios antes de enviar
    if (!draft.currentWeightKg) {
      setError("1. Informe seu peso atual em kg.");
      return;
    }
    if (!draft.hungerControlLabel) {
      setError("2. Selecione como foi sua fome durante a semana.");
      return;
    }
    if (!draft.dietFollowLabel) {
      setError("3. Selecione se conseguiu seguir o planejamento alimentar.");
      return;
    }
    if (draft.workoutDays === "") {
      setError("4. Selecione quantos dias você treinou nesta semana.");
      return;
    }
    if (draft.waterLiters === "") {
      setError("5. Informe a média de litros de água por dia.");
      return;
    }
    if (draft.bowelOptions.length === 0) {
      setError("6. Selecione como está o funcionamento do intestino.");
      return;
    }
    const hasColatSelection =
      draft.sideEffectsNone ||
      Object.keys(draft.sideEffectsSelected).length > 0 ||
      (draft.sideEffectsOtherActive && draft.sideEffectsOtherText.trim() !== "");
    if (!hasColatSelection) {
      setError("7. Marque 'Nenhum' ou os efeitos colaterais apresentados.");
      return;
    }
    if (draft.injectionSiteHadReaction === "") {
      setError("8. Informe se houve alguma reação no local da aplicação.");
      return;
    }
    if (draft.weekRating === null) {
      setError("9. Selecione uma nota de 0 a 10 para avaliar sua semana.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/patient/checkins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentWeightKg: Number(draft.currentWeightKg),
          medicationDoseMg: draft.medicationDoseMg ? Number(draft.medicationDoseMg) : null,
          lastInjectionDate: draft.lastInjectionDate || null,
          hungerControlLabel: draft.hungerControlLabel,
          dietFollowLabel: draft.dietFollowLabel,
          dietDifficulties: draft.dietDifficulties,
          workoutDays: Number(draft.workoutDays),
          workoutPerformanceNotes: draft.workoutPerformanceNotes,
          waterLiters: Number(draft.waterLiters),
          bowelOptions: draft.bowelOptions,
          bowelDaysWithout: draft.bowelDaysWithout
            ? Number(draft.bowelDaysWithout)
            : null,
          sideEffectsNone: draft.sideEffectsNone,
          sideEffectsSelected: draft.sideEffectsSelected,
          sideEffectsOtherText: draft.sideEffectsOtherActive
            ? draft.sideEffectsOtherText
            : null,
          sideEffectsOtherIntensity: draft.sideEffectsOtherActive
            ? draft.sideEffectsOtherIntensity
            : null,
          injectionSiteHadReaction: draft.injectionSiteHadReaction === "Sim",
          injectionSiteNotes: draft.injectionSiteNotes,
          weekRating: draft.weekRating,
          patientQuestions: draft.patientQuestions,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível enviar o questionário.");
        return;
      }

      try {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      setAutomationResult(data.automation);
      await loadData();
    } catch {
      setError("Erro de conexão ao enviar o questionário.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || !payload) {
    return <div className="card">Carregando questionário semanal...</div>;
  }

  const selectedSymptomNames = draft.sideEffectsNone
    ? []
    : Object.keys(draft.sideEffectsSelected);
  const showIntensityBox =
    selectedSymptomNames.length > 0 ||
    (!draft.sideEffectsNone && draft.sideEffectsOtherActive);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 860 }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Acompanhamento Semanal — Mounjaro</h1>
          <p className="page-subtitle">
            {payload.currentWeek.label} · {payload.protocol?.protocolName}
          </p>
        </div>

        <span
          className={`badge ${
            payload.currentWeek.alreadySubmitted ? "badge-success" : "badge-warning"
          }`}
          style={{ padding: "7px 14px", fontSize: 13 }}
        >
          {payload.currentWeek.alreadySubmitted
            ? "Status da semana: Enviado"
            : "Status da semana: Pendente"}
        </span>
      </div>

      {toast && <div className="alert alert-success">{toast}</div>}

      {/* Confirmação das 2 Automações Obrigatórias */}
      {automationResult && (
        <div className="alert alert-success" style={{ flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <CheckCircle2 size={20} />
            <strong>Questionário semanal enviado com sucesso!</strong>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 13 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Mail size={15} /> E-mail formatado enviado para{" "}
              <strong>{automationResult.doctorEmail || "médico vinculado"}</strong>
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Bell size={15} /> Alerta criado no dashboard de{" "}
              <strong>{automationResult.doctorName || "seu médico"}</strong>
            </span>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === "FORM" ? "active" : ""}`}
          onClick={() => setActiveTab("FORM")}
        >
          <ClipboardCheck size={16} /> Questionário ({completedCount}/10)
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "HISTORY" ? "active" : ""}`}
          onClick={() => setActiveTab("HISTORY")}
        >
          <History size={16} /> Histórico ({payload.history.length})
        </button>
      </div>

      {activeTab === "FORM" ? (
        payload.currentWeek.alreadySubmitted ? (
          <div className="card" style={{ textAlign: "center", padding: "40px 24px" }}>
            <CheckCircle2 size={42} style={{ color: "var(--success)", margin: "0 auto 14px" }} />
            <h2 style={{ fontSize: 26, marginBottom: 8 }}>
              Você já concluiu o acompanhamento desta semana!
            </h2>
            <p style={{ maxWidth: 520, margin: "0 auto 20px", color: "var(--ink-secondary)" }}>
              O ciclo atual ({payload.currentWeek.weekKey}) já foi enviado para{" "}
              <strong>{payload.doctor?.fullName || "seu médico"}</strong>. Um novo questionário
              abre automaticamente na próxima semana.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setActiveTab("HISTORY")}
            >
              Ver histórico de respostas
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {/* Barra de Progresso + Rascunho Automático */}
            <div className="card" style={{ padding: "16px 20px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  marginBottom: 8,
                }}
              >
                <span style={{ fontSize: 13, color: "var(--ink-secondary)" }}>
                  Progresso do questionário ·{" "}
                  <strong className="mono">{completedCount} de 10 respondidas</strong>
                </span>
                <span className="badge badge-brand">Rascunho automático ativo</span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${(completedCount / 10) * 100}%` }}
                />
              </div>
            </div>

            {error && <div className="alert alert-danger">{error}</div>}

            {/* 1. Peso atual + dados opcionais da aplicação */}
            <section className="card">
              <h2 className="card-title" style={{ marginBottom: 4 }}>
                1. Peso atual
              </h2>
              <p className="card-subtitle" style={{ marginBottom: 14 }}>
                Informe seu peso desta semana em quilogramas.
              </p>
              <div className="grid-3">
                <div className="field">
                  <label className="label" htmlFor="chk-weight">
                    Peso atual (kg) *
                  </label>
                  <input
                    id="chk-weight"
                    type="number"
                    step="0.1"
                    min="20"
                    max="400"
                    required
                    className="input"
                    value={draft.currentWeightKg}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, currentWeightKg: e.target.value }))
                    }
                    placeholder="Ex: 84.5"
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="chk-dose">
                    Dose atual do protocolo (opcional)
                  </label>
                  <select
                    id="chk-dose"
                    className="select"
                    value={draft.medicationDoseMg}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, medicationDoseMg: e.target.value }))
                    }
                  >
                    <option value="">Sem medicação / manter atual</option>
                    <option value="2.5">2,5 mg (Mounjaro)</option>
                    <option value="5">5,0 mg (Mounjaro)</option>
                    <option value="7.5">7,5 mg (Mounjaro)</option>
                    <option value="10">10,0 mg (Mounjaro)</option>
                    <option value="12.5">12,5 mg (Mounjaro)</option>
                    <option value="15">15,0 mg (Mounjaro)</option>
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="chk-inj-date">
                    Última aplicação (opcional)
                  </label>
                  <input
                    id="chk-inj-date"
                    type="date"
                    className="input"
                    value={draft.lastInjectionDate}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, lastInjectionDate: e.target.value }))
                    }
                  />
                </div>
              </div>
            </section>

            {/* 2. Como foi sua fome durante a semana? */}
            <section className="card">
              <h2 className="card-title" style={{ marginBottom: 14 }}>
                2. Como foi sua fome durante a semana?
              </h2>
              <div className="grid-2" style={{ gap: 10 }}>
                {FOME_OPTIONS.map((opt) => {
                  const active = draft.hungerControlLabel === opt.label;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      className={`scale-pill ${active ? "active" : ""}`}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "11px 14px",
                        textAlign: "left",
                      }}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          hungerControlLabel:
                            p.hungerControlLabel === opt.label ? "" : opt.label,
                        }))
                      }
                    >
                      <span>{opt.label}</span>
                      {active && <Check size={16} />}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Dieta */}
            <section className="card">
              <h2 className="card-title" style={{ marginBottom: 4 }}>
                3. Dieta
              </h2>
              <p className="card-subtitle" style={{ marginBottom: 14 }}>
                Você conseguiu seguir o planejamento alimentar?
              </p>
              <div className="scale-group" style={{ marginBottom: 16 }}>
                {DIETA_OPTIONS.map((opt) => {
                  const active = draft.dietFollowLabel === opt.label;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      className={`scale-pill ${active ? "active" : ""}`}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          dietFollowLabel:
                            p.dietFollowLabel === opt.label ? "" : opt.label,
                        }))
                      }
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <div className="field">
                <label className="label" htmlFor="chk-diet-reason">
                  Se houve dificuldade, conte o motivo:
                </label>
                <textarea
                  id="chk-diet-reason"
                  className="textarea"
                  style={{ minHeight: 72 }}
                  value={draft.dietDifficulties}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, dietDifficulties: e.target.value }))
                  }
                  placeholder="Ex: Saí da rotina no fim de semana, correria no trabalho, eventos sociais..."
                />
              </div>
            </section>

            {/* 4. Treinos */}
            <section className="card">
              <h2 className="card-title" style={{ marginBottom: 4 }}>
                4. Treinos
              </h2>
              <p className="card-subtitle" style={{ marginBottom: 14 }}>
                Quantos dias você treinou nesta semana?
              </p>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  marginBottom: 16,
                }}
              >
                {[0, 1, 2, 3, 4, 5, 6, 7].map((d) => {
                  const active = draft.workoutDays === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      className={`scale-pill ${active ? "active" : ""}`}
                      style={{ width: 42, height: 42, padding: 0 }}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          workoutDays: p.workoutDays === d ? "" : d,
                        }))
                      }
                    >
                      {d}
                    </button>
                  );
                })}
                <span className="hint" style={{ marginLeft: 6, fontSize: 13 }}>
                  {draft.workoutDays !== ""
                    ? `${draft.workoutDays} ${draft.workoutDays === 1 ? "dia" : "dias"}`
                    : "selecione"}
                </span>
              </div>

              <div className="field">
                <label className="label" htmlFor="chk-workout-notes">
                  Como foi seu rendimento?
                </label>
                <textarea
                  id="chk-workout-notes"
                  className="textarea"
                  style={{ minHeight: 72 }}
                  value={draft.workoutPerformanceNotes}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      workoutPerformanceNotes: e.target.value,
                    }))
                  }
                  placeholder="Ex: Bom rendimento, disposição alta, senti um pouco mais de fadiga..."
                />
              </div>
            </section>

            {/* 5. Hidratação */}
            <section className="card">
              <h2 className="card-title" style={{ marginBottom: 4 }}>
                5. Hidratação
              </h2>
              <p className="card-subtitle" style={{ marginBottom: 14 }}>
                Em média, quantos litros de água você tomou por dia?
              </p>
              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, width: 155 }}>
                  <input
                    id="chk-water-liters"
                    type="number"
                    step="0.1"
                    min="0"
                    max="15"
                    className="input"
                    value={draft.waterLiters}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, waterLiters: e.target.value }))
                    }
                    placeholder="Ex: 2.5"
                  />
                  <strong style={{ color: "var(--ink-secondary)" }}>L</strong>
                </div>

                <div className="scale-group">
                  {WATER_LITER_SHORTCUTS.map((val) => {
                    const active = String(draft.waterLiters) === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        className={`scale-pill ${active ? "active" : ""}`}
                        onClick={() => setDraft((p) => ({ ...p, waterLiters: val }))}
                      >
                        {val.replace(".", ",")} L
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 6. Intestino */}
            <section className="card">
              <h2 className="card-title" style={{ marginBottom: 4 }}>
                6. Intestino
              </h2>
              <p className="card-subtitle" style={{ marginBottom: 14 }}>
                Como estão as fezes? (pode marcar mais de uma opção se necessário)
              </p>

              <div className="scale-group" style={{ marginBottom: 14 }}>
                {INTESTINO_OPTIONS.map((opt) => {
                  const active = draft.bowelOptions.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className={`scale-pill ${active ? "active" : ""}`}
                      onClick={() => toggleBowelOption(opt.id)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div
                className="card-subtle"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 14px",
                  opacity: draft.bowelOptions.includes("Sem evacuar") ? 1 : 0.65,
                }}
              >
                <label htmlFor="chk-bowel-days" style={{ fontSize: 14 }}>
                  Fiquei sem evacuar por
                </label>
                <input
                  id="chk-bowel-days"
                  type="number"
                  min="1"
                  max="30"
                  className="input"
                  style={{ width: 72, textAlign: "center", padding: "6px 8px" }}
                  value={draft.bowelDaysWithout}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft((p) => {
                      const nextOps = new Set(p.bowelOptions);
                      if (val) {
                        nextOps.delete("Normal");
                        nextOps.add("Sem evacuar");
                      }
                      return {
                        ...p,
                        bowelDaysWithout: val,
                        bowelOptions: Array.from(nextOps),
                      };
                    });
                  }}
                  placeholder="__"
                />
                <span style={{ fontSize: 14, color: "var(--ink-secondary)" }}>dias</span>
              </div>
            </section>

            {/* 7. Colaterais */}
            <section className="card">
              <h2 className="card-title" style={{ marginBottom: 4 }}>
                7. Colaterais
              </h2>
              <p className="card-subtitle" style={{ marginBottom: 14 }}>
                Você apresentou algum destes sintomas? (pode marcar mais de um)
              </p>

              <div className="scale-group">
                <button
                  type="button"
                  id="chk-colat-nenhum"
                  className={`scale-pill ${draft.sideEffectsNone ? "active" : ""}`}
                  onClick={toggleSideEffectNone}
                >
                  Nenhum
                </button>

                {COLATERAIS_LIST.map((sym) => {
                  const active =
                    !draft.sideEffectsNone &&
                    Object.prototype.hasOwnProperty.call(
                      draft.sideEffectsSelected,
                      sym
                    );
                  return (
                    <button
                      key={sym}
                      type="button"
                      className={`scale-pill ${active ? "active" : ""}`}
                      onClick={() => toggleSideEffectSymptom(sym)}
                    >
                      {sym}
                    </button>
                  );
                })}

                <button
                  type="button"
                  className={`scale-pill ${
                    !draft.sideEffectsNone && draft.sideEffectsOtherActive
                      ? "active"
                      : ""
                  }`}
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      sideEffectsNone: false,
                      sideEffectsOtherActive: !p.sideEffectsOtherActive,
                      ...(p.sideEffectsOtherActive
                        ? { sideEffectsOtherText: "", sideEffectsOtherIntensity: "" }
                        : {}),
                    }))
                  }
                >
                  Outro
                </button>
              </div>

              {!draft.sideEffectsNone && draft.sideEffectsOtherActive && (
                <div className="field" style={{ marginTop: 14, maxWidth: 440 }}>
                  <label className="label" htmlFor="chk-colat-outro">
                    Qual outro sintoma você apresentou?
                  </label>
                  <input
                    id="chk-colat-outro"
                    className="input"
                    value={draft.sideEffectsOtherText}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        sideEffectsOtherText: e.target.value,
                      }))
                    }
                    placeholder="Descreva o sintoma..."
                  />
                </div>
              )}

              {showIntensityBox && (
                <div
                  className="card-subtle"
                  style={{
                    marginTop: 16,
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <strong style={{ fontSize: 13 }}>
                    Informe a intensidade de cada sintoma apresentado:
                  </strong>

                  {selectedSymptomNames.map((sym) => {
                    const cur = draft.sideEffectsSelected[sym] || "";
                    return (
                      <div
                        key={sym}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: 10,
                        }}
                      >
                        <span style={{ fontWeight: 600, fontSize: 14 }}>{sym}</span>
                        <div className="scale-group">
                          {COLATERAL_INTENSIDADES.map((lvl) => {
                            const activeClass =
                              cur !== lvl
                                ? ""
                                : lvl === "Intensa"
                                ? "active-danger"
                                : lvl === "Moderada"
                                ? "active-warn"
                                : "active";
                            return (
                              <button
                                key={lvl}
                                type="button"
                                className={`scale-pill ${activeClass}`}
                                style={{ padding: "6px 12px", fontSize: 12 }}
                                onClick={() => setSymptomIntensity(sym, lvl)}
                              >
                                {lvl}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {!draft.sideEffectsNone && draft.sideEffectsOtherActive && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 10,
                      }}
                    >
                      <span style={{ fontWeight: 600, fontSize: 14 }}>
                        {draft.sideEffectsOtherText.trim() || "Outro sintoma"}
                      </span>
                      <div className="scale-group">
                        {COLATERAL_INTENSIDADES.map((lvl) => {
                          const cur = draft.sideEffectsOtherIntensity;
                          const activeClass =
                            cur !== lvl
                              ? ""
                              : lvl === "Intensa"
                              ? "active-danger"
                              : lvl === "Moderada"
                              ? "active-warn"
                              : "active";
                          return (
                            <button
                              key={lvl}
                              type="button"
                              className={`scale-pill ${activeClass}`}
                              style={{ padding: "6px 12px", fontSize: 12 }}
                              onClick={() =>
                                setDraft((p) => ({
                                  ...p,
                                  sideEffectsOtherIntensity:
                                    p.sideEffectsOtherIntensity === lvl ? "" : lvl,
                                }))
                              }
                            >
                              {lvl}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 8. Aplicação anterior */}
            <section className="card">
              <h2 className="card-title" style={{ marginBottom: 4 }}>
                8. Aplicação anterior
              </h2>
              <p className="card-subtitle" style={{ marginBottom: 14 }}>
                Houve alguma reação no local da aplicação (dor, vermelhidão, caroço ou coceira)?
              </p>

              <div className="scale-group">
                {(["Não", "Sim"] as const).map((opt) => {
                  const active = draft.injectionSiteHadReaction === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      className={`scale-pill ${active ? "active" : ""}`}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          injectionSiteHadReaction:
                            p.injectionSiteHadReaction === opt ? "" : opt,
                          ...(opt !== "Sim" ? { injectionSiteNotes: "" } : {}),
                        }))
                      }
                    >
                      {opt === "Sim" ? "Sim, houve reação" : "Não"}
                    </button>
                  );
                })}
              </div>

              {draft.injectionSiteHadReaction === "Sim" && (
                <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <span className="hint">Atalhos rápidos:</span>
                    {REACAO_APLICACAO_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        className="reaction-btn"
                        onClick={() => appendInjectionTag(tag)}
                      >
                        + {tag}
                      </button>
                    ))}
                  </div>
                  <input
                    id="chk-injection-notes"
                    className="input"
                    value={draft.injectionSiteNotes}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, injectionSiteNotes: e.target.value }))
                    }
                    placeholder="Qual reação? Ex: leve vermelhidão e coceira no dia seguinte"
                  />
                </div>
              )}
            </section>

            {/* 9. Nota da semana */}
            <section className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  marginBottom: 14,
                }}
              >
                <div>
                  <h2 className="card-title" style={{ marginBottom: 4 }}>
                    9. Como você avalia sua semana?
                  </h2>
                  <p className="card-subtitle" style={{ margin: 0 }}>
                    De 0 a 10, quanto você acredita que conseguiu seguir o tratamento?
                  </p>
                </div>
                <span className="badge badge-brand mono" style={{ fontSize: 14, padding: "6px 12px" }}>
                  Nota: {draft.weekRating !== null ? `${draft.weekRating}/10` : "--/10"}
                </span>
              </div>

              <div className="scale-group">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`scale-pill ${draft.weekRating === n ? "active" : ""}`}
                    style={{ minWidth: 42 }}
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        weekRating: p.weekRating === n ? null : n,
                      }))
                    }
                  >
                    {n}
                  </button>
                ))}
              </div>
            </section>

            {/* 10. Dúvidas */}
            <section className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <h2 className="card-title" style={{ marginBottom: 4 }}>
                  10. Dúvidas
                </h2>
                <p className="card-subtitle" style={{ margin: 0 }}>
                  Existe alguma dúvida ou dificuldade que você gostaria de conversar antes da
                  próxima aplicação?
                </p>
              </div>

              <textarea
                id="chk-questions"
                className="textarea"
                rows={3}
                value={draft.patientQuestions}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, patientQuestions: e.target.value }))
                }
                placeholder="Escreva aqui suas dúvidas, dificuldades ou observações para a equipe médica..."
              />

              <div className="alert alert-info" style={{ fontSize: 13 }}>
                <span>
                  Ao enviar este formulário, um e-mail estruturado será disparado automaticamente para{" "}
                  <strong>{payload.doctor?.fullName || "seu médico vinculado"}</strong> e um alerta
                  aparecerá na caixa de notificações do dashboard clínico.
                </span>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="submit"
                    id="submit-weekly-checkin-btn"
                    className="btn btn-primary btn-lg"
                    disabled={submitting}
                  >
                    <Send size={16} />
                    {submitting ? "Enviando ao médico..." : "Enviar Questionário Semanal"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={copyDraftText}
                  >
                    <Copy size={15} /> Copiar respostas
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleClearForm}
                >
                  <RotateCcw size={14} />
                  {confirmClear ? "Clique novamente para limpar" : "Limpar campos"}
                </button>
              </div>
            </section>
          </form>
        )
      ) : (
        /* Histórico de Envios */
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {payload.history.length === 0 ? (
            <div className="card">Você ainda não possui questionários enviados.</div>
          ) : (
            payload.history.map((item) => (
              <article key={item.id} className="card">
                <div className="card-header" style={{ marginBottom: 14 }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <h3 style={{ fontSize: 21 }}>{item.weekKey}</h3>
                      {item.reviewedByDoctorAt ? (
                        <span className="badge badge-success">
                          Revisado em {formatDateBR(item.reviewedByDoctorAt)}
                        </span>
                      ) : (
                        <span className="badge badge-neutral">Aguardando revisão médica</span>
                      )}
                      {item.clinicalAlertLevel === "HIGH" && (
                        <span className="badge badge-danger">
                          <AlertTriangle size={12} /> Alerta clínico enviado
                        </span>
                      )}
                    </div>
                    <p className="card-subtitle">
                      Enviado em {formatDateTimeBR(item.submittedAt)}
                      {item.medicationDoseMg ? ` · Dose ${item.medicationDoseMg} mg` : ""}
                    </p>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div style={{ textAlign: "right" }}>
                      <div className="serif-title tabular" style={{ fontSize: 26 }}>
                        {item.currentWeightKg.toFixed(1).replace(".", ",")} kg
                      </div>
                      {item.weightDeltaKg !== null && (
                        <span
                          className="mono"
                          style={{
                            fontSize: 12,
                            color:
                              item.weightDeltaKg <= 0 ? "var(--success)" : "var(--accent)",
                          }}
                        >
                          {item.weightDeltaKg > 0 ? "+" : ""}
                          {item.weightDeltaKg.toFixed(1).replace(".", ",")} kg
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => copyHistoryItem(item)}
                      title="Copiar texto formatado"
                    >
                      <Copy size={14} /> Copiar
                    </button>
                  </div>
                </div>

                <div className="grid-4" style={{ gap: 10, marginBottom: 14 }}>
                  <div className="card-subtle" style={{ padding: 11 }}>
                    <span className="hint">Fome</span>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{item.hungerControlLabel}</div>
                  </div>
                  <div className="card-subtle" style={{ padding: 11 }}>
                    <span className="hint">Dieta</span>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{item.dietFollowLabel}</div>
                  </div>
                  <div className="card-subtle" style={{ padding: 11 }}>
                    <span className="hint">Treinos · Água</span>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>
                      {item.workoutDays}d · {(item.avgWaterMl / 1000).toFixed(1).replace(".", ",")}L
                    </div>
                  </div>
                  <div className="card-subtle" style={{ padding: 11 }}>
                    <span className="hint">Nota da semana</span>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{item.weekRating}/10</div>
                  </div>
                </div>

                <div
                  style={{
                    fontSize: 13,
                    color: "var(--ink-secondary)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div>
                    <strong>Intestino:</strong> {summarizeBowel(item)} ·{" "}
                    <strong>Aplicação anterior:</strong>{" "}
                    {item.injectionSiteHadReaction
                      ? `Sim${item.injectionSiteNotes ? ` (${item.injectionSiteNotes})` : ""}`
                      : "Não houve reação"}
                  </div>
                  <div>
                    <strong>Colaterais:</strong> {summarizeSideEffects(item)}
                  </div>
                  {item.workoutPerformanceNotes && (
                    <div>
                      <strong>Rendimento nos treinos:</strong> {item.workoutPerformanceNotes}
                    </div>
                  )}
                  {item.dietDifficulties && (
                    <div>
                      <strong>Dificuldades na dieta:</strong> {item.dietDifficulties}
                    </div>
                  )}
                  {item.patientQuestions && (
                    <div
                      style={{
                        padding: "8px 12px",
                        background: "var(--brand-soft)",
                        borderRadius: 6,
                      }}
                    >
                      <strong>Sua dúvida:</strong> {item.patientQuestions}
                    </div>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      )}
    </div>
  );
}
