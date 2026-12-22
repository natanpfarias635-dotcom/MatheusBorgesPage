"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Maximize2,
  Minimize2,
  Play,
  Volume2,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import {
  resolveVideoSource,
  type PopupVideoMode,
  type PublicVideoConfig,
} from "@/lib/video";

interface PublicVideoPopoutProps {
  config: PublicVideoConfig;
  /** Usado no painel Admin para testar o pop-out ao vivo */
  previewOpen?: boolean;
  onPreviewClose?: () => void;
}

type PopoutViewState = "HIDDEN" | "MODAL" | "FLOATING" | "MINIMIZED_PILL";

export function PublicVideoPopout({
  config,
  previewOpen,
  onPreviewClose,
}: PublicVideoPopoutProps) {
  const isPreviewMode = previewOpen !== undefined;
  const resolved = useMemo(
    () =>
      resolveVideoSource(config.popupVideoUrl, {
        autoplay: config.popupVideoAutoplay,
      }),
    [config.popupVideoUrl, config.popupVideoAutoplay]
  );

  const isPlayable = Boolean(resolved && resolved.kind !== "INVALID");
  const initialMode: PopupVideoMode =
    config.popupVideoMode === "FLOATING" ? "FLOATING" : "MODAL";

  const [view, setView] = useState<PopoutViewState>("HIDDEN");

  const storageKey = `mbc_public_video_dismissed_${config.updatedAt || "default"}`;

  useEffect(() => {
    if (isPreviewMode) {
      if (previewOpen && isPlayable) {
        setView(initialMode);
      } else {
        setView("HIDDEN");
      }
      return;
    }

    if (!config.popupVideoEnabled || !isPlayable) {
      setView("HIDDEN");
      return;
    }

    let alreadySeen = false;
    try {
      if (config.popupVideoShowOnce && sessionStorage.getItem(storageKey) === "1") {
        alreadySeen = true;
      }
    } catch {
      alreadySeen = false;
    }

    if (alreadySeen) {
      setView("MINIMIZED_PILL");
      return;
    }

    const timer = window.setTimeout(() => {
      setView(initialMode);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [
    isPreviewMode,
    previewOpen,
    isPlayable,
    config.popupVideoEnabled,
    config.popupVideoShowOnce,
    initialMode,
    storageKey,
  ]);

  useEffect(() => {
    if (view !== "MODAL") return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        handleClose();
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  function markDismissed() {
    if (isPreviewMode) return;
    try {
      sessionStorage.setItem(storageKey, "1");
    } catch {
      // ignore storage errors
    }
  }

  function handleClose() {
    markDismissed();
    if (isPreviewMode) {
      setView("HIDDEN");
      onPreviewClose?.();
    } else {
      setView("MINIMIZED_PILL");
    }
  }

  function handleCtaClick() {
    markDismissed();
    if (isPreviewMode) {
      setView("HIDDEN");
      onPreviewClose?.();
    } else {
      setView("MINIMIZED_PILL");
    }
  }

  if (!isPlayable || !resolved || resolved.kind === "INVALID" || view === "HIDDEN") {
    return null;
  }

  const isVerticalShort = resolved.kind === "YOUTUBE" && Boolean(resolved.isVertical);

  const videoPlayer = (
    <div
      className={`video-popout-player ${isVerticalShort ? "vertical" : ""}`}
    >
      {resolved.kind === "YOUTUBE" || resolved.kind === "VIMEO" ? (
        <iframe
          src={resolved.embedUrl}
          title={config.popupVideoTitle}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      ) : (
        <video
          key={resolved.src}
          src={resolved.src}
          controls
          playsInline
          autoPlay={config.popupVideoAutoplay}
          muted={config.popupVideoAutoplay}
          preload="metadata"
        />
      )}
    </div>
  );

  // Botão flutuante discreto para reabrir o vídeo quando o visitante fecha
  if (view === "MINIMIZED_PILL") {
    return (
      <button
        type="button"
        id="public-video-reopen-btn"
        className="video-popout-launcher"
        onClick={() => setView(initialMode)}
        aria-label="Assistir vídeo de apresentação"
      >
        <span className="video-popout-launcher-icon">
          <Play size={15} fill="currentColor" />
        </span>
        <span>Assistir apresentação</span>
      </button>
    );
  }

  // Modo Pop-out flutuante no canto inferior direito (Picture-in-Picture)
  if (view === "FLOATING") {
    return (
      <aside
        id="public-video-floating"
        className="video-popout-floating"
        aria-label={config.popupVideoTitle}
      >
        <div className="video-popout-head compact">
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <BrandMark size={28} variant="bare" />
            <div style={{ minWidth: 0 }}>
              <span className="video-popout-eyebrow">Apresentação</span>
              <div className="video-popout-title compact">{config.popupVideoTitle}</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
            <button
              type="button"
              className="video-popout-icon-btn"
              onClick={() => setView("MODAL")}
              title="Expandir vídeo"
              aria-label="Expandir vídeo"
            >
              <Maximize2 size={15} />
            </button>
            <button
              type="button"
              className="video-popout-icon-btn"
              onClick={handleClose}
              title="Fechar vídeo"
              aria-label="Fechar vídeo"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {videoPlayer}

        {config.popupVideoCtaLabel && config.popupVideoCtaHref && (
          <div className="video-popout-floating-foot">
            <a
              href={config.popupVideoCtaHref}
              onClick={handleCtaClick}
              className="btn btn-primary btn-sm"
              style={{ width: "100%" }}
            >
              {config.popupVideoCtaLabel}
              <ArrowRight size={14} />
            </a>
          </div>
        )}
      </aside>
    );
  }

  // Modo Modal Pop-out centralizado (minimizável para canto)
  return (
    <div
      id="public-video-modal"
      className="video-popout-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-video-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className={`video-popout-modal ${isVerticalShort ? "vertical" : ""}`}>
        <div className="video-popout-head">
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
            <BrandMark size={36} variant="bare" />
            <div style={{ minWidth: 0 }}>
              <span className="video-popout-eyebrow">
                Dr. Matheus Borges Coronado · CRM-SP 274428
              </span>
              <h2 id="public-video-modal-title" className="video-popout-title">
                {config.popupVideoTitle}
              </h2>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="video-popout-icon-btn"
              onClick={() => setView("FLOATING")}
              title="Minimizar para canto da tela"
              aria-label="Minimizar para canto da tela"
            >
              <Minimize2 size={16} />
            </button>
            <button
              type="button"
              id="public-video-close-btn"
              className="video-popout-icon-btn"
              onClick={handleClose}
              title="Fechar apresentação"
              aria-label="Fechar apresentação"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {videoPlayer}

        <div className="video-popout-foot">
          <div style={{ minWidth: 0, flex: 1 }}>
            {config.popupVideoDescription && (
              <p className="video-popout-desc">{config.popupVideoDescription}</p>
            )}
            {config.popupVideoAutoplay && (
              <span className="video-popout-sound-hint">
                <Volume2 size={13} /> Ative o som diretamente nos controles do vídeo.
              </span>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleClose}
            >
              Continuar na página
            </button>
            {config.popupVideoCtaLabel && config.popupVideoCtaHref && (
              <a
                href={config.popupVideoCtaHref}
                onClick={handleCtaClick}
                className="btn btn-primary btn-sm"
              >
                {config.popupVideoCtaLabel}
                <ArrowRight size={15} />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
