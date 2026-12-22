"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Lock, ShieldCheck } from "lucide-react";

const DEMO_ACCOUNTS = [
  {
    label: "Paciente — Mariana Silva",
    role: "Grupo Pacientes (vinculada ao Dr. Matheus)",
    email: "mariana@paciente.com",
    pw: "Paciente@123",
  },
  {
    label: "Médico — Dr. Matheus Borges",
    role: "Grupo Médicos (vê Mariana e Rafael)",
    email: "matheus@matheusborges.med.br",
    pw: "Medico@123",
  },
  {
    label: "Médica — Dra. Camila Andrade",
    role: "Grupo Médicos (vê apenas Juliana — teste RBAC)",
    email: "camila@matheusborges.med.br",
    pw: "Medico@123",
  },
  {
    label: "Administrador da Clínica",
    role: "Gestão de vínculos, médicos, planos e moderação",
    email: "admin@matheusborges.med.br",
    pw: "Admin@123",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitCredentials(eMail: string, pw: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: eMail, password: pw }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Credenciais inválidas.");
        return;
      }
      router.push(data.redirectTo || "/paciente");
      router.refresh();
    } catch {
      setError("Erro de conexão ao autenticar.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitCredentials(email, password);
  }

  return (
    <div className="auth-page">
      {/* Coluna editorial esquerda */}
      <aside className="auth-side-visual">
        <div className="brand-lockup">
          <div
            className="brand-monogram"
            style={{ background: "rgba(255,255,255,0.16)", color: "#ffffff" }}
          >
            MB
          </div>
          <div>
            <div className="brand-name" style={{ color: "#ffffff" }}>
              Dr. Matheus Borges
            </div>
            <span className="brand-sub" style={{ color: "rgba(255,255,255,0.72)" }}>
              Portal Clínico & Nutricional
            </span>
          </div>
        </div>

        <div style={{ maxWidth: 420 }}>
          <h2
            style={{
              color: "#ffffff",
              fontSize: 38,
              lineHeight: 1.12,
              marginBottom: 16,
            }}
          >
            Acompanhamento seguro e contínuo em cada fase do protocolo.
          </h2>
          <p style={{ color: "rgba(255,255,255,0.8)", fontSize: 15, margin: 0 }}>
            Ao autenticar, você é direcionado automaticamente para a sua área exclusiva — seja o
            Painel do Paciente, o Dashboard Clínico do Médico ou a Administração da Clínica.
          </p>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: 13,
            color: "rgba(255,255,255,0.76)",
          }}
        >
          <ShieldCheck size={18} />
          <span>Acesso protegido por RBAC e conformidade LGPD (Lei nº 13.709/2018)</span>
        </div>
      </aside>

      {/* Formulário */}
      <main className="auth-side-form">
        <div className="auth-box">
          <div style={{ marginBottom: 24 }}>
            <Link href="/" className="btn btn-ghost btn-sm" style={{ paddingLeft: 0 }}>
              <ArrowLeft size={16} /> Voltar à página inicial
            </Link>
          </div>

          <h1 style={{ fontSize: 32, marginBottom: 8 }}>Entrar na plataforma</h1>
          <p style={{ margin: "0 0 24px", fontSize: 14, color: "var(--ink-secondary)" }}>
            Informe seu e-mail e senha para acessar sua área exclusiva.
          </p>

          {error && (
            <div className="alert alert-danger" style={{ marginBottom: 18 }}>
              {error}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 16 }}
          >
            <div className="field">
              <label className="label" htmlFor="login-email">
                E-mail
              </label>
              <input
                id="login-email"
                type="email"
                className="input"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
              />
            </div>

            <div className="field">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <label className="label" htmlFor="login-password">
                  Senha
                </label>
                <Link
                  href="/recuperar-senha"
                  style={{ fontSize: 12, color: "var(--brand)", fontWeight: 600 }}
                >
                  Esqueci minha senha
                </Link>
              </div>
              <input
                id="login-password"
                type="password"
                className="input"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <button
              type="submit"
              id="login-submit-btn"
              className="btn btn-primary btn-lg"
              disabled={loading}
              style={{ width: "100%", marginTop: 4 }}
            >
              <Lock size={16} />
              {loading ? "Autenticando..." : "Entrar"}
              <ArrowRight size={16} />
            </button>
          </form>

          <p
            style={{
              textAlign: "center",
              fontSize: 13,
              color: "var(--ink-secondary)",
              marginTop: 20,
            }}
          >
            Ainda não faz parte da consultoria?{" "}
            <Link href="/#planos" style={{ color: "var(--brand)", fontWeight: 600 }}>
              Conheça os planos
            </Link>
          </p>

          {/* Acesso rápido de demonstração para testar os perfis RBAC */}
          <details
            className="card-subtle"
            style={{ marginTop: 26, padding: 14 }}
            open
          >
            <summary
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "var(--ink-secondary)",
                cursor: "pointer",
              }}
            >
              Contas de teste por perfil (RBAC)
            </summary>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{
                    justifyContent: "space-between",
                    textAlign: "left",
                    padding: "9px 12px",
                    height: "auto",
                    whiteSpace: "normal",
                  }}
                  disabled={loading}
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pw);
                    submitCredentials(acc.email, acc.pw);
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{acc.label}</div>
                    <div style={{ fontSize: 11, color: "var(--ink-muted)", fontWeight: 400 }}>
                      {acc.role}
                    </div>
                  </div>
                  <ArrowRight size={14} style={{ flexShrink: 0 }} />
                </button>
              ))}
            </div>
          </details>
        </div>
      </main>
    </div>
  );
}
