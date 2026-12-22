"use client";

import React, { useEffect, useState } from "react";
import {
  CreditCard,
  Flag,
  Link2,
  Mail,
  Plus,
  Save,
  Shield,
  Stethoscope,
  X,
} from "lucide-react";
import { formatCurrencyBRL, formatDateTimeBR } from "@/lib/week";

interface AdminOverview {
  doctors: {
    id: string;
    fullName: string;
    email: string;
    crm: string;
    specialty: string;
    notificationEmail: string;
    notifyOnCheckinEmail: boolean;
    activePatientsCount: number;
  }[];
  patients: {
    id: string;
    fullName: string;
    email: string;
    communityDisplayName: string;
    communityIsMuted: boolean;
    activeDoctorId: string | null;
    activeDoctorName: string;
    planName: string;
    subscriptionStatus: string;
  }[];
  plans: {
    id: string;
    slug: string;
    name: string;
    priceCents: number;
    billingInterval: string;
    isActive: boolean;
    isHighlighted: boolean;
  }[];
  reports: {
    id: string;
    reason: string;
    status: string;
    createdAt: string;
    post: {
      id: string;
      content: string;
      status: string;
      author: { communityDisplayName: string };
    } | null;
    reporter: { fullName: string };
  }[];
  auditLogs: {
    id: string;
    action: string;
    resourceType: string;
    createdAt: string;
    actor: { fullName: string; role: string } | null;
  }[];
  recentEmails: {
    id: string;
    toEmail: string;
    subject: string;
    status: string;
    createdAt: string;
  }[];
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<"LINKS" | "DOCTORS" | "PLANS" | "MOD" | "AUDIT">("LINKS");
  const [feedback, setFeedback] = useState<string | null>(null);

  // Novo médico
  const [docName, setDocName] = useState("");
  const [docEmail, setDocEmail] = useState("");
  const [docNotificationEmail, setDocNotificationEmail] = useState("");
  const [docNotifyOnCheckin, setDocNotifyOnCheckin] = useState(true);
  const [docPassword, setDocPassword] = useState("Medico@123");
  const [docCrm, setDocCrm] = useState("");
  const [docUf, setDocUf] = useState("SP");
  const [docSpec, setDocSpec] = useState("Medicina do Emagrecimento");

  // Edição rápida de e-mail de recebimento do médico
  const [editingDoctorId, setEditingDoctorId] = useState<string | null>(null);
  const [editNotifEmail, setEditNotifEmail] = useState("");
  const [editNotifyEnabled, setEditNotifyEnabled] = useState(true);

  async function load() {
    const res = await fetch("/api/admin/overview");
    const json = await res.json();
    if (res.ok) setData(json);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAssignDoctor(patientId: string, doctorId: string) {
    if (!doctorId) return;
    const res = await fetch("/api/admin/links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientId, doctorId }),
    });
    const json = await res.json();
    if (res.ok) {
      setFeedback(json.message || "Vínculo atualizado.");
      await load();
    }
  }

