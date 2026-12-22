"use client";

import React, { useState } from "react";
import { Save, Trash2, X } from "lucide-react";

export interface AdminDoctor {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  status?: string;
  crm: string;
  crmNumber?: string;
  crmUf?: string;
  specialty: string;
  bio?: string | null;
  notificationEmail: string;
  notifyOnCheckinEmail: boolean;
  activePatientsCount: number;
  dietPlansCount?: number;
  nutritionGoalsCount?: number;
}

export function DoctorEditModal({
  doctor,
  onClose,
  onDone,
}: {
  doctor: AdminDoctor;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [f, setF] = useState({
    fullName: doctor.fullName,
    email: doctor.email,
    phone: doctor.phone ?? "",
    status: doctor.status ?? "ACTIVE",
    password: "",
    crm: doctor.crmNumber ?? doctor.crm.replace(/\D/g, ""),
    crmUf: doctor.crmUf ?? "SP",
    specialty: doctor.specialty,
    bio: doctor.bio ?? "",
    notificationEmail: doctor.notificationEmail,
    notifyOnCheckinEmail: doctor.notifyOnCheckinEmail,
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const up = (k: keyof typeof f, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body: Record<string, unknown> = { ...f };
    if (!f.password) delete body.password;
    const res = await fetch(`/api/admin/doctors/${doctor.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) return setError(json.error || "Não foi possível salvar.");
    onDone(json.message || "Cadastro do médico atualizado.");
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal-panel" style={{ maxWidth: 720, width: "100%", display: "flex", flexDirection: "column", gap: 14, maxHeight: "90vh", overflowY: "auto" }}
        onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="card-title">Editar cadastro do médico</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fechar"><X size={16} /></button>
        </div>
        {error && <div className="alert alert-danger">{error}</div>}
        <div className="grid-2">
          <div className="field"><label className="label">Nome completo *</label>
            <input className="input" required value={f.fullName} onChange={(e) => up("fullName", e.target.value)} /></div>
          <div className="field"><label className="label">E-mail de acesso *</label>
            <input className="input" type="email" required value={f.email} onChange={(e) => up("email", e.target.value)} /></div>
          <div className="field"><label className="label">Telefone</label>
            <input className="input" value={f.phone} onChange={(e) => up("phone", e.target.value)} placeholder="(11) 99999-9999" /></div>
          <div className="field"><label className="label">Status</label>
            <select className="select" value={f.status} onChange={(e) => up("status", e.target.value)}>
              <option value="ACTIVE">Ativo</option>
              <option value="INACTIVE">Inativo</option>
              <option value="SUSPENDED">Suspenso</option>
            </select></div>
        </div>
        <div className="grid-3">
          <div className="field"><label className="label">CRM *</label>
            <input className="input" required value={f.crm} onChange={(e) => up("crm", e.target.value)} /></div>
          <div className="field"><label className="label">UF *</label>
            <input className="input" required maxLength={2} value={f.crmUf} onChange={(e) => up("crmUf", e.target.value.toUpperCase())} /></div>
          <div className="field"><label className="label">Especialidade *</label>
            <input className="input" required value={f.specialty} onChange={(e) => up("specialty", e.target.value)} /></div>
        </div>
        <div className="field"><label className="label">Biografia</label>
          <textarea className="input" rows={3} value={f.bio} onChange={(e) => up("bio", e.target.value)} /></div>
        <div className="grid-2">
          <div className="field"><label className="label">E-mail p/ questionários</label>
            <input className="input" type="email" value={f.notificationEmail} onChange={(e) => up("notificationEmail", e.target.value)} />
            <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, marginTop: 6 }}>
              <input type="checkbox" checked={f.notifyOnCheckinEmail} onChange={(e) => up("notifyOnCheckinEmail", e.target.checked)} />
              Disparo automático ativo
            </label></div>
          <div className="field"><label className="label">Nova senha (opcional)</label>
            <input className="input" type="password" minLength={8} value={f.password} onChange={(e) => up("password", e.target.value)} placeholder="Deixe vazio para manter" /></div>
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving}><Save size={14} /> {saving ? "Salvando..." : "Salvar alterações"}</button>
        </div>
      </form>
    </div>
  );
}

export function DoctorDeleteModal({
  doctor,
  otherDoctors,
  onClose,
  onDone,
}: {
  doctor: AdminDoctor;
  otherDoctors: AdminDoctor[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [target, setTarget] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirmDelete() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/admin/doctors/${doctor.id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(target ? { reassignToDoctorId: target } : {}),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(json.error || "Não foi possível excluir.");
    onDone(json.message || "Médico excluído.");
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 520, width: "100%", display: "flex", flexDirection: "column", gap: 14 }} onClick={(e) => e.stopPropagation()}>
        <h2 className="card-title">Excluir {doctor.fullName}?</h2>
        <p className="card-subtitle">
          Esta ação é permanente. O médico possui <strong>{doctor.activePatientsCount}</strong> paciente(s) ativo(s)
          {doctor.dietPlansCount ? `, ${doctor.dietPlansCount} plano(s) alimentar(es)` : ""}.
        </p>
        {error && <div className="alert alert-danger">{error}</div>}
        <div className="field">
          <label className="label">Transferir pacientes e histórico para</label>
          <select className="select" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Não transferir (vínculos serão removidos)</option>
            {otherDoctors.map((d) => <option key={d.id} value={d.id}>{d.fullName} ({d.crm})</option>)}
          </select>
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Cancelar</button>
          <button type="button" className="btn btn-primary btn-sm" style={{ background: "#b42318", borderColor: "#b42318" }} disabled={busy} onClick={confirmDelete}>
            <Trash2 size={14} /> {busy ? "Excluindo..." : "Excluir definitivamente"}
          </button>
        </div>
      </div>
    </div>
  );
}
