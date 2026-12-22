import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  getActiveDoctorForPatient,
  handleApiError,
  HttpError,
  requireRole,
} from "@/lib/rbac";
import { getWeekInfo } from "@/lib/week";
import { queueAndDispatchCheckinEmail } from "@/lib/email";
import { recordAuditLog } from "@/lib/audit";

const checkinSchema = z.object({
  currentWeightKg: z.coerce.number().min(30, "Informe um peso válido.").max(350),
  medicationDoseMg: z.coerce.number().min(0).max(20).optional().nullable(),
  lastInjectionDate: z.string().optional().nullable(),
  hungerControlScore: z.coerce.number().int().min(1).max(5),
  dietAdherencePct: z.coerce.number().int().min(0).max(100),
  dietDifficulties: z.string().max(1000).optional().nullable(),
  workoutDays: z.coerce.number().int().min(0).max(7),
  workoutPerformanceScore: z.coerce.number().int().min(1).max(5),
  avgWaterMl: z.coerce.number().int().min(0).max(8000),
  bowelStatus: z.enum(["NORMAL", "CONSTIPATED", "DIARRHEA", "IRREGULAR"]),
  bowelNotes: z.string().max(600).optional().nullable(),
  sideEffects: z.record(z.string(), z.coerce.number().int().min(0).max(3)),
  injectionSiteReaction: z.enum([
    "NONE",
    "REDNESS",
    "ITCHING",
    "SWELLING",
    "NODULE",
    "PAIN",
  ]),
  injectionSiteNotes: z.string().max(600).optional().nullable(),
  weekRating: z.coerce.number().int().min(0).max(10),
  patientQuestions: z.string().max(1500).optional().nullable(),
});

function evaluateClinicalAlertLevel(
  sideEffects: Record<string, number>,
  injectionSiteReaction: string,
  dietAdherencePct: number
): "NORMAL" | "ATTENTION" | "HIGH" {
  const maxIntensity = Math.max(0, ...Object.values(sideEffects));
  const severeInjection = ["SWELLING", "NODULE", "PAIN"].includes(
    injectionSiteReaction
  );
  if (maxIntensity >= 3 || severeInjection) {
    return "HIGH";
  }
  if (
    maxIntensity >= 2 ||
    injectionSiteReaction !== "NONE" ||
    dietAdherencePct < 60
  ) {
    return "ATTENTION";
  }
  return "NORMAL";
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
      history: history.map((h) => ({
        ...h,
        sideEffects: JSON.parse(h.sideEffectsJson || "{}") as Record<
          string,
          number
        >,
      })),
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

    const alertLevel = evaluateClinicalAlertLevel(
      data.sideEffects,
      data.injectionSiteReaction,
      data.dietAdherencePct
    );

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
        hungerControlScore: data.hungerControlScore,
        dietAdherencePct: data.dietAdherencePct,
        dietDifficulties: data.dietDifficulties?.trim() || null,
        workoutDays: data.workoutDays,
        workoutPerformanceScore: data.workoutPerformanceScore,
        avgWaterMl: data.avgWaterMl,
        bowelStatus: data.bowelStatus,
        bowelNotes: data.bowelNotes?.trim() || null,
        sideEffectsJson: JSON.stringify(data.sideEffects),
        injectionSiteReaction: data.injectionSiteReaction,
        injectionSiteNotes: data.injectionSiteNotes?.trim() || null,
        weekRating: data.weekRating,
        patientQuestions: data.patientQuestions?.trim() || null,
        clinicalAlertLevel: alertLevel,
      },
    });

    // Atualiza dose atual do perfil se o paciente informou
    if (data.medicationDoseMg !== undefined && data.medicationDoseMg !== null) {
      await prisma.patientProfile.update({
        where: { id: session.patientId },
        data: { currentDoseMg: data.medicationDoseMg },
      });
    }

    // AUTOMAÇÃO OBRIGATÓRIA 1 e 2: Notificação interna + E-mail formatado para o médico vinculado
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
          ? `${data.currentWeightKg.toFixed(1)} kg`
          : `${data.currentWeightKg.toFixed(1)} kg (${weightDeltaKg > 0 ? "+" : ""}${weightDeltaKg.toFixed(1)} kg)`;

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
          body: `Semana ${week.weekKey} · Peso ${deltaSummary} · Adesão ${data.dietAdherencePct}% · Nota ${data.weekRating}/10.${
            data.patientQuestions ? " Possui dúvida clínica pendente." : ""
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
          currentWeightKg: data.currentWeightKg,
          weightDeltaKg,
          medicationDoseMg: created.medicationDoseMg,
          hungerControlScore: data.hungerControlScore,
          dietAdherencePct: data.dietAdherencePct,
          dietDifficulties: created.dietDifficulties,
          workoutDays: data.workoutDays,
          workoutPerformanceScore: data.workoutPerformanceScore,
          avgWaterMl: data.avgWaterMl,
          bowelStatus: data.bowelStatus,
          bowelNotes: created.bowelNotes,
          sideEffects: data.sideEffects,
          injectionSiteReaction: data.injectionSiteReaction,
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
        checkin: created,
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
