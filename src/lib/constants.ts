export const MEAL_TYPE_OPTIONS = [
  { key: "BREAKFAST", label: "Café da Manhã", defaultTime: "07:30", order: 1 },
  { key: "LUNCH", label: "Almoço", defaultTime: "12:30", order: 2 },
  { key: "AFTERNOON_SNACK", label: "Café da Tarde", defaultTime: "16:30", order: 3 },
  { key: "DINNER", label: "Janta", defaultTime: "20:00", order: 4 },
  { key: "SNACK_EXTRA", label: "Lanches e Beliscos", defaultTime: "15:00", order: 5 },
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
  SNACK_EXTRA: "Lanches e Beliscos",
  SUPPLEMENTS: "Suplementos",
};

export const SIDE_EFFECT_FIELDS = [
  { key: "nausea", label: "Náusea / Enjoo" },
  { key: "refluxo", label: "Refluxo / Azia" },
  { key: "constipacao", label: "Constipação / Intestino preso" },
  { key: "diarreia", label: "Diarreia / Desconforto abdominal" },
  { key: "fadiga", label: "Fadiga / Cansaço fora do habitual" },
  { key: "dor_cabeca", label: "Dor de cabeça" },
  { key: "tontura", label: "Tontura / Hipotensão" },
] as const;

export const INTENSITY_LABELS: Record<number, string> = {
  0: "Nenhum",
  1: "Leve",
  2: "Moderado",
  3: "Intenso",
};

export const INJECTION_REACTION_LABELS: Record<string, string> = {
  NONE: "Nenhuma reação",
  REDNESS: "Vermelhidão leve",
  ITCHING: "Coceira no local",
  SWELLING: "Inchaço / edema",
  NODULE: "Nódulo / endurecimento",
  PAIN: "Dor persistente",
};

export const BOWEL_STATUS_LABELS: Record<string, string> = {
  NORMAL: "Regular / Normal",
  CONSTIPATED: "Preso / Constipado",
  DIARRHEA: "Solto / Diarreia",
  IRREGULAR: "Irregular / Alternando",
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
  { key: "CONQUISTA", label: "Conquista" },
  { key: "TREINO", label: "Treino" },
  { key: "RECEITA", label: "Refeição / Receita" },
  { key: "MOTIVACAO", label: "Motivação" },
] as const;

export const REACTION_TYPES = [
  { key: "CLAP", label: "Parabéns" },
  { key: "STRONG", label: "Força" },
  { key: "FIRE", label: "Constância" },
  { key: "HEART", label: "Apoio" },
] as const;
