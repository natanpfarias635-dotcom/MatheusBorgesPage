import { prisma } from "@/lib/db";
import { HttpError } from "@/lib/rbac";
import {
  COMMUNITY_RESPONSIBILITY_CONSENT_TYPE,
  COMMUNITY_RESPONSIBILITY_QUESTIONS,
  COMMUNITY_RESPONSIBILITY_VERSION,
} from "./community-responsibility";

const EXPECTED_ANSWERS: Record<string, { optionId: string; hint: string }> = {
  purpose: {
    optionId: "b",
    hint: "O Feed da Comunidade foi criado exclusivamente para compartilhar conquistas, fotos e informações do processo de forma saudável e motivadora.",
  },
  photos: {
    optionId: "a",
    hint: "Fotos publicadas no feed devem ser próprias ou autorizadas, adequadas ao ambiente da clínica e sem expor terceiros ou documentos/dados sensíveis.",
  },
  comments: {
    optionId: "c",
    hint: "Comentários na comunidade precisam manter um ambiente acolhedor, respeitoso e seguro, preservando a privacidade de todos os participantes.",
  },
  clinical_safety: {
    optionId: "b",
    hint: "Para segurança de todos, recomendações de doses, prescrições ou trocas de medicamentos são estritamente proibidas no feed.",
  },
  accountability: {
    optionId: "a",
    hint: "Cada usuário é responsável por suas próprias fotos e comentários, e conteúdos fora das regras estão sujeitos à moderação e restrição de acesso.",
  },
};

export function validateResponsibilityAnswers(answers: Record<string, string>) {
  const incorrect: Record<string, string> = {};
  const missing: string[] = [];

  for (const q of COMMUNITY_RESPONSIBILITY_QUESTIONS) {
    const selected = answers[q.id];
    const expected = EXPECTED_ANSWERS[q.id];
    if (!selected) {
      missing.push(q.id);
    } else if (selected !== expected.optionId) {
      incorrect[q.id] = expected.hint;
    }
  }

  return {
    isValid: missing.length === 0 && Object.keys(incorrect).length === 0,
    missing,
    incorrect,
  };
}

export async function getCommunityResponsibilityConsent(userId: string) {
  return prisma.userConsent.findFirst({
    where: {
      userId,
      consentType: COMMUNITY_RESPONSIBILITY_CONSENT_TYPE,
      version: COMMUNITY_RESPONSIBILITY_VERSION,
    },
    orderBy: { acceptedAt: "desc" },
    select: {
      id: true,
      version: true,
      acceptedAt: true,
    },
  });
}

export async function requireCommunityResponsibilityConsent(userId: string) {
  const consent = await getCommunityResponsibilityConsent(userId);
  if (!consent) {
    throw new HttpError(
      403,
      "Responda ao questionário de responsabilidade no compartilhamento de fotos e comentários para acessar o Feed da Comunidade."
    );
  }
  return consent;
}
