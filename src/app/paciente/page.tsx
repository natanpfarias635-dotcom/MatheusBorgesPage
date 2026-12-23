"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Apple,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Droplets,
  Flame,
  MessageSquareHeart,
  Scale,
  Stethoscope,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  LineChart,
  Line,
  CartesianGrid,
} from "recharts";

interface DashboardData {
  patient: {
    fullName: string;
    communityDisplayName: string;
    protocolName: string;
    currentDoseMg: number | null;
    initialWeightKg: number | null;
    targetWeightKg: number | null;
    latestWeightKg: number | null;
    totalWeightLossKg: number | null;
    activePlanName: string;
  };
  doctor: {
    fullName: string;
    crm: string;
    specialty: string;
    avatarUrl: string | null;
  } | null;
  weekStatus: {
    weekKey: string;
    weekLabel: string;
    submitted: boolean;
    submittedAt: string | null;
  };
  today: {
    logDate: string;
    totalKcal: number;
    totalProteinG: number;
    totalCarbsG: number;
    totalFatG: number;
    totalWaterMl: number;
    goalKcal: number;
    goalProteinG: number;
    goalCarbsG: number;
    goalFatG: number;
    goalWaterMl: number;
    remainingKcal: number;
  };
  calorieHistory: {
    date: string;
    kcal: number;
    goal: number;
    protein: number;
    waterMl: number;
  }[];
  weightHistory: {
    weekKey: string;
    weight: number;
    adherence: number;
    rating: number;
  }[];
  notifications: {
    id: string;
    title: string;
    body: string;
    actionUrl: string | null;
    createdAt: string;
  }[];
}

function pct(val: number, goal: number): number {
  if (!goal || goal <= 0) return 0;
  return Math.min(100, Math.round((val / goal) * 100));
}

