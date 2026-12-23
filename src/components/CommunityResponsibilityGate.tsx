"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  MessageSquareHeart,
  ShieldCheck,
} from "lucide-react";
import {
  COMMUNITY_RESPONSIBILITY_DECLARATION,
  COMMUNITY_RESPONSIBILITY_QUESTIONS,
  COMMUNITY_RESPONSIBILITY_VERSION,
} from "@/lib/community-responsibility";
import type { UserRole } from "@/lib/auth";

interface CommunityResponsibilityGateProps {
  role: UserRole;
  embedded?: boolean;
  onAccepted: (acceptedAt: string | null, message: string) => void;
}

export function CommunityResponsibilityGate({
  role,
  embedded = false,
  onAccepted,
}: CommunityResponsibilityGateProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [missingIds, setMissingIds] = useState<string[]>([]);
  const [incorrectMap, setIncorrectMap] = useState<Record<string, string>>({});

  const totalQuestions = COMMUNITY_RESPONSIBILITY_QUESTIONS.length;
  const answeredCount = COMMUNITY_RESPONSIBILITY_QUESTIONS.filter(
    (q) => Boolean(answers[q.id])
  ).length;
  const progressPct = Math.round((answeredCount / totalQuestions) * 100);

  function handleSelectOption(questionId: string, optionId: string) {
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
    setMissingIds((prev) => prev.filter((id) => id !== questionId));
    setIncorrectMap((prev) => {
      if (!prev[questionId]) return prev;
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    setFormError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/community/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers,
          declarationAccepted,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setFormError(
          json.error ||
            "Não foi possível confirmar o questionário de responsabilidade."
        );
        setMissingIds(Array.isArray(json.missing) ? json.missing : []);
        setIncorrectMap(
          json.incorrect && typeof json.incorrect === "object"
            ? json.incorrect
            : {}
        );
        return;
      }

      onAccepted(
        json.acceptedAt ?? null,
        json.message ||
          "Questionário de responsabilidade confirmado! Acesso ao Feed da Comunidade liberado."
      );
    } catch {
      setFormError("Erro de conexão ao enviar o questionário. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  const roleContext =
    role === "DOCTOR"
      ? "Como médico consultor, sua confirmação reforça o compromisso com a ética, privacidade clínica e respeito nas interações com os mentorados."
      : role === "ADMIN"
      ? "Como administrador da clínica, sua confirmação registra o alinhamento com as diretrizes de convivência, privacidade e moderação do feed."
      : "Esse passo rápido garante que todos utilizem o feed para compartilhar fotos, conquistas e informações do processo sem infringir as regras.";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 820 }}>
      {!embedded && (
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <h1 className="page-title">Feed da Comunidade</h1>
            <p className="page-subtitle">
              Confirmação de responsabilidade no compartilhamento de fotos e comentários
            </p>
          </div>
        </div>
      )}

      {/* Card introdutório */}
      <section
        className="card"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 16,
          borderColor: "hsl(158, 28%, 78%)",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: "var(--radius-md)",
              background: "var(--brand-soft)",
              color: "var(--brand-ink)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <ShieldCheck size={24} />
          </div>
          <div style={{ flex: 1 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
                marginBottom: 4,
              }}
            >
              <h2 className="card-title" style={{ margin: 0 }}>
                Questionário de Responsabilidade do Feed
              </h2>
              <span className="badge badge-brand">
                Obrigatório no 1º acesso · v{COMMUNITY_RESPONSIBILITY_VERSION}
              </span>
            </div>
            <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--ink-secondary)" }}>
              {roleContext}
            </p>
          </div>
        </div>

        <div
          className="grid-2"
          style={{ gap: 12 }}
        >
          <div
            className="card-subtle"
            style={{
              padding: "12px 14px",
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
              fontSize: 13,
            }}
          >
            <Camera size={17} style={{ color: "var(--brand)", flexShrink: 0, marginTop: 2 }} />
            <span>
              <strong>Fotos do processo:</strong> compartilhe apenas imagens próprias ou
              autorizadas, sem dados sensíveis ou exposição indevida.
            </span>
          </div>
          <div
            className="card-subtle"
            style={{
              padding: "12px 14px",
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
              fontSize: 13,
            }}
          >
            <MessageSquareHeart
              size={17}
              style={{ color: "var(--brand)", flexShrink: 0, marginTop: 2 }}
            />
            <span>
              <strong>Comentários respeitosos:</strong> foco em apoio, motivação e troca
              saudável, sem julgamentos ou recomendações médicas não autorizadas.
            </span>
          </div>
        </div>

        {/* Progresso */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 12,
              fontWeight: 600,
              color: "var(--ink-secondary)",
            }}
          >
            <span>Progresso do questionário</span>
            <span className="mono">
              {answeredCount} / {totalQuestions} respondidas
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </section>

      {formError && (
        <div className="alert alert-danger" role="alert">
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{formError}</span>
          </div>
        </div>
      )}

      {/* Formulário de perguntas */}
      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", gap: 16 }}
      >
        {COMMUNITY_RESPONSIBILITY_QUESTIONS.map((q) => {
          const selected = answers[q.id];
          const isMissing = missingIds.includes(q.id);
          const wrongHint = incorrectMap[q.id];
          const hasIssue = isMissing || Boolean(wrongHint);

          return (
            <fieldset
              key={q.id}
              id={`responsibility-question-${q.id}`}
              className="card"
              style={{
                margin: 0,
                display: "flex",
                flexDirection: "column",
                gap: 12,
                borderColor: hasIssue ? "var(--danger)" : undefined,
              }}
            >
              <div>
                <legend
                  style={{
                    fontWeight: 700,
                    fontSize: 15,
                    color: "var(--ink-primary)",
                    padding: 0,
                  }}
                >
                  {q.title}
                </legend>
                <span className="hint">{q.description}</span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {q.options.map((opt) => {
                  const checked = selected === opt.id;
                  return (
                    <label
                      key={opt.id}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        padding: "11px 13px",
                        borderRadius: "var(--radius-sm)",
                        border: `1px solid ${
                          checked
                            ? wrongHint
                              ? "var(--danger)"
                              : "var(--brand)"
                            : "var(--border-subtle)"
                        }`,
                        background: checked
                          ? wrongHint
                            ? "var(--danger-soft)"
                            : "var(--brand-soft)"
                          : "var(--bg-canvas)",
                        cursor: "pointer",
                        fontSize: 14,
                        lineHeight: 1.45,
                        transition: "all var(--transition)",
                      }}
                    >
                      <input
                        type="radio"
                        name={`quiz-${q.id}`}
                        value={opt.id}
                        checked={checked}
                        onChange={() => handleSelectOption(q.id, opt.id)}
                        style={{ marginTop: 3, flexShrink: 0, accentColor: "var(--brand)" }}
                      />
                      <span>{opt.label}</span>
                    </label>
                  );
                })}
              </div>

              {isMissing && (
                <div className="alert alert-warning" style={{ padding: "9px 12px", fontSize: 13 }}>
                  Selecione uma resposta para esta pergunta.
                </div>
              )}

              {wrongHint && (
                <div className="alert alert-danger" style={{ padding: "10px 12px", fontSize: 13 }}>
                  <span>
                    <strong>Revise esta resposta:</strong> {wrongHint}
                  </span>
                </div>
              )}
            </fieldset>
          );
        })}

        {/* Declaração final */}
        <section
          className="card"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 14,
            background: "var(--brand-soft)",
            borderColor: "hsl(158, 28%, 78%)",
          }}
        >
          <label
            htmlFor="community-responsibility-declaration"
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 12,
              cursor: "pointer",
              fontSize: 14,
              color: "var(--brand-ink)",
              lineHeight: 1.5,
            }}
          >
            <input
              id="community-responsibility-declaration"
              type="checkbox"
              checked={declarationAccepted}
              onChange={(e) => {
                setDeclarationAccepted(e.target.checked);
                setFormError(null);
              }}
              style={{ marginTop: 4, flexShrink: 0, accentColor: "var(--brand)" }}
            />
            <span>
              <strong>Termo de Responsabilidade:</strong> {COMMUNITY_RESPONSIBILITY_DECLARATION}
            </span>
          </label>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <span className="hint" style={{ color: "var(--brand-ink)" }}>
              Esta confirmação é registrada uma única vez no seu histórico de consentimentos.
            </span>

            <button
              type="submit"
              id="community-responsibility-submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              <CheckCircle2 size={16} />
              {submitting
                ? "Validando respostas..."
                : "Confirmar responsabilidade e acessar o Feed"}
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
