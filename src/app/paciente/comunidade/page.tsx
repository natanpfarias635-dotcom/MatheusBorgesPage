"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Flag,
  ImagePlus,
  MessageCircle,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { COMMUNITY_CATEGORIES, REACTION_TYPES } from "@/lib/constants";
import { formatDateTimeBR } from "@/lib/week";

interface CommunityPostItem {
  id: string;
  category: string;
  content: string;
  imageUrl: string | null;
  createdAt: string;
  isOwnPost: boolean;
  author: {
    displayName: string;
    avatarUrl: string | null;
  };
  reactionCounts: Record<string, number>;
  myReactions: string[];
  comments: {
    id: string;
    content: string;
    createdAt: string;
    isMedicalTeam: boolean;
    authorDisplayName: string;
  }[];
}

export default function PatientCommunityPage() {
  const [posts, setPosts] = useState<CommunityPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  // Composer
  const [content, setContent] = useState("");
  const [postCategory, setPostCategory] = useState("CONQUISTA");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Comentários & Denúncia
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const loadPosts = useCallback(async (cat: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/community/posts?category=${cat}`);
      const json = await res.json();
      if (res.ok) setPosts(json.posts || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPosts(categoryFilter);
  }, [categoryFilter, loadPosts]);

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
      setNotice("Conquista publicada na comunidade!");
      await loadPosts(categoryFilter);
    } finally {
      setPosting(false);
    }
  }

  async function handleReaction(postId: string, reactionType: string) {
    await fetch(`/api/community/posts/${postId}/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reactionType }),
    });
    await loadPosts(categoryFilter);
  }

  async function handleAddComment(e: React.FormEvent, postId: string) {
    e.preventDefault();
    const text = commentInputs[postId]?.trim();
    if (!text) return;
    const res = await fetch(`/api/community/posts/${postId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text }),
    });
    if (res.ok) {
      setCommentInputs((prev) => ({ ...prev, [postId]: "" }));
      await loadPosts(categoryFilter);
    }
  }

  async function handleDeleteOwnPost(postId: string) {
    await fetch(`/api/community/posts/${postId}/moderate`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "DELETED" }),
    });
    await loadPosts(categoryFilter);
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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22, maxWidth: 820 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Feed da Comunidade</h1>
          <p className="page-subtitle">
            Compartilhe pequenas vitórias diárias e fortaleça a constância com outros pacientes
          </p>
        </div>
        <Link href="/paciente/perfil" className="btn btn-secondary btn-sm">
          Alterar nome de exibição
        </Link>
      </div>

      <div className="alert alert-info" style={{ fontSize: 13 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ShieldCheck size={18} style={{ flexShrink: 0 }} />
          <span>
            <strong>Privacidade garantida:</strong> somente o seu apelido da comunidade é exibido
            aqui. Seu nome civil, peso, dose e questionários clínicos são estritamente privados.
          </span>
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
      <form onSubmit={handlePublish} className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <strong style={{ fontSize: 15 }}>Compartilhe sua conquista de hoje</strong>
        {error && <div className="alert alert-danger">{error}</div>}

        <textarea
          id="community-post-input"
          className="textarea"
          required
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Ex.: Fechei a meta de proteína e água hoje, completei o treino mesmo cansado(a), testei uma receita saudável..."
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
              {COMMUNITY_CATEGORIES.map((c) => (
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
            {posting ? "Publicando..." : "Publicar conquista"}
          </button>
        </div>
      </form>

      {/* Filtros */}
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
        <div className="card">Nenhuma publicação nesta categoria ainda. Seja o primeiro(a)!</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {posts.map((post) => (
            <article key={post.id} className="post-card">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div className="avatar-circle">
                    {post.author.displayName.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <strong style={{ fontSize: 14, display: "block" }}>
                      {post.author.displayName}
                    </strong>
                    <span className="hint">{formatDateTimeBR(post.createdAt)}</span>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="badge badge-brand">
                    {COMMUNITY_CATEGORIES.find((c) => c.key === post.category)?.label ||
                      post.category}
                  </span>
                  {post.isOwnPost ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: 6 }}
                      onClick={() => handleDeleteOwnPost(post.id)}
                      title="Excluir minha publicação"
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : (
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
                          padding: "9px 12px",
                          background: c.isMedicalTeam
                            ? "var(--brand-soft)"
                            : "var(--bg-subtle)",
                          borderRadius: "var(--radius-sm)",
                          fontSize: 13,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3 }}>
                          <strong>{c.authorDisplayName}</strong>
                          {c.isMedicalTeam && (
                            <span className="badge badge-brand" style={{ fontSize: 10, padding: "2px 7px" }}>
                              Equipe Médica
                            </span>
                          )}
                        </div>
                        <span>{c.content}</span>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => handleAddComment(e, post.id)}
                  style={{ display: "flex", gap: 8 }}
                >
                  <input
                    className="input"
                    style={{ padding: "8px 12px" }}
                    placeholder="Escreva uma mensagem de incentivo..."
                    value={commentInputs[post.id] || ""}
                    onChange={(e) =>
                      setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                    }
                  />
                  <button type="submit" className="btn btn-secondary btn-sm">
                    <MessageCircle size={14} /> Comentar
                  </button>
                </form>
              </div>
            </article>
          ))}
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
          <form onSubmit={handleReportSubmit} className="modal-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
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
