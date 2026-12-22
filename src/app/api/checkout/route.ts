import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/rbac";
import { calculatePeriodEnd, createSubscriptionCheckout } from "@/lib/payments";
import { recordAuditLog } from "@/lib/audit";

const checkoutSchema = z.object({
  planSlug: z.string().min(1),
  fullName: z.string().min(3, "Informe seu nome completo."),
  email: z.string().email("Informe um e-mail válido."),
  phone: z.string().min(8, "Informe um telefone/WhatsApp válido."),
  password: z.string().min(8, "A senha deve ter no mínimo 8 caracteres."),
  communityDisplayName: z
    .string()
    .min(2, "Informe como deseja aparecer na comunidade.")
    .max(40),
  initialWeightKg: z.coerce.number().min(35).max(300).optional(),
  targetWeightKg: z.coerce.number().min(35).max(250).optional(),
  heightCm: z.coerce.number().min(120).max(230).optional(),
  paymentMethod: z.enum(["PIX", "CREDIT_CARD", "BOLETO"]),
  acceptedLgpd: z.literal(true, {
    message: "É obrigatório aceitar os Termos e Consentimento LGPD de Saúde.",
  }),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const data = checkoutSchema.parse(body);

    const plan = await prisma.plan.findUnique({
      where: { slug: data.planSlug },
    });
    if (!plan || !plan.isActive) {
      throw new HttpError(404, "Plano não encontrado ou indisponível.");
    }

    const email = data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new HttpError(
        409,
        "Já existe uma conta cadastrada com este e-mail. Faça login para gerenciar seu plano."
      );
    }

    const checkoutResult = await createSubscriptionCheckout({
      planSlug: plan.slug,
      planName: plan.name,
      priceCents: plan.priceCents,
      billingInterval: plan.billingInterval,
      customerEmail: email,
      customerName: data.fullName,
      paymentMethod: data.paymentMethod,
    });

    // Seleciona o médico titular padrão (Dr. Matheus Borges ou primeiro médico ativo)
    const defaultDoctor = await prisma.doctorProfile.findFirst({
      orderBy: { createdAt: "asc" },
      include: { user: true },
    });

    const passwordHash = await hashPassword(data.password);
    const periodEnd = calculatePeriodEnd(plan.billingInterval);

    const createdUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          role: "PATIENT",
          fullName: data.fullName.trim(),
          phone: data.phone.trim(),
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
          patientProfile: {
            create: {
              initialWeightKg: data.initialWeightKg ?? null,
              targetWeightKg: data.targetWeightKg ?? null,
              heightCm: data.heightCm ?? null,
              protocolStartDate: new Date(),
              communityDisplayName: data.communityDisplayName.trim(),
            },
          },
        },
        include: { patientProfile: true },
      });

      const patientId = user.patientProfile!.id;

      await tx.userConsent.createMany({
        data: [
          { userId: user.id, consentType: "TERMS_OF_USE", version: "1.0" },
          { userId: user.id, consentType: "PRIVACY_POLICY", version: "1.0" },
          { userId: user.id, consentType: "HEALTH_DATA_LGPD", version: "1.0" },
          { userId: user.id, consentType: "COMMUNITY_RULES", version: "1.0" },
        ],
      });

      const sub = await tx.subscription.create({
        data: {
          patientId,
          planId: plan.id,
          gatewayProvider: checkoutResult.provider,
          gatewaySubscriptionId: checkoutResult.gatewaySubscriptionId,
          status: checkoutResult.status,
          currentPeriodStart: new Date(),
          currentPeriodEnd: periodEnd,
        },
      });

      await tx.payment.create({
        data: {
          subscriptionId: sub.id,
          gatewayPaymentId: checkoutResult.gatewayPaymentId,
          amountCents: plan.priceCents,
          method: data.paymentMethod,
          status: "PAID",
          paidAt: new Date(),
        },
      });

      if (defaultDoctor) {
        await tx.doctorPatientLink.create({
          data: {
            doctorId: defaultDoctor.id,
            patientId,
            status: "ACTIVE",
          },
        });

        await tx.nutritionGoal.create({
          data: {
            patientId,
            doctorId: defaultDoctor.id,
            dailyKcal: 1600,
            proteinG: 120,
            carbsG: 150,
            fatG: 53,
            waterMl: 2500,
            notes: "Metas iniciais de boas-vindas — serão personalizadas pelo médico após sua primeira avaliação.",
          },
        });

        await tx.notification.create({
          data: {
            recipientUserId: defaultDoctor.userId,
            type: "NEW_PATIENT_ASSIGNED",
            severity: "INFO",
            title: `Novo paciente vinculado: ${user.fullName}`,
            body: `Assinou o plano ${plan.name} e já está disponível no seu painel clínico para definição de metas e dieta.`,
            actionUrl: `/medico/pacientes/${patientId}`,
          },
        });
      }

      return user;
    });

    await setSessionCookie({
      userId: createdUser.id,
      email: createdUser.email,
      role: "PATIENT",
      fullName: createdUser.fullName,
      patientId: createdUser.patientProfile!.id,
    });

    await recordAuditLog({
      actorUserId: createdUser.id,
      action: "SUBSCRIPTION_CHECKOUT_COMPLETED",
      resourceType: "Subscription",
      resourceId: checkoutResult.gatewaySubscriptionId,
      metadata: { planSlug: plan.slug, method: data.paymentMethod },
    });

    return NextResponse.json(
      {
        message: "Assinatura confirmada! Bem-vindo(a) à consultoria.",
        redirectTo: "/paciente",
        checkout: checkoutResult,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