export default function PatientDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/patient/dashboard")
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok) throw new Error(d.error || "Erro ao carregar dashboard");
        setData(d);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="card">Carregando seu painel pessoal...</div>;
  }

  if (error || !data) {
    return <div className="alert alert-danger">{error || "Erro inesperado."}</div>;
  }

  const { patient, doctor, weekStatus, today } = data;
  const kcalPct = pct(today.totalKcal, today.goalKcal);
  const overKcal = today.remainingKcal < 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">
            Olá, {patient.fullName.split(" ")[0]}
          </h1>
          <p className="page-subtitle">
            {patient.protocolName}
            {patient.currentDoseMg ? ` · Dose atual: ${patient.currentDoseMg} mg` : ""} ·{" "}
            {patient.activePlanName}
          </p>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/paciente/nutricao" className="btn btn-primary">
            <Apple size={16} /> Registrar refeição
          </Link>
          <Link href="/paciente/comunidade" className="btn btn-secondary">
            <MessageSquareHeart size={16} /> Comunidade
          </Link>
        </div>
      </div>

      {/* Alerta de Questionário Semanal */}
      {!weekStatus.submitted ? (
        <div className="alert alert-warning" style={{ alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <ClipboardCheck size={22} style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ display: "block" }}>
                Questionário Semanal pendente · {weekStatus.weekLabel}
              </strong>
              <span style={{ fontSize: 13 }}>
                Preencha sua evolução semanal para atualizar {doctor?.fullName || "seu médico"} por
                e-mail e alerta clínico.
              </span>
            </div>
          </div>
          <Link
            href="/paciente/questionario"
            id="banner-checkin-btn"
            className="btn btn-primary btn-sm"
          >
            Responder agora <ArrowRight size={14} />
          </Link>
        </div>
      ) : (
        <div className="alert alert-success" style={{ alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <CheckCircle2 size={18} />
            <span>
              <strong>Questionário da semana enviado!</strong> ({weekStatus.weekLabel}) —{" "}
              {doctor?.fullName || "seu médico"} já foi notificado.
            </span>
          </div>
          <Link href="/paciente/questionario" className="btn btn-ghost btn-sm">
            Ver histórico
          </Link>
        </div>
      )}

      {/* KPIs do Dia */}
      <div className="grid-4">
        <div className="stat-card">
          <span className="stat-label">Calorias Hoje</span>
          <span className="stat-value tabular">
            {Math.round(today.totalKcal)}{" "}
            <span style={{ fontSize: 15, fontFamily: "var(--font-sans)", color: "var(--ink-muted)" }}>
              / {today.goalKcal} kcal
            </span>
          </span>
          <span className="stat-meta" style={{ color: overKcal ? "var(--accent)" : "var(--success)" }}>
            {overKcal
              ? `${Math.abs(today.remainingKcal)} kcal acima da meta`
              : `Saldo restante: ${today.remainingKcal} kcal`}
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Proteína do Dia</span>
          <span className="stat-value tabular">
            {Math.round(today.totalProteinG)}g{" "}
            <span style={{ fontSize: 15, fontFamily: "var(--font-sans)", color: "var(--ink-muted)" }}>
              / {today.goalProteinG}g
            </span>
          </span>
          <span className="stat-meta">
            {pct(today.totalProteinG, today.goalProteinG)}% da meta proteica
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Hidratação</span>
          <span className="stat-value tabular">
            {(today.totalWaterMl / 1000).toFixed(2)}L{" "}
            <span style={{ fontSize: 15, fontFamily: "var(--font-sans)", color: "var(--ink-muted)" }}>
              / {(today.goalWaterMl / 1000).toFixed(1)}L
            </span>
          </span>
          <span className="stat-meta">
            {pct(today.totalWaterMl, today.goalWaterMl)}% da meta de água
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Peso Atual</span>
          <span className="stat-value tabular">
            {patient.latestWeightKg ? `${patient.latestWeightKg.toFixed(1)} kg` : "—"}
          </span>
          <span className="stat-meta">
            {patient.totalWeightLossKg !== null
              ? `${patient.totalWeightLossKg > 0 ? "+" : ""}${patient.totalWeightLossKg.toFixed(1)} kg desde o início`
              : patient.targetWeightKg
              ? `Meta: ${patient.targetWeightKg} kg`
              : "Envie seu 1º check-in"}
          </span>
        </div>
      </div>

      {/* Painel Detalhado de Calorias & Macros vs Meta Médica */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Balanço Nutricional de Hoje</h2>
              <p className="card-subtitle">
                Comparativo em tempo real com a meta prescrita pelo médico
              </p>
            </div>
            <Flame size={20} style={{ color: "var(--accent)" }} />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 13,
                  marginBottom: 6,
                }}
              >
                <strong>Energia (Calorias)</strong>
                <span className="mono">
                  {Math.round(today.totalKcal)} / {today.goalKcal} kcal ({kcalPct}%)
                </span>
              </div>
              <div className="progress-track">
                <div
                  className={`progress-fill ${overKcal ? "accent" : ""}`}
                  style={{ width: `${kcalPct}%` }}
                />
              </div>
            </div>

            <div className="grid-3" style={{ gap: 14 }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
                  <strong>Proteína</strong>
                  <span className="mono">
                    {Math.round(today.totalProteinG)}/{today.goalProteinG}g
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${pct(today.totalProteinG, today.goalProteinG)}%` }}
                  />
                </div>
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
                  <strong>Carboidrato</strong>
                  <span className="mono">
                    {Math.round(today.totalCarbsG)}/{today.goalCarbsG}g
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill accent"
                    style={{ width: `${pct(today.totalCarbsG, today.goalCarbsG)}%` }}
                  />
                </div>
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
                  <strong>Gordura</strong>
                  <span className="mono">
                    {Math.round(today.totalFatG)}/{today.goalFatG}g
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${pct(today.totalFatG, today.goalFatG)}%`,
                      background: "hsl(36, 65%, 45%)",
                    }}
                  />
                </div>
              </div>
            </div>

            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 13,
                  marginBottom: 6,
                }}
              >
                <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Droplets size={15} style={{ color: "hsl(200, 58%, 42%)" }} /> Água
                </strong>
                <span className="mono">
                  {today.totalWaterMl} / {today.goalWaterMl} ml
                </span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill water"
                  style={{ width: `${pct(today.totalWaterMl, today.goalWaterMl)}%` }}
                />
              </div>
            </div>

            <div style={{ paddingTop: 4 }}>
              <Link href="/paciente/nutricao" className="btn btn-soft btn-sm">
                Abrir diário alimentar e dieta programada <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </section>

        {/* Médico Vinculado & Avisos */}
        <section className="card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 16 }}>
          <div>
            <div className="card-header" style={{ marginBottom: 14 }}>
              <div>
                <h2 className="card-title">Seu Médico Consultor</h2>
                <p className="card-subtitle">Vínculo ativo e sigiloso</p>
              </div>
              <Stethoscope size={20} style={{ color: "var(--brand)" }} />
            </div>

            {doctor ? (
              <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
                {doctor.avatarUrl ? (
                  <img
                    src={doctor.avatarUrl}
                    alt={doctor.fullName}
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: "50%",
                      objectFit: "cover",
                      border: "1px solid var(--border-subtle)",
                    }}
                  />
                ) : (
                  <div className="avatar-circle" style={{ width: 56, height: 56 }}>
                    {doctor.fullName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <strong style={{ fontSize: 16, display: "block" }}>{doctor.fullName}</strong>
                  <span style={{ fontSize: 13, color: "var(--ink-secondary)", display: "block" }}>
                    {doctor.specialty}
                  </span>
                  <span className="mono" style={{ fontSize: 12, color: "var(--brand)" }}>
                    CRM {doctor.crm}
                  </span>
                </div>
              </div>
            ) : (
              <p className="hint">Aguardando vinculação médica pela coordenação.</p>
            )}

            {data.notifications.length > 0 && (
              <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--ink-muted)", marginBottom: 10 }}>
                  Atualizações recentes
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {data.notifications.slice(0, 3).map((n) =>
                    n.actionUrl ? (
                      <Link
                        key={n.id}
                        href={n.actionUrl}
                        style={{
                          display: "block",
                          padding: "10px 12px",
                          background: "var(--bg-subtle)",
                          borderRadius: "var(--radius-sm)",
                          fontSize: 13,
                        }}
                      >
                        <strong style={{ display: "block", marginBottom: 2 }}>{n.title}</strong>
                        <span style={{ color: "var(--ink-secondary)" }}>{n.body}</span>
                      </Link>
                    ) : (
                      <div
                        key={n.id}
                        style={{
                          padding: "10px 12px",
                          background: "var(--bg-subtle)",
                          borderRadius: "var(--radius-sm)",
                          fontSize: 13,
                        }}
                      >
                        <strong style={{ display: "block", marginBottom: 2 }}>{n.title}</strong>
                        <span style={{ color: "var(--ink-secondary)" }}>{n.body}</span>
                      </div>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Gráficos de Evolução */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Consumo Calórico (Últimos dias)</h2>
              <p className="card-subtitle">Linha tracejada indica sua meta diária</p>
            </div>
          </div>

          <div style={{ width: "100%", height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.calorieHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8e4dc" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(d) => String(d).slice(5).split("-").reverse().join("/")}
                  tick={{ fontSize: 12, fill: "#52635e" }}
                />
                <YAxis tick={{ fontSize: 12, fill: "#52635e" }} />
                <Tooltip
                  formatter={(v) => [`${v} kcal`, "Consumido"]}
                  labelFormatter={(l) => `Dia ${String(l).split("-").reverse().join("/")}`}
                />
                <ReferenceLine y={today.goalKcal} stroke="#b85d3b" strokeDasharray="4 4" />
                <Bar dataKey="kcal" fill="#1e4d40" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Evolução de Peso (Check-ins Semanais)</h2>
              <p className="card-subtitle">
                {patient.targetWeightKg
                  ? `Meta de peso: ${patient.targetWeightKg} kg`
                  : "Acompanhamento semana a semana"}
              </p>
            </div>
            <Scale size={18} style={{ color: "var(--brand)" }} />
          </div>

          {data.weightHistory.length === 0 ? (
            <div className="card-subtle" style={{ textAlign: "center", padding: 36 }}>
              <p style={{ margin: "0 0 12px", color: "var(--ink-secondary)" }}>
                Envie seu primeiro questionário semanal para iniciar sua curva de evolução.
              </p>
              <Link href="/paciente/questionario" className="btn btn-primary btn-sm">
                Preencher Check-in
              </Link>
            </div>
          ) : (
            <div style={{ width: "100%", height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.weightHistory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8e4dc" vertical={false} />
                  <XAxis dataKey="weekKey" tick={{ fontSize: 12, fill: "#52635e" }} />
                  <YAxis domain={["dataMin - 2", "dataMax + 2"]} tick={{ fontSize: 12, fill: "#52635e" }} />
                  <Tooltip formatter={(v) => [`${v} kg`, "Peso"]} />
                  <Line
                    type="monotone"
                    dataKey="weight"
                    stroke="#1e4d40"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: "#1e4d40" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
