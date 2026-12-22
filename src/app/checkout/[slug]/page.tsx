import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { CheckoutClient } from "@/components/CheckoutClient";

export const dynamic = "force-dynamic";

export default async function CheckoutPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const plan = await prisma.plan.findUnique({ where: { slug } });

  if (!plan || !plan.isActive) {
    notFound();
  }

  return (
    <CheckoutClient
      plan={{
        slug: plan.slug,
        name: plan.name,
        tagline: plan.tagline,
        priceCents: plan.priceCents,
        billingInterval: plan.billingInterval,
        features: JSON.parse(plan.featuresJson) as string[],
      }}
    />
  );
}
