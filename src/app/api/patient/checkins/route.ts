import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  getActiveDoctorForPatient,
  handleApiError,
  HttpError,
  requireRole,
} from "@/lib/rbac";
import { formatDateBR, getWeekInfo } from "@/lib/week";
import { queueAndDispatchCheckinEmail } from "@/lib/email";
import { recordAuditLog } from "@/lib/audit";
import { DIETA_OPTIONS, FOME_OPTIONS } from "@/lib/constants";

const checkinSchema = z.object({
  currentWeightKg: z.coerce
    .number()
    .min(20, "Informe um peso válido em kg.")
    .max(400),
  medicationDoseMg: z.coerce.number().min(0).max(20).optional().nullable(),
  lastInjectionDate: z.string().optional().nullable(),
  hungerControlLabel: z.string().min(2, "Informe como foi sua fome durante a semana."),
  dietFollowLabel: z.string().min(2, "Informe se conseguiu seguir o planejamento alimentar."),
  dietDifficulties: z.string().max(1000).optional().nullable(),
  workoutDays: z.coerce.number().int().min(0).max(7),
  workoutPerformanceNotes: z.string().max(1000).optional().nullable(),
  waterLiters: z.coerce
    .number()
    .min(0, "Informe a média de água em litros.")
    .max(15),
  bowelOptions: z
    .array(z.enum(["Normal", "Ressecadas", "Diarreia", "Sem evacuar"]))
    .min(1, "Informe como está o funcionamento intestinal."),
  bowelDaysWithout: z.coerce.number().int().min(1).max(30).optional().nullable(),
  sideEffectsNone: z.boolean().default(false),
  sideEffectsSelected: z
    .record(z.string(), z.enum(["", "Leve", "Moderada", "Intensa"]))
    .default({}),
  sideEffectsOtherText: z.string().max(300).optional().nullable(),
  sideEffectsOtherIntensity: z
    .enum(["", "Leve", "Moderada", "Intensa"])
    .optional()
    .nullable(),
  injectionSiteHadReaction: z.boolean().default(false),
  injectionSiteNotes: z.string().max(600).optional().nullable(),
  weekRating: z.coerce.number().int().min(0).max(10),
  patientQuestions: z.string().max(1500).optional().nullable(),
});

function deriveBowelStatus(
  options: string[]
): "NORMAL" | "CONSTIPATED" | "DIARRHEA" | "IRREGULAR" {
  if (options.includes("Normal") && options.length === 1) return "NORMAL";
  const hasConstip =
    options.includes("Ressecadas") || options.includes("Sem evacuar");
  const hasDiarrhea = options.includes("Diarreia");
  if (hasConstip && hasDiarrhea) return "IRREGULAR";
  if (hasDiarrhea) return "DIARRHEA";
  if (hasConstip) return "CONSTIPATED";
  return "NORMAL";
}

function deriveInjectionReactionCode(
  hadReaction: boolean,
  notes?: string | null
): string {
  if (!hadReaction) return "NONE";
  const norm = (notes || "").toLowerCase();
  if (norm.includes("caroço") || norm.includes("caroco") || norm.includes("nódulo")) {
    return "NODULE";
  }
  if (norm.includes("dor")) return "PAIN";
  if (norm.includes("incha")) return "SWELLING";
  if (norm.includes("vermelh")) return "REDNESS";
  if (norm.includes("coceira")) return "ITCHING";
  return "OTHER";
}

function evaluateClinicalAlertLevel(params: {
  sideEffectsNone: boolean;
  sideEffectsSelected: Record<string, string>;
  sideEffectsOtherIntensity?: string | null;
  bowelDaysWithout?: number | null;
  injectionSiteHadReaction: boolean;
  injectionSiteNotes?: string | null;
  dietFollowLabel: string;
}): "NORMAL" | "ATTENTION" | "HIGH" {
  if (!params.sideEffectsNone) {
    const intensities = [
      ...Object.values(params.sideEffectsSelected),
      params.sideEffectsOtherIntensity || "",
    ];
    if (intensities.includes("Intensa")) return "HIGH";
    const vomitos = params.sideEffectsSelected["Vômitos"];
    if (vomitos === "Moderada" || vomitos === "Intensa") return "HIGH";
  }

  if (params.bowelDaysWithout && params.bowelDaysWithout >= 4) {
    return "HIGH";
  }

  const injText = (params.injectionSiteNotes || "").toLowerCase();
  if (
    params.injectionSiteHadReaction &&
    (injText.includes("caroço") ||
      injText.includes("caroco") ||
      injText.includes("incha") ||
      injText.includes("dor"))
  ) {
    return "HIGH";
  }

  const hasModerate =
    !params.sideEffectsNone &&
    [
      ...Object.values(params.sideEffectsSelected),
      params.sideEffectsOtherIntensity || "",
    ].includes("Moderada");

  if (
    hasModerate ||
    params.injectionSiteHadReaction ||
    params.dietFollowLabel === "Não" ||
    (params.bowelDaysWithout && params.bowelDaysWithout >= 2)
  ) {
    return "ATTENTION";
  }

  return "NORMAL";
}

