import { prisma } from "@/lib/db";
import {
  DEFAULT_PUBLIC_VIDEO_CONFIG,
  type PopupVideoMode,
  type PopupVideoSourceType,
  type PublicVideoConfig,
} from "@/lib/video";

export async function getPublicVideoConfig(): Promise<PublicVideoConfig> {
  try {
    const config = await prisma.siteConfig.findUnique({
      where: { id: "default" },
    });

    if (!config) {
      return DEFAULT_PUBLIC_VIDEO_CONFIG;
    }

    return {
      popupVideoEnabled: config.popupVideoEnabled,
      popupVideoSourceType:
        config.popupVideoSourceType === "UPLOAD" ? "UPLOAD" : ("URL" as PopupVideoSourceType),
      popupVideoUrl: config.popupVideoUrl,
      popupVideoTitle: config.popupVideoTitle,
      popupVideoDescription: config.popupVideoDescription,
      popupVideoCtaLabel: config.popupVideoCtaLabel,
      popupVideoCtaHref: config.popupVideoCtaHref,
      popupVideoMode:
        config.popupVideoMode === "FLOATING" ? "FLOATING" : ("MODAL" as PopupVideoMode),
      popupVideoShowOnce: config.popupVideoShowOnce,
      popupVideoAutoplay: config.popupVideoAutoplay,
      updatedAt: config.updatedAt.toISOString(),
    };
  } catch {
    return DEFAULT_PUBLIC_VIDEO_CONFIG;
  }
}
