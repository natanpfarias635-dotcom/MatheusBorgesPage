export const MEAL_TYPE_OPTIONS = [
  { key: "BREAKFAST", label: "Café da Manhã", defaultTime: "07:30", order: 1 },
  { key: "LUNCH", label: "Almoço", defaultTime: "12:30", order: 2 },
  { key: "AFTERNOON_SNACK", label: "Café da Tarde", defaultTime: "16:30", order: 3 },
  { key: "DINNER", label: "Janta", defaultTime: "20:00", order: 4 },
  { key: "SNACK_EXTRA", label: "Entre Refeições (Beliscos / Doces / Bebidas)", defaultTime: "15:00", order: 5 },
  { key: "SUPPLEMENTS", label: "Suplementos", defaultTime: "09:00", order: 6 },
] as const;

export type MealTypeKey = (typeof MEAL_TYPE_OPTIONS)[number]["key"];

export const MEAL_TYPE_LABELS: Record<string, string> = {
  BREAKFAST: "Café da Manhã",
  MORNING_SNACK: "Lanche da Manhã",
  LUNCH: "Almoço",
  AFTERNOON_SNACK: "Café da Tarde",
  DINNER: "Janta",
  SUPPER: "Ceia",
  SNACK_EXTRA: "Entre Refeições",
  SUPPLEMENTS: "Suplementos",
};

// ======================================================
// QUESTIONÁRIO SEMANAL MOUNJARO (fiel à base clínica)
// ======================================================

export const FOME_OPTIONS = [
  { label: "Muito controlada", score: 5 },
  { label: "Bem controlada", score: 4 },
  { label: "Moderada", score: 3 },
  { label: "Pouco controlada", score: 2 },
  { label: "Sem efeito da medicação", score: 1 },
] as const;

export const DIETA_OPTIONS = [
  { label: "Sim", adherencePct: 100 },
  { label: "Na maior parte dos dias", adherencePct: 75 },
  { label: "Não", adherencePct: 35 },
] as const;

export const WATER_LITER_SHORTCUTS = ["1.5", "2", "2.5", "3", "3.5"] as const;

export const INTESTINO_OPTIONS = [
  { id: "Normal", label: "Normal" },
  { id: "Ressecadas", label: "Ressecadas" },
  { id: "Diarreia", label: "Diarreia" },
  { id: "Sem evacuar", label: "Fiquei sem evacuar" },
] as const;

export const COLATERAIS_LIST = [
  "Náusea",
  "Vômitos",
  "Azia",
  "Dor abdominal",
  "Excesso de gases",
  "Tontura",
  "Fraqueza",
] as const;

export const COLATERAL_INTENSIDADES = ["Leve", "Moderada", "Intensa"] as const;
export type ColateralIntensidade = (typeof COLATERAL_INTENSIDADES)[number];

export const REACAO_APLICACAO_TAGS = [
  "Dor",
  "Vermelhidão",
  "Caroço",
  "Coceira",
] as const;

// Compatibilidade com registros legados e exibição clínica
export const SIDE_EFFECT_FIELDS = [
  { key: "Náusea", label: "Náusea" },
  { key: "Vômitos", label: "Vômitos" },
  { key: "Azia", label: "Azia" },
  { key: "Dor abdominal", label: "Dor abdominal" },
  { key: "Excesso de gases", label: "Excesso de gases" },
  { key: "Tontura", label: "Tontura" },
  { key: "Fraqueza", label: "Fraqueza" },
] as const;

export const INTENSITY_LABELS: Record<number, string> = {
  0: "Nenhum",
  1: "Leve",
  2: "Moderada",
  3: "Intensa",
};

export const INJECTION_REACTION_LABELS: Record<string, string> = {
  NONE: "Não houve reação",
  REDNESS: "Vermelhidão",
  ITCHING: "Coceira",
  SWELLING: "Inchaço",
  NODULE: "Caroço",
  PAIN: "Dor",
  OTHER: "Sim, houve reação",
};

export const BOWEL_STATUS_LABELS: Record<string, string> = {
  NORMAL: "Normal",
  CONSTIPATED: "Ressecadas / Preso",
  DIARRHEA: "Diarreia",
  IRREGULAR: "Irregular",
};

export const FOOD_CATEGORIES = [
  "Proteínas",
  "Carboidratos e Grãos",
  "Ovos e Laticínios",
  "Frutas",
  "Verduras e Legumes",
  "Gorduras Boas e Castanhas",
  "Suplementos e Bebidas",
  "Extras e Beliscos",
] as const;

export const COMMUNITY_CATEGORIES = [
  { key: "CONQUISTA", label: "Conquista", teamOnly: false },
  { key: "TREINO", label: "Treino", teamOnly: false },
  { key: "RECEITA", label: "Refeição / Receita", teamOnly: false },
  { key: "MOTIVACAO", label: "Motivação", teamOnly: false },
  { key: "ORIENTACAO", label: "Orientação da Equipe", teamOnly: true },
] as const;

export const REACTION_TYPES = [
  { key: "CLAP", label: "Parabéns" },
  { key: "STRONG", label: "Força" },
  { key: "FIRE", label: "Constância" },
  { key: "HEART", label: "Apoio" },
] as const;

