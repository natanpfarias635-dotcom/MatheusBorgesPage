"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Eye, Mail, X } from "lucide-react";
import { formatDateTimeBR } from "@/lib/week";

interface NotificationItem {
  id: string;
  type: string;
  severity: string;
  title: string;
  body: string;
  actionUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

interface OutboxEmail {
  id: string;
  toEmail: string;
  subject: string;
  htmlBody: string;
  status: string;
  createdAt: string;
  sentAt: string | null;
}

export default function DoctorNotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [emails, setEmails] = useState<OutboxEmail[]>([]);
  const [tab, setTab] = useState<"INBOX" | "EMAILS">("INBOX");
  const [filter, setFilter] = useState<"ALL" | "UNREAD" | "CRITICAL">("ALL");
  const [previewEmail, setPreviewEmail] = useState<OutboxEmail | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/doctor/notifications");
      const json = await res.json();
      if (res.ok) {
        setNotifications(json.notifications || []);
        setEmails(json.emails || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function markRead(notificationId?: string) {
    await fetch("/api/doctor/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        notificationId
          ? { action: "MARK_READ", notificationId }
          : { action: "MARK_ALL_READ" }
      ),
    });
    await load();
  }

  const visibleNotifications = notifications.filter((n) => {
    if (filter === "UNREAD") return !n.readAt;
    if (filter === "CRITICAL") return n.severity === "CRITICAL";
    return true;
  });

  if (loading) return <div className="card">Carregando caixa de notificações...</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Caixa de Notificações & E-mails</h1>
          <p className="page-subtitle">
            Alertas automáticos de questionários semanais e registro de e-mails enviados
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href="/medico/configuracoes" className="btn btn-soft btn-sm">
            <Mail size={15} /> Configurar meu e-mail
          </Link>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => markRead()}
          >
            <CheckCheck size={16} /> Marcar todas como lidas
          </button>
        </div>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === "INBOX" ? "active" : ""}`}
          onClick={() => setTab("INBOX")}
        >
          <Bell size={16} /> Notificações ({notifications.filter((n) => !n.readAt).length} não lidas)
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === "EMAILS" ? "active" : ""}`}
          onClick={() => setTab("EMAILS")}
        >
          <Mail size={16} /> E-mails Disparados ({emails.length})
        </button>
      </div>

      {tab === "INBOX" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 8 }}>
            {(["ALL", "UNREAD", "CRITICAL"] as const).map((f) => (
              <button
                key={f}
                type="button"
                className={`btn btn-sm ${filter === f ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setFilter(f)}
              >
                {f === "ALL" ? "Todas" : f === "UNREAD" ? "Não lidas" : "Alertas Críticos"}
              </button>
            ))}
          </div>

          {visibleNotifications.length === 0 ? (
            <div className="card">Nenhuma notificação neste filtro.</div>
          ) : (
            visibleNotifications.map((n) => (
              <article
                key={n.id}
                className="card"
                style={{
                  background: n.readAt ? "var(--bg-surface)" : "var(--brand-soft)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 16,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ flex: 1, minWidth: 240 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <strong style={{ fontSize: 15 }}>{n.title}</strong>
                    {n.severity === "CRITICAL" && (
                      <span className="badge badge-danger">Crítico</span>
                    )}
                    {n.severity === "WARNING" && (
                      <span className="badge badge-warning">Atenção</span>
                    )}
                    {!n.readAt && <span className="badge badge-brand">Nova</span>}
                  </div>
                  <p style={{ margin: "0 0 6px", fontSize: 14, color: "var(--ink-secondary)" }}>
                    {n.body}
                  </p>
                  <span className="hint">{formatDateTimeBR(n.createdAt)}</span>
                </div>

                <div style={{ display: "flex", gap: 8 }}>
                  {!n.readAt && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => markRead(n.id)}
                    >
                      Marcar lida
                    </button>
                  )}
                  {n.actionUrl && (
                    <Link
                      href={n.actionUrl}
                      className="btn btn-primary btn-sm"
                      onClick={() => !n.readAt && markRead(n.id)}
                    >
                      {n.actionUrl.includes("/comunidade") ? "Abrir feed" : "Abrir paciente"}
                    </Link>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Assunto</th>
                <th>Destinatário</th>
                <th>Status</th>
                <th>Data</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {emails.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: "center", color: "var(--ink-muted)" }}>
                    Nenhum e-mail disparado ainda.
                  </td>
                </tr>
              ) : (
                emails.map((em) => (
                  <tr key={em.id}>
                    <td>
                      <strong>{em.subject}</strong>
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {em.toEmail}
                    </td>
                    <td>
                      <span className="badge badge-success">{em.status}</span>
                    </td>
                    <td style={{ fontSize: 13 }}>{formatDateTimeBR(em.createdAt)}</td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setPreviewEmail(em)}
                      >
                        <Eye size={14} /> Pré-visualizar
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal de pré-visualização do e-mail HTML formatado */}
      {previewEmail && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewEmail(null);
          }}
        >
          <div className="modal-panel" style={{ maxWidth: 720 }}>
            <div className="card-header">
              <div>
                <h2 className="card-title">{previewEmail.subject}</h2>
                <p className="card-subtitle">
                  Para: {previewEmail.toEmail} · Status: {previewEmail.status}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setPreviewEmail(null)}
              >
                <X size={18} />
              </button>
            </div>
            <iframe
              title="Pré-visualização de e-mail clínico"
              srcDoc={previewEmail.htmlBody}
              sandbox=""
              style={{
                width: "100%",
                height: 500,
                border: "1px solid var(--border-subtle)",
                borderRadius: "var(--radius-sm)",
                background: "#f9f8f5",
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
