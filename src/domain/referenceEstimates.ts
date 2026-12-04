/**
 * Optional illustrative Norwegian household monthly reference estimates (NOK),
 * inspired by SIFO reference budgets (rounded to nearest 100 NOK).
 * Strictly informational — users always choose whether to apply and adjust.
 */
export type ReferenceCategoryKey =
  | "food"
  | "household"
  | "clothes"
  | "personalCare"
  | "leisure"
  | "transit"
  | "childEquipment";

const CATEGORY_MAP: Record<string, ReferenceCategoryKey> = {
  "mat og dagligvarer": "food",
  "groceries": "food",
  "husholdningsartikler": "household",
  "household supplies": "household",
  "klær og sko": "clothes",
  "clothes & shoes": "clothes",
  "personlig pleie / frisør": "personalCare",
  "personal care / hairdresser": "personalCare",
  "fritid og hobby": "leisure",
  "leisure & hobbies": "leisure",
  "kollektivtransport": "transit",
  "public transit": "transit",
  "barneklær og utstyr": "childEquipment",
  "children's clothes & gear": "childEquipment",
};

// Monthly NOK reference components (per adult / per child / household base), rounded cleanly.
const REFERENCE_RATES: Record<
  ReferenceCategoryKey,
  { base: number; perAdult: number; perChild: number }
> = {
  food: { base: 400, perAdult: 4200, perChild: 2600 },
  household: { base: 500, perAdult: 400, perChild: 250 },
  clothes: { base: 0, perAdult: 1000, perChild: 900 },
  personalCare: { base: 0, perAdult: 700, perChild: 300 },
  leisure: { base: 400, perAdult: 1300, perChild: 1100 },
  transit: { base: 0, perAdult: 900, perChild: 400 },
  childEquipment: { base: 0, perAdult: 0, perChild: 1100 },
};

export function getExpenseReferenceCategory(
  label: string,
): ReferenceCategoryKey | null {
  const normalized = label.trim().toLocaleLowerCase("nb-NO");
  return CATEGORY_MAP[normalized] ?? null;
}

export function estimateMonthlyReferenceNok(
  key: ReferenceCategoryKey,
  adults: number,
  children: number,
): number {
  const safeAdults = Math.max(1, Math.min(6, Math.round(adults)));
  const safeChildren = Math.max(0, Math.min(6, Math.round(children)));
  const rate = REFERENCE_RATES[key];
  const raw =
    rate.base + safeAdults * rate.perAdult + safeChildren * rate.perChild;
  return Math.max(100, Math.round(raw / 100) * 100);
}
