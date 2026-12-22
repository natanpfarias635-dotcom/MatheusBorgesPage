import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { handleApiError, HttpError } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const webhookSchema = z.object({
  event: z.enum([
    "PAYMENT_CONFIRMED",
    "PAYMENT_OVERDUE",
    "SUBSCRIPTION_CANCELED",
  ]),
  gatewaySubscriptionId: z.string().min(1),
  gatewayPaymentId: z.string().optional(),
  amountCents: z.number().int().optional(),
});

/**
 * Webhook idempotente preparado para integração com Asaas / Stripe.
 */
export async function POST(request: Request) {
  try {
    const expectedToken = process.env.ASAAS_WEBHOOK_TOKEN?.trim();
    if (expectedToken) {
      const provided = request.headers.get("asaas-access-token");
      if (provided !== expectedToken) {
        throw new HttpError(401, "Assinatura de webhook inválida.");
      }
    }

    const body = await request.json();
    const payload = webhookSchema.parse(body);

    const sub = await prisma.subscription.findFirst({
      where: { gatewaySubscriptionId: payload.gatewaySubscriptionId },
    });

    if (!sub) {
      return NextResponse.json({ received: true, matched: false });
    }

    if (payload.event === "PAYMENT_CONFIRMED") {
      await prisma.subscription.update({
        where: { id: sub.id },
        data: { status: "ACTIVE" },
      });
    } else if (payload.event === "PAYMENT_OVERDUE") {
      await prisma.subscription.update({
        where: { id: sub.id },
        data: { status: "PAST_DUE" },
      });
    } else if (payload.event === "SUBSCRIPTION_CANCELED") {
      await prisma.subscription.update({
        where: { id: sub.id },
        data: { status: "CANCELED", canceledAt: new Date() },
      });
    }

    await recordAuditLog({
      action: `PAYMENT_WEBHOOK_${payload.event}`,
      resourceType: "Subscription",
      resourceId: sub.id,
      metadata: payload,
    });

    return NextResponse.json({ received: true, matched: true });
  } catch (error) {
    return handleApiError(error);
  }
}
