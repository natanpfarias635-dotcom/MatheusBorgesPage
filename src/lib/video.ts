export type PopupVideoMode = "MODAL" | "FLOATING";
export type PopupVideoSourceType = "URL" | "UPLOAD";

export interface PublicVideoConfig {
  popupVideoEnabled: boolean;
  popupVideoSourceType: PopupVideoSourceType;
  popupVideoUrl: string | null;
  popupVideoTitle: string;
  popupVideoDescription: string | null;
  popupVideoCtaLabel: string | null;
  popupVideoCtaHref: string | null;
  popupVideoMode: PopupVideoMode;
  popupVideoShowOnce: boolean;
  popupVideoAutoplay: boolean;
  updatedAt: string;
}

export const DEFAULT_PUBLIC_VIDEO_CONFIG: PublicVideoConfig = {
  popupVideoEnabled: false,
  popupVideoSourceType: "URL",
  popupVideoUrl: null,
  popupVideoTitle: "Conheça a Consultoria Dr. Matheus Borges Coronado",
  popupVideoDescription:
    "Assista à apresentação do Dr. Matheus Borges Coronado sobre o acompanhamento médico semanal, nutrição estratégica e emagrecimento sustentável.",
  popupVideoCtaLabel: "Conhecer planos",
  popupVideoCtaHref: "#planos",
  popupVideoMode: "MODAL",
  popupVideoShowOnce: true,
  popupVideoAutoplay: false,
  updatedAt: "",
};

export type ResolvedVideoSource =
  | {
      kind: "YOUTUBE";
      label: string;
      videoId: string;
      embedUrl: string;
      isVertical?: boolean;
    }
  | {
      kind: "VIMEO";
      label: string;
      videoId: string;
      embedUrl: string;
    }
  | {
      kind: "DIRECT";
      label: string;
      src: string;
      isUploaded: boolean;
    }
  | {
      kind: "INVALID";
      reason: string;
    };

export function extractYouTubeInfo(
  rawUrl: string
): { videoId: string; isVertical: boolean } | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
        return { videoId: id, isVertical: false };
      }
    }

    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      const v = parsed.searchParams.get("v");
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) {
        return { videoId: v, isVertical: false };
      }
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts[0] === "embed" && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
        return { videoId: parts[1], isVertical: false };
      }
      if (parts[0] === "shorts" && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
        return { videoId: parts[1], isVertical: true };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function extractVimeoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const parts = parsed.pathname.split("/").filter(Boolean);
      const numeric = parts.find((p) => /^\d{6,12}$/.test(p));
      if (numeric) return numeric;
    }
  } catch {
    return null;
  }
  return null;
}

export function resolveVideoSource(
  rawUrl: string | null | undefined,
  options?: { autoplay?: boolean }
): ResolvedVideoSource | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;

  const autoplay = Boolean(options?.autoplay);

  // Arquivo local enviado pelo painel Admin
  if (
    trimmed.startsWith("/api/media/videos/") ||
    trimmed.startsWith("/uploads/videos/")
  ) {
    const safeSrc = trimmed.startsWith("/uploads/videos/")
      ? `/api/media/videos/${trimmed.replace("/uploads/videos/", "")}`
      : trimmed;
    return {
      kind: "DIRECT",
      label: "Arquivo enviado no servidor",
      src: safeSrc,
      isUploaded: true,
    };
  }

  // Somente http(s) para URLs externas
  if (!/^https?:\/\//i.test(trimmed)) {
    return {
      kind: "INVALID",
      reason: "Informe um link completo iniciando com https:// (YouTube, Vimeo ou .mp4).",
    };
  }

  const yt = extractYouTubeInfo(trimmed);
  if (yt) {
    const params = new URLSearchParams({
      rel: "0",
      modestbranding: "1",
      playsinline: "1",
    });
    if (autoplay) {
      params.set("autoplay", "1");
      params.set("mute", "1");
    }
    return {
      kind: "YOUTUBE",
      label: yt.isVertical ? "YouTube Shorts" : "YouTube",
      videoId: yt.videoId,
      embedUrl: `https://www.youtube.com/embed/${yt.videoId}?${params.toString()}`,
      isVertical: yt.isVertical,
    };
  }

  const vimeoId = extractVimeoId(trimmed);
  if (vimeoId) {
    const params = new URLSearchParams({ dnt: "1" });
    if (autoplay) {
      params.set("autoplay", "1");
      params.set("muted", "1");
    }
    return {
      kind: "VIMEO",
      label: "Vimeo",
      videoId: vimeoId,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}?${params.toString()}`,
    };
  }

  try {
    const parsed = new URL(trimmed);
    const pathname = parsed.pathname.toLowerCase();
    if (/\.(mp4|webm|mov|m4v|ogg)$/.test(pathname)) {
      return {
        kind: "DIRECT",
        label: "Vídeo direto (URL)",
        src: trimmed,
        isUploaded: false,
      };
    }
  } catch {
    return {
      kind: "INVALID",
      reason: "Link de vídeo inválido.",
    };
  }

  return {
    kind: "INVALID",
    reason:
      "Use um link do YouTube, Vimeo ou uma URL direta terminada em .mp4, .webm ou .mov (ou envie o arquivo de vídeo).",
  };
}
