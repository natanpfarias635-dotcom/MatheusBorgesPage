"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setDevLink(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao solicitar recuperação.");
        return;
      }
      setMessage(data.message);
      if (data.devPreviewLink) {
        setDevLink(data.devPreviewLink);
      }
    } catch {
      setError("Erro de conexão.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div className="card" style={{ width: "100%", maxWidth: 460 }}>
        <Link href="/login" className="btn btn-ghost btn-sm" style={{ paddingLeft: 0, marginBottom: 16 }}>
          <ArrowLeft size={16} /> Voltar ao login
        </Link>

        <h1 style={{ fontSize: 28, marginBottom: 8 }}>Recuperar senha</h1>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--ink-secondary)" }}>
          Informe o e-mail cadastrado na consultoria para receber um link seguro de redefinição.
        </p>

        {error && (
          <div className="alert alert-danger" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        {message && (
          <div className="alert alert-success" style={{ marginBottom: 16, flexDirection: "column" }}>
            <span>{message}</span>
            {devLink && (
              <Link
                href={devLink}
                className="btn btn-primary btn-sm"
                style={{ marginTop: 8 }}
              >
                Abrir link de redefinição (modo desenvolvimento)
              </Link>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="field">
            <label className="label" htmlFor="forgot-email">
              E-mail cadastrado
            </label>
            <input
              id="forgot-email"
              type="email"
              className="input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com"
            />
          </div>

          <button
            type="submit"
            id="forgot-submit-btn"
            className="btn btn-primary btn-lg"
            disabled={loading}
          >
            <Mail size={16} />
            {loading ? "Enviando..." : "Enviar link de recuperação"}
          </button>
        </form>
      </div>
    </div>
  );
}
