import { NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const MAX_VIDEO_BYTES = 150 * 1024 * 1024; // 150 MB

const ALLOWED_EXTENSIONS = new Set(["mp4", "webm", "mov", "m4v"]);
const ALLOWED_MIME_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
  "application/octet-stream",
  "",
]);

export async function POST(request: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      throw new HttpError(400, "Selecione um arquivo de vídeo para enviar.");
    }

    if (file.size === 0) {
      throw new HttpError(400, "O arquivo de vídeo está vazio.");
    }

    if (file.size > MAX_VIDEO_BYTES) {
      throw new HttpError(
        400,
        "O arquivo de vídeo excede o limite de 150 MB. Para vídeos maiores, use um link do YouTube ou Vimeo."
      );
    }

    const originalExt = file.name.split(".").pop()?.toLowerCase() || "";
    const mimeType = (file.type || "").toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(originalExt)) {
      throw new HttpError(
        400,
        "Formato de vídeo não suportado. Envie arquivos MP4, WebM, MOV ou M4V."
      );
    }

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new HttpError(
        400,
        "Tipo MIME de arquivo não permitido. Envie um vídeo MP4, WebM ou MOV."
      );
    }

    const videosDir = path.join(process.cwd(), "public", "uploads", "videos");
    await mkdir(videosDir, { recursive: true });

    const filename = `popup-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${originalExt}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(path.join(videosDir, filename), buffer);

    const mediaUrl = `/api/media/videos/${filename}`;

    await recordAuditLog({
      actorUserId: session.userId,
      action: "ADMIN_UPLOADED_PUBLIC_VIDEO",
      resourceType: "SiteConfig",
      resourceId: "default",
      metadata: { filename, sizeBytes: file.size },
    });

    return NextResponse.json(
      {
        url: mediaUrl,
        filename,
        sizeBytes: file.size,
        message: "Vídeo enviado com sucesso! Clique em Salvar configurações para publicar.",
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