function formatCheckinForClient(h: {
  id: string;
  weekKey: string;
  submittedAt: Date;
  currentWeightKg: number;
  weightDeltaKg: number | null;
  medicationDoseMg: number | null;
  hungerControlScore: number;
  hungerControlLabel: string | null;
  dietAdherencePct: number;
  dietFollowLabel: string | null;
  dietDifficulties: string | null;
  workoutDays: number;
  workoutPerformanceScore: number;
  workoutPerformanceNotes: string | null;
  avgWaterMl: number;
  bowelStatus: string;
  bowelOptionsJson: string | null;
  bowelDaysWithout: number | null;
  bowelNotes: string | null;
  sideEffectsNone: boolean;
  sideEffectsJson: string;
  sideEffectsOtherText: string | null;
  sideEffectsOtherIntensity: string | null;
  injectionSiteHadReaction: boolean;
  injectionSiteReaction: string;
  injectionSiteNotes: string | null;
  weekRating: number;
  patientQuestions: string | null;
  clinicalAlertLevel: string;
  reviewedByDoctorAt: Date | null;
}) {
  const hungerFallback =
    FOME_OPTIONS.find((f) => f.score === h.hungerControlScore)?.label ||
    "Moderada";
  const dietFallback =
    h.dietAdherencePct >= 90
      ? "Sim"
      : h.dietAdherencePct >= 60
      ? "Na maior parte dos dias"
      : "Não";

  let bowelOptions: string[] = [];
  if (h.bowelOptionsJson) {
    try {
      bowelOptions = JSON.parse(h.bowelOptionsJson);
    } catch {
      bowelOptions = [];
    }
  } else {
    if (h.bowelStatus === "NORMAL") bowelOptions = ["Normal"];
    else if (h.bowelStatus === "DIARRHEA") bowelOptions = ["Diarreia"];
    else bowelOptions = ["Ressecadas"];
  }

  return {
    ...h,
    hungerControlLabel: h.hungerControlLabel || hungerFallback,
    dietFollowLabel: h.dietFollowLabel || dietFallback,
    bowelOptions,
    sideEffects: JSON.parse(h.sideEffectsJson || "{}") as Record<
      string,
      string | number
    >,
    injectionSiteHadReaction:
      h.injectionSiteHadReaction || h.injectionSiteReaction !== "NONE",
  };
}

