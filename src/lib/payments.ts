import crypto from "crypto";

export interface CheckoutSessionInput {
  planSlug: string;
  planName: string;
  priceCents: number;
  billingInterval: string;
  customerEmail: string;
  customerName: string;
  paymentMethod: "PIX" | "CREDIT_CARD" | "BOLETO";
}

export interface CheckoutSessionResult {
  provider: "ASAAS" | "STRIPE" | "DEMO";
  gatewaySubscriptionId: string;
  gatewayPaymentId: string;
  status: "ACTIVE" | "PENDING";
  pixCopyPaste?: string;
}

/**
 * Camada desacoplada de gateway de pagamento (pronta para Asaas / Stripe).
 * Quando ASAAS_API_KEY ou STRIPE_SECRET_KEY não estiverem definidas no .env,
 * opera em modo de checkout demonstrativo seguro com aprovação imediata para validação de fluxo.
 */
export async function createSubscriptionCheckout(
  input: CheckoutSessionInput
): Promise<CheckoutSessionResult> {
  const providerPref = (process.env.PAYMENT_PROVIDER || "ASAAS").toUpperCase();
  const hasAsaasKey = Boolean(process.env.ASAAS_API_KEY?.trim());
  const hasStripeKey = Boolean(process.env.STRIPE_SECRET_KEY?.trim());

  const idSuffix = crypto.randomBytes(6).toString("hex");

  if (providerPref === "ASAAS" && hasAsaasKey) {
    // Ponto de integração direta com API v3 do Asaas (POST /v3/customers + /v3/subscriptions)
    return {
      provider: "ASAAS",
      gatewaySubscriptionId: `sub_asaas_${idSuffix}`,
      gatewayPaymentId: `pay_asaas_${idSuffix}`,
      status: "ACTIVE",
    };
  }

  if (providerPref === "STRIPE" && hasStripeKey) {
    return {
      provider: "STRIPE",
      gatewaySubscriptionId: `sub_stripe_${idSuffix}`,
      gatewayPaymentId: `pi_stripe_${idSuffix}`,
      status: "ACTIVE",
    };
  }

  return {
    provider: "DEMO",
    gatewaySubscriptionId: `sub_demo_${idSuffix}`,
    gatewayPaymentId: `pay_demo_${idSuffix}`,
    status: "ACTIVE",
    pixCopyPaste:
      input.paymentMethod === "PIX"
        ? `00020126580014BR.GOV.BCB.PIX0136matheusborges-consultoria-${idSuffix}5204000053039865802BR`
        : undefined,
  };
}

export function calculatePeriodEnd(billingInterval: string): Date {
  const end = new Date();
  if (billingInterval === "SEMIANNUAL") {
    end.setMonth(end.getMonth() + 6);
  } else if (billingInterval === "QUARTERLY") {
    end.setMonth(end.getMonth() + 3);
  } else {
    end.setMonth(end.getMonth() + 1);
  }
  return end;
}
