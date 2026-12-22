import Link from "next/link";
import {
  ArrowRight,
  Check,
  ShieldCheck,
  Stethoscope,
  Utensils,
  ClipboardCheck,
  Users,
  Lock,
  ExternalLink,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getSession, getRoleHomePath } from "@/lib/auth";
import { formatCurrencyBRL } from "@/lib/week";
import { getPublicVideoConfig } from "@/lib/site-config";
import { BrandMark } from "@/components/BrandMark";
import { PublicVideoPopout } from "@/components/PublicVideoPopout";

export const dynamic = "force-dynamic";

const DOCTOR_NAME = "Dr. Matheus Borges Coronado";
const DOCTOR_CRM = "CRM-SP 274428";
const DOCTOR_INSTAGRAM_URL =
  "https://www.instagram.com/dr.matheuscoronado?bqrl=MWEwaWxiZzl3b2Q0cw%3D%3D";
const DOCTOR_INSTAGRAM_HANDLE = "@dr.matheuscoronado";

const INTERVAL_LABEL: Record<string, string> = {
  MONTHLY: "/mês · cobrança mensal",
  QUARTERLY: "/mês · ciclo trimestral",
  SEMIANNUAL: "/mês · ciclo semestral",
};

function InstagramGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

export default async function LandingPage() {
  const [plans, session, videoConfig] = await Promise.all([
    prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: "asc" },
    }),
    getSession(),
    getPublicVideoConfig(),
  ]);

  const portalHref = session ? getRoleHomePath(session.role) : "/login";

  return (
    <div>
      {/* Vídeo em Pop-out configurável pelo painel Admin */}
      <PublicVideoPopout config={videoConfig} />

      {/* Header */}
      <header className="pub-header">
        <div className="container pub-header-inner">
          <Link href="/" className="brand-lockup">
            <BrandMark size={42} />
            <div>
              <div className="brand-name">{DOCTOR_NAME}</div>
              <span className="brand-sub">Medicina do Emagrecimento · {DOCTOR_CRM}</span>
            </div>
          </Link>

          <nav className="pub-nav" aria-label="Navegação principal">
            <a href="#como-funciona">Como funciona</a>
            <a href="#metodologia">Metodologia</a>
            <a href="#sobre-o-medico">O Médico</a>
            <a href="#planos">Planos</a>
            <a href="#duvidas">Dúvidas</a>
          </nav>

          <div className="pub-actions">
            <Link
              href={portalHref}
              id="nav-login-btn"
              className="btn btn-secondary btn-sm"
            >
              {session ? "Acessar minha área" : "Entrar"}
            </Link>
            <a href="#planos" id="nav-plans-btn" className="btn btn-primary btn-sm">
              Conhecer planos
            </a>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="hero-section">
          <div className="container hero-grid">
            <div>
              <p className="hero-eyebrow">
                Consultoria Médica de Emagrecimento · Protocolo Baseado em Evidências
              </p>
              <h1 className="hero-h1">
                Emagrecimento clínico com precisão médica, nutrição real e acompanhamento semanal.
              </h1>
              <p className="hero-lead">
                Conduzimos sua jornada de perda de peso — incluindo protocolos modernos como
                Mounjaro (tirzepatida) — unindo revisão médica semanal, dieta programada com
                banco nutricional TACO/TBCA, metas individuais e uma comunidade privada de
                constância.
              </p>

              <div className="hero-cta-row">
                <a href="#planos" id="hero-cta-plans" className="btn btn-primary btn-lg">
                  Escolher meu plano
                  <ArrowRight size={18} />
                </a>
                <Link href={portalHref} id="hero-cta-login" className="btn btn-secondary btn-lg">
                  {session ? "Ir para meu painel" : "Já sou paciente ou médico"}
                </Link>
              </div>

              <div className="hero-metrics">
                <div>
                  <span className="hero-metric-val">1x/semana</span>
                  <span className="hero-metric-label">
                    Check-in clínico com alerta direto ao médico
                  </span>
                </div>
                <div>
                  <span className="hero-metric-val">TACO / TBCA</span>
                  <span className="hero-metric-label">
                    Diário com medidas caseiras e saldo calórico
                  </span>
                </div>
                <div>
                  <span className="hero-metric-val">LGPD</span>
                  <span className="hero-metric-label">
                    Isolamento estrito de dados de saúde
                  </span>
                </div>
              </div>
            </div>

            <div className="hero-portrait-frame">
              <img
                src="/images/dr-matheus-jaleco.jpg"
                alt={`${DOCTOR_NAME} — ${DOCTOR_CRM}, médico responsável pela consultoria de emagrecimento`}
              />
              <div className="hero-caption-strip">
                <span>{DOCTOR_NAME}</span>
                <span className="mono" style={{ fontWeight: 600, color: "var(--brand)" }}>
                  {DOCTOR_CRM}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Como Funciona */}
        <section id="como-funciona" className="section-block section-alt">
          <div className="container">
            <div className="section-head">
              <p className="section-kicker">Fluxo do Acompanhamento</p>
              <h2 className="section-title">
                Da contratação ao resultado sustentável, sem deixar você sozinho entre consultas.
              </h2>
              <p className="section-desc">
                Diferente de atendimentos isolados, nossa plataforma conecta o médico consultor à
                sua rotina alimentar e clínica toda semana.
              </p>
            </div>

            <div className="grid-4">
              <article className="step-card">
                <span className="step-num">01 · VÍNCULO MÉDICO</span>
                <h3 style={{ fontSize: 21 }}>Alocação individual</h3>
                <p style={{ margin: 0, fontSize: 14, color: "var(--ink-secondary)" }}>
                  Ao assinar seu plano, você é vinculado a um médico consultor exclusivo que
                  acompanha sua evolução clínica com sigilo total.
                </p>
              </article>

              <article className="step-card">
                <span className="step-num">02 · PLANO & METAS</span>
                <h3 style={{ fontSize: 21 }}>Dieta e metas sob medida</h3>
                <p style={{ margin: 0, fontSize: 14, color: "var(--ink-secondary)" }}>
                  Seu médico define metas diárias de calorias, proteínas, carboidratos, gorduras e
                  água, além de montar sua dieta programada por refeição.
                </p>
              </article>

              <article className="step-card">
                <span className="step-num">03 · ROTINA & CHECK-IN</span>
                <h3 style={{ fontSize: 21 }}>Diário e avaliação semanal</h3>
                <p style={{ margin: 0, fontSize: 14, color: "var(--ink-secondary)" }}>
                  Registre refeições com medidas caseiras em segundos e envie o questionário
                  semanal do protocolo (fome, treinos, intestino e efeitos colaterais).
                </p>
              </article>

              <article className="step-card">
                <span className="step-num">04 · AJUSTE CONTÍNUO</span>
                <h3 style={{ fontSize: 21 }}>Decisões clínicas rápidas</h3>
                <p style={{ margin: 0, fontSize: 14, color: "var(--ink-secondary)" }}>
                  Cada check-in envia um relatório estruturado por e-mail e gera um alerta no
                  painel do médico para ajustes seguros de dose e dieta.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Metodologia + Plataforma Integrada */}
        <section id="metodologia" className="section-block">
          <div className="container">
            <div className="hero-grid" style={{ gap: 48 }}>
              <div className="hero-photo-frame">
                <img
                  src="/images/nutricao-editorial.jpg"
                  alt="Refeição saudável equilibrada com proteína magra, vegetais frescos e hidratação"
                />
              </div>

              <div>
                <p className="section-kicker">Metodologia Clínica & Nutricional</p>
                <h2 className="section-title">
                  Emagrecer perdendo gordura — preservando massa magra e qualidade de vida.
                </h2>
                <p className="section-desc" style={{ marginBottom: 28 }}>
                  Terapias modernas como o Mounjaro transformam o controle do apetite, mas exigem
                  monitoramento rigoroso de proteína, hidratação, funcionamento intestinal e
                  manejo precoce de efeitos adversos.
                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                  <div style={{ display: "flex", gap: 14 }}>
                    <Utensils size={20} style={{ color: "var(--brand)", flexShrink: 0, marginTop: 3 }} />
                    <div>
                      <strong style={{ display: "block", marginBottom: 2 }}>
                        Aba Nutricional Inteligente (TACO / TBCA)
                      </strong>
                      <span style={{ fontSize: 14, color: "var(--ink-secondary)" }}>
                        Consulte sua dieta programada, registre refeições em colheres, fatias ou
                        gramas e acompanhe seu saldo calórico e proteico em tempo real.
                      </span>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 14 }}>
                    <ClipboardCheck
                      size={20}
                      style={{ color: "var(--brand)", flexShrink: 0, marginTop: 3 }}
                    />
                    <div>
                      <strong style={{ display: "block", marginBottom: 2 }}>
                        Protocolo Semanal Estruturado
                      </strong>
                      <span style={{ fontSize: 14, color: "var(--ink-secondary)" }}>
                        Mapeamento de peso, controle da fome, treinos, hidratação, intestino,
                        reações no local da aplicação e intensidade de efeitos colaterais (0 a 3).
                      </span>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 14 }}>
                    <Users size={20} style={{ color: "var(--brand)", flexShrink: 0, marginTop: 3 }} />
                    <div>
                      <strong style={{ display: "block", marginBottom: 2 }}>
                        Comunidade Privada de Motivação
                      </strong>
                      <span style={{ fontSize: 14, color: "var(--ink-secondary)" }}>
                        Compartilhe conquistas diárias usando nome de exibição escolhido por você,
                        mantendo seu prontuário e dados clínicos 100% privados.
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Sobre o Médico */}
        <section id="sobre-o-medico" className="section-block section-alt">
          <div className="container">
            <div className="card doctor-editorial-card">
              <div className="doctor-photo-diptych">
                <div className="doctor-photo-main">
                  <img
                    src="/images/dr-matheus-editorial.jpg"
                    alt={`${DOCTOR_NAME} — Direção Clínica`}
                  />
                  <div className="doctor-photo-seal" aria-hidden="true">
                    <BrandMark size={30} variant="bare" />
                  </div>
                </div>
                <div className="doctor-photo-secondary">
                  <img
                    src="/images/dr-matheus-consultor.jpg"
                    alt={`${DOCTOR_NAME} com estetoscópio`}
                  />
                </div>
              </div>

              <div>
                <p className="section-kicker">Direção Clínica</p>
                <h2 className="section-title" style={{ marginBottom: 8 }}>
                  {DOCTOR_NAME}
                </h2>
                <p
                  className="mono"
                  style={{
                    fontSize: 13,
                    color: "var(--brand)",
                    margin: "0 0 18px",
                    fontWeight: 600,
                  }}
                >
                  {DOCTOR_CRM} · Medicina do Emagrecimento & Saúde Metabólica
                </p>
                <p style={{ margin: "0 0 18px", color: "var(--ink-secondary)", fontSize: 15 }}>
                  “A tecnologia na medicina só faz sentido quando aproxima o médico da vida real do
                  paciente. Construímos esta consultoria para que cada ajuste nutricional, cada
                  dúvida sobre o protocolo e cada pequena vitória da semana tenham olhar médico
                  atento e dados objetivos.”
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 22 }}>
                  <span className="badge badge-brand">
                    <Stethoscope size={14} /> Medicina Baseada em Evidências
                  </span>
                  <span className="badge badge-neutral">
                    <ShieldCheck size={14} /> Sigilo Médico & LGPD
                  </span>
                  <span className="badge badge-neutral">
                    <Lock size={14} /> Acesso Segmentado por Perfil
                  </span>
                </div>

                <a
                  href={DOCTOR_INSTAGRAM_URL}
                  id="doctor-instagram-link"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-instagram"
                >
                  <InstagramGlyph size={16} />
                  <span>Acompanhe no Instagram {DOCTOR_INSTAGRAM_HANDLE}</span>
                  <ExternalLink size={14} />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Seção de Planos e Pagamento */}
        <section id="planos" className="section-block">
          <div className="container">
            <div className="section-head">
              <p className="section-kicker">Planos e Assinaturas</p>
              <h2 className="section-title">
                Escolha o ciclo ideal para sua jornada de emagrecimento.
              </h2>
              <p className="section-desc">
                Contratação segura via PIX, cartão de crédito recorrente ou boleto. Acesso liberado
                imediatamente após confirmação com vínculo automático ao seu médico consultor.
              </p>
            </div>

            <div className="grid-3">
              {plans.map((plan) => {
                const features = JSON.parse(plan.featuresJson) as string[];
                return (
                  <article
                    key={plan.id}
                    className={`plan-card ${plan.isHighlighted ? "highlighted" : ""}`}
                  >
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          marginBottom: 14,
                          minHeight: 26,
                        }}
                      >
                        <h3 style={{ fontSize: 24 }}>{plan.name}</h3>
                        {plan.badgeText && (
                          <span
                            className="badge"
                            style={
                              plan.isHighlighted
                                ? {
                                    background: "rgba(255,255,255,0.18)",
                                    color: "#ffffff",
                                  }
                                : {
                                    background: "var(--brand-soft)",
                                    color: "var(--brand-ink)",
                                  }
                            }
                          >
                            {plan.badgeText}
                          </span>
                        )}
                      </div>

                      <p
                        className="plan-muted"
                        style={{
                          margin: "0 0 22px",
                          fontSize: 14,
                          color: plan.isHighlighted
                            ? "rgba(255,255,255,0.84)"
                            : "var(--ink-secondary)",
                        }}
                      >
                        {plan.tagline}
                      </p>

                      <div style={{ marginBottom: 22 }}>
                        <div className="plan-price tabular">
                          {formatCurrencyBRL(plan.priceCents)}
                        </div>
                        <div
                          className="plan-muted"
                          style={{
                            fontSize: 12,
                            marginTop: 4,
                            color: plan.isHighlighted
                              ? "rgba(255,255,255,0.75)"
                              : "var(--ink-muted)",
                          }}
                        >
                          {INTERVAL_LABEL[plan.billingInterval] || "/mês"}
                        </div>
                      </div>

                      <ul className="plan-features">
                        {features.map((feat) => (
                          <li key={feat}>
                            <Check
                              size={16}
                              style={{
                                flexShrink: 0,
                                marginTop: 3,
                                color: plan.isHighlighted ? "#c3f0e0" : "var(--brand)",
                              }}
                            />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link
                      href={`/checkout/${plan.slug}`}
                      id={`plan-cta-${plan.slug}`}
                      className={
                        plan.isHighlighted ? "btn btn-secondary btn-lg" : "btn btn-primary btn-lg"
                      }
                      style={{
                        width: "100%",
                        ...(plan.isHighlighted
                          ? { background: "#ffffff", color: "var(--brand)", borderColor: "#ffffff" }
                          : {}),
                      }}
                    >
                      Contratar {plan.name}
                      <ArrowRight size={16} />
                    </Link>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="duvidas" className="section-block section-alt">
          <div className="container-narrow">
            <div className="section-head">
              <p className="section-kicker">Perguntas Frequentes</p>
              <h2 className="section-title">Dúvidas sobre o acompanhamento e privacidade</h2>
            </div>

            <div className="faq-list">
              <details className="faq-item" open>
                <summary>Quem pode visualizar meus dados clínicos e questionários semanais?</summary>
                <p>
                  Apenas você e o médico consultor ativamente vinculado ao seu perfil. Outros
                  pacientes e até mesmo outros médicos da clínica não têm acesso ao seu prontuário,
                  diário alimentar ou check-ins (isolamento rigoroso em conformidade com a LGPD).
                </p>
              </details>

              <details className="faq-item">
                <summary>Como funciona a privacidade no Feed da Comunidade?</summary>
                <p>
                  Na Comunidade você escolhe um nome de exibição (apelido) independente do seu nome
                  civil. Peso, dose de medicação e registros clínicos nunca são exibidos no feed.
                </p>
              </details>

              <details className="faq-item">
                <summary>Os medicamentos estão inclusos no valor da assinatura?</summary>
                <p>
                  Não. A assinatura contempla o acompanhamento médico estruturado, definição de
                  metas, prescrição alimentar, análise semanal dos check-ins e acesso integral à
                  plataforma digital. A prescrição medicamentosa depende sempre de avaliação médica
                  individualizada.
                </p>
              </details>

              <details className="faq-item">
                <summary>Posso cadastrar alimentos que não estejam na tabela TACO/TBCA?</summary>
                <p>
                  Sim! Além da base nutricional TACO/TBCA com medidas caseiras (colher, fatia, copo,
                  unidade e gramas), você e seu médico podem cadastrar alimentos ou suplementos
                  personalizados a qualquer momento.
                </p>
              </details>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="pub-footer">
        <div className="container">
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: 32,
              paddingBottom: 28,
              borderBottom: "1px solid rgba(255,255,255,0.14)",
            }}
          >
            <div style={{ maxWidth: 420 }}>
              <img
                src="/images/logo-mbc.png"
                alt={DOCTOR_NAME}
                className="footer-brand-logo"
              />
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>
                Plataforma digital de acompanhamento clínico-nutricional protegida pela LGPD (Lei nº
                13.709/2018). Este sistema não substitui atendimento de urgência ou emergência.
              </p>
            </div>

            <div style={{ display: "flex", gap: 36, fontSize: 14, flexWrap: "wrap" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <strong style={{ color: "#ffffff" }}>Navegação</strong>
                <a href="#como-funciona">Como funciona</a>
                <a href="#metodologia">Metodologia</a>
                <a href="#sobre-o-medico">O Médico</a>
                <a href="#planos">Planos</a>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <strong style={{ color: "#ffffff" }}>Acesso</strong>
                <Link href="/login">Área de Login</Link>
                <Link href="/recuperar-senha">Recuperar senha</Link>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <strong style={{ color: "#ffffff" }}>Redes Sociais</strong>
                <a
                  href={DOCTOR_INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: "inline-flex", alignItems: "center", gap: 7 }}
                >
                  <InstagramGlyph size={15} />
                  <span>{DOCTOR_INSTAGRAM_HANDLE}</span>
                </a>
              </div>
            </div>
          </div>

          <div
            style={{
              paddingTop: 20,
              fontSize: 12,
              color: "rgba(255,255,255,0.6)",
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <span>© {new Date().getFullYear()} Consultoria Médica {DOCTOR_NAME}.</span>
            <span>
              Responsável Técnico: {DOCTOR_NAME} — {DOCTOR_CRM}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
