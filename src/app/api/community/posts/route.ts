import { NextResponse } from "next/server";
import { z } from "zod";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";

const createPostSchema = z.object({
  content: z
    .string()
    .min(4, "Escreva uma mensagem com pelo menos 4 caracteres.")
    .max(1200, "A publicação pode ter no máximo 1.200 caracteres."),
  category: z
    .enum(["CONQUISTA", "TREINO", "RECEITA", "MOTIVACAO"])
    .default("CONQUISTA"),
  imageDataUrl: z.string().optional().nullable(),
});

async function saveOptionalImage(dataUrl?: string | null): Promise<string | null> {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/);
  if (!match) {
    throw new HttpError(
      400,
      "Formato de imagem não suportado. Envie JPG, PNG ou WebP."
    );
  }
  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.byteLength > 4 * 1024 * 1024) {
    throw new HttpError(400, "A imagem deve ter no máximo 4 MB.");
  }

  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  await mkdir(uploadsDir, { recursive: true });
  const filename = `post-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  await writeFile(path.join(uploadsDir, filename), buffer);
  return `/uploads/${filename}`;
}

export async function GET(request: Request) {
  try {
    const session = await requireRole(["PATIENT", "DOCTOR", "ADMIN"]);
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") || "ALL";

    const posts = await prisma.communityPost.findMany({
      where: {
        status: "PUBLISHED",
        ...(category !== "ALL" ? { category } : {}),
      },
      include: {
        author: {
          select: {
            id: true,
            communityDisplayName: true,
            communityAvatarUrl: true,
          },
        },
        reactions: true,
        comments: {
          where: { status: "PUBLISHED" },
          orderBy: { createdAt: "asc" },
          include: {
            author: {
              select: {
                id: true,
                role: true,
                fullName: true,
                patientProfile: { select: { communityDisplayName: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    });

    // Privacidade LGPD: nunca expor nome civil, peso ou e-mail dos pacientes no Feed
    const formatted = posts.map((post) => {
      const reactionCounts: Record<string, number> = {
        CLAP: 0,
        STRONG: 0,
        FIRE: 0,
        HEART: 0,
      };
      const myReactions: string[] = [];

      for (const r of post.reactions) {
        reactionCounts[r.reactionType] = (reactionCounts[r.reactionType] ?? 0) + 1;
        if (r.userId === session.userId) {
          myReactions.push(r.reactionType);
        }
      }

      return {
        id: post.id,
        category: post.category,
        content: post.content,
        imageUrl: post.imageUrl,
        createdAt: post.createdAt,
        isOwnPost: post.authorPatientId === session.patientId,
        author: {
          displayName: post.author.communityDisplayName,
          avatarUrl: post.author.communityAvatarUrl,
        },
        reactionCounts,
        myReactions,
        comments: post.comments.map((c) => ({
          id: c.id,
          content: c.content,
          createdAt: c.createdAt,
          isMedicalTeam: c.author.role === "DOCTOR" || c.author.role === "ADMIN",
          authorDisplayName:
            c.author.role === "PATIENT"
              ? c.author.patientProfile?.communityDisplayName || "Participante"
              : c.author.fullName,
        })),
      };
    });

    return NextResponse.json({ posts: formatted });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRole(["PATIENT"]);
    if (!session.patientId) throw new HttpError(403, "Perfil inválido.");

    const profile = await prisma.patientProfile.findUnique({
      where: { id: session.patientId },
      select: { communityIsMuted: true, communityDisplayName: true },
    });

    if (profile?.communityIsMuted) {
      throw new HttpError(
        403,
        "Seu acesso a novas publicações na comunidade está temporariamente restrito pela moderação."
      );
    }

    const body = await request.json();
    const data = createPostSchema.parse(body);

    const imageUrl = await saveOptionalImage(data.imageDataUrl);

    const created = await prisma.communityPost.create({
      data: {
        authorPatientId: session.patientId,
        category: data.category,
        content: data.content.trim(),
        imageUrl,
      },
    });

    return NextResponse.json({ post: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
