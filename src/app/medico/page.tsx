"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Mail,
  MessageSquareHeart,
  Search,
  ShieldCheck,
} from "lucide-react";
import { formatDateTimeBR } from "@/lib/week";

interface DoctorDashboardData {
  doctor: {
    id: string;
    fullName: string;
    crm: string;
    specialty: string;
    notificationEmail: string;
  } | null;
  weekLabel: string;
  kpis: {
    totalLinkedPatients: number;
    pendingReviews: number;
    highAlerts: number;
    missingCurrentWeek: number;
    unreadNotifications: number;
  };
  patients: {
    patientId: string;
    fullName: string;
    email: string;
    phone: string | null;
    protocolName: string;
    currentDoseMg: number | null;
    planName: string;
    initialWeightKg: number | null;
    targetWeightKg: number | null;
    latestWeightKg: number | null;
    weightDeltaKg: number | null;
    activeGoal: {
      dailyKcal: number;
      proteinG: number;
      waterMl: number;
    } | null;
    avgDailyKcal7d: number | null;
    latestCheckin: {
      id: string;
      weekKey: string;
      submittedAt: string;
      dietAdherencePct: number;
      weekRating: number;
      clinicalAlertLevel: string;
      reviewedByDoctorAt: string | null;
      hasQuestions: boolean;
    } | null;
    currentWeekSubmitted: boolean;
  }[];
  recentNotifications: {
    id: string;
    severity: string;
    title: string;
    body: string;
    actionUrl: string | null;
    readAt: string | null;
    createdAt: string;
  }[];
  recentEmails: {
    id: string;
    toEmail: string;
    subject: string;
    status: string;
    createdAt: string;
  }[];
}

