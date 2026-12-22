"use client";

import React, { useEffect, useState } from "react";
import { Mail, Save, ShieldCheck } from "lucide-react";

interface DoctorProfileData {
  profile: {
    id: string;
    fullName: string;
    loginEmail: string;
    crm: string;
    specialty: string;
    bio: string | null;
    notificationEmail: string;
    notifyOnCheckinEmail: boolean;
    activePatientsCount: number;
  };
  emailDeliveryMode: "RESEND_LIVE" | "OUTBOX_SIMULATED";
}

export default function DoctorSettingsPage() {
  const [data, setData] = useState<DoctorProfileData | null>(null);
  const [notificationEmail, setNotificationEmail] = useState("");
  const [notifyOnCheckinEmail, setNotifyOnCheckinEmail] = useState(true);
  const [specialty, setSpecialty] = useState("");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/doctor/profile")
      .then((r) => r.json())
      .then((json) => {
        setData(json);
        if (json.profile) {
          setNotificationEmail(json.profile.notificationEmail || "");
          setNotifyOnCheckinEmail(Boolean(json.profile.notifyOnCheckinEmail));
          setSpecialty(json.profile.specialty || "");
          setBio(json.profile.bio || "");
        }
      });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/doctor/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notificationEmail,
          notifyOnCheckinEmail,
          specialty,
          bio,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "Não foi possível salvar." });
        return;
      }
      setFeedback({ type: "ok", text: json.message || "Salvo com sucesso!" });
    } finally {
      setSaving(false);
    }
  }

  if (!data) return <div className="card">Carregando configurações do médico...</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22, maxWidth: 820 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Configurações & E-mail Clínico</h1>
          <p className="page-subtitle">
            {data.profile.fullName} · CRM {data.profile.crm} ·{" "}
            {data.profile.activePatientsCount} paciente(s) vinculado(s)
          </p>
        </div>
      </div>

      {feedback && (
        <div className={`alert ${feedback.type === "ok" ? "alert-success" : "alert-danger"}`}>
          <span>{feedback.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">Recebimento de Questionários Semanais por E-mail</h2>
            <p className="card-subtitle">
              Sempre que um paciente vinculado a você enviar o check-in semanal, o relatório
              formatado será disparado exclusivamente para este endereço.
            </p>
          </div>
          <Mail size={20} style={{ color: "var(--brand)" }} />
        </div>

        <div className="grid-2">
          <div className="field">
            <label className="label">E-mail de login (conta)</label>
            <input className="input" value={data.profile.loginEmail} disabled />
          </div>

          <div className="field">
            <label className="label" htmlFor="doc-self-notif-email">
              E-mail para receber os questionários semanais *
            </label>
            <input
              id="doc-self-notif-email"
              type="email"
              required
              className="input"
              value={notificationEmail}
              onChange={(e) => setNotificationEmail(e.target.value)}
              placeholder="dr.seunome@clinica.com.br"
            />
            <span className="hint">
              Pode ser o mesmo e-mail de login ou um e-mail clínico dedicado.
            </span>
          </div>
        </div>

        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 14px",
            background: "var(--bg-subtle)",
            borderRadius: "var(--radius-sm)",
            fontSize: 14,
            cursor: "pointer",
          }}
        >
          <input
            id="doc-self-notify-toggle"
            type="checkbox"
            checked={notifyOnCheckinEmail}
            onChange={(e) => setNotifyOnCheckinEmail(e.target.checked)}
          />
          <span>
            <strong>Disparo automático ativo:</strong> enviar e-mail formatado a cada novo
            questionário semanal dos meus pacientes vinculados
          </span>
        </label>

        <div className="grid-2">
          <div className="field">
            <label className="label" htmlFor="doc-self-spec">
              Especialidade exibida aos pacientes
            </label>
            <input
              id="doc-self-spec"
              className="input"
              required
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="label">Modo atual do servidor de disparo</label>
            <div
              className="input"
              style={{
                background: "var(--bg-subtle)",
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <ShieldCheck size={16} style={{ color: "var(--brand)" }} />
              <span>
                {data.emailDeliveryMode === "RESEND_LIVE"
                  ? "Resend ativo (envio real habilitado)"
                  : "Fila Outbox local (configure RESEND_API_KEY para envio real)"}
              </span>
            </div>
          </div>
        </div>

        <div className="field">
          <label className="label" htmlFor="doc-self-bio">
            Mini-bio profissional (opcional)
          </label>
          <textarea
            id="doc-self-bio"
            className="textarea"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Resumo da sua abordagem clínica no acompanhamento..."
          />
        </div>

        <div>
          <button
            type="submit"
            id="doc-self-save-btn"
            className="btn btn-primary"
            disabled={saving}
          >
            <Save size={16} />
            {saving ? "Salvando..." : "Salvar configurações"}
          </button>
        </div>
      </form>
    </div>
  );
}
