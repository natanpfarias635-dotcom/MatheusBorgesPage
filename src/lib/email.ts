import { Resend } from "resend";
import { prisma } from "./db";
import {
  BOWEL_STATUS_LABELS,
  INJECTION_REACTION_LABELS,
  INTENSITY_LABELS,
  SIDE_EFFECT_FIELDS,
} from "./constants";

export interface CheckinEmailContext {
  checkinId: string;
  doctorEmail: string;
  doctorName: string;
  patientId: string;
  patientName: string;
  protocolName: string;
  weekKey: string;
  currentWeightKg: number;
  weightDeltaKg: number | null;
  medicationDoseMg: number | null;
  hungerControlScore: number;
  dietAdherencePct: number;
  dietDifficulties: string | null;
  workoutDays: number;
  workoutPerformanceScore: number;
  avgWaterMl: number;
  bowelStatus: string;
  bowelNotes: string | null;
  sideEffects: Record<string, number>;
  injectionSiteReaction: string;
  injectionSiteNotes: string | null;
  weekRating: number;
  patientQuestions: string | null;
  clinicalAlertLevel: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildWeeklyCheckinEmail(ctx: CheckinEmailContext) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const patientUrl = `${appUrl}/medico/pacientes/${ctx.patientId}`;
  const isHigh = ctx.clinicalAlertLevel === "HIGH";
  const isAttention = ctx.clinicalAlertLevel === "ATTENTION";

  const alertPrefix = isHigh
    ? "[ALERTA CLÍNICO] "
    : isAttention
    ? "[Atenção] "
    : "";

  const subject = `${alertPrefix}Questionário Semanal — ${ctx.patientName} (${ctx.weekKey})`;

  const deltaText =
    ctx.weightDeltaKg === null
      ? "Primeiro registro"
      : `${ctx.weightDeltaKg > 0 ? "+" : ""}${ctx.weightDeltaKg.toFixed(1)} kg vs. semana anterior`;

  const sideEffectRows = SIDE_EFFECT_FIELDS.map((field) => {
    const level = Number(ctx.sideEffects[field.key] ?? 0);
    const label = INTENSITY_LABELS[level] ?? "Nenhum";
    const color =
      level === 3
        ? "#b42318"
        : level === 2
        ? "#b54708"
        : level === 1
        ? "#475467"
        : "#98a2b3";
    return `<tr>
      <td style="padding:8px 12px;border-bottom:1px solid #eceae4;color:#22302d;">${field.label}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #eceae4;font-weight:600;color:${color};">${label} (${level}/3)</td>
    </tr>`;
  }).join("");

