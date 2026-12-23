import { NextResponse } from "next/server";
import { z } from "zod";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import {
  getCommunityResponsibilityConsent,
  requireCommunityResponsibilityConsent,
} from "@/lib/community-responsibility.server";

const createPostSchema = z.object({
  content: z
    .string()
    .trim()
    .min(4, "Escreva uma mensagem com pelo menos 4 caracteres.")
    .max(1200, "A publicação pode ter no máximo 1.200 caracteres."),
  category: z
    .enum(["CONQUISTA", "TREINO", "RECEITA", "MOTIVACAO", "ORIENTACAO"])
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
    const consent = await getCommunityResponsibilityConsent(session.userId);
    if (!consent) {
      return NextResponse.json(
        {
          code: "COMMUNITY_RESPONSIBILITY_REQUIRED",
          error:
            "Responda ao questionário de responsabilidade no compartilhamento de fotos e comentários para acessar o Feed da Comunidade.",
        },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") || "ALL";
    const scope = searchParams.get("scope") || "ALL";
    const includeHidden =
      session.role === "ADMIN" && searchParams.get("includeHidden") === "1";

    // Identifica vínculos ativos conforme o perfil autenticado
    let linkedPatientIds = new Set<string>();
    let myDoctorUserId: string | null = null;
    let menteesPostsCount = 0;

    if (session.role === "DOCTOR" && session.doctorId) {
      const links = await prisma.doctorPatientLink.findMany({
        where: { doctorId: session.doctorId, status: "ACTIVE" },
        select: { patientId: true },
      });
      linkedPatientIds = new Set(links.map((l) => l.patientId));

      if (linkedPatientIds.size > 0) {
        menteesPostsCount = await prisma.communityPost.count({
          where: {
            status: "PUBLISHED",
            authorPatientId: { in: Array.from(linkedPatientIds) },
          },
        });
      }
    } else if (session.role === "PATIENT" && session.patientId) {
      const link = await prisma.doctorPatientLink.findFirst({
        where: { patientId: session.patientId, status: "ACTIVE" },
        include: { doctor: { select: { userId: true } } },
        orderBy: { startedAt: "desc" },
      });
      myDoctorUserId = link?.doctor.userId ?? null;
    }

    const filterOnlyMentees =
      session.role === "DOCTOR" && scope === "MENTEES";

    const statusFilter = includeHidden
      ? { in: ["PUBLISHED", "HIDDEN_BY_MOD"] }
      : "PUBLISHED";

    const posts = await prisma.communityPost.findMany({
      where: {
        status: statusFilter,
        ...(category !== "ALL" ? { category } : {}),
        ...(filterOnlyMentees
          ? { authorPatientId: { in: Array.from(linkedPatientIds) } }
          : {}),
      },
      include: {
        author: {
          select: {
            id: true,
            userId: true,
            communityDisplayName: true,
            communityAvatarUrl: true,
            communityIsMuted: true,
            user: {
              select: {
                id: true,
                fullName: true,
              },
            },
            doctorLinks: {
              where: { status: "ACTIVE" },
              include: {
                doctor: {
                  include: {
                    user: { select: { fullName: true } },
                  },
                },
              },
              take: 1,
            },
          },
        },
        authorUser: {
          select: {
            id: true,
            role: true,
            fullName: true,
            doctorProfile: {
              select: {
                crm: true,
                crmUf: true,
                avatarUrl: true,
              },
            },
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
                patientProfile: {
                  select: {
                    id: true,
                    communityDisplayName: true,
                  },
                },
                doctorProfile: {
                  select: {
                    crm: true,
                    crmUf: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    });

    // Privacidade LGPD + Isolamento Clínico (RBAC):
    // - Pacientes nunca veem nome civil, peso, e-mail ou patientId de outros pacientes.
    // - Médicos só veem identificação clínica / vínculo dos SEUS próprios mentorados ativos.
    // - Administradores possuem visibilidade gerencial completa para acompanhamento e moderação.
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

      const isPatientPost = Boolean(post.author);
      const authorRole = isPatientPost
        ? "PATIENT"
        : post.authorUser?.role || "DOCTOR";
      const isMedicalTeam = authorRole === "DOCTOR" || authorRole === "ADMIN";
      const authorUserId = post.authorUserId ?? post.author?.userId ?? null;
      const isOwnPost = Boolean(
        (session.patientId && post.authorPatientId === session.patientId) ||
          (authorUserId && authorUserId === session.userId)
      );

      const isMyMentee = Boolean(
        session.role === "DOCTOR" &&
          post.authorPatientId &&
          linkedPatientIds.has(post.authorPatientId)
      );
      const isMyDoctor = Boolean(
        session.role === "PATIENT" &&
          myDoctorUserId &&
          authorRole === "DOCTOR" &&
          authorUserId === myDoctorUserId
      );

      const roleLabel =
        authorRole === "DOCTOR"
          ? post.authorUser?.doctorProfile
            ? `Médico Consultor · CRM ${post.authorUser.doctorProfile.crm}-${post.authorUser.doctorProfile.crmUf}`
            : "Médico Consultor"
          : authorRole === "ADMIN"
          ? "Administração Clínica"
          : null;

      const canModerate =
        session.role === "ADMIN" ||
        (session.role === "DOCTOR" && (isOwnPost || isPatientPost));

      return {
        id: post.id,
        category: post.category,
        content: post.content,
        imageUrl: post.imageUrl,
        status: post.status,
        createdAt: post.createdAt,
        isOwnPost,
        canModerate,
        author: {
          displayName: isPatientPost
            ? post.author!.communityDisplayName
            : post.authorUser?.fullName || "Equipe Clínica",
          avatarUrl: isPatientPost
            ? post.author!.communityAvatarUrl
            : post.authorUser?.doctorProfile?.avatarUrl ?? null,
          role: authorRole,
          isMedicalTeam,
          roleLabel,
          isMyDoctor,
          isMyMentee,
          patientId:
            session.role === "DOCTOR" && isMyMentee ? post.authorPatientId : null,
          civilName:
            isPatientPost &&
            ((session.role === "DOCTOR" && isMyMentee) ||
              session.role === "ADMIN")
              ? post.author!.user.fullName
              : null,
          linkedDoctorName:
            isPatientPost && session.role === "ADMIN"
              ? post.author!.doctorLinks[0]?.doctor.user.fullName ?? null
              : null,
        },
        reactionCounts,
        myReactions,
        comments: post.comments.map((c) => {
          const commentIsPatient = c.author.role === "PATIENT";
          const commentPatientId = c.author.patientProfile?.id ?? null;
          const commentIsMyMentee = Boolean(
            session.role === "DOCTOR" &&
              commentPatientId &&
              linkedPatientIds.has(commentPatientId)
          );
          const commentIsMyDoctor = Boolean(
            session.role === "PATIENT" &&
              myDoctorUserId &&
              c.author.role === "DOCTOR" &&
              c.author.id === myDoctorUserId
          );
          const isOwnComment = c.author.id === session.userId;
          const canDeleteComment =
            isOwnComment ||
            session.role === "ADMIN" ||
            (session.role === "DOCTOR" && commentIsPatient);

          return {
            id: c.id,
            content: c.content,
            createdAt: c.createdAt,
            isMedicalTeam: c.author.role === "DOCTOR" || c.author.role === "ADMIN",
            authorRole: c.author.role,
            authorRoleLabel:
              c.author.role === "DOCTOR"
                ? commentIsMyDoctor
                  ? "Seu Médico"
                  : "Médico Consultor"
                : c.author.role === "ADMIN"
                ? "Administração"
                : null,
            authorDisplayName: commentIsPatient
              ? c.author.patientProfile?.communityDisplayName || "Participante"
              : c.author.fullName,
            isMyDoctor: commentIsMyDoctor,
            isMyMentee: commentIsMyMentee,
            civilName:
              commentIsPatient &&
              ((session.role === "DOCTOR" && commentIsMyMentee) ||
                session.role === "ADMIN")
                ? c.author.fullName
                : null,
            patientId:
              session.role === "DOCTOR" && commentIsMyMentee
                ? commentPatientId
                : null,
            isOwnComment,
            canDelete: canDeleteComment,
          };
        }),
      };
    });

    return NextResponse.json({
      posts: formatted,
      meta: {
        viewerRole: session.role,
        linkedMenteesCount: linkedPatientIds.size,
        menteesPostsCount,
        consentAcceptedAt: consent.acceptedAt,
        consentVersion: consent.version,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRole(["PATIENT", "DOCTOR", "ADMIN"]);
    await requireCommunityResponsibilityConsent(session.userId);
    const body = await request.json();
    const data = createPostSchema.parse(body);

    if (session.role === "PATIENT") {
      if (!session.patientId) throw new HttpError(403, "Perfil inválido.");

      if (data.category === "ORIENTACAO") {
        throw new HttpError(
          403,
          "A categoria Orientação da Equipe é exclusiva para médicos e administração."
        );
      }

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
    }

    const imageUrl = await saveOptionalImage(data.imageDataUrl);

    const created = await prisma.communityPost.create({
      data: {
        authorPatientId: session.role === "PATIENT" ? session.patientId : null,
        authorUserId: session.userId,
        category: data.category,
        content: data.content.trim(),
        imageUrl,
      },
    });

    if (session.role === "DOCTOR" || session.role === "ADMIN") {
      await recordAuditLog({
        actorUserId: session.userId,
        action: "COMMUNITY_POST_CREATED",
        resourceType: "CommunityPost",
        resourceId: created.id,
        metadata: { role: session.role, category: data.category },
      });
    }

    return NextResponse.json({ post: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
