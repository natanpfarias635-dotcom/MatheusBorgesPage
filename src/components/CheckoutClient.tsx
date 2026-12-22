"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, CreditCard, Lock, QrCode, FileText } from "lucide-react";
import { formatCurrencyBRL } from "@/lib/week";

interface CheckoutPlan {
  slug: string;
  name: string;
  tagline: string;
  priceCents: number;
  billingInterval: string;
  features: string[];
}

export function CheckoutClient({ plan }: { plan: CheckoutPlan }) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [communityDisplayName, setCommunityDisplayName] = useState("");
  const [initialWeightKg, setInitialWeightKg] = useState("");
  const [targetWeightKg, setTargetWeightKg] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"PIX" | "CREDIT_CARD" | "BOLETO">("PIX");
  const [acceptedLgpd, setAcceptedLgpd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planSlug: plan.slug,
          fullName,
          email,
          phone,
          password,
          communityDisplayName:
            communityDisplayName.trim() || fullName.split(" ")[0] || "Paciente",
          initialWeightKg: initialWeightKg ? Number(initialWeightKg) : undefined,
          targetWeightKg: targetWeightKg ? Number(targetWeightKg) : undefined,
          heightCm: heightCm ? Number(heightCm) : undefined,
          paymentMethod,
          acceptedLgpd,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível concluir a contratação.");
        return;
      }

      router.push(data.redirectTo || "/paciente");
      router.refresh();
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-canvas)", padding: "32px 0 64px" }}>
      <div className="container">
        <div style={{ marginBottom: 24 }}>
          <Link href="/#planos" className="btn btn-ghost btn-sm">
            <ArrowLeft size={16} /> Voltar aos planos
          </Link>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1.25fr) minmax(300px, 0.75fr)",
            gap: 28,
            alignItems: "start",
          }}
          className="checkout-grid"
        >
          <form onSubmit={handleSubmit} className="card" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div>
              <h1 style={{ fontSize: 30, marginBottom: 6 }}>Finalizar contratação</h1>
              <p style={{ margin: 0, fontSize: 14, color: "var(--ink-secondary)" }}>
                Crie sua conta segura de paciente, escolha a forma de pagamento e comece seu
                acompanhamento médico hoje mesmo.
              </p>
            </div>

            {error && <div className="alert alert-danger">{error}</div>}

            <div className="grid-2">
              <div className="field">
                <label className="label" htmlFor="checkout-name">
                  Nome completo (prontuário privado)
                </label>
                <input
                  id="checkout-name"
                  className="input"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex.: Ana Paula Ferreira"
                />
              </div>

              <div className="field">
                <label className="label" htmlFor="checkout-display">
                  Nome de exibição na Comunidade
                </label>
                <input
                  id="checkout-display"
                  className="input"
                  required
                  value={communityDisplayName}
                  onChange={(e) => setCommunityDisplayName(e.target.value)}
                  placeholder="Ex.: Ana em Foco"
                />
                <span className="hint">Seu nome civil nunca aparece no feed público.</span>
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label className="label" htmlFor="checkout-email">
                  E-mail de acesso
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  className="input"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@email.com"
                />
              </div>

              <div className="field">
                <label className="label" htmlFor="checkout-phone">
                  WhatsApp / Telefone
                </label>
                <input
                  id="checkout-phone"
                  className="input"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                />
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="checkout-password">
                Senha de acesso (mín. 8 caracteres)
              </label>
              <input
                id="checkout-password"
                type="password"
                className="input"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Crie uma senha forte"
              />
            </div>

            <div className="grid-3">
              <div className="field">
                <label className="label" htmlFor="checkout-weight">
                  Peso atual (kg)
                </label>
                <input
                  id="checkout-weight"
                  type="number"
                  step="0.1"
                  className="input"
                  value={initialWeightKg}
                  onChange={(e) => setInitialWeightKg(e.target.value)}
                  placeholder="Ex.: 84.5"
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="checkout-target">
                  Peso meta (kg)
                </label>
                <input
                  id="checkout-target"
                  type="number"
                  step="0.1"
                  className="input"
                  value={targetWeightKg}
                  onChange={(e) => setTargetWeightKg(e.target.value)}
                  placeholder="Ex.: 70.0"
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="checkout-height">
                  Altura (cm)
                </label>
                <input
                  id="checkout-height"
                  type="number"
                  className="input"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="Ex.: 168"
                />
              </div>
            </div>

            <div className="field">
              <span className="label">Forma de pagamento (Gateway Asaas / Stripe)</span>
              <div className="grid-3">
                {[
                  { id: "PIX" as const, label: "PIX", icon: <QrCode size={16} /> },
                  { id: "CREDIT_CARD" as const, label: "Cartão", icon: <CreditCard size={16} /> },
                  { id: "BOLETO" as const, label: "Boleto", icon: <FileText size={16} /> },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPaymentMethod(opt.id)}
                    className={`btn ${
                      paymentMethod === opt.id ? "btn-primary" : "btn-secondary"
                    }`}
                  >
                    {opt.icon}
                    {opt.label}
                  </button>
                ))}
              </div>
              <span className="hint">
                Ambiente demonstrativo integrado à camada de gateway Asaas/Stripe: a assinatura é
                ativada instantaneamente para você testar toda a área do paciente.
              </span>
            </div>

            <label
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 10,
                padding: 14,
                background: "var(--bg-subtle)",
                borderRadius: "var(--radius-sm)",
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              <input
                id="checkout-lgpd"
                type="checkbox"
                checked={acceptedLgpd}
                onChange={(e) => setAcceptedLgpd(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>
                Declaro que li e aceito os <strong>Termos de Uso</strong>, a{" "}
                <strong>Política de Privacidade</strong>, as{" "}
                <strong>Regras da Comunidade</strong> e autorizo o tratamento dos meus dados
                pessoais sensíveis de saúde para acompanhamento médico exclusivo (LGPD — Lei nº
                13.709/2018).
              </span>
            </label>

            <button
              type="submit"
              id="checkout-submit-btn"
              className="btn btn-primary btn-lg"
              disabled={loading}
              style={{ width: "100%" }}
            >
              <Lock size={16} />
              {loading
                ? "Processando contratação..."
                : `Confirmar assinatura · ${formatCurrencyBRL(plan.priceCents)}/mês`}
            </button>
          </form>

          {/* Resumo do Plano */}
          <aside className="card" style={{ position: "sticky", top: 24 }}>
            <span className="badge badge-brand" style={{ marginBottom: 12 }}>
              Resumo do Plano
            </span>
            <h2 style={{ fontSize: 26, marginBottom: 6 }}>{plan.name}</h2>
            <p style={{ margin: "0 0 18px", fontSize: 14, color: "var(--ink-secondary)" }}>
              {plan.tagline}
            </p>
            <div
              className="tabular"
              style={{
                fontFamily: "var(--font-serif)",
                fontSize: 34,
                paddingBottom: 16,
                marginBottom: 16,
                borderBottom: "1px solid var(--border-subtle)",
              }}
            >
              {formatCurrencyBRL(plan.priceCents)}
              <span style={{ fontSize: 14, fontFamily: "var(--font-sans)", color: "var(--ink-muted)" }}>
                {" "}
                /mês
              </span>
            </div>

            <ul className="plan-features" style={{ marginBottom: 20 }}>
              {plan.features.map((f) => (
                <li key={f}>
                  <Check size={16} style={{ color: "var(--brand)", flexShrink: 0, marginTop: 3 }} />
                  <span>{f}</span>
                </li>
              ))}
            </ul>

            <div className="alert alert-info" style={{ fontSize: 12 }}>
              Seus dados clínicos são vinculados exclusivamente ao médico responsável e protegidos
              por criptografia e trilha de auditoria LGPD.
            </div>
          </aside>
        </div>
      </div>

      <style jsx>{`
        @media (max-width: 900px) {
          .checkout-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}