  const htmlBody = `<!doctype html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#f9f8f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1d2825;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e5e1d8;border-radius:14px;overflow:hidden;">
    <div style="background:#205042;color:#ffffff;padding:24px 28px;">
      <p style="margin:0 0 6px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">Acompanhamento Semanal · ${escapeHtml(ctx.weekKey)}</p>
      <h1 style="margin:0;font-size:22px;font-weight:600;">${escapeHtml(ctx.patientName)}</h1>
      <p style="margin:6px 0 0;font-size:14px;opacity:0.9;">${escapeHtml(ctx.protocolName)}${ctx.medicationDoseMg ? ` · Dose atual: ${ctx.medicationDoseMg} mg` : ""}</p>
    </div>

    ${
      isHigh
        ? `<div style="background:#fef3f2;border-bottom:1px solid #fecdca;padding:14px 28px;color:#b42318;font-size:14px;">
             <strong>Alerta clínico automático:</strong> Este paciente relatou efeito colateral intenso ou reação relevante no local da aplicação.
           </div>`
        : ""
    }

    <div style="padding:24px 28px;">
      <p style="margin:0 0 18px;font-size:14px;color:#4f5f5a;">Olá, ${escapeHtml(ctx.doctorName)}. Abaixo está o resumo estruturado do questionário semanal enviado pelo seu paciente:</p>

      <table style="width:100%;border-collapse:collapse;margin-bottom:20px;background:#faf9f6;border:1px solid #eceae4;border-radius:10px;">
        <tr>
          <td style="padding:12px 14px;border-bottom:1px solid #eceae4;"><strong>Peso atual:</strong> ${ctx.currentWeightKg.toFixed(1)} kg <span style="color:#4f5f5a;">(${deltaText})</span></td>
          <td style="padding:12px 14px;border-bottom:1px solid #eceae4;"><strong>Nota da semana:</strong> ${ctx.weekRating}/10</td>
        </tr>
        <tr>
          <td style="padding:12px 14px;border-bottom:1px solid #eceae4;"><strong>Controle da fome:</strong> ${ctx.hungerControlScore}/5</td>
          <td style="padding:12px 14px;border-bottom:1px solid #eceae4;"><strong>Adesão à dieta:</strong> ${ctx.dietAdherencePct}%</td>
        </tr>
        <tr>
          <td style="padding:12px 14px;border-bottom:1px solid #eceae4;"><strong>Treinos:</strong> ${ctx.workoutDays} dia(s) · Rendimento ${ctx.workoutPerformanceScore}/5</td>
          <td style="padding:12px 14px;border-bottom:1px solid #eceae4;"><strong>Hidratação média:</strong> ${(ctx.avgWaterMl / 1000).toFixed(2)} L/dia</td>
        </tr>
        <tr>
          <td style="padding:12px 14px;"><strong>Intestino:</strong> ${BOWEL_STATUS_LABELS[ctx.bowelStatus] || ctx.bowelStatus}</td>
          <td style="padding:12px 14px;"><strong>Local da aplicação:</strong> ${INJECTION_REACTION_LABELS[ctx.injectionSiteReaction] || ctx.injectionSiteReaction}</td>
        </tr>
      </table>

      <h3 style="margin:20px 0 10px;font-size:15px;color:#205042;">Efeitos Colaterais Relatados</h3>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
        ${sideEffectRows}
      </table>

      ${
        ctx.dietDifficulties
          ? `<div style="margin-bottom:14px;"><strong>Dificuldades na dieta:</strong><p style="margin:4px 0 0;color:#3d4c48;font-size:14px;">${escapeHtml(ctx.dietDifficulties)}</p></div>`
          : ""
      }
      ${
        ctx.bowelNotes
          ? `<div style="margin-bottom:14px;"><strong>Observações intestinais:</strong><p style="margin:4px 0 0;color:#3d4c48;font-size:14px;">${escapeHtml(ctx.bowelNotes)}</p></div>`
          : ""
      }
      ${
        ctx.injectionSiteNotes
          ? `<div style="margin-bottom:14px;"><strong>Detalhes do local da aplicação:</strong><p style="margin:4px 0 0;color:#3d4c48;font-size:14px;">${escapeHtml(ctx.injectionSiteNotes)}</p></div>`
          : ""
      }
      ${
        ctx.patientQuestions
          ? `<div style="margin:18px 0;padding:14px 16px;background:#f3f8f6;border-left:3px solid #205042;border-radius:6px;">
               <strong style="color:#205042;">Dúvidas / Recado do Paciente:</strong>
               <p style="margin:6px 0 0;color:#1d2825;font-size:14px;">${escapeHtml(ctx.patientQuestions)}</p>
             </div>`
          : ""
      }

      <div style="margin-top:24px;">
        <a href="${patientUrl}" style="display:inline-block;background:#205042;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;font-size:14px;">Abrir prontuário do paciente no Dashboard</a>
      </div>

      <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #eceae4;font-size:11px;color:#6c7a75;">
        Mensagem confidencial protegida pela LGPD (Lei nº 13.709/2018 — Dados Pessoais Sensíveis de Saúde). Destinada exclusivamente ao médico consultor vinculado.
      </p>
    </div>
  </div>
</body>
</html>`;

