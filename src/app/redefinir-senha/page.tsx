"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";

function ResetForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirm) {
      setError("As senhas não coincidem.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível redefinir a senha.");
        return;
      }
      setDone(true);
    } catch {
      setError("Erro de conexão.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card" style={{ width: "100%", maxWidth: 460 }}>
      <h1 style={{ fontSize: 28, marginBottom: 8 }}>Criar nova senha</h1>
      <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--ink-secondary)" }}>
        Defina uma nova senha segura de pelo menos 8 caracteres.
      </p>

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {done ? (
        <div className="alert alert-success" style={{ flexDirection: "column" }}>
          <strong>Senha redefinida com sucesso!</strong>
          <Link href="/login" className="btn btn-primary btn-sm" style={{ marginTop: 10 }}>
            Ir para o Login
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="field">
            <label className="label" htmlFor="reset-pw">
              Nova senha
            </label>
            <input
              id="reset-pw"
              type="password"
              className="input"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="reset-pw-confirm">
              Confirmar nova senha
            </label>
            <input
              id="reset-pw-confirm"
              type="password"
              className="input"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-lg" disabled={loading || !token}>
            <Lock size={16} />
            {loading ? "Salvando..." : "Salvar nova senha"}
          </button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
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
      <Suspense fallback={<div className="card">Carregando...</div>}>
        <ResetForm />
      </Suspense>
    </div>
  );
}
