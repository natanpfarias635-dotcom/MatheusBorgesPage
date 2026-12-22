import { NextResponse } from "next/server";
import { z } from "zod";
import { unlink } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import { getPublicVideoConfig } from "@/lib/site-config";
import { resolveVideoSource } from "@/lib/video";

const updateVideoSchema = z.object({
  popupVideoEnabled: z.boolean(),
  popupVideoSourceType: z.enum(["URL", "UPLOAD"]).default("URL"),
  popupVideoUrl: z.string().trim().max(1000).nullable().optional(),
  popupVideoTitle: z
    .string()
    .trim()
    .min(3, "Informe um título com pelo menos 3 caracteres.")
    .max(140, "O título pode ter no máximo 140 caracteres."),
  popupVideoDescription: z
    .string()
    .trim()
    .max(400, "A descrição pode ter no máximo 400 caracteres.")
    .nullable()
    .optional(),
  popupVideoCtaLabel: z.string().trim().max(60).nullable().optional(),
  popupVideoCtaHref: z.string().trim().max(240).nullable().optional(),
  popupVideoMode: z.enum(["MODAL", "FLOATING"]).default("MODAL"),
  popupVideoShowOnce: z.boolean().default(true),
  popupVideoAutoplay: z.boolean().default(false),
});

function extractLocalVideoFilename(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("/api/media/videos/")) {
    const name = url.slice("/api/media/videos/".length);
    return /^[a-zA-Z0-9._-]+$/.test(name) ? name : null;
  }
  if (url.startsWith("/uploads/videos/")) {
    const name = url.slice("/uploads/videos/".length);
    return /^[a-zA-Z0-9._-]+$/.test(name) ? name : null;
  }
  return null;
}

async function safeDeleteLocalVideo(url: string | null | undefined) {
  const filename = extractLocalVideoFilename(url);
  if (!filename) return;
  try {
    const fullPath = path.join(process.cwd(), "public", "uploads", "videos", filename);
    await unlink(fullPath);
  } catch {
    // Arquivo já removido ou inexistente — ignorar
  }
}

function sanitizeCtaHref(href: string | null | undefined): string | null {
  const trimmed = href?.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("#") ||
    trimmed.startsWith("/") ||
    /^https?:\/\//i.test(trimmed)
  ) {
    return trimmed;
  }
  return "#planos";
}