export default function DoctorDashboardPage() {
  const [data, setData] = useState<DoctorDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  useEffect(() => {
    fetch("/api/doctor/dashboard")
      .then((r) => r.json())
      .then((json) => setData(json))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <div className="card">Carregando painel clínico...</div>;
  }

  const filteredPatients = data.patients.filter((p) => {
    const matchText =
      !search.trim() ||
      p.fullName.toLowerCase().includes(search.toLowerCase()) ||
      p.protocolName.toLowerCase().includes(search.toLowerCase());
    const matchAlert =
      !onlyAlerts ||
      (p.latestCheckin &&
        (!p.latestCheckin.reviewedByDoctorAt ||
          p.latestCheckin.clinicalAlertLevel !== "NORMAL"));
    return matchText && matchAlert;
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Dashboard Clínico · {data.doctor?.fullName}</h1>
          <p className="page-subtitle">
            CRM {data.doctor?.crm} · {data.weekLabel}
          </p>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/medico/comunidade" className="btn btn-secondary">
            <MessageSquareHeart size={16} />
            Feed da Comunidade
          </Link>
          <Link href="/medico/notificacoes" className="btn btn-secondary">
            <Bell size={16} />
            Notificações
            {data.kpis.unreadNotifications > 0 && (
              <span className="badge badge-danger">{data.kpis.unreadNotifications}</span>
            )}
          </Link>
          <Link href="/medico/alimentos" className="btn btn-primary">
            Banco TACO / Alimentos
          </Link>
        </div>
      </div>

      {/* Selo de Isolamento RBAC */}
      <div className="alert alert-info" style={{ fontSize: 13 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ShieldCheck size={18} style={{ flexShrink: 0 }} />
          <span>
            <strong>Isolamento clínico ativo (RBAC):</strong> você visualiza exclusivamente os{" "}
            <strong>{data.kpis.totalLinkedPatients} paciente(s)</strong> ativamente vinculados ao
            seu perfil médico.
          </span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid-4">
        <div className="stat-card">
          <span className="stat-label">Pacientes Vinculados</span>
          <span className="stat-value tabular">{data.kpis.totalLinkedPatients}</span>
          <span className="stat-meta">Carteira clínica ativa</span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Check-ins p/ Revisar</span>
          <span className="stat-value tabular">{data.kpis.pendingReviews}</span>
          <span className="stat-meta">Envios aguardando leitura</span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Alertas Clínicos</span>
          <span
            className="stat-value tabular"
            style={{ color: data.kpis.highAlerts > 0 ? "var(--danger)" : "var(--ink-primary)" }}
          >
            {data.kpis.highAlerts}
          </span>
          <span className="stat-meta">Efeitos intensos / reação local</span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Pendentes na Semana</span>
          <span className="stat-value tabular">{data.kpis.missingCurrentWeek}</span>
          <span className="stat-meta">Ainda não enviaram esta semana</span>
        </div>
      </div>

      {/* Tabela de Pacientes Vinculados */}
      <section className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div
          style={{
            padding: "18px 20px",
            borderBottom: "1px solid var(--border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <h2 className="card-title">Meus Pacientes Vinculados</h2>
            <p className="card-subtitle">
              Clique em um paciente para revisar questionários, definir metas e programar a dieta
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div style={{ position: "relative" }}>
              <Search
                size={15}
                style={{
                  position: "absolute",
                  left: 11,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--ink-muted)",
                }}
              />
              <input
                className="input"
                style={{ paddingLeft: 32, width: 230 }}
                placeholder="Buscar paciente..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <button
              type="button"
              className={`btn btn-sm ${onlyAlerts ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setOnlyAlerts((v) => !v)}
            >
              Somente pendentes / alertas
            </button>
          </div>
        </div>

        <div className="table-wrap" style={{ border: "none", borderRadius: 0 }}>
          <table className="table">
            <thead>
              <tr>
                <th>Paciente & Protocolo</th>
                <th>Peso / Delta</th>
                <th>Meta vs. Média 7d</th>
                <th>Último Check-in</th>
                <th>Status Clínico</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredPatients.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", color: "var(--ink-muted)" }}>
                    Nenhum paciente vinculado encontrado com este filtro.
                  </td>
                </tr>
              ) : (
                filteredPatients.map((p) => (
                  <tr key={p.patientId}>
                    <td>
                      <strong style={{ display: "block" }}>{p.fullName}</strong>
                      <span className="hint">
                        {p.protocolName}
                        {p.currentDoseMg ? ` · ${p.currentDoseMg}mg` : ""}
                      </span>
                    </td>
                    <td className="mono">
                      <div>
                        <strong>
                          {p.latestWeightKg ? `${p.latestWeightKg.toFixed(1)} kg` : "—"}
                        </strong>
                      </div>
                      {p.weightDeltaKg !== null && (
                        <span
                          style={{
                            fontSize: 12,
                            color: p.weightDeltaKg <= 0 ? "var(--success)" : "var(--accent)",
                          }}
                        >
                          {p.weightDeltaKg > 0 ? "+" : ""}
                          {p.weightDeltaKg.toFixed(1)} kg
                        </span>
                      )}
                    </td>
                    <td className="mono" style={{ fontSize: 13 }}>
                      <div>Meta: {p.activeGoal?.dailyKcal ?? "—"} kcal</div>
                      <span className="hint">
                        Média 7d: {p.avgDailyKcal7d ? `${p.avgDailyKcal7d} kcal` : "Sem registros"}
                      </span>
                    </td>
                    <td>
                      {p.latestCheckin ? (
                        <div>
                          <span className="mono" style={{ fontSize: 13, fontWeight: 600 }}>
                            {p.latestCheckin.weekKey}
                          </span>
                          <div className="hint">
                            Adesão {p.latestCheckin.dietAdherencePct}% · Nota{" "}
                            {p.latestCheckin.weekRating}/10
                          </div>
                        </div>
                      ) : (
                        <span className="hint">Sem check-ins ainda</span>
                      )}
                    </td>
                    <td>
                      {p.latestCheckin?.clinicalAlertLevel === "HIGH" ? (
                        <span className="badge badge-danger">
                          <AlertTriangle size={12} /> Alerta clínico
                        </span>
                      ) : p.latestCheckin && !p.latestCheckin.reviewedByDoctorAt ? (
                        <span className="badge badge-warning">Aguardando revisão</span>
                      ) : p.latestCheckin?.reviewedByDoctorAt ? (
                        <span className="badge badge-success">
                          <CheckCircle2 size={12} /> Revisado
                        </span>
                      ) : (
                        <span className="badge badge-neutral">Novo paciente</span>
                      )}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <Link
                        href={`/medico/pacientes/${p.patientId}`}
                        id={`open-patient-${p.patientId}`}
                        className="btn btn-primary btn-sm"
                      >
                        Prontuário <ArrowRight size={14} />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Notificações & E-mails Recentes */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Últimas Notificações</h2>
              <p className="card-subtitle">Alertas automáticos dos seus pacientes</p>
            </div>
            <Link href="/medico/notificacoes" className="btn btn-ghost btn-sm">
              Ver todas
            </Link>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {data.recentNotifications.length === 0 ? (
              <p className="hint">Nenhuma notificação registrada.</p>
            ) : (
              data.recentNotifications.slice(0, 4).map((n) => (
                <Link
                  key={n.id}
                  href={n.actionUrl || "/medico/notificacoes"}
                  style={{
                    padding: "12px 14px",
                    borderRadius: "var(--radius-sm)",
                    background: n.readAt ? "var(--bg-subtle)" : "var(--brand-soft)",
                    border: "1px solid var(--border-subtle)",
                    display: "block",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>{n.title}</strong>
                    {n.severity === "CRITICAL" && (
                      <span className="badge badge-danger" style={{ fontSize: 10 }}>
                        Crítico
                      </span>
                    )}
                  </div>
                  <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--ink-secondary)" }}>
                    {n.body}
                  </p>
                </Link>
              ))
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">E-mails Clínicos Disparados</h2>
              <p className="card-subtitle">Destino: {data.doctor?.notificationEmail}</p>
            </div>
            <Mail size={18} style={{ color: "var(--brand)" }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {data.recentEmails.length === 0 ? (
              <p className="hint">Nenhum e-mail de check-in disparado ainda.</p>
            ) : (
              data.recentEmails.map((em) => (
                <div
                  key={em.id}
                  style={{
                    padding: "11px 14px",
                    background: "var(--bg-subtle)",
                    borderRadius: "var(--radius-sm)",
                    fontSize: 13,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <strong>{em.subject}</strong>
                    <span className="badge badge-success" style={{ fontSize: 10 }}>
                      {em.status}
                    </span>
                  </div>
                  <span className="hint">{formatDateTimeBR(em.createdAt)}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