  async function handleCreateDoctor(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/doctors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: docName,
        email: docEmail,
        notificationEmail: docNotificationEmail.trim() || docEmail,
        notifyOnCheckinEmail: docNotifyOnCheckin,
        password: docPassword,
        crm: docCrm,
        crmUf: docUf,
        specialty: docSpec,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setDocName("");
      setDocEmail("");
      setDocNotificationEmail("");
      setDocNotifyOnCheckin(true);
      setDocCrm("");
      setFeedback("Médico consultor cadastrado com e-mail de recebimento configurado!");
      await load();
    } else {
      setFeedback(json.error || "Erro ao cadastrar médico.");
    }
  }

  async function handleSaveDoctorEmail(doctorId: string) {
    const res = await fetch(`/api/admin/doctors/${doctorId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        notificationEmail: editNotifEmail,
        notifyOnCheckinEmail: editNotifyEnabled,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setEditingDoctorId(null);
      setFeedback(json.message || "E-mail do médico atualizado.");
      await load();
    } else {
      setFeedback(json.error || "Não foi possível atualizar o e-mail.");
    }
  }

  async function handleReviewReport(
    reportId: string,
    decision: "KEEP" | "REMOVE" | "REMOVE_AND_MUTE"
  ) {
    const res = await fetch(`/api/admin/reports/${reportId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      setFeedback("Moderação aplicada com sucesso.");
      await load();
    }
  }

  async function handleTogglePlan(planId: string, isActive: boolean) {
    const res = await fetch(`/api/admin/plans/${planId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive }),
    });
    if (res.ok) {
      setFeedback("Status do plano atualizado.");
      await load();
    }
  }

  if (!data) return <div className="card">Carregando painel administrativo...</div>;

  const openReports = data.reports.filter((r) => r.status === "OPEN").length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Painel Administrativo da Clínica</h1>
          <p className="page-subtitle">
            Gestão de vínculos médico ↔ paciente, corpo clínico, planos, moderação e auditoria LGPD
          </p>
        </div>
      </div>

      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="grid-4">
        <div className="stat-card">
          <span className="stat-label">Médicos Ativos</span>
          <span className="stat-value tabular">{data.doctors.length}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Pacientes Cadastrados</span>
          <span className="stat-value tabular">{data.patients.length}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Planos Comerciais</span>
          <span className="stat-value tabular">{data.plans.length}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Denúncias Abertas</span>
          <span className="stat-value tabular">{openReports}</span>
        </div>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === "LINKS" ? "active" : ""}`}
          onClick={() => setTab("LINKS")}
        >
          <Link2 size={16} /> Vínculos Médico ↔ Paciente
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "DOCTORS" ? "active" : ""}`}
          onClick={() => setTab("DOCTORS")}
        >
          <Stethoscope size={16} /> Médicos ({data.doctors.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "PLANS" ? "active" : ""}`}
          onClick={() => setTab("PLANS")}
        >
          <CreditCard size={16} /> Planos ({data.plans.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "MOD" ? "active" : ""}`}
          onClick={() => setTab("MOD")}
        >
          <Flag size={16} /> Moderação ({openReports})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "AUDIT" ? "active" : ""}`}
          onClick={() => setTab("AUDIT")}
        >
          <Shield size={16} /> Auditoria LGPD & Outbox
        </button>
      </div>

      {tab === "LINKS" && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Paciente</th>
                <th>Apelido Comunidade</th>
                <th>Plano / Status</th>
                <th>Médico Vinculado (RBAC)</th>
              </tr>
            </thead>
            <tbody>
              {data.patients.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.fullName}</strong>
                    <div className="hint">{p.email}</div>
                  </td>
                  <td>{p.communityDisplayName}</td>
                  <td>
                    <div>{p.planName}</div>
                    <span className="badge badge-success" style={{ fontSize: 11 }}>
                      {p.subscriptionStatus}
                    </span>
                  </td>
                  <td>
                    <select
                      className="select"
                      style={{ minWidth: 280, maxWidth: 340 }}
                      value={p.activeDoctorId || ""}
                      onChange={(e) => handleAssignDoctor(p.id, e.target.value)}
                    >
                      <option value="">Selecionar médico...</option>
                      {data.doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.fullName} ({d.crm})
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "DOCTORS" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Médico</th>
                  <th>CRM</th>
                  <th>Especialidade</th>
                  <th>E-mail p/ Questionários</th>
                  <th>Pacientes</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.doctors.map((d) => {
                  const isEditing = editingDoctorId === d.id;
                  return (
                    <tr key={d.id}>
                      <td>
                        <strong>{d.fullName}</strong>
                        <div className="hint">Login: {d.email}</div>
                      </td>
                      <td className="mono">{d.crm}</td>
                      <td>{d.specialty}</td>
                      <td>
                        {isEditing ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 230 }}>
                            <input
                              type="email"
                              className="input"
                              style={{ padding: "6px 10px", fontSize: 13 }}
                              value={editNotifEmail}
                              onChange={(e) => setEditNotifEmail(e.target.value)}
                              placeholder="email@clinica.com.br"
                            />
                            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                              <input
                                type="checkbox"
                                checked={editNotifyEnabled}
                                onChange={(e) => setEditNotifyEnabled(e.target.checked)}
                              />
                              Disparo automático ativo
                            </label>
                          </div>
                        ) : (
                          <div>
                            <div className="mono" style={{ fontSize: 12 }}>
                              {d.notificationEmail}
                            </div>
                            <span
                              className={`badge ${
                                d.notifyOnCheckinEmail ? "badge-success" : "badge-neutral"
                              }`}
                              style={{ fontSize: 10, marginTop: 4 }}
                            >
                              {d.notifyOnCheckinEmail ? "Disparo ativo" : "Disparo pausado"}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="mono">{d.activePatientsCount}</td>
                      <td style={{ textAlign: "right" }}>
                        {isEditing ? (
                          <div style={{ display: "inline-flex", gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleSaveDoctorEmail(d.id)}
                            >
                              <Save size={14} /> Salvar
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setEditingDoctorId(null)}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setEditingDoctorId(d.id);
                              setEditNotifEmail(d.notificationEmail);
                              setEditNotifyEnabled(d.notifyOnCheckinEmail);
                            }}
                          >
                            <Mail size={14} /> Editar e-mail
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleCreateDoctor} className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <h2 className="card-title">Cadastrar Novo Médico Consultor</h2>
              <p className="card-subtitle">
                Configure os dados de acesso e o e-mail individual que receberá os questionários
                semanais dos pacientes vinculados a este médico.
              </p>
            </div>
            <div className="grid-3">
              <div className="field">
                <label className="label" htmlFor="admin-doc-name">Nome completo *</label>
                <input
                  id="admin-doc-name"
                  className="input"
                  required
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  placeholder="Dr(a). Nome Sobrenome"
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="admin-doc-email">E-mail de acesso (login) *</label>
                <input
                  id="admin-doc-email"
                  type="email"
                  className="input"
                  required
                  value={docEmail}
                  onChange={(e) => setDocEmail(e.target.value)}
                  placeholder="medico@clinica.com.br"
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="admin-doc-password">Senha inicial *</label>
                <input
                  id="admin-doc-password"
                  type="password"
                  className="input"
                  required
                  minLength={8}
                  value={docPassword}
                  onChange={(e) => setDocPassword(e.target.value)}
                />
              </div>
            </div>
            <div className="grid-2">
              <div className="field">
                <label className="label" htmlFor="admin-doc-notif-email">
                  E-mail para receber questionários semanais
                </label>
                <input
                  id="admin-doc-notif-email"
                  type="email"
                  className="input"
                  value={docNotificationEmail}
                  onChange={(e) => setDocNotificationEmail(e.target.value)}
                  placeholder="Se vazio, usará o mesmo e-mail de acesso"
                />
                <span className="hint">
                  Todos os pacientes vinculados a este médico dispararão o check-in semanal para este endereço.
                </span>
              </div>
              <div className="field" style={{ justifyContent: "center" }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "12px 14px",
                    background: "var(--bg-subtle)",
                    borderRadius: "var(--radius-sm)",
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  <input
                    id="admin-doc-notify-toggle"
                    type="checkbox"
                    checked={docNotifyOnCheckin}
                    onChange={(e) => setDocNotifyOnCheckin(e.target.checked)}
                  />
                  <span>
                    <strong>Receber e-mail automático</strong> a cada questionário semanal enviado
                    pelos pacientes vinculados
                  </span>
                </label>
              </div>
            </div>
            <div className="grid-3">
              <div className="field">
                <label className="label" htmlFor="admin-doc-crm">CRM *</label>
                <input
                  id="admin-doc-crm"
                  className="input"
                  required
                  value={docCrm}
                  onChange={(e) => setDocCrm(e.target.value)}
                  placeholder="123456"
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="admin-doc-uf">UF *</label>
                <input
                  id="admin-doc-uf"
                  className="input"
                  required
                  maxLength={2}
                  value={docUf}
                  onChange={(e) => setDocUf(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="admin-doc-spec">Especialidade *</label>
                <input
                  id="admin-doc-spec"
                  className="input"
                  required
                  value={docSpec}
                  onChange={(e) => setDocSpec(e.target.value)}
                />
              </div>
            </div>
            <div>
              <button type="submit" id="admin-doc-submit-btn" className="btn btn-primary btn-sm">
                <Plus size={15} /> Cadastrar médico
              </button>
            </div>
          </form>
        </div>
      )}

      {tab === "PLANS" && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Plano</th>
                <th>Ciclo</th>
                <th>Valor mensal</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.plans.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                    <div className="hint">{p.slug}</div>
                  </td>
                  <td>{p.billingInterval}</td>
                  <td className="mono">{formatCurrencyBRL(p.priceCents)}</td>
                  <td>
                    <span className={`badge ${p.isActive ? "badge-success" : "badge-neutral"}`}>
                      {p.isActive ? "Ativo na Landing" : "Oculto"}
                    </span>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleTogglePlan(p.id, !p.isActive)}
                    >
                      {p.isActive ? "Desativar" : "Ativar"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "MOD" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {data.reports.length === 0 ? (
            <div className="card">Nenhuma denúncia registrada na comunidade.</div>
          ) : (
            data.reports.map((r) => (
              <article key={r.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <strong>Motivo: {r.reason}</strong>
                  <span className={`badge ${r.status === "OPEN" ? "badge-warning" : "badge-neutral"}`}>
                    {r.status}
                  </span>
                </div>
                {r.post && (
                  <div className="card-subtle" style={{ padding: 12, fontSize: 13 }}>
                    <strong>{r.post.author.communityDisplayName}:</strong> {r.post.content}
                  </div>
                )}
                <span className="hint">
                  Reportado por {r.reporter.fullName} em {formatDateTimeBR(r.createdAt)}
                </span>
                {r.status === "OPEN" && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleReviewReport(r.id, "KEEP")}
                    >
                      Manter publicação
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleReviewReport(r.id, "REMOVE")}
                    >
                      Ocultar publicação
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleReviewReport(r.id, "REMOVE_AND_MUTE")}
                    >
                      Ocultar e silenciar autor
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {tab === "AUDIT" && (
        <div className="grid-2">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Ação LGPD / Sistema</th>
                  <th>Usuário</th>
                  <th>Data</th>
                </tr>
              </thead>
              <tbody>
                {data.auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {a.action}
                    </td>
                    <td style={{ fontSize: 13 }}>
                      {a.actor ? `${a.actor.fullName} (${a.actor.role})` : "Sistema"}
                    </td>
                    <td style={{ fontSize: 12 }}>{formatDateTimeBR(a.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>E-mail Outbox</th>
                  <th>Status</th>
                  <th>Data</th>
                </tr>
              </thead>
              <tbody>
                {data.recentEmails.map((em) => (
                  <tr key={em.id}>
                    <td style={{ fontSize: 13 }}>
                      <strong>{em.subject}</strong>
                      <div className="hint">{em.toEmail}</div>
                    </td>
                    <td>
                      <span className="badge badge-success">{em.status}</span>
                    </td>
                    <td style={{ fontSize: 12 }}>{formatDateTimeBR(em.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
