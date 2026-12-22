"use client";

import React, { useEffect, useState } from "react";
import {
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Mail,
  Send,
  History,
  AlertTriangle,
} from "lucide-react";
import {
  BOWEL_STATUS_LABELS,
  INJECTION_REACTION_LABELS,
  INTENSITY_LABELS,
  SIDE_EFFECT_FIELDS,
} from "@/lib/constants";
import { formatDateBR, formatDateTimeBR } from "@/lib/week";

interface CheckinItem {
  id: string;
  weekKey: string;
  submittedAt: string;
  currentWeightKg: number;
  weightDeltaKg: number | null;
  medicationDoseMg: number | null;
  hungerControlScore: number;
  dietAdherencePct: number;
  dietDifficulties: string | null;
  workoutDays: number;
  workoutPerformanceScore: number;
  avgWaterMl: number;
  bowelStatus: string;
  bowelNotes: string | null;
  sideEffects: Record<string, number>;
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

export default function PatientWeeklyCheckinPage() {
  const [payload, setPayload] = useState<CheckinsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"FORM" | "HISTORY">("FORM");

  // Form states
  const [currentWeightKg, setCurrentWeightKg] = useState("");
  const [medicationDoseMg, setMedicationDoseMg] = useState("5");
  const [lastInjectionDate, setLastInjectionDate] = useState("");
  const [hungerControlScore, setHungerControlScore] = useState(4);
  const [dietAdherencePct, setDietAdherencePct] = useState(85);
  const [dietDifficulties, setDietDifficulties] = useState("");
  const [workoutDays, setWorkoutDays] = useState(3);
  const [workoutPerformanceScore, setWorkoutPerformanceScore] = useState(4);
  const [avgWaterMl, setAvgWaterMl] = useState(2500);
  const [bowelStatus, setBowelStatus] = useState<"NORMAL" | "CONSTIPATED" | "DIARRHEA" | "IRREGULAR">("NORMAL");
  const [bowelNotes, setBowelNotes] = useState("");
  const [sideEffects, setSideEffects] = useState<Record<string, number>>({
    nausea: 0,
    refluxo: 0,
    constipacao: 0,
    diarreia: 0,
    fadiga: 0,
    dor_cabeca: 0,
    tontura: 0,
  });
  const [injectionSiteReaction, setInjectionSiteReaction] = useState<
    "NONE" | "REDNESS" | "ITCHING" | "SWELLING" | "NODULE" | "PAIN"
  >("NONE");
  const [injectionSiteNotes, setInjectionSiteNotes] = useState("");
  const [weekRating, setWeekRating] = useState(8);
  const [patientQuestions, setPatientQuestions] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [automationResult, setAutomationResult] = useState<{
    doctorName: string | null;
    doctorEmail: string | null;
    notificationCreated: boolean;
    emailStatus: string;
    alertLevel: string;
  } | null>(null);

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch("/api/patient/checkins");
      const data = await res.json();
      setPayload(data);
      if (data.protocol?.currentDoseMg) {
        setMedicationDoseMg(String(data.protocol.currentDoseMg));
      }
      if (data.history?.[0]?.currentWeightKg) {
        setCurrentWeightKg(String(data.history[0].currentWeightKg));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/patient/checkins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentWeightKg: Number(currentWeightKg),
          medicationDoseMg: medicationDoseMg ? Number(medicationDoseMg) : null,
          lastInjectionDate: lastInjectionDate || null,
          hungerControlScore,
          dietAdherencePct,
          dietDifficulties,
          workoutDays,
          workoutPerformanceScore,
          avgWaterMl,
          bowelStatus,
          bowelNotes,
          sideEffects,
          injectionSiteReaction,
          injectionSiteNotes,
          weekRating,
          patientQuestions,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível enviar o questionário.");
        return;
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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Questionário Semanal de Acompanhamento</h1>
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

      {/* Confirmação das Automações Obrigatórias */}
      {automationResult && (
        <div className="alert alert-success" style={{ flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <CheckCircle2 size={20} />
            <strong>Questionário semanal registrado com sucesso!</strong>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 13 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Mail size={15} /> E-mail formatado disparado para{" "}
              <strong>{automationResult.doctorEmail || "médico vinculado"}</strong> (
              {automationResult.emailStatus === "SENT" ? "enviado via Resend" : "registrado na fila outbox"})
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
          <ClipboardCheck size={16} /> Check-in desta semana
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "HISTORY" ? "active" : ""}`}
          onClick={() => setActiveTab("HISTORY")}
        >
          <History size={16} /> Histórico de envios ({payload.history.length})
        </button>
      </div>

      {activeTab === "FORM" ? (
        payload.currentWeek.alreadySubmitted ? (
          <div className="card" style={{ textAlign: "center", padding: "40px 24px" }}>
            <CheckCircle2 size={42} style={{ color: "var(--success)", margin: "0 auto 14px" }} />
            <h2 style={{ fontSize: 26, marginBottom: 8 }}>
              Você já enviou o acompanhamento desta semana!
            </h2>
            <p style={{ maxWidth: 520, margin: "0 auto 20px", color: "var(--ink-secondary)" }}>
              O ciclo atual ({payload.currentWeek.weekKey}) já foi concluído e enviado para{" "}
              <strong>{payload.doctor?.fullName || "seu médico"}</strong>. Um novo questionário será
              liberado automaticamente na próxima semana.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setActiveTab("HISTORY")}
            >
              Visualizar meu histórico de respostas
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 20 }}
          >
            {error && <div className="alert alert-danger">{error}</div>}

            {/* Bloco 1: Peso e Protocolo */}
            <section className="card">
              <h2 className="card-title" style={{ marginBottom: 14 }}>
                1. Peso Atual e Protocolo / Mounjaro
              </h2>
              <div className="grid-3">
                <div className="field">
                  <label className="label" htmlFor="chk-weight">
                    Peso atual em jejum (kg) *
                  </label>
                  <input
                    id="chk-weight"
                    type="number"
                    step="0.1"
                    required
                    className="input"
                    value={currentWeightKg}
                    onChange={(e) => setCurrentWeightKg(e.target.value)}
                    placeholder="Ex.: 81.2"
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="chk-dose">
                    Dose atual da medicação (mg)
                  </label>
                  <select
                    id="chk-dose"
                    className="select"
                    value={medicationDoseMg}
                    onChange={(e) => setMedicationDoseMg(e.target.value)}
                  >
                    <option value="">Sem medicação injetável</option>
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
                    Data da última aplicação
                  </label>
                  <input
                    id="chk-inj-date"
                    type="date"
                    className="input"
                    value={lastInjectionDate}
                    onChange={(e) => setLastInjectionDate(e.target.value)}
                  />
                </div>
              </div>
            </section>

            {/* Bloco 2: Fome, Dieta, Treinos e Hidratação */}
            <section className="card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <h2 className="card-title">2. Fome, Dieta, Treinos e Hidratação</h2>

              <div className="grid-2">
                <div className="field">
                  <span className="label">Controle da fome / saciedade (1 = muita fome · 5 = ótimo controle)</span>
                  <div className="scale-group">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`scale-pill ${hungerControlScore === n ? "active" : ""}`}
                        onClick={() => setHungerControlScore(n)}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <label className="label" htmlFor="chk-adherence">
                    Adesão à dieta na semana: <span className="mono">{dietAdherencePct}%</span>
                  </label>
                  <input
                    id="chk-adherence"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={dietAdherencePct}
                    onChange={(e) => setDietAdherencePct(Number(e.target.value))}
                  />
                  <span className="hint">Estimativa honesta do quanto seguiu o plano alimentar.</span>
                </div>
              </div>

              <div className="field">
                <label className="label" htmlFor="chk-difficulties">
                  Principais dificuldades na dieta esta semana
                </label>
                <textarea
                  id="chk-difficulties"
                  className="textarea"
                  value={dietDifficulties}
                  onChange={(e) => setDietDifficulties(e.target.value)}
                  placeholder="Ex.: Falta de apetite no jantar após a aplicação, eventos sociais no fim de semana..."
                />
              </div>

              <div className="grid-3">
                <div className="field">
                  <label className="label" htmlFor="chk-workouts">
                    Dias de treino realizados (0 a 7)
                  </label>
                  <input
                    id="chk-workouts"
                    type="number"
                    min={0}
                    max={7}
                    className="input"
                    value={workoutDays}
                    onChange={(e) => setWorkoutDays(Number(e.target.value))}
                  />
                </div>

                <div className="field">
                  <span className="label">Rendimento nos treinos (1 a 5)</span>
                  <div className="scale-group">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`scale-pill ${workoutPerformanceScore === n ? "active" : ""}`}
                        onClick={() => setWorkoutPerformanceScore(n)}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <label className="label" htmlFor="chk-water">
                    Hidratação média diária (ml)
                  </label>
                  <input
                    id="chk-water"
                    type="number"
                    step={100}
                    min={0}
                    max={8000}
                    className="input"
                    value={avgWaterMl}
                    onChange={(e) => setAvgWaterMl(Number(e.target.value))}
                  />
                </div>
              </div>
            </section>

            {/* Bloco 3: Intestino, Efeitos Colaterais e Local da Aplicação */}
            <section className="card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <h2 className="card-title">3. Intestino, Efeitos Colaterais e Local da Aplicação</h2>

              <div className="grid-2">
                <div className="field">
                  <label className="label" htmlFor="chk-bowel">
                    Funcionamento intestinal
                  </label>
                  <select
                    id="chk-bowel"
                    className="select"
                    value={bowelStatus}
                    onChange={(e) => setBowelStatus(e.target.value as typeof bowelStatus)}
                  >
                    {Object.entries(BOWEL_STATUS_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="label" htmlFor="chk-bowel-notes">
                    Observações intestinais (opcional)
                  </label>
                  <input
                    id="chk-bowel-notes"
                    className="input"
                    value={bowelNotes}
                    onChange={(e) => setBowelNotes(e.target.value)}
                    placeholder="Ex.: Frequência, uso de fibras ou desconforto"
                  />
                </div>
              </div>

              <div>
                <span className="label" style={{ display: "block", marginBottom: 10 }}>
                  Efeitos colaterais nesta semana (selecione a intensidade de 0 a 3)
                </span>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {SIDE_EFFECT_FIELDS.map((field) => {
                    const currentVal = sideEffects[field.key] ?? 0;
                    return (
                      <div
                        key={field.key}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: 10,
                          padding: "10px 14px",
                          background: "var(--bg-subtle)",
                          borderRadius: "var(--radius-sm)",
                        }}
                      >
                        <span style={{ fontSize: 14, fontWeight: 500 }}>{field.label}</span>
                        <div className="scale-group">
                          {[0, 1, 2, 3].map((lvl) => {
                            const activeClass =
                              currentVal !== lvl
                                ? ""
                                : lvl === 3
                                ? "active-danger"
                                : lvl === 2
                                ? "active-warn"
                                : "active";
                            return (
                              <button
                                key={lvl}
                                type="button"
                                className={`scale-pill ${activeClass}`}
                                style={{ padding: "6px 11px", fontSize: 12 }}
                                onClick={() =>
                                  setSideEffects((prev) => ({
                                    ...prev,
                                    [field.key]: lvl,
                                  }))
                                }
                              >
                                {INTENSITY_LABELS[lvl]}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label className="label" htmlFor="chk-injection">
                    Reação no local da aplicação
                  </label>
                  <select
                    id="chk-injection"
                    className="select"
                    value={injectionSiteReaction}
                    onChange={(e) =>
                      setInjectionSiteReaction(e.target.value as typeof injectionSiteReaction)
                    }
                  >
                    {Object.entries(INJECTION_REACTION_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="label" htmlFor="chk-injection-notes">
                    Detalhes da reação (se houver)
                  </label>
                  <input
                    id="chk-injection-notes"
                    className="input"
                    value={injectionSiteNotes}
                    onChange={(e) => setInjectionSiteNotes(e.target.value)}
                    placeholder="Local aplicado, duração ou intensidade"
                  />
                </div>
              </div>
            </section>

            {/* Bloco 4: Nota da Semana & Dúvidas */}
            <section className="card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <h2 className="card-title">4. Avaliação Geral e Dúvidas ao Médico</h2>

              <div className="field">
                <span className="label">Nota geral da sua semana (0 a 10)</span>
                <div className="scale-group">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`scale-pill ${weekRating === n ? "active" : ""}`}
                      onClick={() => setWeekRating(n)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label className="label" htmlFor="chk-questions">
                  Dúvidas ou recado direto para {payload.doctor?.fullName || "seu médico"}
                </label>
                <textarea
                  id="chk-questions"
                  className="textarea"
                  value={patientQuestions}
                  onChange={(e) => setPatientQuestions(e.target.value)}
                  placeholder="Escreva qualquer dúvida sobre sintomas, exames, ajustes de dieta ou próxima dose..."
                />
              </div>

              <div className="alert alert-info" style={{ fontSize: 13 }}>
                <span>
                  Ao enviar este formulário, um e-mail estruturado será disparado automaticamente para{" "}
                  <strong>{payload.doctor?.fullName || "seu médico vinculado"}</strong> e um alerta
                  aparecerá na caixa de notificações do dashboard clínico.
                </span>
              </div>

              <div>
                <button
                  type="submit"
                  id="submit-weekly-checkin-btn"
                  className="btn btn-primary btn-lg"
                  disabled={submitting}
                >
                  <Send size={16} />
                  {submitting ? "Enviando e notificando médico..." : "Enviar Questionário Semanal"}
                </button>
              </div>
            </section>
          </form>
        )
      ) : (
        /* Histórico de Respostas */
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {payload.history.length === 0 ? (
            <div className="card">Você ainda não possui questionários enviados.</div>
          ) : (
            payload.history.map((item) => {
              const activeEffects = SIDE_EFFECT_FIELDS.filter(
                (f) => (item.sideEffects[f.key] ?? 0) > 0
              );
              return (
                <article key={item.id} className="card">
                  <div className="card-header" style={{ marginBottom: 14 }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <h3 style={{ fontSize: 21 }}>{item.weekKey}</h3>
                        {item.reviewedByDoctorAt ? (
                          <span className="badge badge-success">
                            Revisado pelo médico em {formatDateBR(item.reviewedByDoctorAt)}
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
                    <div style={{ textAlign: "right" }}>
                      <div className="serif-title tabular" style={{ fontSize: 26 }}>
                        {item.currentWeightKg.toFixed(1)} kg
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
                          {item.weightDeltaKg.toFixed(1)} kg
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid-4" style={{ gap: 12, marginBottom: 14 }}>
                    <div className="card-subtle" style={{ padding: 12 }}>
                      <span className="hint">Controle fome</span>
                      <div style={{ fontWeight: 700 }}>{item.hungerControlScore}/5</div>
                    </div>
                    <div className="card-subtle" style={{ padding: 12 }}>
                      <span className="hint">Adesão dieta</span>
                      <div style={{ fontWeight: 700 }}>{item.dietAdherencePct}%</div>
                    </div>
                    <div className="card-subtle" style={{ padding: 12 }}>
                      <span className="hint">Treinos · Água</span>
                      <div style={{ fontWeight: 700 }}>
                        {item.workoutDays}d · {(item.avgWaterMl / 1000).toFixed(1)}L
                      </div>
                    </div>
                    <div className="card-subtle" style={{ padding: 12 }}>
                      <span className="hint">Nota da semana</span>
                      <div style={{ fontWeight: 700 }}>{item.weekRating}/10</div>
                    </div>
                  </div>

                  <div style={{ fontSize: 13, color: "var(--ink-secondary)", display: "flex", flexDirection: "column", gap: 6 }}>
                    <div>
                      <strong>Intestino:</strong> {BOWEL_STATUS_LABELS[item.bowelStatus]} ·{" "}
                      <strong>Local aplicação:</strong>{" "}
                      {INJECTION_REACTION_LABELS[item.injectionSiteReaction]}
                    </div>
                    {activeEffects.length > 0 && (
                      <div>
                        <strong>Efeitos relatados:</strong>{" "}
                        {activeEffects
                          .map((f) => `${f.label} (${INTENSITY_LABELS[item.sideEffects[f.key]]})`)
                          .join(" · ")}
                      </div>
                    )}
                    {item.patientQuestions && (
                      <div style={{ padding: "8px 12px", background: "var(--brand-soft)", borderRadius: 6 }}>
                        <strong>Sua dúvida:</strong> {item.patientQuestions}
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