export async function GET() {
  try {
    await requireRole(["ADMIN"]);
    const config = await getPublicVideoConfig();
    return NextResponse.json({ video: config });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await request.json();
    const data = updateVideoSchema.parse(body);

    const normalizedUrl = data.popupVideoUrl?.trim() || null;

    if (normalizedUrl) {
      const resolved = resolveVideoSource(normalizedUrl);
      if (!resolved || resolved.kind === "INVALID") {
        throw new HttpError(
          400,
          resolved?.kind === "INVALID"
            ? resolved.reason
            : "Link ou arquivo de vídeo inválido."
        );
      }
    } else if (data.popupVideoEnabled) {
      throw new HttpError(
        400,
        "Adicione um link (YouTube, Vimeo ou .mp4) ou envie um arquivo de vídeo antes de ativar o pop-out."
      );
    }

    const previous = await prisma.siteConfig.findUnique({
      where: { id: "default" },
    });

    const isLocalFile = Boolean(extractLocalVideoFilename(normalizedUrl));
    const finalSourceType = isLocalFile ? "UPLOAD" : data.popupVideoSourceType;

    const updated = await prisma.siteConfig.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        popupVideoEnabled: data.popupVideoEnabled,
        popupVideoSourceType: finalSourceType,
        popupVideoUrl: normalizedUrl,
        popupVideoTitle: data.popupVideoTitle,
        popupVideoDescription: data.popupVideoDescription?.trim() || null,
        popupVideoCtaLabel: data.popupVideoCtaLabel?.trim() || null,
        popupVideoCtaHref: sanitizeCtaHref(data.popupVideoCtaHref),
        popupVideoMode: data.popupVideoMode,
        popupVideoShowOnce: data.popupVideoShowOnce,
        popupVideoAutoplay: data.popupVideoAutoplay,
        updatedByUserId: session.userId,
      },
      update: {
        popupVideoEnabled: data.popupVideoEnabled,
        popupVideoSourceType: finalSourceType,
        popupVideoUrl: normalizedUrl,
        popupVideoTitle: data.popupVideoTitle,
        popupVideoDescription: data.popupVideoDescription?.trim() || null,
        popupVideoCtaLabel: data.popupVideoCtaLabel?.trim() || null,
        popupVideoCtaHref: sanitizeCtaHref(data.popupVideoCtaHref),
        popupVideoMode: data.popupVideoMode,
        popupVideoShowOnce: data.popupVideoShowOnce,
        popupVideoAutoplay: data.popupVideoAutoplay,
        updatedByUserId: session.userId,
      },
    });

    if (previous?.popupVideoUrl && previous.popupVideoUrl !== normalizedUrl) {
      await safeDeleteLocalVideo(previous.popupVideoUrl);
    }

    await recordAuditLog({
      actorUserId: session.userId,
      action: "ADMIN_UPDATED_PUBLIC_VIDEO",
      resourceType: "SiteConfig",
      resourceId: "default",
      metadata: {
        enabled: updated.popupVideoEnabled,
        sourceType: updated.popupVideoSourceType,
        mode: updated.popupVideoMode,
      },
    });

    return NextResponse.json({
      message: updated.popupVideoEnabled
        ? "Vídeo pop-out atualizado e ativo na página pública!"
        : "Configurações do vídeo pop-out salvas (atualmente desativado na página pública).",
      video: {
        popupVideoEnabled: updated.popupVideoEnabled,
        popupVideoSourceType: updated.popupVideoSourceType,
        popupVideoUrl: updated.popupVideoUrl,
        popupVideoTitle: updated.popupVideoTitle,
        popupVideoDescription: updated.popupVideoDescription,
        popupVideoCtaLabel: updated.popupVideoCtaLabel,
        popupVideoCtaHref: updated.popupVideoCtaHref,
        popupVideoMode: updated.popupVideoMode,
        popupVideoShowOnce: updated.popupVideoShowOnce,
        popupVideoAutoplay: updated.popupVideoAutoplay,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE() {
  try {
    const session = await requireRole(["ADMIN"]);
    const previous = await prisma.siteConfig.findUnique({
      where: { id: "default" },
    });

    if (previous?.popupVideoUrl) {
      await safeDeleteLocalVideo(previous.popupVideoUrl);
    }

    const updated = await prisma.siteConfig.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        popupVideoEnabled: false,
        popupVideoUrl: null,
        popupVideoSourceType: "URL",
        updatedByUserId: session.userId,
      },
      update: {
        popupVideoEnabled: false,
        popupVideoUrl: null,
        popupVideoSourceType: "URL",
        updatedByUserId: session.userId,
      },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: "ADMIN_REMOVED_PUBLIC_VIDEO",
      resourceType: "SiteConfig",
      resourceId: "default",
    });

    return NextResponse.json({
      message: "Vídeo removido e pop-out desativado.",
      video: {
        popupVideoEnabled: updated.popupVideoEnabled,
        popupVideoSourceType: updated.popupVideoSourceType,
        popupVideoUrl: updated.popupVideoUrl,
        popupVideoTitle: updated.popupVideoTitle,
        popupVideoDescription: updated.popupVideoDescription,
        popupVideoCtaLabel: updated.popupVideoCtaLabel,
        popupVideoCtaHref: updated.popupVideoCtaHref,
        popupVideoMode: updated.popupVideoMode,
        popupVideoShowOnce: updated.popupVideoShowOnce,
        popupVideoAutoplay: updated.popupVideoAutoplay,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