export async function GET() {
  try {
    const session = await requireRole(["PATIENT"]);
    if (!session.patientId) throw new HttpError(403, "Perfil inválido.");

    const week = getWeekInfo();
    const [patient, doctor, history] = await Promise.all([
      prisma.patientProfile.findUnique({
        where: { id: session.patientId },
        select: {
          protocolName: true,
          currentDoseMg: true,
          initialWeightKg: true,
        },
      }),
      getActiveDoctorForPatient(session.patientId),
      prisma.weeklyCheckin.findMany({
        where: { patientId: session.patientId },
        orderBy: { submittedAt: "desc" },
      }),
    ]);

    const currentWeekCheckin = history.find((c) => c.weekKey === week.weekKey);

    return NextResponse.json({
      currentWeek: {
        weekKey: week.weekKey,
        label: week.label,
        alreadySubmitted: Boolean(currentWeekCheckin),
        checkinId: currentWeekCheckin?.id ?? null,
      },
      protocol: patient,
      doctor: doctor
        ? {
            fullName: doctor.user.fullName,
            crm: `${doctor.crm}-${doctor.crmUf}`,
            email: doctor.notificationEmail,
          }
        : null,
      history: history.map(formatCheckinForClient),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRole(["PATIENT"]);
    if (!session.patientId) throw new HttpError(403, "Perfil inválido.");

    const body = await request.json();
    const data = checkinSchema.parse(body);

    const week = getWeekInfo();

    const duplicate = await prisma.weeklyCheckin.findUnique({
      where: {
        patientId_weekKey: {
          patientId: session.patientId,
          weekKey: week.weekKey,
        },
      },
    });
    if (duplicate) {
      throw new HttpError(
        409,
        `Você já enviou o questionário desta semana (${week.weekKey}). O próximo envio abre na próxima semana.`
      );
    }

    const [patient, doctor, previousCheckin] = await Promise.all([
      prisma.patientProfile.findUnique({
        where: { id: session.patientId },
        include: { user: { select: { fullName: true } } },
      }),
      getActiveDoctorForPatient(session.patientId),
      prisma.weeklyCheckin.findFirst({
        where: { patientId: session.patientId },
        orderBy: { submittedAt: "desc" },
      }),
    ]);

    if (!patient) throw new HttpError(404, "Perfil do paciente não encontrado.");

    const baseWeight =
      previousCheckin?.currentWeightKg ?? patient.initialWeightKg ?? null;
    const weightDeltaKg =
      baseWeight !== null
        ? Math.round((data.currentWeightKg - baseWeight) * 10) / 10
        : null;

    const fomeMatch = FOME_OPTIONS.find(
      (f) => f.label === data.hungerControlLabel
    );
    const dietaMatch = DIETA_OPTIONS.find(
      (d) => d.label === data.dietFollowLabel
    );

    const avgWaterMl = Math.round(data.waterLiters * 1000);
    const bowelStatus = deriveBowelStatus(data.bowelOptions);
    const bowelDaysWithout = data.bowelOptions.includes("Sem evacuar")
      ? data.bowelDaysWithout ?? null
      : null;

    const cleanSideEffects = data.sideEffectsNone
      ? {}
      : data.sideEffectsSelected;
    const otherText = data.sideEffectsNone
      ? null
      : data.sideEffectsOtherText?.trim() || null;
    const otherIntensity =
      data.sideEffectsNone || !otherText
        ? null
        : data.sideEffectsOtherIntensity || null;

    const injectionReactionCode = deriveInjectionReactionCode(
      data.injectionSiteHadReaction,
      data.injectionSiteNotes
    );

    const alertLevel = evaluateClinicalAlertLevel({
      sideEffectsNone: data.sideEffectsNone,
      sideEffectsSelected: cleanSideEffects,
      sideEffectsOtherIntensity: otherIntensity,
      bowelDaysWithout,
      injectionSiteHadReaction: data.injectionSiteHadReaction,
      injectionSiteNotes: data.injectionSiteNotes,
      dietFollowLabel: data.dietFollowLabel,
    });

    const created = await prisma.weeklyCheckin.create({
      data: {
        patientId: session.patientId,
        doctorId: doctor?.id ?? null,
        weekKey: week.weekKey,
        weekStartDate: week.weekStartDate,
        weekEndDate: week.weekEndDate,
        currentWeightKg: data.currentWeightKg,
        weightDeltaKg,
        medicationDoseMg: data.medicationDoseMg ?? patient.currentDoseMg ?? null,
        lastInjectionDate: data.lastInjectionDate
          ? new Date(data.lastInjectionDate)
          : null,
        hungerControlScore: fomeMatch?.score ?? 3,
        hungerControlLabel: data.hungerControlLabel,
        dietAdherencePct: dietaMatch?.adherencePct ?? 75,
        dietFollowLabel: data.dietFollowLabel,
        dietDifficulties: data.dietDifficulties?.trim() || null,
        workoutDays: data.workoutDays,
        workoutPerformanceScore: data.workoutDays >= 4 ? 5 : data.workoutDays >= 2 ? 4 : 3,
        workoutPerformanceNotes: data.workoutPerformanceNotes?.trim() || null,
        avgWaterMl,
        bowelStatus,
        bowelOptionsJson: JSON.stringify(data.bowelOptions),
        bowelDaysWithout,
        sideEffectsNone: data.sideEffectsNone,
        sideEffectsJson: JSON.stringify(cleanSideEffects),
        sideEffectsOtherText: otherText,
        sideEffectsOtherIntensity: otherIntensity,
        injectionSiteHadReaction: data.injectionSiteHadReaction,
        injectionSiteReaction: injectionReactionCode,
        injectionSiteNotes: data.injectionSiteHadReaction
          ? data.injectionSiteNotes?.trim() || null
          : null,
        weekRating: data.weekRating,
        patientQuestions: data.patientQuestions?.trim() || null,
        clinicalAlertLevel: alertLevel,
      },
    });

    if (data.medicationDoseMg !== undefined && data.medicationDoseMg !== null) {
      await prisma.patientProfile.update({
        where: { id: session.patientId },
        data: { currentDoseMg: data.medicationDoseMg },
      });
    }

    let emailStatus = "NO_DOCTOR_LINKED";
    let notificationCreated = false;

    if (doctor) {
      const severity =
        alertLevel === "HIGH"
          ? "CRITICAL"
          : alertLevel === "ATTENTION"
          ? "WARNING"
          : "INFO";

      const deltaSummary =
        weightDeltaKg === null
          ? `${data.currentWeightKg.toFixed(1).replace(".", ",")} kg`
          : `${data.currentWeightKg.toFixed(1).replace(".", ",")} kg (${weightDeltaKg > 0 ? "+" : ""}${weightDeltaKg.toFixed(1).replace(".", ",")} kg)`;

      await prisma.notification.create({
        data: {
          recipientUserId: doctor.userId,
          type:
            alertLevel === "HIGH"
              ? "CLINICAL_ALERT"
              : "WEEKLY_CHECKIN_SUBMITTED",
          severity,
          title:
            alertLevel === "HIGH"
              ? `Alerta clínico: novo check-in de ${patient.user.fullName}`
              : `Novo questionário semanal de ${patient.user.fullName}`,
          body: `Semana ${week.weekKey} · Peso ${deltaSummary} · Fome: ${data.hungerControlLabel} · Dieta: ${data.dietFollowLabel} · Nota ${data.weekRating}/10.${
            data.patientQuestions?.trim() ? " Possui dúvida clínica pendente." : ""
          }`,
          actionUrl: `/medico/pacientes/${patient.id}`,
          metadataJson: JSON.stringify({
            checkinId: created.id,
            patientId: patient.id,
            alertLevel,
          }),
        },
      });
      notificationCreated = true;

      if (doctor.notifyOnCheckinEmail) {
        const outbox = await queueAndDispatchCheckinEmail({
          checkinId: created.id,
          doctorEmail: doctor.notificationEmail,
          doctorName: doctor.user.fullName,
          patientId: patient.id,
          patientName: patient.user.fullName,
          protocolName: patient.protocolName,
          weekKey: week.weekKey,
          dateLabel: formatDateBR(created.submittedAt),
          currentWeightKg: data.currentWeightKg,
          weightDeltaKg,
          medicationDoseMg: created.medicationDoseMg,
          hungerControlLabel: data.hungerControlLabel,
          dietFollowLabel: data.dietFollowLabel,
          dietDifficulties: created.dietDifficulties,
          workoutDays: data.workoutDays,
          workoutPerformanceNotes: created.workoutPerformanceNotes,
          avgWaterMl,
          bowelOptions: data.bowelOptions,
          bowelDaysWithout,
          sideEffectsNone: data.sideEffectsNone,
          sideEffectsSelected: cleanSideEffects,
          sideEffectsOtherText: otherText,
          sideEffectsOtherIntensity: otherIntensity,
          injectionSiteHadReaction: data.injectionSiteHadReaction,
          injectionSiteNotes: created.injectionSiteNotes,
          weekRating: data.weekRating,
          patientQuestions: created.patientQuestions,
          clinicalAlertLevel: alertLevel,
        });
        emailStatus = outbox.status;
      }
    }

    await recordAuditLog({
      actorUserId: session.userId,
      action: "WEEKLY_CHECKIN_SUBMITTED",
      resourceType: "WeeklyCheckin",
      resourceId: created.id,
      metadata: {
        weekKey: week.weekKey,
        alertLevel,
        emailStatus,
        notificationCreated,
      },
    });

    return NextResponse.json(
      {
        checkin: formatCheckinForClient(created),
        automation: {
          doctorName: doctor?.user.fullName ?? null,
          doctorEmail: doctor?.notificationEmail ?? null,
          notificationCreated,
          emailStatus,
          alertLevel,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