/**
 * Helper compartilhado para formatar as 10 perguntas do acompanhamento semanal
 * em texto limpo (para cópia rápida, WhatsApp ou corpo em texto do e-mail).
 */
export function formatWeeklyCheckinPlainText(input: {
  dateLabel: string;
  weightKg: number | string;
  hungerLabel: string;
  dietLabel: string;
  dietDifficulties?: string | null;
  workoutDays: number | string;
  workoutPerformanceNotes?: string | null;
  waterLiters: number | string;
  bowelOptions: string[];
  bowelDaysWithout?: number | string | null;
  sideEffectsNone: boolean;
  sideEffectsSelected: Record<string, string | number>;
  sideEffectsOtherText?: string | null;
  sideEffectsOtherIntensity?: string | null;
  injectionSiteHadReaction: boolean;
  injectionSiteNotes?: string | null;
  weekRating: number | null | undefined;
  patientQuestions?: string | null;
}): string {
  const lines: string[] = [];
  lines.push(`Acompanhamento Semanal — Mounjaro (${input.dateLabel})`);
  lines.push("");

  const pesoStr =
    input.weightKg !== "" && input.weightKg !== null && input.weightKg !== undefined
      ? `${String(input.weightKg).replace(".", ",")} kg`
      : "__ kg";
  lines.push("1. Peso atual:");
  lines.push(`   ${pesoStr}`);
  lines.push("");

  lines.push("2. Como foi sua fome durante a semana?");
  lines.push(`   • ${input.hungerLabel || "(não informado)"}`);
  lines.push("");

  lines.push("3. Dieta — Você conseguiu seguir o planejamento alimentar?");
  lines.push(`   • ${input.dietLabel || "(não informado)"}`);
  if (input.dietDifficulties?.trim()) {
    lines.push(`   Dificuldade/motivo: ${input.dietDifficulties.trim()}`);
  }
  lines.push("");

  const dNum = Number(input.workoutDays);
  const diasStr =
    input.workoutDays !== "" && input.workoutDays !== null && input.workoutDays !== undefined
      ? `${input.workoutDays} ${dNum === 1 ? "dia" : "dias"}`
      : "__ dias";
  lines.push("4. Treinos — Quantos dias você treinou nesta semana?");
  lines.push(`   • ${diasStr}`);
  if (input.workoutPerformanceNotes?.trim()) {
    lines.push(`   Rendimento: ${input.workoutPerformanceNotes.trim()}`);
  }
  lines.push("");

  const litrosStr =
    input.waterLiters !== "" && input.waterLiters !== null && input.waterLiters !== undefined
      ? `${String(input.waterLiters).replace(".", ",")} litros/dia`
      : "__ litros/dia";
  lines.push("5. Hidratação — Média de água por dia:");
  lines.push(`   • ${litrosStr}`);
  lines.push("");

  lines.push("6. Intestino — Como estão as fezes?");
  if (input.bowelOptions.length > 0) {
    for (const op of input.bowelOptions) {
      if (op === "Sem evacuar") {
        const d = input.bowelDaysWithout ? String(input.bowelDaysWithout) : "__";
        lines.push(`   • Fiquei sem evacuar por ${d} ${Number(d) === 1 ? "dia" : "dias"}`);
      } else {
        lines.push(`   • ${op}`);
      }
    }
  } else {
    lines.push("   • (não informado)");
  }
  lines.push("");

  lines.push("7. Colaterais — Sintomas apresentados:");
  if (input.sideEffectsNone) {
    lines.push("   • Nenhum");
  } else {
    const items: string[] = [];
    for (const [sym, rawVal] of Object.entries(input.sideEffectsSelected || {})) {
      if (typeof rawVal === "number") {
        if (rawVal > 0) {
          items.push(`   • ${sym} (${(INTENSITY_LABELS[rawVal] || "").toLowerCase()})`);
        }
      } else if (rawVal !== undefined) {
        items.push(`   • ${sym}${rawVal ? ` (${String(rawVal).toLowerCase()})` : ""}`);
      }
    }
    if (input.sideEffectsOtherText?.trim()) {
      items.push(
        `   • Outro: ${input.sideEffectsOtherText.trim()}${
          input.sideEffectsOtherIntensity
            ? ` (${input.sideEffectsOtherIntensity.toLowerCase()})`
            : ""
        }`
      );
    }
    lines.push(...(items.length > 0 ? items : ["   • Nenhum"]));
  }
  lines.push("");

  lines.push("8. Aplicação anterior — Reação no local da aplicação?");
  if (!input.injectionSiteHadReaction) {
    lines.push("   • Não");
  } else {
    lines.push(
      `   • Sim${input.injectionSiteNotes?.trim() ? ` — ${input.injectionSiteNotes.trim()}` : ""}`
    );
  }
  lines.push("");

  lines.push("9. Como você avalia sua semana (0 a 10)?");
  lines.push(
    `   • Nota: ${
      input.weekRating !== null && input.weekRating !== undefined
        ? `${input.weekRating}/10`
        : "__"
    }`
  );
  lines.push("");

  lines.push("10. Dúvidas antes da próxima aplicação:");
  lines.push(
    `   ${
      input.patientQuestions?.trim()
        ? input.patientQuestions.trim()
        : "Nenhuma dúvida no momento."
    }`
  );

  return lines.join("\n");
}
