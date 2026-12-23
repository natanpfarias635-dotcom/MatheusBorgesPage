"use client";

import React, { useEffect, useState } from "react";
import { Download, Save, ShieldCheck, CreditCard } from "lucide-react";
import { formatCurrencyBRL, formatDateBR, formatDateTimeBR } from "@/lib/week";
import { CONSENT_TYPE_LABELS } from "@/lib/community-responsibility";

interface ProfileResponse {
  profile: {
    id: string;
    communityDisplayName: string;
    targetWeightKg: number | null;
    heightCm: number | null;
    protocolName: string;
    user: {
      fullName: string;
      email: string;
      phone: string | null;
    };
    subscriptions: {
      id: string;
      status: string;
      gatewayProvider: string;
      currentPeriodEnd: string;
      plan: { name: string; priceCents: number };
      payments: {
        id: string;
        amountCents: number;
        method: string;
        status: string;
        paidAt: string | null;
      }[];
    }[];
  };
  consents: {
    id: string;
    consentType: string;
    version: string;
    acceptedAt: string;
  }[];
}

export default function PatientProfilePage() {
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [targetWeight, setTargetWeight] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/patient/profile")
      .then((r) => r.json())
      .then((json) => {
        setData(json);
        if (json.profile) {
          setDisplayName(json.profile.communityDisplayName || "");
          setPhone(json.profile.user.phone || "");
          setTargetWeight(json.profile.targetWeightKg ? String(json.profile.targetWeightKg) : "");
          setHeightCm(json.profile.heightCm ? String(json.profile.heightCm) : "");
        }
      });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/patient/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          communityDisplayName: displayName,
          phone,
          targetWeightKg: targetWeight ? Number(targetWeight) : null,
          heightCm: heightCm ? Number(heightCm) : null,
        }),
      });
      if (res.ok) {
        setSavedMsg("Preferências atualizadas com sucesso.");
      }
    } finally {
      setSaving(false);
    }
  }

  if (!data) return <div className="card">Carregando perfil...</div>;

  const sub = data.profile.subscriptions[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22, maxWidth: 860 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Perfil, Privacidade e LGPD</h1>
          <p className="page-subtitle">
            Gerencie seu apelido da comunidade, assinatura e seus direitos sobre dados de saúde
          </p>
        </div>
      </div>

      {savedMsg && <div className="alert alert-success">{savedMsg}</div>}

      <form onSubmit={handleSave} className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <h2 className="card-title">Identidade e Privacidade na Comunidade</h2>
        <div className="grid-2">
          <div className="field">
            <label className="label">Nome civil (somente médico e prontuário)</label>
            <input className="input" value={data.profile.user.fullName} disabled />
          </div>
          <div className="field">
            <label className="label" htmlFor="prof-display">
              Nome de exibição no Feed da Comunidade
            </label>
            <input
              id="prof-display"
              className="input"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
        </div>

        <div className="grid-3">
          <div className="field">
            <label className="label">Telefone / WhatsApp</label>
            <input
              className="input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="label">Meta de peso (kg)</label>
            <input
              type="number"
              step="0.1"
              className="input"
              value={targetWeight}
              onChange={(e) => setTargetWeight(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="label">Altura (cm)</label>
            <input
              type="number"
              className="input"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
            />
          </div>
        </div>

        <div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Save size={16} /> {saving ? "Salvando..." : "Salvar alterações"}
          </button>
        </div>
      </form>

      {/* Assinatura */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Assinatura da Consultoria</h2>
            <p className="card-subtitle">Status do plano e histórico de pagamentos</p>
          </div>
          <CreditCard size={18} style={{ color: "var(--brand)" }} />
        </div>

        {sub ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div>
                <strong style={{ fontSize: 16 }}>{sub.plan.name}</strong>
                <div className="hint">
                  Renovação prevista: {formatDateBR(sub.currentPeriodEnd)} · Gateway: {sub.gatewayProvider}
                </div>
              </div>
              <span className="badge badge-success">{sub.status}</span>
            </div>

            {sub.payments.length > 0 && (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Valor</th>
                      <th>Forma</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sub.payments.map((p) => (
                      <tr key={p.id}>
                        <td>{formatDateBR(p.paidAt)}</td>
                        <td className="mono">{formatCurrencyBRL(p.amountCents)}</td>
                        <td>{p.method}</td>
                        <td>
                          <span className="badge badge-success">{p.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <p className="hint">Nenhuma assinatura encontrada.</p>
        )}
      </section>

      {/* LGPD */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Consentimentos e Portabilidade (LGPD)</h2>
            <p className="card-subtitle">
              Seus registros de consentimento conforme a Lei nº 13.709/2018
            </p>
          </div>
          <ShieldCheck size={18} style={{ color: "var(--brand)" }} />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 18 }}>
          {data.consents.map((c) => (
            <div
              key={c.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "9px 12px",
                background: "var(--bg-subtle)",
                borderRadius: "var(--radius-sm)",
                fontSize: 13,
              }}
            >
              <strong>
                {CONSENT_TYPE_LABELS[c.consentType] || c.consentType} (v{c.version})
              </strong>
              <span className="hint">Aceito em {formatDateTimeBR(c.acceptedAt)}</span>
            </div>
          ))}
        </div>

        <a href="/api/patient/export" className="btn btn-secondary btn-sm">
          <Download size={15} /> Exportar todos os meus dados (JSON)
        </a>
      </section>
    </div>
  );
}
