"use client";

import React, { useState } from "react";
import { ExternalLink, Play, Save, Trash2, Upload } from "lucide-react";
import { PublicVideoPopout } from "@/components/PublicVideoPopout";
import {
  DEFAULT_PUBLIC_VIDEO_CONFIG,
  resolveVideoSource,
  type PublicVideoConfig,
} from "@/lib/video";

interface Props {
  initial: PublicVideoConfig | null;
  onSaved: (message: string) => void;
}

export function AdminVideoTab({ initial, onSaved }: Props) {
  const [draft, setDraft] = useState<PublicVideoConfig>(initial ?? DEFAULT_PUBLIC_VIDEO_CONFIG);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);

  const set = <K extends keyof PublicVideoConfig>(k: K, v: PublicVideoConfig[K]) =>
    setDraft((d) => ({ ...d, [k]: v }));

  const resolved = draft.popupVideoUrl ? resolveVideoSource(draft.popupVideoUrl) : null;

  async function handleUpload(file: File) {
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/video/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Falha no upload.");
      setDraft((d) => ({ ...d, popupVideoUrl: json.url, popupVideoSourceType: "UPLOAD" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha no upload.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    const res = await fetch("/api/admin/video", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) return setError(json.error || "Não foi possível salvar.");
    if (json.video) setDraft(json.video);
    onSaved(json.message || "Vídeo da página pública atualizado.");
  }

  async function handleRemove() {
    if (!confirm("Remover o vídeo e desativar o pop-out?")) return;
    const res = await fetch("/api/admin/video", { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) return setError(json.error || "Não foi possível remover.");
    setDraft(json.video ?? { ...draft, popupVideoUrl: null, popupVideoEnabled: false });
    onSaved(json.message || "Vídeo removido.");
  }

  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h2 className="card-title">Vídeo pop-out da página pública</h2>
        <p className="card-subtitle">
          Exibido automaticamente quando o visitante acessa a página inicial.
        </p>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14 }}>
        <input
          type="checkbox"
          checked={draft.popupVideoEnabled}
          onChange={(e) => set("popupVideoEnabled", e.target.checked)}
        />
        <strong>Exibir pop-out ao entrar na página</strong>
      </label>

      <div className="field">
        <span className="label">Origem do vídeo</span>
        <div style={{ display: "flex", gap: 8 }}>
          {(["URL", "UPLOAD"] as const).map((t) => (
            <button
              key={t}
              type="button"
              className={`btn btn-sm ${draft.popupVideoSourceType === t ? "btn-primary" : "btn-secondary"}`}
              onClick={() => set("popupVideoSourceType", t)}
            >
              {t === "URL" ? "Link (YouTube, Vimeo, MP4)" : "Enviar arquivo"}
            </button>
          ))}
        </div>
      </div>

      {draft.popupVideoSourceType === "URL" ? (
        <div className="field">
          <label className="label" htmlFor="video-url">URL do vídeo</label>
          <input
            id="video-url"
            className="input"
            value={draft.popupVideoUrl ?? ""}
            onChange={(e) => set("popupVideoUrl", e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
          />
        </div>
      ) : (
        <div className="field">
          <label className="label" htmlFor="video-file">Arquivo (MP4, WebM, MOV — até 150 MB)</label>
          <input
            id="video-file"
            type="file"
            accept="video/mp4,video/webm,video/quicktime,.m4v"
            disabled={uploading}
            onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
          />
          <span className="hint">
            {uploading ? (
              <><Upload size={12} /> Enviando vídeo...</>
            ) : draft.popupVideoUrl ? (
              `Atual: ${draft.popupVideoUrl}`
            ) : (
              "Nenhum arquivo enviado."
            )}
          </span>
        </div>
      )}
      {draft.popupVideoUrl && (
        <span className="hint">
          {resolved && resolved.kind !== "INVALID" ? `Fonte reconhecida: ${resolved.label}` : "URL não reconhecida como vídeo."}
        </span>
      )}

      <div className="grid-2">
        <div className="field">
          <label className="label" htmlFor="video-title">Título</label>
          <input id="video-title" className="input" value={draft.popupVideoTitle}
            onChange={(e) => set("popupVideoTitle", e.target.value)} />
        </div>
        <div className="field">
          <label className="label" htmlFor="video-mode">Formato</label>
          <select id="video-mode" className="select" value={draft.popupVideoMode}
            onChange={(e) => set("popupVideoMode", e.target.value as PublicVideoConfig["popupVideoMode"])}>
            <option value="MODAL">Janela central (modal)</option>
            <option value="FLOATING">Player flutuante no canto</option>
          </select>
        </div>
      </div>
      <div className="field">
        <label className="label" htmlFor="video-desc">Descrição</label>
        <textarea id="video-desc" className="input" rows={3} value={draft.popupVideoDescription ?? ""}
          onChange={(e) => set("popupVideoDescription", e.target.value)} />
      </div>
      <div className="grid-2">
        <div className="field">
          <label className="label" htmlFor="video-cta">Texto do botão</label>
          <input id="video-cta" className="input" value={draft.popupVideoCtaLabel ?? ""}
            onChange={(e) => set("popupVideoCtaLabel", e.target.value)} />
        </div>
        <div className="field">
          <label className="label" htmlFor="video-cta-href">Link do botão</label>
          <input id="video-cta-href" className="input" value={draft.popupVideoCtaHref ?? ""}
            onChange={(e) => set("popupVideoCtaHref", e.target.value)} placeholder="#planos" />
        </div>
      </div>
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap", fontSize: 14 }}>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" checked={draft.popupVideoShowOnce}
            onChange={(e) => set("popupVideoShowOnce", e.target.checked)} />
          Mostrar só uma vez por sessão
        </label>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" checked={draft.popupVideoAutoplay}
            onChange={(e) => set("popupVideoAutoplay", e.target.checked)} />
          Reprodução automática (sem som)
        </label>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-primary btn-sm" disabled={saving || uploading} onClick={handleSave}>
          <Save size={14} /> {saving ? "Salvando..." : "Salvar vídeo"}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={!resolved || resolved.kind === "INVALID"} onClick={() => setPreview(true)}>
          <Play size={14} /> Testar pop-out
        </button>
        <a className="btn btn-ghost btn-sm" href="/" target="_blank" rel="noreferrer">
          <ExternalLink size={14} /> Abrir página pública
        </a>
        <button type="button" className="btn btn-ghost btn-sm" style={{ color: "var(--danger, #b42318)" }} onClick={handleRemove}>
          <Trash2 size={14} /> Remover vídeo
        </button>
      </div>

      {preview && (
        <PublicVideoPopout config={draft} previewOpen={preview} onPreviewClose={() => setPreview(false)} />
      )}
    </div>
  );
}
