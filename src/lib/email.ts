import { Resend } from "resend";
import { prisma } from "./db";
import {
  formatWeeklyCheckinPlainText,
  INTENSITY_LABELS,
} from "./constants";

export interface CheckinEmailContext {
  checkinId: string;
  doctorEmail: string;
  doctorName: string;
  patientId: string;
  patientName: string;
  protocolName: string;
  weekKey: string;
  dateLabel: string;
  currentWeightKg: number;
  weightDeltaKg: number | null;
  medicationDoseMg: number | null;
  hungerControlLabel: string;
  dietFollowLabel: string;
  dietDifficulties: string | null;
  workoutDays: number;
  workoutPerformanceNotes: string | null;
  avgWaterMl: number;
  bowelOptions: string[];
  bowelDaysWithout: number | null;
  sideEffectsNone: boolean;
  sideEffectsSelected: Record<string, string | number>;
  sideEffectsOtherText: string | null;
  sideEffectsOtherIntensity: string | null;
  injectionSiteHadReaction: boolean;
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

function intensityColor(label: string): string {
  const norm = label.toLowerCase();
  if (norm.includes("intensa")) return "#b42318";
  if (norm.includes("moderada")) return "#b54708";
  if (norm.includes("leve")) return "#1e4d40";
  return "#52635e";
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

  const subject = `${alertPrefix}Acompanhamento Semanal — ${ctx.patientName} (${ctx.weekKey})`;

  const deltaText =
    ctx.weightDeltaKg === null
      ? "Primeiro registro"
      : `${ctx.weightDeltaKg > 0 ? "+" : ""}${ctx.weightDeltaKg.toFixed(1).replace(".", ",")} kg vs. semana anterior`;

  const waterLiters = (ctx.avgWaterMl / 1000).toFixed(1).replace(".", ",");

  const bowelSummary =
    ctx.bowelOptions.length === 0
      ? "Não informado"
      : ctx.bowelOptions
          .map((op) => {
            if (op === "Sem evacuar") {
              const d = ctx.bowelDaysWithout ?? "__";
              return `Fiquei sem evacuar por ${d} ${Number(d) === 1 ? "dia" : "dias"}`;
            }
            return op;
          })
          .join(" · ");

  // Monta linhas de colaterais
  const sideEffectEntries: { name: string; intensity: string }[] = [];
  if (!ctx.sideEffectsNone) {
    for (const [sym, raw] of Object.entries(ctx.sideEffectsSelected || {})) {
      if (typeof raw === "number") {
        if (raw > 0) {
          sideEffectEntries.push({
            name: sym,
            intensity: INTENSITY_LABELS[raw] || "Informado",
          });
        }
      } else {
        sideEffectEntries.push({
          name: sym,
          intensity: raw || "Não especificada",
        });
      }
    }
    if (ctx.sideEffectsOtherText?.trim()) {
      sideEffectEntries.push({
        name: `Outro: ${ctx.sideEffectsOtherText.trim()}`,
        intensity: ctx.sideEffectsOtherIntensity || "Não especificada",
      });
    }
  }

  const sideEffectsHtml =
    ctx.sideEffectsNone || sideEffectEntries.length === 0
      ? `<p style="margin:6px 0 0;font-size:14px;color:#1e4d40;">Nenhum efeito colateral relatado nesta semana.</p>`
      : `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px;">
          ${sideEffectEntries
            .map(
              (item) => `<tr>
                <td style="padding:8px 12px;border-bottom:1px solid #eceae4;color:#22302d;">${escapeHtml(item.name)}</td>
                <td style="padding:8px 12px;border-bottom:1px solid #eceae4;font-weight:700;text-align:right;color:${intensityColor(item.intensity)};">${escapeHtml(item.intensity)}</td>
              </tr>`
            )
            .join("")}
        </table>`;

  const htmlBody = `<!doctype html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#f8f6f1;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#182421;">
  <div style="max-width:650px;margin:0 auto;background:#ffffff;border:1px solid #e4dfd4;border-radius:14px;overflow:hidden;">
    <div style="background:#1e4d40;color:#ffffff;padding:24px 28px;">
      <p style="margin:0 0 6px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">Acompanhamento Semanal · ${escapeHtml(ctx.weekKey)} (${escapeHtml(ctx.dateLabel)})</p>
      <h1 style="margin:0;font-size:22px;font-weight:600;">${escapeHtml(ctx.patientName)}</h1>
      <p style="margin:6px 0 0;font-size:14px;opacity:0.9;">${escapeHtml(ctx.protocolName)}${ctx.medicationDoseMg ? ` · Dose atual: ${ctx.medicationDoseMg} mg` : ""}</p>
    </div>

    ${
      isHigh
        ? `<div style="background:#fef3f2;border-bottom:1px solid #fecdca;padding:14px 28px;color:#b42318;font-size:14px;">
             <strong>Alerta clínico automático:</strong> Paciente relatou efeito colateral intenso, constipação prolongada ou reação relevante no local da aplicação.
           </div>`
        : ""
    }

    <div style="padding:24px 28px;">
      <p style="margin:0 0 18px;font-size:14px;color:#52635e;">Olá, ${escapeHtml(ctx.doctorName)}. Confira as 10 respostas enviadas no acompanhamento semanal:</p>

      <table style="width:100%;border-collapse:collapse;font-size:14px;border:1px solid #eceae4;border-radius:10px;">
        <tr>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;width:44%;color:#52635e;font-weight:600;">1. Peso atual</td>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;"><strong>${ctx.currentWeightKg.toFixed(1).replace(".", ",")} kg</strong> <span style="color:#52635e;font-size:13px;">(${deltaText})</span></td>
        </tr>
        <tr>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;color:#52635e;font-weight:600;">2. Fome durante a semana</td>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;">${escapeHtml(ctx.hungerControlLabel)}</td>
        </tr>
        <tr>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;color:#52635e;font-weight:600;">3. Planejamento alimentar</td>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;">
            <strong>${escapeHtml(ctx.dietFollowLabel)}</strong>
            ${ctx.dietDifficulties ? `<div style="margin-top:4px;font-size:13px;color:#3d4c48;">Motivo/dificuldade: ${escapeHtml(ctx.dietDifficulties)}</div>` : ""}
          </td>
        </tr>
        <tr>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;color:#52635e;font-weight:600;">4. Treinos na semana</td>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;">
            <strong>${ctx.workoutDays} ${ctx.workoutDays === 1 ? "dia" : "dias"}</strong>
            ${ctx.workoutPerformanceNotes ? `<div style="margin-top:4px;font-size:13px;color:#3d4c48;">Rendimento: ${escapeHtml(ctx.workoutPerformanceNotes)}</div>` : ""}
          </td>
        </tr>
        <tr>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;color:#52635e;font-weight:600;">5. Hidratação média/dia</td>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;">${waterLiters} litros/dia</td>
        </tr>
        <tr>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;color:#52635e;font-weight:600;">6. Intestino / Fezes</td>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;">${escapeHtml(bowelSummary)}</td>
        </tr>
        <tr>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;color:#52635e;font-weight:600;">8. Reação local da aplicação</td>
          <td style="padding:11px 14px;border-bottom:1px solid #eceae4;">
            ${
              ctx.injectionSiteHadReaction
                ? `<strong style="color:#b54708;">Sim, houve reação</strong>${ctx.injectionSiteNotes ? ` — ${escapeHtml(ctx.injectionSiteNotes)}` : ""}`
                : "Não"
            }
          </td>
        </tr>
        <tr>
          <td style="padding:11px 14px;color:#52635e;font-weight:600;">9. Avaliação da semana</td>
          <td style="padding:11px 14px;"><strong>${ctx.weekRating}/10</strong></td>
        </tr>
      </table>

      <div style="margin-top:20px;">
        <h3 style="margin:0;font-size:15px;color:#1e4d40;">7. Efeitos Colaterais Relatados</h3>
        ${sideEffectsHtml}
      </div>

      <div style="margin:20px 0;padding:14px 16px;background:#ebf3f0;border-left:3px solid #1e4d40;border-radius:6px;">
        <strong style="color:#1e4d40;">10. Dúvidas antes da próxima aplicação:</strong>
        <p style="margin:6px 0 0;color:#182421;font-size:14px;">${
          ctx.patientQuestions?.trim()
            ? escapeHtml(ctx.patientQuestions.trim())
            : "Nenhuma dúvida informada nesta semana."
        }</p>
      </div>

      <div style="margin-top:22px;">
        <a href="${patientUrl}" style="display:inline-block;background:#1e4d40;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;font-size:14px;">Abrir prontuário do paciente no Dashboard</a>
      </div>

      <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #eceae4;font-size:11px;color:#6c7a75;">
        Mensagem confidencial protegida pela LGPD (Lei nº 13.709/2018 — Dados Pessoais Sensíveis de Saúde). Destinada exclusivamente ao médico consultor vinculado (${escapeHtml(ctx.doctorEmail)}).
      </p>
    </div>
  </div>
</body>
</html>`;

  const textBody = formatWeeklyCheckinPlainText({
    dateLabel: ctx.dateLabel,
    weightKg: ctx.currentWeightKg,
    hungerLabel: ctx.hungerControlLabel,
    dietLabel: ctx.dietFollowLabel,
    dietDifficulties: ctx.dietDifficulties,
    workoutDays: ctx.workoutDays,
    workoutPerformanceNotes: ctx.workoutPerformanceNotes,
    waterLiters: (ctx.avgWaterMl / 1000).toFixed(1),
    bowelOptions: ctx.bowelOptions,
    bowelDaysWithout: ctx.bowelDaysWithout,
    sideEffectsNone: ctx.sideEffectsNone,
    sideEffectsSelected: ctx.sideEffectsSelected,
    sideEffectsOtherText: ctx.sideEffectsOtherText,
    sideEffectsOtherIntensity: ctx.sideEffectsOtherIntensity,
    injectionSiteHadReaction: ctx.injectionSiteHadReaction,
    injectionSiteNotes: ctx.injectionSiteNotes,
    weekRating: ctx.weekRating,
    patientQuestions: ctx.patientQuestions,
  });

  return { subject, htmlBody, textBody };
}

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
    "Consultoria Dr. Matheus Borges Coronado <noreply@matheusborges.med.br>";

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
  const subject = "Redefinição de senha — Consultoria Dr. Matheus Borges Coronado";
  const htmlBody = `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;">
    <h2 style="color:#1e4d40;">Olá, ${escapeHtml(fullName)}</h2>
    <p>Recebemos uma solicitação para redefinir sua senha de acesso.</p>
    <p><a href="${resetUrl}" style="display:inline-block;background:#1e4d40;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;">Criar nova senha</a></p>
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
    "Consultoria Dr. Matheus Borges Coronado <noreply@matheusborges.med.br>";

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
