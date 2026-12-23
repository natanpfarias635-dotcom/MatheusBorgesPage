"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  Flag,
  ImagePlus,
  MessageCircle,
  Send,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { COMMUNITY_CATEGORIES, REACTION_TYPES } from "@/lib/constants";
import {
  COMMUNITY_RESPONSIBILITY_QUESTIONS,
  COMMUNITY_RESPONSIBILITY_VERSION,
} from "@/lib/community-responsibility";
import { CommunityResponsibilityGate } from "@/components/CommunityResponsibilityGate";
import { formatDateTimeBR } from "@/lib/week";
import type { UserRole } from "@/lib/auth";

interface CommunityCommentItem {
  id: string;
  content: string;
  createdAt: string;
  isMedicalTeam: boolean;
  authorRole: string;
  authorRoleLabel: string | null;
  authorDisplayName: string;
  isMyDoctor: boolean;
  isMyMentee: boolean;
  civilName: string | null;
  patientId: string | null;
  isOwnComment: boolean;
  canDelete: boolean;
}

interface CommunityPostItem {
  id: string;
  category: string;
  content: string;
  imageUrl: string | null;
  status: string;
  createdAt: string;
  isOwnPost: boolean;
  canModerate: boolean;
  author: {
    displayName: string;
    avatarUrl: string | null;
    role: string;
    isMedicalTeam: boolean;
    roleLabel: string | null;
    isMyDoctor: boolean;
    isMyMentee: boolean;
    patientId: string | null;
    civilName: string | null;
    linkedDoctorName: string | null;
  };
  reactionCounts: Record<string, number>;
  myReactions: string[];
  comments: CommunityCommentItem[];
}

interface CommunityMeta {
  viewerRole: UserRole;
  linkedMenteesCount: number;
  menteesPostsCount: number;
  consentAcceptedAt?: string | null;
  consentVersion?: string | null;
}

interface CommunityFeedProps {
  role: UserRole;
  embedded?: boolean;
}

