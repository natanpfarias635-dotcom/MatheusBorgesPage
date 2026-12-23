import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, requireRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import {
  COMMUNITY_RESPONSIBILITY_CONSENT_TYPE,
  COMMUNITY_RESPONSIBILITY_VERSION,
} from "@/lib/community-responsibility";
import {
  getCommunityResponsibilityConsent,
  validateResponsibilityAnswers,
} from "@/lib/community-responsibility.server";

const submitConsentSchema = z.object({
  answers: z.record(z.string(), z.string()),
  declarationAccepted: z.boolean(),
});

export async function GET() {
  try {
    const session = await requireRole(["PATIENT", "DOCTOR", "ADMIN"]);
    const consent = await getCommunityResponsibilityConsent(session.userId);

    return NextResponse.json({
      accepted: Boolean(consent),
      version: COMMUNITY_RESPONSIBILITY_VERSION,
      acceptedAt: consent?.acceptedAt ?? null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRole(["PATIENT", "DOCTOR", "ADMIN"]);
    const body = await request.json();
    const { answers, declarationAccepted } = submitConsentSchema.parse(body);

    const validation = validateResponsibilityAnswers(answers);

    if (validation.missing.length > 0) {
      return NextResponse.json(
        {
          error:
            "Responda todas as perguntas do questionário de responsabilidade antes de continuar.",
          missing: validation.missing,
          incorrect: validation.incorrect,
        },
        { status: 400 }
      );
    }

    if (!validation.isValid) {
      return NextResponse.json(
        {
          error:
            "Algumas respostas não estão de acordo com as regras da comunidade. Revise os itens destacados abaixo para liberar o acesso ao feed.",
          missing: [],
          incorrect: validation.incorrect,
        },
        { status: 400 }
      );
    }

    if (!declarationAccepted) {
      return NextResponse.json(
        {
          error:
            "Confirme a declaração de responsabilidade ao final do questionário para acessar o feed.",
          missing: [],
          incorrect: {},
        },
        { status: 400 }
      );
    }

    const existing = await getCommunityResponsibilityConsent(session.userId);
    if (existing) {
      return NextResponse.json({
        accepted: true,
        version: existing.version,
        acceptedAt: existing.acceptedAt,
      });
    }

    const forwardedFor = request.headers.get("x-forwarded-for");
    const ipAddress = forwardedFor
      ? forwardedFor.split(",")[0].trim()
      : request.headers.get("x-real-ip") ?? null;
    const userAgent = request.headers.get("user-agent") ?? null;

    const created = await prisma.userConsent.create({
      data: {
        userId: session.userId,
        consentType: COMMUNITY_RESPONSIBILITY_CONSENT_TYPE,
        version: COMMUNITY_RESPONSIBILITY_VERSION,
        ipAddress,
        userAgent,
      },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: "COMMUNITY_RESPONSIBILITY_ACCEPTED",
      resourceType: "UserConsent",
      resourceId: created.id,
      metadata: {
        version: COMMUNITY_RESPONSIBILITY_VERSION,
        role: session.role,
      },
      ipAddress,
    });

    return NextResponse.json(
      {
        accepted: true,
        version: created.version,
        acceptedAt: created.acceptedAt,
        message:
          "Questionário de responsabilidade confirmado! Acesso ao Feed da Comunidade liberado.",
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
