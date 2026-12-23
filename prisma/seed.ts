import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { TACO_FOODS, normalizeSearchText } from "./taco-foods";
import { syncExpandedFoodCatalog } from "./sync-foods";

const prisma = new PrismaClient();

function isoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function daysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

async function main() {
  console.log("Iniciando seed do banco de dados...");

  const existingAdmin = await prisma.user.findUnique({
    where: { email: "admin@matheusborges.med.br" },
  });

  if (existingAdmin) {
    await prisma.siteConfig.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    });

    const existingMatheus = await prisma.user.findUnique({
      where: { email: "matheus@matheusborges.med.br" },
      include: { doctorProfile: true },
    });
    if (existingMatheus) {
      if (existingMatheus.fullName === "Dr. Matheus Borges") {
        await prisma.user.update({
          where: { id: existingMatheus.id },
          data: { fullName: "Dr. Matheus Borges Coronado" },
        });
      }
      if (existingMatheus.doctorProfile?.crm === "184920") {
        await prisma.doctorProfile.update({
          where: { id: existingMatheus.doctorProfile.id },
          data: { crm: "274428", crmUf: "SP" },
        });
      }
    }

    await syncExpandedFoodCatalog(prisma);
    console.log("Banco já populado. Configurações e catálogo nutricional sincronizados.");
    return;
  }

  const hash = (pw: string) => bcrypt.hash(pw, 10);

  // 1. Planos comerciais
  const [planMensal, planTrimestral, planSemestral] = await Promise.all([
    prisma.plan.create({
      data: {
        slug: "acompanhamento-mensal",
        name: "Acompanhamento Mensal",
        tagline: "Para iniciar seu protocolo com segurança clínica",
        description:
          "Acompanhamento médico individualizado com revisão semanal, ajuste de metas e acesso completo à plataforma nutricional.",
        priceCents: 49000,
        billingInterval: "MONTHLY",
        featuresJson: JSON.stringify([
          "Médico consultor exclusivo vinculado",
          "Questionário semanal de acompanhamento (protocolo/Mounjaro)",
          "Dieta programada e metas calóricas individuais",
          "Diário alimentar inteligente com tabela TACO/TBCA",
          "Acesso à Comunidade privada de motivação",
        ]),
        isHighlighted: false,
        displayOrder: 1,
      },
    }),
    prisma.plan.create({
      data: {
        slug: "protocolo-trimestral",
        name: "Protocolo 90 Dias",
        tagline: "O ciclo ideal de adaptação metabólica e perda sustentável",
        description:
          "Acompanhamento estruturado por 3 meses com ajustes progressivos de dose, proteção de massa magra e suporte próximo.",
        priceCents: 39000,
        billingInterval: "QUARTERLY",
        badgeText: "Mais escolhido",
        featuresJson: JSON.stringify([
          "Tudo do plano Acompanhamento Mensal",
          "Economia de 20% no ciclo trimestral",
          "Revisão contínua de evolução calórica e proteica",
          "Alertas prioritários para efeitos colaterais no check-in",
          "Ajustes mensais de estratégia nutricional e treinos",
        ]),
        isHighlighted: true,
        displayOrder: 2,
      },
    }),
    prisma.plan.create({
      data: {
        slug: "transformacao-semestral",
        name: "Transformação 180 Dias",
        tagline: "Emagrecimento profundo + fase de consolidação e manutenção",
        description:
          "Jornada completa com foco em recomposição corporal, saída assistida ou manutenção metabólica sem efeito sanfona.",
        priceCents: 34000,
        billingInterval: "SEMIANNUAL",
        badgeText: "Melhor custo-benefício",
        featuresJson: JSON.stringify([
          "Tudo do plano Protocolo 90 Dias",
          "Economia de 30% no ciclo semestral",
          "Planejamento completo de transição e manutenção de peso",
          "Relatórios comparativos de evolução de 24 semanas",
          "Prioridade na revisão de dúvidas clínicas",
        ]),
        isHighlighted: false,
        displayOrder: 3,
      },
    }),
  ]);

  // 2. Usuários (Admin, 2 Médicos, 3 Pacientes)
  const adminUser = await prisma.user.create({
    data: {
      email: "admin@matheusborges.med.br",
      passwordHash: await hash("Admin@123"),
      role: "ADMIN",
      fullName: "Coordenação Clínica",
      phone: "(11) 99000-0001",
      emailVerifiedAt: new Date(),
    },
  });

  const doctorMatheusUser = await prisma.user.create({
    data: {
      email: "matheus@matheusborges.med.br",
      passwordHash: await hash("Medico@123"),
      role: "DOCTOR",
      fullName: "Dr. Matheus Borges Coronado",
      phone: "(11) 99123-4567",
      emailVerifiedAt: new Date(),
      doctorProfile: {
        create: {
          crm: "274428",
          crmUf: "SP",
          specialty: "Medicina do Emagrecimento & Metabolismo",
          bio: "Médico dedicado ao tratamento baseado em evidências da obesidade, terapias incretínicas (tirzepatida/semaglutida) e preservação de massa magra.",
          avatarUrl: "/images/doctor-matheus.jpg",
          notificationEmail: "matheus@matheusborges.med.br",
          notifyOnCheckinEmail: true,
        },
      },
    },
    include: { doctorProfile: true },
  });

  const doctorCamilaUser = await prisma.user.create({
    data: {
      email: "camila@matheusborges.med.br",
      passwordHash: await hash("Medico@123"),
      role: "DOCTOR",
      fullName: "Dra. Camila Andrade",
      phone: "(11) 99876-5432",
      emailVerifiedAt: new Date(),
      doctorProfile: {
        create: {
          crm: "219304",
          crmUf: "SP",
          specialty: "Nutrologia Clínica & Saúde Metabólica",
          bio: "Especialista em nutrição aplicada ao emagrecimento sustentável e manejo clínico de efeitos gastrointestinais.",
          notificationEmail: "camila@matheusborges.med.br",
          notifyOnCheckinEmail: true,
        },
      },
    },
    include: { doctorProfile: true },
  });

  const marianaUser = await prisma.user.create({
    data: {
      email: "mariana@paciente.com",
      passwordHash: await hash("Paciente@123"),
      role: "PATIENT",
      fullName: "Mariana Silva",
      phone: "(11) 98451-2230",
      emailVerifiedAt: new Date(),
      patientProfile: {
        create: {
          birthDate: new Date("1991-06-14"),
          sex: "F",
          heightCm: 165,
          initialWeightKg: 86.4,
          targetWeightKg: 68.0,
          protocolName: "Protocolo Mounjaro (Tirzepatida)",
          currentDoseMg: 5.0,
          protocolStartDate: daysAgo(35),
          checkinWeekday: 0,
          communityDisplayName: "Mari em Movimento",
        },
      },
    },
    include: { patientProfile: true },
  });

  const rafaelUser = await prisma.user.create({
    data: {
      email: "rafael@paciente.com",
      passwordHash: await hash("Paciente@123"),
      role: "PATIENT",
      fullName: "Rafael Oliveira",
      phone: "(11) 98710-9988",
      emailVerifiedAt: new Date(),
      patientProfile: {
        create: {
          birthDate: new Date("1986-02-21"),
          sex: "M",
          heightCm: 179,
          initialWeightKg: 108.5,
          targetWeightKg: 88.0,
          protocolName: "Protocolo Mounjaro (Tirzepatida)",
          currentDoseMg: 2.5,
          protocolStartDate: daysAgo(21),
          checkinWeekday: 0,
          communityDisplayName: "Rafa Foco 2026",
        },
      },
    },
    include: { patientProfile: true },
  });

  // Paciente vinculado EXCLUSIVAMENTE à Dra. Camila (para validar isolamento RBAC!)
  const julianaUser = await prisma.user.create({
    data: {
      email: "juliana@paciente.com",
      passwordHash: await hash("Paciente@123"),
      role: "PATIENT",
      fullName: "Juliana Costa",
      phone: "(21) 99321-7744",
      emailVerifiedAt: new Date(),
      patientProfile: {
        create: {
          birthDate: new Date("1994-10-03"),
          sex: "F",
          heightCm: 168,
          initialWeightKg: 79.0,
          targetWeightKg: 64.0,
          protocolName: "Protocolo Nutrológico + Mounjaro",
          currentDoseMg: 2.5,
          protocolStartDate: daysAgo(14),
          checkinWeekday: 0,
          communityDisplayName: "Ju Transforma",
        },
      },
    },
    include: { patientProfile: true },
  });

  const drMatheus = doctorMatheusUser.doctorProfile!;
  const drCamila = doctorCamilaUser.doctorProfile!;
  const mariana = marianaUser.patientProfile!;
  const rafael = rafaelUser.patientProfile!;
  const juliana = julianaUser.patientProfile!;

  // Consentimentos LGPD iniciais
  for (const u of [marianaUser, rafaelUser, julianaUser]) {
    await prisma.userConsent.createMany({
      data: [
        { userId: u.id, consentType: "TERMS_OF_USE", version: "1.0" },
        { userId: u.id, consentType: "PRIVACY_POLICY", version: "1.0" },
        { userId: u.id, consentType: "HEALTH_DATA_LGPD", version: "1.0" },
        { userId: u.id, consentType: "COMMUNITY_RULES", version: "1.0" },
      ],
    });
  }

  // 3. Vínculos Médico <-> Paciente
  await prisma.doctorPatientLink.createMany({
    data: [
      {
        doctorId: drMatheus.id,
        patientId: mariana.id,
        status: "ACTIVE",
        assignedByAdminId: adminUser.id,
        startedAt: daysAgo(35),
      },
      {
        doctorId: drMatheus.id,
        patientId: rafael.id,
        status: "ACTIVE",
        assignedByAdminId: adminUser.id,
        startedAt: daysAgo(21),
      },
      {
        doctorId: drCamila.id,
        patientId: juliana.id,
        status: "ACTIVE",
        assignedByAdminId: adminUser.id,
        startedAt: daysAgo(14),
      },
    ],
  });

  // 4. Assinaturas e Pagamentos
  const subMariana = await prisma.subscription.create({
    data: {
      patientId: mariana.id,
      planId: planTrimestral.id,
      gatewayProvider: "ASAAS",
      gatewaySubscriptionId: "sub_asaas_mariana_01",
      status: "ACTIVE",
      currentPeriodStart: daysAgo(35),
      currentPeriodEnd: daysAgo(-55),
    },
  });
  await prisma.payment.create({
    data: {
      subscriptionId: subMariana.id,
      gatewayPaymentId: "pay_asaas_001",
      amountCents: 39000,
      method: "CREDIT_CARD",
      status: "PAID",
      paidAt: daysAgo(35),
    },
  });

  const subRafael = await prisma.subscription.create({
    data: {
      patientId: rafael.id,
      planId: planSemestral.id,
      gatewayProvider: "ASAAS",
      gatewaySubscriptionId: "sub_asaas_rafael_01",
      status: "ACTIVE",
      currentPeriodStart: daysAgo(21),
      currentPeriodEnd: daysAgo(-159),
    },
  });
  await prisma.payment.create({
    data: {
      subscriptionId: subRafael.id,
      gatewayPaymentId: "pay_asaas_002",
      amountCents: 34000,
      method: "PIX",
      status: "PAID",
      paidAt: daysAgo(21),
    },
  });

  await prisma.subscription.create({
    data: {
      patientId: juliana.id,
      planId: planMensal.id,
      gatewayProvider: "ASAAS",
      gatewaySubscriptionId: "sub_asaas_juliana_01",
      status: "ACTIVE",
      currentPeriodStart: daysAgo(14),
      currentPeriodEnd: daysAgo(-16),
    },
  });

  // 5. Banco Nutricional TACO/TBCA + Medidas Caseiras
  const foodMap = new Map<string, { id: string; defaultPortionId: string; portions: { id: string; label: string; gramsEquivalent: number }[] }>();

  for (const f of TACO_FOODS) {
    const created = await prisma.food.create({
      data: {
        name: f.name,
        searchName: normalizeSearchText(`${f.name} ${f.category} ${f.brand ?? ""}`),
        brand: f.brand,
        category: f.category,
        source: f.source,
        sourceCode: f.sourceCode,
        isGlobal: true,
        kcalPer100g: f.kcalPer100g,
        proteinGPer100g: f.proteinGPer100g,
        carbsGPer100g: f.carbsGPer100g,
        fatGPer100g: f.fatGPer100g,
        fiberGPer100g: f.fiberGPer100g,
        sodiumMgPer100g: f.sodiumMgPer100g ?? 0,
        baseUnit: f.baseUnit ?? "g",
        portions: {
          create: f.portions.map((p) => ({
            label: p.label,
            gramsEquivalent: p.gramsEquivalent,
            isDefault: Boolean(p.isDefault),
          })),
        },
      },
      include: { portions: true },
    });
    const defPortion = created.portions.find((p) => p.isDefault) ?? created.portions[0];
    foodMap.set(f.name, {
      id: created.id,
      defaultPortionId: defPortion.id,
      portions: created.portions,
    });
  }

  // Sincroniza catálogo completo TACO + TBCA (~6.197 alimentos)
  await syncExpandedFoodCatalog(prisma);

  // 6. Metas Nutricionais
  await prisma.nutritionGoal.createMany({
    data: [
      {
        patientId: mariana.id,
        doctorId: drMatheus.id,
        dailyKcal: 1450,
        proteinG: 115,
        carbsG: 135,
        fatG: 48,
        waterMl: 2500,
        notes: "Priorizar mínimo de 30g de proteína no café da manhã e almoço para preservar massa magra durante Mounjaro 5mg.",
      },
      {
        patientId: rafael.id,
        doctorId: drMatheus.id,
        dailyKcal: 1950,
        proteinG: 165,
        carbsG: 185,
        fatG: 60,
        waterMl: 3200,
        notes: "Refeições fracionadas com menor volume lipídico nos 2 dias pós-aplicação para evitar náusea.",
      },
      {
        patientId: juliana.id,
        doctorId: drCamila.id,
        dailyKcal: 1500,
        proteinG: 110,
        carbsG: 150,
        fatG: 50,
        waterMl: 2400,
        notes: "Aporte constante de fibras (chia/psyllium) + hidratação.",
      },
    ],
  });

  // 7. Dieta Programada da Mariana (prescrita pelo Dr. Matheus)
  const getFood = (name: string) => {
    const f = foodMap.get(name);
    if (!f) throw new Error(`Alimento não encontrado no seed: ${name}`);
    return f;
  };

  const frango = getFood("Peito de frango grelhado sem pele");
  const ovoMexido = getFood("Ovo mexido (sem óleo excessivo)");
  const paoIntegral = getFood("Pão de forma integral");
  const mamao = getFood("Mamão papaia");
  const cafe = getFood("Café coado sem açúcar");
  const arrozIntegral = getFood("Arroz integral cozido");
  const feijaoCarioca = getFood("Feijão carioca cozido (grão e caldo)");
  const salada = getFood("Salada de folhas verdes (alface e rúcula)");
  const azeite = getFood("Azeite de oliva extravirgem");
  const iogurte = getFood("Iogurte natural desnatado");
  const whey = getFood("Whey Protein Isolado / Concentrado");
  const morango = getFood("Morango fresco");
  const chia = getFood("Semente de chia");
  const tilapia = getFood("Filé de tilápia grelhado");
  const batataDoce = getFood("Batata-doce cozida");
  const brocolis = getFood("Brócolis cozido no vapor");
  const castanha = getFood("Castanha-do-pará");

  await prisma.dietPlan.create({
    data: {
      patientId: mariana.id,
      doctorId: drMatheus.id,
      title: "Plano Proteico Fase 2 — Tirzepatida 5mg",
      version: 2,
      status: "ACTIVE",
      generalNotes:
        "Mastigue devagar e pare ao primeiro sinal de saciedade. Se sentir plenitude gástrica, priorize sempre a proteína do prato antes do carboidrato.",
      meals: {
        create: [
          {
            mealType: "BREAKFAST",
            suggestedTime: "07:30",
            title: "Café da Manhã",
            instructions: "Iniciar o dia com proteína de fácil digestão e frutas ricas em água.",
            displayOrder: 1,
            items: {
              create: [
                { foodId: ovoMexido.id, portionId: ovoMexido.defaultPortionId, quantity: 2 },
                { foodId: paoIntegral.id, portionId: paoIntegral.defaultPortionId, quantity: 1 },
                { foodId: mamao.id, portionId: mamao.defaultPortionId, quantity: 1 },
                { foodId: cafe.id, portionId: cafe.defaultPortionId, quantity: 1 },
              ],
            },
          },
          {
            mealType: "LUNCH",
            suggestedTime: "12:30",
            title: "Almoço",
            instructions: "Metade do prato de folhas/legumes + proteína magra.",
            displayOrder: 2,
            items: {
              create: [
                { foodId: frango.id, portionId: frango.defaultPortionId, quantity: 1 },
                { foodId: arrozIntegral.id, portionId: arrozIntegral.defaultPortionId, quantity: 3 },
                { foodId: feijaoCarioca.id, portionId: feijaoCarioca.defaultPortionId, quantity: 1 },
                { foodId: salada.id, portionId: salada.defaultPortionId, quantity: 1 },
                { foodId: azeite.id, portionId: azeite.defaultPortionId, quantity: 1 },
              ],
            },
          },
          {
            mealType: "AFTERNOON_SNACK",
            suggestedTime: "16:30",
            title: "Café da Tarde",
            instructions: "Excelente aporte de proteína e fibras para segurar a fome até a noite.",
            displayOrder: 3,
            items: {
              create: [
                { foodId: iogurte.id, portionId: iogurte.defaultPortionId, quantity: 1 },
                { foodId: whey.id, portionId: whey.defaultPortionId, quantity: 1 },
                { foodId: morango.id, portionId: morango.defaultPortionId, quantity: 1 },
                { foodId: chia.id, portionId: chia.portions[1].id, quantity: 1 },
              ],
            },
          },
          {
            mealType: "DINNER",
            suggestedTime: "20:00",
            title: "Janta",
            instructions: "Refeição leve para evitar refluxo noturno.",
            displayOrder: 4,
            items: {
              create: [
                { foodId: tilapia.id, portionId: tilapia.defaultPortionId, quantity: 1 },
                { foodId: batataDoce.id, portionId: batataDoce.defaultPortionId, quantity: 1 },
                { foodId: brocolis.id, portionId: brocolis.defaultPortionId, quantity: 1 },
                { foodId: azeite.id, portionId: azeite.defaultPortionId, quantity: 1 },
              ],
            },
          },
          {
            mealType: "SNACK_EXTRA",
            suggestedTime: "21:30",
            title: "Lanche Opcional / Ceia",
            instructions: "Apenas se sentir fome leve antes de dormir.",
            displayOrder: 5,
            items: {
              create: [
                { foodId: castanha.id, portionId: castanha.defaultPortionId, quantity: 2 },
              ],
            },
          },
        ],
      },
    },
  });

  // 8. Histórico de Check-ins Semanais (Mariana: 3 semanas passadas; semana atual pendente para demonstrar envio!)
  await prisma.weeklyCheckin.createMany({
    data: [
      {
        patientId: mariana.id,
        doctorId: drMatheus.id,
        weekKey: "2026-W48",
        weekStartDate: daysAgo(28),
        weekEndDate: daysAgo(22),
        submittedAt: daysAgo(22),
        currentWeightKg: 85.1,
        weightDeltaKg: -1.3,
        medicationDoseMg: 2.5,
        lastInjectionDate: daysAgo(26),
        hungerControlScore: 4,
        hungerControlLabel: "Bem controlada",
        dietAdherencePct: 75,
        dietFollowLabel: "Na maior parte dos dias",
        dietDifficulties: "Um pouco de dificuldade para bater a meta de proteína no café da manhã.",
        workoutDays: 3,
        workoutPerformanceScore: 4,
        workoutPerformanceNotes: "Bom rendimento, leve cansaço no 3º treino da semana.",
        avgWaterMl: 2000,
        bowelStatus: "CONSTIPATED",
        bowelOptionsJson: JSON.stringify(["Ressecadas", "Sem evacuar"]),
        bowelDaysWithout: 2,
        sideEffectsNone: false,
        sideEffectsJson: JSON.stringify({
          Náusea: "Leve",
          Fraqueza: "Leve",
        }),
        injectionSiteHadReaction: false,
        injectionSiteReaction: "NONE",
        weekRating: 8,
        patientQuestions: "Posso tomar psyllium junto com o iogurte à tarde?",
        clinicalAlertLevel: "ATTENTION",
        reviewedByDoctorAt: daysAgo(21),
        doctorInternalNotes: "Boa resposta inicial na dose 2,5mg. Orientado uso de psyllium 10g/dia + água 2,5L.",
      },
      {
        patientId: mariana.id,
        doctorId: drMatheus.id,
        weekKey: "2026-W49",
        weekStartDate: daysAgo(21),
        weekEndDate: daysAgo(15),
        submittedAt: daysAgo(15),
        currentWeightKg: 83.7,
        weightDeltaKg: -1.4,
        medicationDoseMg: 2.5,
        lastInjectionDate: daysAgo(19),
        hungerControlScore: 5,
        hungerControlLabel: "Muito controlada",
        dietAdherencePct: 100,
        dietFollowLabel: "Sim",
        dietDifficulties: "Nenhuma grande dificuldade; final de semana sob controle.",
        workoutDays: 4,
        workoutPerformanceScore: 5,
        workoutPerformanceNotes: "Disposição excelente e evolução nas cargas.",
        avgWaterMl: 2500,
        bowelStatus: "NORMAL",
        bowelOptionsJson: JSON.stringify(["Normal"]),
        sideEffectsNone: true,
        sideEffectsJson: JSON.stringify({}),
        injectionSiteHadReaction: false,
        injectionSiteReaction: "NONE",
        weekRating: 9,
        patientQuestions: "Energia ótima! Pronta para avançar para 5mg na próxima semana?",
        clinicalAlertLevel: "NORMAL",
        reviewedByDoctorAt: daysAgo(14),
        doctorInternalNotes: "Excelente tolerabilidade. Liberado avanço para 5mg na semana seguinte.",
      },
      {
        patientId: mariana.id,
        doctorId: drMatheus.id,
        weekKey: "2026-W50",
        weekStartDate: daysAgo(14),
        weekEndDate: daysAgo(8),
        submittedAt: daysAgo(8),
        currentWeightKg: 82.1,
        weightDeltaKg: -1.6,
        medicationDoseMg: 5.0,
        lastInjectionDate: daysAgo(12),
        hungerControlScore: 5,
        hungerControlLabel: "Muito controlada",
        dietAdherencePct: 100,
        dietFollowLabel: "Sim",
        dietDifficulties: "Nos dois primeiros dias pós-dose 5mg tive pouquíssima fome no jantar.",
        workoutDays: 4,
        workoutPerformanceScore: 5,
        workoutPerformanceNotes: "Rendimento ótimo nos 4 dias de musculação.",
        avgWaterMl: 2600,
        bowelStatus: "NORMAL",
        bowelOptionsJson: JSON.stringify(["Normal"]),
        sideEffectsNone: false,
        sideEffectsJson: JSON.stringify({
          Náusea: "Leve",
          Azia: "Leve",
        }),
        injectionSiteHadReaction: true,
        injectionSiteReaction: "REDNESS",
        injectionSiteNotes: "Vermelhidão leve no abdome que sumiu em 24h.",
        weekRating: 9,
        patientQuestions: "Quando estou sem fome no jantar, posso trocar por whey com frutas?",
        clinicalAlertLevel: "NORMAL",
        reviewedByDoctorAt: daysAgo(7),
        doctorInternalNotes: "Ótima evolução (-4,3kg em 4 semanas). Autorizado shake proteico nos dias de menor apetite.",
      },
    ],
  });

  // Check-in recente do Rafael (não revisado + alerta clínico para o Dr. Matheus!)
  const rafaelCheckin = await prisma.weeklyCheckin.create({
    data: {
      patientId: rafael.id,
      doctorId: drMatheus.id,
      weekKey: "2026-W51",
      weekStartDate: daysAgo(7),
      weekEndDate: daysAgo(1),
      submittedAt: daysAgo(1),
      currentWeightKg: 104.2,
      weightDeltaKg: -2.1,
      medicationDoseMg: 2.5,
      lastInjectionDate: daysAgo(3),
      hungerControlScore: 5,
      hungerControlLabel: "Muito controlada",
      dietAdherencePct: 75,
      dietFollowLabel: "Na maior parte dos dias",
      dietDifficulties: "Senti bastante enjoo na quarta-feira após almoçar carne mais gordurosa.",
      workoutDays: 3,
      workoutPerformanceScore: 3,
      workoutPerformanceNotes: "Senti um pouco mais de fadiga na quinta-feira.",
      avgWaterMl: 2200,
      bowelStatus: "CONSTIPATED",
      bowelOptionsJson: JSON.stringify(["Ressecadas", "Sem evacuar"]),
      bowelDaysWithout: 3,
      sideEffectsNone: false,
      sideEffectsJson: JSON.stringify({
        Náusea: "Intensa",
        Azia: "Moderada",
        "Excesso de gases": "Leve",
      }),
      injectionSiteHadReaction: false,
      injectionSiteReaction: "NONE",
      weekRating: 7,
      patientQuestions: "Dr. Matheus, devo tomar algum antiemético ou fracionar ainda mais as refeições?",
      clinicalAlertLevel: "HIGH",
    },
  });

  // Check-in da Juliana (vinculada à Dra. Camila)
  await prisma.weeklyCheckin.create({
    data: {
      patientId: juliana.id,
      doctorId: drCamila.id,
      weekKey: "2026-W51",
      weekStartDate: daysAgo(7),
      weekEndDate: daysAgo(1),
      submittedAt: daysAgo(1),
      currentWeightKg: 77.2,
      weightDeltaKg: -1.8,
      medicationDoseMg: 2.5,
      lastInjectionDate: daysAgo(4),
      hungerControlScore: 4,
      hungerControlLabel: "Bem controlada",
      dietAdherencePct: 100,
      dietFollowLabel: "Sim",
      workoutDays: 4,
      workoutPerformanceScore: 4,
      workoutPerformanceNotes: "Boa energia a semana toda.",
      avgWaterMl: 2500,
      bowelStatus: "NORMAL",
      bowelOptionsJson: JSON.stringify(["Normal"]),
      sideEffectsNone: true,
      sideEffectsJson: JSON.stringify({}),
      injectionSiteHadReaction: false,
      injectionSiteReaction: "NONE",
      weekRating: 9,
      clinicalAlertLevel: "NORMAL",
    },
  });

  // 9. Notificações & Email Outbox iniciais para Dr. Matheus
  await prisma.notification.createMany({
    data: [
      {
        recipientUserId: doctorMatheusUser.id,
        type: "CLINICAL_ALERT",
        severity: "CRITICAL",
        title: "Alerta clínico: Rafael Oliveira relatou náusea intensa",
        body: "Check-in 2026-W51 enviado com peso 104,2 kg (-2,1 kg), náusea intensidade 3/3 e dúvida clínica pendente.",
        actionUrl: `/medico/pacientes/${rafael.id}`,
        metadataJson: JSON.stringify({ checkinId: rafaelCheckin.id, patientId: rafael.id }),
        createdAt: daysAgo(1),
      },
      {
        recipientUserId: doctorMatheusUser.id,
        type: "WEEKLY_CHECKIN_SUBMITTED",
        severity: "INFO",
        title: "Mariana Silva bateu 92% de adesão na semana anterior",
        body: "Check-in 2026-W50 revisado. Peso atual 82,1 kg (-4,3 kg acumulados).",
        actionUrl: `/medico/pacientes/${mariana.id}`,
        readAt: daysAgo(6),
        createdAt: daysAgo(8),
      },
    ],
  });

  await prisma.emailOutbox.create({
    data: {
      toEmail: drMatheus.notificationEmail,
      templateName: "weekly_checkin_report",
      subject: "[ALERTA CLÍNICO] Questionário Semanal — Rafael Oliveira (2026-W51)",
      htmlBody: `<h2>Novo Questionário Semanal — Rafael Oliveira</h2><p><strong>Peso:</strong> 104,2 kg (-2,1 kg)</p><p><strong>Alerta:</strong> Náusea intensa (3/3), Refluxo moderado (2/3).</p><p><strong>Dúvida:</strong> Dr. Matheus, devo tomar algum antiemético ou fracionar ainda mais as refeições?</p>`,
      textBody:
        "Novo Questionário Semanal - Rafael Oliveira. Peso: 104,2 kg (-2,1 kg). Alerta: Náusea intensa (3/3). Dúvida: devo tomar algum antiemético ou fracionar ainda mais as refeições?",
      status: "SIMULATED",
      attempts: 1,
      relatedCheckinId: rafaelCheckin.id,
      sentAt: daysAgo(1),
    },
  });

  // 10. Histórico de Diário Nutricional da Mariana (últimos 5 dias + hoje parcial)
  const historyDays = [
    { offset: -5, kcal: 1380, p: 112, c: 128, f: 45, water: 2400 },
    { offset: -4, kcal: 1490, p: 118, c: 142, f: 50, water: 2600 },
    { offset: -3, kcal: 1320, p: 109, c: 118, f: 44, water: 2300 },
    { offset: -2, kcal: 1445, p: 121, c: 130, f: 47, water: 2700 },
    { offset: -1, kcal: 1410, p: 116, c: 126, f: 46, water: 2500 },
  ];

  for (const h of historyDays) {
    await prisma.dailyNutritionLog.create({
      data: {
        patientId: mariana.id,
        logDate: isoDateOffset(h.offset),
        goalKcalSnapshot: 1450,
        goalProteinSnapshot: 115,
        goalCarbsSnapshot: 135,
        goalFatSnapshot: 48,
        goalWaterSnapshot: 2500,
        totalKcal: h.kcal,
        totalProteinG: h.p,
        totalCarbsG: h.c,
        totalFatG: h.f,
        totalWaterMl: h.water,
      },
    });
  }

  // Hoje da Mariana (café + almoço registrados, tarde e janta abertos para o usuário testar!)
  const todayStr = isoDateOffset(0);
  const todayLog = await prisma.dailyNutritionLog.create({
    data: {
      patientId: mariana.id,
      logDate: todayStr,
      goalKcalSnapshot: 1450,
      goalProteinSnapshot: 115,
      goalCarbsSnapshot: 135,
      goalFatSnapshot: 48,
      goalWaterSnapshot: 2500,
      totalKcal: 731,
      totalProteinG: 65.5,
      totalCarbsG: 64.9,
      totalFatG: 23.1,
      totalWaterMl: 1500,
      meals: {
        create: [
          {
            mealType: "BREAKFAST",
            loggedTime: "07:45",
            status: "CONSUMED",
            displayOrder: 1,
            items: {
              create: [
                {
                  foodId: ovoMexido.id,
                  portionId: ovoMexido.defaultPortionId,
                  foodNameSnapshot: "Ovo mexido (sem óleo excessivo)",
                  portionLabelSnapshot: "Unidade (50g)",
                  quantity: 2,
                  totalGrams: 100,
                  kcal: 154,
                  proteinG: 12.1,
                  carbsG: 1.2,
                  fatG: 11.0,
                },
                {
                  foodId: paoIntegral.id,
                  portionId: paoIntegral.defaultPortionId,
                  foodNameSnapshot: "Pão de forma integral",
                  portionLabelSnapshot: "Fatia (25g)",
                  quantity: 1,
                  totalGrams: 25,
                  kcal: 63.3,
                  proteinG: 2.4,
                  carbsG: 12.5,
                  fatG: 0.9,
                },
                {
                  foodId: mamao.id,
                  portionId: mamao.defaultPortionId,
                  foodNameSnapshot: "Mamão papaia",
                  portionLabelSnapshot: "Meia unidade (150g)",
                  quantity: 1,
                  totalGrams: 150,
                  kcal: 60,
                  proteinG: 0.8,
                  carbsG: 15.6,
                  fatG: 0.2,
                },
              ],
            },
          },
          {
            mealType: "LUNCH",
            loggedTime: "12:40",
            status: "CONSUMED",
            displayOrder: 2,
            items: {
              create: [
                {
                  foodId: frango.id,
                  portionId: frango.defaultPortionId,
                  foodNameSnapshot: "Peito de frango grelhado sem pele",
                  portionLabelSnapshot: "Filé médio (120g)",
                  quantity: 1,
                  totalGrams: 120,
                  kcal: 190.8,
                  proteinG: 38.4,
                  carbsG: 0,
                  fatG: 3.0,
                },
                {
                  foodId: arrozIntegral.id,
                  portionId: arrozIntegral.defaultPortionId,
                  foodNameSnapshot: "Arroz integral cozido",
                  portionLabelSnapshot: "Colher de sopa cheia (25g)",
                  quantity: 3,
                  totalGrams: 75,
                  kcal: 93,
                  proteinG: 2.0,
                  carbsG: 19.4,
                  fatG: 0.8,
                },
                {
                  foodId: feijaoCarioca.id,
                  portionId: feijaoCarioca.defaultPortionId,
                  foodNameSnapshot: "Feijão carioca cozido (grão e caldo)",
                  portionLabelSnapshot: "Concha média (86g)",
                  quantity: 1,
                  totalGrams: 86,
                  kcal: 65.4,
                  proteinG: 4.1,
                  carbsG: 11.7,
                  fatG: 0.4,
                },
                {
                  foodId: salada.id,
                  portionId: salada.defaultPortionId,
                  foodNameSnapshot: "Salada de folhas verdes (alface e rúcula)",
                  portionLabelSnapshot: "Prato de sobremesa cheio (60g)",
                  quantity: 1,
                  totalGrams: 60,
                  kcal: 9,
                  proteinG: 0.9,
                  carbsG: 1.4,
                  fatG: 0.1,
                },
                {
                  foodId: azeite.id,
                  portionId: azeite.defaultPortionId,
                  foodNameSnapshot: "Azeite de oliva extravirgem",
                  portionLabelSnapshot: "Colher de chá / fio (5ml)",
                  quantity: 1,
                  totalGrams: 5,
                  kcal: 44.2,
                  proteinG: 0,
                  carbsG: 0,
                  fatG: 5.0,
                },
              ],
            },
          },
        ],
      },
      waterLogs: {
        create: [
          { amountMl: 500, loggedAt: daysAgo(0) },
          { amountMl: 500, loggedAt: daysAgo(0) },
          { amountMl: 500, loggedAt: daysAgo(0) },
        ],
      },
    },
  });

  // Recalcular total exato do log de hoje
  const allTodayItems = await prisma.foodLogItem.findMany({
    where: { meal: { dailyLogId: todayLog.id } },
  });
  await prisma.dailyNutritionLog.update({
    where: { id: todayLog.id },
    data: {
      totalKcal: Math.round(allTodayItems.reduce((s, i) => s + i.kcal, 0) * 10) / 10,
      totalProteinG: Math.round(allTodayItems.reduce((s, i) => s + i.proteinG, 0) * 10) / 10,
      totalCarbsG: Math.round(allTodayItems.reduce((s, i) => s + i.carbsG, 0) * 10) / 10,
      totalFatG: Math.round(allTodayItems.reduce((s, i) => s + i.fatG, 0) * 10) / 10,
    },
  });

  // 11. Feed da Comunidade
  await prisma.communityPost.create({
    data: {
      authorUserId: doctorMatheusUser.id,
      category: "ORIENTACAO",
      content:
        "Bem-vindos ao nosso Feed da Comunidade! Compartilhem suas conquistas diárias de treino, proteína e hidratação. Nossa equipe médica acompanha e interage por aqui para apoiar a constância de vocês durante todo o protocolo.",
      createdAt: daysAgo(4),
    },
  });

  const post1 = await prisma.communityPost.create({
    data: {
      authorPatientId: mariana.id,
      authorUserId: marianaUser.id,
      category: "CONQUISTA",
      content:
        "Completei minha 4ª semana batendo a meta de proteína todos os dias! Antes eu nem olhava o quanto comia de proteína no café da manhã e hoje sinto muito mais disposição nos treinos de musculação.",
      imageUrl: "/images/nutricao-editorial.jpg",
      createdAt: daysAgo(1),
    },
  });

  const post2 = await prisma.communityPost.create({
    data: {
      authorPatientId: rafael.id,
      authorUserId: rafaelUser.id,
      category: "TREINO",
      content:
        "Mesmo com a rotina corrida no escritório, consegui fechar 3 treinos de força essa semana e manter a garrafinha de água sempre do lado do computador. Um passo de cada vez!",
      createdAt: daysAgo(2),
    },
  });

  const post3 = await prisma.communityPost.create({
    data: {
      authorPatientId: juliana.id,
      authorUserId: julianaUser.id,
      category: "MOTIVACAO",
      content:
        "Dica que mudou minha constância: deixar o almoço planejado e usar o botão de seguir a dieta programada no diário. Tira todo o peso mental da decisão no meio do dia.",
      createdAt: daysAgo(3),
    },
  });

  await prisma.communityReaction.createMany({
    data: [
      { postId: post1.id, userId: rafaelUser.id, reactionType: "CLAP" },
      { postId: post1.id, userId: julianaUser.id, reactionType: "FIRE" },
      { postId: post1.id, userId: doctorMatheusUser.id, reactionType: "STRONG" },
      { postId: post2.id, userId: marianaUser.id, reactionType: "STRONG" },
      { postId: post3.id, userId: marianaUser.id, reactionType: "HEART" },
    ],
  });

  await prisma.communityComment.createMany({
    data: [
      {
        postId: post1.id,
        authorUserId: rafaelUser.id,
        content: "Que prato lindo! Inspiração total para a semana.",
      },
      {
        postId: post1.id,
        authorUserId: doctorMatheusUser.id,
        content: "Excelente constância no aporte proteico — é exatamente isso que protege a massa magra durante o emagrecimento!",
      },
      {
        postId: post2.id,
        authorUserId: marianaUser.id,
        content: "A garrafinha na mesa salva demais! Parabéns pela disciplina!",
      },
    ],
  });

  await prisma.siteConfig.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });

  const totalFoods = await prisma.food.count({ where: { isGlobal: true } });
  console.log("Seed concluído com sucesso! Total de alimentos TACO/TBCA:", totalFoods);
}

main()
  .catch((e) => {
    console.error("Erro no seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