  const textBody = [
    `Questionário Semanal (${ctx.weekKey}) — ${ctx.patientName}`,
    `Protocolo: ${ctx.protocolName}${ctx.medicationDoseMg ? ` (${ctx.medicationDoseMg} mg)` : ""}`,
    `Peso atual: ${ctx.currentWeightKg.toFixed(1)} kg (${deltaText})`,
    `Controle da fome: ${ctx.hungerControlScore}/5 | Adesão dieta: ${ctx.dietAdherencePct}% | Nota: ${ctx.weekRating}/10`,
    `Treinos: ${ctx.workoutDays} dias (rendimento ${ctx.workoutPerformanceScore}/5) | Água: ${ctx.avgWaterMl} ml/dia`,
    `Intestino: ${BOWEL_STATUS_LABELS[ctx.bowelStatus] || ctx.bowelStatus}`,
    `Reação no local da aplicação: ${INJECTION_REACTION_LABELS[ctx.injectionSiteReaction] || ctx.injectionSiteReaction}`,
    ctx.patientQuestions ? `Dúvidas: ${ctx.patientQuestions}` : "",
    `Acessar painel: ${patientUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, htmlBody, textBody };
}

/**
 * Grava na tabela EmailOutbox (padrão Transactional Outbox) e dispara via Resend
 * quando RESEND_API_KEY está configurada; caso contrário marca como SIMULATED
 * para auditoria e visualização direta no ambiente de desenvolvimento.
 */
export async function queueAndDispatchCheckinEmail(ctx: CheckinEmailContext) {
  const { subject, htmlBody, textBody } = buildWeeklyCheckinEmail(ctx);

  const outbox = await prisma.emailOutbox.create({
    data: {
      toEmail: ctx.doctorEmail,
      templateName: "weekly_checkin_report",
      subject,
      htmlBody,
      textBody,
      payloadJson: JSON.stringify({
        patientId: ctx.patientId,
        weekKey: ctx.weekKey,
        clinicalAlertLevel: ctx.clinicalAlertLevel,
      }),
      status: "PENDING",
      relatedCheckinId: ctx.checkinId,
    },
  });

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM ||
    "Consultoria Dr. Matheus Borges <noreply@matheusborges.med.br>";

  if (!apiKey) {
    return prisma.emailOutbox.update({
      where: { id: outbox.id },
      data: {
        status: "SIMULATED",
        attempts: 1,
        sentAt: new Date(),
      },
    });
  }

  try {
    const resend = new Resend(apiKey);
    const result = await resend.emails.send({
      from,
      to: ctx.doctorEmail,
      subject,
      html: htmlBody,
      text: textBody,
    });

    if (result.error) {
      throw new Error(result.error.message);
    }

    return prisma.emailOutbox.update({
      where: { id: outbox.id },
      data: {
        status: "SENT",
        attempts: 1,
        providerMessageId: result.data?.id ?? null,
        sentAt: new Date(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao enviar e-mail";
    return prisma.emailOutbox.update({
      where: { id: outbox.id },
      data: {
        status: "FAILED",
        attempts: 1,
        lastError: message,
      },
    });
  }
}

export async function queuePasswordResetEmail(
  toEmail: string,
  fullName: string,
  resetUrl: string
) {
  const subject = "Redefinição de senha — Consultoria Dr. Matheus Borges";
  const htmlBody = `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;">
    <h2 style="color:#205042;">Olá, ${escapeHtml(fullName)}</h2>
    <p>Recebemos uma solicitação para redefinir sua senha de acesso.</p>
    <p><a href="${resetUrl}" style="display:inline-block;background:#205042;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;">Criar nova senha</a></p>
    <p style="font-size:12px;color:#666;">Este link expira em 1 hora. Se você não solicitou, ignore este e-mail.</p>
  </div>`;
  const textBody = `Olá ${fullName}, acesse o link para redefinir sua senha (válido por 1 hora): ${resetUrl}`;

  const outbox = await prisma.emailOutbox.create({
    data: {
      toEmail,
      templateName: "password_reset",
      subject,
      htmlBody,
      textBody,
      status: "PENDING",
    },
  });

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM ||
    "Consultoria Dr. Matheus Borges <noreply@matheusborges.med.br>";

  if (!apiKey) {
    return prisma.emailOutbox.update({
      where: { id: outbox.id },
      data: { status: "SIMULATED", attempts: 1, sentAt: new Date() },
    });
  }

  try {
    const resend = new Resend(apiKey);
    const res = await resend.emails.send({
      from,
      to: toEmail,
      subject,
      html: htmlBody,
      text: textBody,
    });
    if (res.error) throw new Error(res.error.message);
    return prisma.emailOutbox.update({
      where: { id: outbox.id },
      data: {
        status: "SENT",
        attempts: 1,
        providerMessageId: res.data?.id ?? null,
        sentAt: new Date(),
      },
    });
  } catch (err) {
    return prisma.emailOutbox.update({
      where: { id: outbox.id },
      data: {
        status: "FAILED",
        attempts: 1,
        lastError: err instanceof Error ? err.message : "Erro de envio",
      },
    });
  }
}