export function CommunityFeed({ role, embedded = false }: CommunityFeedProps) {
  const isTeam = role === "DOCTOR" || role === "ADMIN";
  const composerCategories = COMMUNITY_CATEGORIES.filter(
    (c) => isTeam || !c.teamOnly
  );

  const [consentStatus, setConsentStatus] = useState<
    "CHECKING" | "REQUIRED" | "ACCEPTED"
  >("CHECKING");
  const [consentAcceptedAt, setConsentAcceptedAt] = useState<string | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);

  const [posts, setPosts] = useState<CommunityPostItem[]>([]);
  const [meta, setMeta] = useState<CommunityMeta>({
    viewerRole: role,
    linkedMenteesCount: 0,
    menteesPostsCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [scopeFilter, setScopeFilter] = useState<"ALL" | "MENTEES">("ALL");
  const [includeHidden, setIncludeHidden] = useState(false);

  // Composer
  const [content, setContent] = useState("");
  const [postCategory, setPostCategory] = useState<string>(
    isTeam ? "ORIENTACAO" : "CONQUISTA"
  );
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Comentários & Denúncia
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [commentErrors, setCommentErrors] = useState<Record<string, string>>({});
  const [commentSubmitting, setCommentSubmitting] = useState<Record<string, boolean>>({});
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const fetchFeedData = useCallback(
    async (cat: string, scope: "ALL" | "MENTEES", showHidden: boolean) => {
      const params = new URLSearchParams({ category: cat });
      if (role === "DOCTOR" && scope === "MENTEES") {
        params.set("scope", "MENTEES");
      }
      if (role === "ADMIN" && showHidden) {
        params.set("includeHidden", "1");
      }
      const res = await fetch(`/api/community/posts?${params.toString()}`);
      const json = await res.json();
      return { ok: res.ok, status: res.status, json };
    },
    [role]
  );

  const reloadPosts = useCallback(async () => {
    const { ok, status, json } = await fetchFeedData(
      categoryFilter,
      scopeFilter,
      includeHidden
    );
    if (status === 403 && json?.code === "COMMUNITY_RESPONSIBILITY_REQUIRED") {
      setConsentStatus("REQUIRED");
      return;
    }
    if (ok) {
      setConsentStatus("ACCEPTED");
      setPosts(json.posts || []);
      if (json.meta) {
        setMeta(json.meta);
        if (json.meta.consentAcceptedAt) {
          setConsentAcceptedAt(json.meta.consentAcceptedAt);
        }
      }
    }
  }, [categoryFilter, scopeFilter, includeHidden, fetchFeedData]);

  useEffect(() => {
    let active = true;
    fetch("/api/community/consent")
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (ok && json.accepted) {
          setConsentAcceptedAt(json.acceptedAt ?? null);
          setConsentStatus("ACCEPTED");
        } else {
          setConsentStatus("REQUIRED");
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setConsentStatus("REQUIRED");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (consentStatus !== "ACCEPTED") return;
    let active = true;
    fetchFeedData(categoryFilter, scopeFilter, includeHidden)
      .then(({ ok, status, json }) => {
        if (!active) return;
        if (status === 403 && json?.code === "COMMUNITY_RESPONSIBILITY_REQUIRED") {
          setConsentStatus("REQUIRED");
          return;
        }
        if (ok) {
          setPosts(json.posts || []);
          if (json.meta) {
            setMeta(json.meta);
            if (json.meta.consentAcceptedAt) {
              setConsentAcceptedAt(json.meta.consentAcceptedAt);
            }
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [consentStatus, categoryFilter, scopeFilter, includeHidden, fetchFeedData]);

  function handleResponsibilityAccepted(
    acceptedAt: string | null,
    message: string
  ) {
    setConsentAcceptedAt(acceptedAt);
    setNotice(message);
    setLoading(true);
    setConsentStatus("ACCEPTED");
  }

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError("A foto deve ter no máximo 4 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageDataUrl(String(reader.result));
    };
    reader.readAsDataURL(file);
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPosting(true);
    try {
      const res = await fetch("/api/community/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content,
          category: postCategory,
          imageDataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível publicar.");
        return;
      }
      setContent("");
      setImageDataUrl(null);
      setNotice(
        isTeam
          ? "Publicação enviada ao Feed da Comunidade!"
          : "Conquista publicada na comunidade!"
      );
      if (role === "DOCTOR" && scopeFilter === "MENTEES") {
        setScopeFilter("ALL");
      } else {
        await reloadPosts();
      }
    } finally {
      setPosting(false);
    }
  }

  async function handleReaction(postId: string, reactionType: string) {
    const res = await fetch(`/api/community/posts/${postId}/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reactionType }),
    });
    if (res.ok) {
      await reloadPosts();
    }
  }

  async function handleAddComment(e: React.FormEvent, postId: string) {
    e.preventDefault();
    const text = commentInputs[postId]?.trim();
    if (!text) return;

    setCommentErrors((prev) => ({ ...prev, [postId]: "" }));
    setCommentSubmitting((prev) => ({ ...prev, [postId]: true }));
    try {
      const res = await fetch(`/api/community/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCommentErrors((prev) => ({
          ...prev,
          [postId]: data.error || "Não foi possível enviar o comentário.",
        }));
        return;
      }
      setCommentInputs((prev) => ({ ...prev, [postId]: "" }));
      await reloadPosts();
    } finally {
      setCommentSubmitting((prev) => ({ ...prev, [postId]: false }));
    }
  }

  async function handleModeratePost(
    postId: string,
    status: "PUBLISHED" | "HIDDEN_BY_MOD" | "DELETED"
  ) {
    const confirmMsg =
      status === "DELETED"
        ? "Deseja realmente excluir esta publicação?"
        : status === "HIDDEN_BY_MOD"
        ? "Deseja ocultar esta publicação do feed pela moderação?"
        : "Deseja restaurar esta publicação no feed?";

    if (!window.confirm(confirmMsg)) return;

    const res = await fetch(`/api/community/posts/${postId}/moderate`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setNotice(
        status === "DELETED"
          ? "Publicação excluída."
          : status === "HIDDEN_BY_MOD"
          ? "Publicação ocultada pela moderação."
          : "Publicação restaurada no feed."
      );
      await reloadPosts();
    }
  }

  async function handleModerateComment(
    commentId: string,
    status: "HIDDEN_BY_MOD" | "DELETED"
  ) {
    const confirmMsg =
      status === "DELETED"
        ? "Deseja excluir este comentário?"
        : "Deseja ocultar este comentário pela moderação?";
    if (!window.confirm(confirmMsg)) return;

    const res = await fetch(`/api/community/comments/${commentId}/moderate`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setNotice(
        status === "DELETED"
          ? "Comentário excluído."
          : "Comentário ocultado pela moderação."
      );
      await reloadPosts();
    }
  }

  async function handleReportSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reportingPostId) return;
    const res = await fetch("/api/community/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "POST",
        postId: reportingPostId,
        reason: reportReason,
      }),
    });
    if (res.ok) {
      setReportingPostId(null);
      setReportReason("");
      setNotice("Denúncia enviada para a equipe de moderação.");
    }
  }

  const subtitle =
    role === "DOCTOR"
      ? "Acompanhe as conquistas da comunidade, comente em publicações e interaja com seus mentorados"
      : role === "ADMIN"
      ? "Publique comunicados, interaja com os participantes e acompanhe o engajamento da comunidade"
      : "Compartilhe pequenas vitórias diárias e fortaleça a constância com outros pacientes";

  if (consentStatus === "CHECKING") {
    return <div className="card">Carregando Feed da Comunidade...</div>;
  }

  if (consentStatus === "REQUIRED") {
    return (
      <CommunityResponsibilityGate
        role={role}
        embedded={embedded}
        onAccepted={handleResponsibilityAccepted}
      />
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22, maxWidth: 860 }}>
      {!embedded && (
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <h1 className="page-title">Feed da Comunidade</h1>
            <p className="page-subtitle">{subtitle}</p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              id="community-rules-btn"
              className="btn btn-soft btn-sm"
              onClick={() => setShowRulesModal(true)}
            >
              <BookOpen size={15} /> Regras do Feed
            </button>
            {role === "PATIENT" ? (
              <Link href="/paciente/perfil" className="btn btn-secondary btn-sm">
                Alterar nome de exibição
              </Link>
            ) : role === "DOCTOR" ? (
              <Link href="/medico" className="btn btn-secondary btn-sm">
                <Users size={15} /> Meus pacientes ({meta.linkedMenteesCount})
              </Link>
            ) : (
              <Link href="/admin" className="btn btn-secondary btn-sm">
                Painel Administrativo
              </Link>
            )}
          </div>
        </div>
      )}

      {embedded && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            id="community-rules-btn"
            className="btn btn-soft btn-sm"
            onClick={() => setShowRulesModal(true)}
          >
            <BookOpen size={15} /> Regras do Feed
          </button>
        </div>
      )}

      {/* Aviso contextual por perfil */}
      <div className="alert alert-info" style={{ fontSize: 13 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {role === "DOCTOR" ? (
            <Stethoscope size={18} style={{ flexShrink: 0 }} />
          ) : (
            <ShieldCheck size={18} style={{ flexShrink: 0 }} />
          )}
          {role === "PATIENT" ? (
            <span>
              <strong>Privacidade garantida:</strong> somente o seu apelido da comunidade é exibido
              aqui. Seu nome civil, peso, dose e questionários clínicos são estritamente privados.
            </span>
          ) : role === "DOCTOR" ? (
            <span>
              <strong>Interação com seus mentorados (RBAC):</strong> você pode publicar orientações,
              reagir e comentar em qualquer publicação. As publicações dos seus{" "}
              <strong>{meta.linkedMenteesCount} paciente(s) vinculado(s)</strong> aparecem destacadas
              com o selo <strong>Seu mentorado</strong> e acesso direto ao prontuário; os demais
              participantes seguem protegidos apenas pelo apelido da comunidade.
            </span>
          ) : (
            <span>
              <strong>Visão administrativa do feed:</strong> você pode publicar avisos da clínica,
              comentar, reagir e moderar publicações ou comentários diretamente nesta tela.
            </span>
          )}
        </div>
      </div>

      {notice && (
        <div className="alert alert-success">
          <span>{notice}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setNotice(null)}
            style={{ padding: 4 }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handlePublish}
        className="card"
        style={{ display: "flex", flexDirection: "column", gap: 14 }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 15 }}>
            {role === "DOCTOR"
              ? "Publique uma orientação ou mensagem de incentivo"
              : role === "ADMIN"
              ? "Publique um comunicado ou incentivo da clínica"
              : "Compartilhe sua conquista de hoje"}
          </strong>
          {isTeam && (
            <span className="badge badge-brand" style={{ fontSize: 11 }}>
              {role === "DOCTOR" ? "Publicando como Médico Consultor" : "Publicando como Administração"}
            </span>
          )}
        </div>

        {error && <div className="alert alert-danger">{error}</div>}

        <textarea
          id="community-post-input"
          className="textarea"
          required
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={
            role === "DOCTOR"
              ? "Ex.: Dica da semana sobre aporte proteico, hidratação, rotina de treinos ou uma mensagem motivacional para seus mentorados..."
              : role === "ADMIN"
              ? "Ex.: Comunicado da coordenação clínica, novidades da plataforma ou mensagem de boas-vindas aos participantes..."
              : "Ex.: Fechei a meta de proteína e água hoje, completei o treino mesmo cansado(a), testei uma receita saudável..."
          }
        />

        {imageDataUrl && (
          <div style={{ position: "relative", maxWidth: 320 }}>
            <img
              src={imageDataUrl}
              alt="Pré-visualização da foto"
              style={{ borderRadius: "var(--radius-sm)", border: "1px solid var(--border-subtle)" }}
            />
            <button
              type="button"
              className="btn btn-danger btn-sm"
              style={{ position: "absolute", top: 8, right: 8 }}
              onClick={() => setImageDataUrl(null)}
            >
              <X size={14} />
            </button>
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <select
              className="select"
              style={{ width: "auto", padding: "7px 12px" }}
              value={postCategory}
              onChange={(e) => setPostCategory(e.target.value)}
            >
              {composerCategories.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>

            <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
              <ImagePlus size={15} /> Foto opcional
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageSelect}
                style={{ display: "none" }}
              />
            </label>
          </div>

          <button
            type="submit"
            id="community-publish-btn"
            className="btn btn-primary btn-sm"
            disabled={posting}
          >
            <Send size={14} />
            {posting
              ? "Publicando..."
              : isTeam
              ? "Publicar no feed"
              : "Publicar conquista"}
          </button>
        </div>
      </form>

      {/* Filtros de Escopo (Médico / Admin) */}
      {role === "DOCTOR" && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              id="community-scope-all"
              className={`btn btn-sm ${scopeFilter === "ALL" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setScopeFilter("ALL")}
            >
              Toda a comunidade
            </button>
            <button
              type="button"
              id="community-scope-mentees"
              className={`btn btn-sm ${scopeFilter === "MENTEES" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setScopeFilter("MENTEES")}
            >
              <Users size={14} /> Meus mentorados ({meta.menteesPostsCount})
            </button>
          </div>
        </div>
      )}

      {role === "ADMIN" && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13,
              color: "var(--ink-secondary)",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={includeHidden}
              onChange={(e) => setIncludeHidden(e.target.checked)}
            />
            <span>Mostrar publicações ocultadas pela moderação</span>
          </label>
        </div>
      )}

      {/* Filtros por Categoria */}
      <div className="tabs" style={{ marginBottom: 4 }}>
        <button
          type="button"
          className={`tab-btn ${categoryFilter === "ALL" ? "active" : ""}`}
          onClick={() => setCategoryFilter("ALL")}
        >
          Todas
        </button>
        {COMMUNITY_CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            className={`tab-btn ${categoryFilter === c.key ? "active" : ""}`}
            onClick={() => setCategoryFilter(c.key)}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Feed */}
      {loading ? (
        <div className="card">Carregando publicações...</div>
      ) : posts.length === 0 ? (
        <div className="card">
          {role === "DOCTOR" && scopeFilter === "MENTEES"
            ? "Seus mentorados ainda não publicaram nesta categoria."
            : "Nenhuma publicação nesta categoria ainda. Seja o primeiro(a)!"}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {posts.map((post) => {
            const categoryLabel =
              COMMUNITY_CATEGORIES.find((c) => c.key === post.category)?.label ||
              post.category;
            const isHidden = post.status === "HIDDEN_BY_MOD";

            return (
              <article
                key={post.id}
                className="post-card"
                style={{
                  borderColor: post.author.isMedicalTeam
                    ? "hsl(158, 30%, 76%)"
                    : post.author.isMyMentee
                    ? "hsl(152, 34%, 76%)"
                    : undefined,
                  opacity: isHidden ? 0.78 : 1,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div
                      className="avatar-circle"
                      style={{
                        overflow: "hidden",
                        background: post.author.isMedicalTeam
                          ? "var(--brand)"
                          : undefined,
                        color: post.author.isMedicalTeam ? "#ffffff" : undefined,
                      }}
                    >
                      {post.author.avatarUrl ? (
                        <img
                          src={post.author.avatarUrl}
                          alt={post.author.displayName}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      ) : (
                        post.author.displayName.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          flexWrap: "wrap",
                        }}
                      >
                        <strong style={{ fontSize: 14 }}>
                          {post.author.displayName}
                        </strong>
                        {post.author.isMyDoctor && (
                          <span className="badge badge-brand" style={{ fontSize: 10, padding: "2px 7px" }}>
                            Seu Médico
                          </span>
                        )}
                        {!post.author.isMyDoctor && post.author.role === "DOCTOR" && (
                          <span className="badge badge-brand" style={{ fontSize: 10, padding: "2px 7px" }}>
                            Médico Consultor
                          </span>
                        )}
                        {post.author.role === "ADMIN" && (
                          <span className="badge badge-accent" style={{ fontSize: 10, padding: "2px 7px" }}>
                            Administração
                          </span>
                        )}
                        {post.author.isMyMentee && (
                          <span className="badge badge-success" style={{ fontSize: 10, padding: "2px 7px" }}>
                            Seu mentorado
                          </span>
                        )}
                        {isHidden && (
                          <span className="badge badge-warning" style={{ fontSize: 10, padding: "2px 7px" }}>
                            Oculto pela moderação
                          </span>
                        )}
                      </div>

                      <div className="hint" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <span>{formatDateTimeBR(post.createdAt)}</span>
                        {post.author.roleLabel && <span>· {post.author.roleLabel}</span>}
                        {post.author.civilName && (
                          <span>· Paciente: {post.author.civilName}</span>
                        )}
                        {post.author.linkedDoctorName && (
                          <span>· Médico: {post.author.linkedDoctorName}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span
                      className={`badge ${
                        post.category === "ORIENTACAO" ? "badge-accent" : "badge-brand"
                      }`}
                    >
                      {categoryLabel}
                    </span>

                    {role === "DOCTOR" &&
                      post.author.isMyMentee &&
                      post.author.patientId && (
                        <Link
                          href={`/medico/pacientes/${post.author.patientId}`}
                          className="btn btn-soft btn-sm"
                          style={{ padding: "5px 10px", fontSize: 12 }}
                          title="Abrir prontuário clínico do mentorado"
                        >
                          <ExternalLink size={13} /> Prontuário
                        </Link>
                      )}

                    {post.isOwnPost && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: 6 }}
                        onClick={() => handleModeratePost(post.id, "DELETED")}
                        title="Excluir minha publicação"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}

                    {!post.isOwnPost && post.canModerate && (
                      <>
                        {isHidden ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: "5px 9px", fontSize: 12 }}
                            onClick={() => handleModeratePost(post.id, "PUBLISHED")}
                            title="Restaurar publicação no feed"
                          >
                            <Eye size={13} /> Restaurar
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: 6 }}
                            onClick={() => handleModeratePost(post.id, "HIDDEN_BY_MOD")}
                            title="Ocultar publicação pela moderação"
                          >
                            <EyeOff size={14} />
                          </button>
                        )}
                      </>
                    )}

                    {!post.isOwnPost && role === "PATIENT" && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: 6 }}
                        onClick={() => setReportingPostId(post.id)}
                        title="Reportar conteúdo à moderação"
                      >
                        <Flag size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: 15, whiteSpace: "pre-wrap" }}>
                  {post.content}
                </p>

                {post.imageUrl && (
                  <img
                    src={post.imageUrl}
                    alt="Foto compartilhada na comunidade"
                    style={{
                      borderRadius: "var(--radius-md)",
                      maxHeight: 380,
                      width: "100%",
                      objectFit: "cover",
                      border: "1px solid var(--border-subtle)",
                    }}
                  />
                )}

                {/* Reações */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {REACTION_TYPES.map((r) => {
                    const active = post.myReactions.includes(r.key);
                    const count = post.reactionCounts[r.key] || 0;
                    return (
                      <button
                        key={r.key}
                        type="button"
                        className={`reaction-btn ${active ? "active" : ""}`}
                        onClick={() => handleReaction(post.id, r.key)}
                        disabled={isHidden}
                      >
                        <span>{r.label}</span>
                        {count > 0 && <span className="mono">{count}</span>}
                      </button>
                    );
                  })}
                </div>

                {/* Comentários */}
                <div
                  style={{
                    borderTop: "1px solid var(--border-subtle)",
                    paddingTop: 12,
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  {post.comments.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {post.comments.map((c) => (
                        <div
                          key={c.id}
                          style={{
                            padding: "10px 12px",
                            background: c.isMedicalTeam
                              ? "var(--brand-soft)"
                              : "var(--bg-subtle)",
                            border: c.isMedicalTeam
                              ? "1px solid hsl(158, 28%, 82%)"
                              : "1px solid transparent",
                            borderRadius: "var(--radius-sm)",
                            fontSize: 13,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 8,
                              marginBottom: 4,
                              flexWrap: "wrap",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                                flexWrap: "wrap",
                              }}
                            >
                              <strong>{c.authorDisplayName}</strong>
                              {c.authorRoleLabel && (
                                <span
                                  className={`badge ${
                                    c.authorRole === "ADMIN"
                                      ? "badge-accent"
                                      : "badge-brand"
                                  }`}
                                  style={{ fontSize: 10, padding: "2px 7px" }}
                                >
                                  {c.authorRoleLabel}
                                </span>
                              )}
                              {c.isMyMentee && (
                                <span
                                  className="badge badge-success"
                                  style={{ fontSize: 10, padding: "2px 7px" }}
                                >
                                  Seu mentorado
                                </span>
                              )}
                              {c.civilName && (
                                <span className="hint" style={{ fontSize: 11 }}>
                                  ({c.civilName})
                                </span>
                              )}
                              {role === "DOCTOR" && c.isMyMentee && c.patientId && (
                                <Link
                                  href={`/medico/pacientes/${c.patientId}`}
                                  className="hint"
                                  style={{
                                    fontSize: 11,
                                    color: "var(--brand)",
                                    fontWeight: 600,
                                    textDecoration: "underline",
                                  }}
                                >
                                  Prontuário
                                </Link>
                              )}
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <span className="hint" style={{ fontSize: 11 }}>
                                {formatDateTimeBR(c.createdAt)}
                              </span>
                              {c.canDelete && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: 3 }}
                                  onClick={() =>
                                    handleModerateComment(
                                      c.id,
                                      c.isOwnComment ? "DELETED" : "HIDDEN_BY_MOD"
                                    )
                                  }
                                  title={
                                    c.isOwnComment
                                      ? "Excluir meu comentário"
                                      : "Ocultar comentário pela moderação"
                                  }
                                >
                                  {c.isOwnComment ? (
                                    <Trash2 size={12} />
                                  ) : (
                                    <EyeOff size={12} />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                          <span style={{ whiteSpace: "pre-wrap" }}>{c.content}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {!isHidden && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <form
                        onSubmit={(e) => handleAddComment(e, post.id)}
                        style={{ display: "flex", gap: 8 }}
                      >
                        <input
                          className="input"
                          style={{ padding: "8px 12px" }}
                          placeholder={
                            role === "DOCTOR"
                              ? post.author.isMyMentee
                                ? "Comente ou incentive seu mentorado..."
                                : "Escreva uma mensagem de incentivo ou orientação..."
                              : role === "ADMIN"
                              ? "Escreva uma resposta ou mensagem da equipe..."
                              : "Escreva uma mensagem de incentivo..."
                          }
                          value={commentInputs[post.id] || ""}
                          onChange={(e) =>
                            setCommentInputs((prev) => ({
                              ...prev,
                              [post.id]: e.target.value,
                            }))
                          }
                        />
                        <button
                          type="submit"
                          className="btn btn-secondary btn-sm"
                          disabled={Boolean(commentSubmitting[post.id])}
                        >
                          <MessageCircle size={14} />
                          {commentSubmitting[post.id] ? "Enviando..." : "Comentar"}
                        </button>
                      </form>
                      {commentErrors[post.id] && (
                        <span style={{ fontSize: 12, color: "var(--danger)" }}>
                          {commentErrors[post.id]}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Regras da Comunidade */}
      {showRulesModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRulesModal(false);
          }}
        >
          <div
            className="modal-panel"
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div>
                <h2 className="card-title">Regras de Responsabilidade do Feed</h2>
                <p className="card-subtitle">
                  Diretrizes para compartilhamento seguro de fotos, conquistas e comentários
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowRulesModal(false)}
                style={{ padding: 6 }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {COMMUNITY_RESPONSIBILITY_QUESTIONS.map((q, idx) => (
                <div
                  key={q.id}
                  className="card-subtle"
                  style={{
                    padding: "11px 13px",
                    fontSize: 13,
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                  }}
                >
                  <CheckCircle2
                    size={16}
                    style={{ color: "var(--brand)", flexShrink: 0, marginTop: 2 }}
                  />
                  <div>
                    <strong style={{ display: "block", marginBottom: 2 }}>
                      Diretriz {idx + 1}
                    </strong>
                    <span style={{ color: "var(--ink-secondary)" }}>{q.ruleSummary}</span>
                  </div>
                </div>
              ))}
            </div>

            <div
              className="alert alert-success"
              style={{ fontSize: 12, padding: "10px 12px" }}
            >
              <span>
                Termo de responsabilidade (v{COMMUNITY_RESPONSIBILITY_VERSION}) confirmado
                {consentAcceptedAt
                  ? ` em ${formatDateTimeBR(consentAcceptedAt)}`
                  : ""}
                .
              </span>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowRulesModal(false)}
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Denúncia */}
      {reportingPostId && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReportingPostId(null);
          }}
        >
          <form
            onSubmit={handleReportSubmit}
            className="modal-panel"
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <h2 className="card-title">Reportar publicação à moderação</h2>
            <p className="hint" style={{ margin: 0 }}>
              Nos ajude a manter a comunidade acolhedora, segura e sem recomendações médicas não
              autorizadas.
            </p>
            <textarea
              className="textarea"
              required
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Descreva o motivo (ex.: conteúdo ofensivo, indicação de medicamento sem prescrição, spam)..."
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setReportingPostId(null)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-danger btn-sm">
                Enviar denúncia
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
