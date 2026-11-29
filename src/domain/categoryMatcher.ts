import type { CustomCategories, CustomCategoryKind } from "./types";
import {
  EXPENSE_TYPES,
  INCOME_TYPES,
  INSURANCE_TYPES,
  SUBSCRIPTION_TYPES,
} from "./catalogs";
import { normalizeSearchText } from "./formatters";
import { translateCategory } from "../i18n/translations";

export const CUSTOM_CATEGORY_GROUP = "Egne";

export const EMPTY_CUSTOM_CATEGORIES: CustomCategories = {
  income: [],
  expense: [],
  insurance: [],
  subscription: [],
};

export type CategoryMatch = {
  /** Top-level group (e.g. "Trygd", "Bolig", "Abonnement", "Egne"). Undefined for flat insurance. */
  group?: string;
  /** Second-level group (used for ExpenseForm -> Abonnement -> e.g. "Musikk"). */
  subGroup?: string;
  /** Canonical label from built-in catalog or saved customCategories. */
  label: string;
  /** True if matched from AppData.customCategories. */
  isCustom: boolean;
};

export type CategoryInputState =
  | { status: "empty" }
  | { status: "matched"; match: CategoryMatch }
  | { status: "custom"; label: string; canSave: boolean };

export function normalizeCategoryText(value = ""): string {
  return normalizeSearchText(value).replace(/\s+/g, " ");
}

export function isPlaceholderCategory(label: string): boolean {
  return /^(annen|annet|other)\b/i.test(label.trim());
}

function labelMatchesNorm(label: string, norm: string): boolean {
  if (normalizeCategoryText(label) === norm) return true;
  const en = translateCategory(label, "en");
  return en !== label && normalizeCategoryText(en) === norm;
}

export function getBuiltInLabels(kind: CustomCategoryKind): string[] {
  if (kind === "income") {
    return INCOME_TYPES.flatMap(([, items]) => items).filter(
      (label) => !isPlaceholderCategory(label),
    );
  }
  if (kind === "insurance") {
    return INSURANCE_TYPES.filter((label) => !isPlaceholderCategory(label));
  }
  if (kind === "subscription") {
    return SUBSCRIPTION_TYPES.flatMap(([, items]) => items).filter(
      (label) => !isPlaceholderCategory(label),
    );
  }
  // expense: built-in expense items (excluding summary Abonnement labels) + subscription services
  const expenseLeaves = EXPENSE_TYPES.filter(
    ([group]) => group !== "Abonnement",
  )
    .flatMap(([, items]) => items)
    .filter((label) => !isPlaceholderCategory(label));
  const subLeaves = SUBSCRIPTION_TYPES.flatMap(([, items]) => items).filter(
    (label) => !isPlaceholderCategory(label),
  );
  return [...expenseLeaves, ...subLeaves];
}

export function sanitizeCustomCategoryList(
  raw: unknown,
  builtInLabels: string[],
): string[] {
  if (!Array.isArray(raw)) return [];
  const builtInSet = new Set<string>();
  for (const label of builtInLabels) {
    builtInSet.add(normalizeCategoryText(label));
    const en = translateCategory(label, "en");
    if (en !== label) builtInSet.add(normalizeCategoryText(en));
  }
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of raw) {
    if (typeof item !== "string") continue;
    const cleaned = item.trim().replace(/\s+/g, " ");
    if (!cleaned || isPlaceholderCategory(cleaned)) continue;
    const norm = normalizeCategoryText(cleaned);
    if (!norm || builtInSet.has(norm) || seen.has(norm)) continue;
    seen.add(norm);
    result.push(cleaned);
  }
  return result;
}

export function normalizeCustomCategories(input: unknown): CustomCategories {
  const obj =
    input && typeof input === "object"
      ? (input as Partial<Record<CustomCategoryKind, unknown>>)
      : {};
  return {
    income: sanitizeCustomCategoryList(obj.income, getBuiltInLabels("income")),
    expense: sanitizeCustomCategoryList(
      obj.expense,
      getBuiltInLabels("expense"),
    ),
    insurance: sanitizeCustomCategoryList(
      obj.insurance,
      getBuiltInLabels("insurance"),
    ),
    subscription: sanitizeCustomCategoryList(
      obj.subscription,
      getBuiltInLabels("subscription"),
    ),
  };
}

export function addCustomCategory(
  current: CustomCategories | undefined,
  kind: CustomCategoryKind,
  rawLabel: string,
): CustomCategories {
  const base = normalizeCustomCategories(current);
  const cleaned = rawLabel.trim().replace(/\s+/g, " ");
  if (cleaned.length < 2 || isPlaceholderCategory(cleaned)) return base;
  const nextList = sanitizeCustomCategoryList(
    [...base[kind], cleaned],
    getBuiltInLabels(kind),
  );
  return {
    ...base,
    [kind]: nextList,
  };
}

export function getIncomeGroups(
  custom?: CustomCategories,
): [string, string[]][] {
  const saved = custom?.income || [];
  return saved.length
    ? [[CUSTOM_CATEGORY_GROUP, saved], ...INCOME_TYPES]
    : INCOME_TYPES;
}

export function getExpenseGroups(
  custom?: CustomCategories,
): [string, string[]][] {
  const saved = custom?.expense || [];
  const base: [string, string[]][] = EXPENSE_TYPES.map(([group, items]) => {
    if (group === "Forsikringer" && custom?.insurance?.length) {
      const idx = items.findIndex((x) => isPlaceholderCategory(x));
      if (idx >= 0) {
        return [
          group,
          [...items.slice(0, idx), ...custom.insurance, ...items.slice(idx)],
        ];
      }
      return [group, [...items, ...custom.insurance]];
    }
    return [group, items];
  });
  return saved.length ? [[CUSTOM_CATEGORY_GROUP, saved], ...base] : base;
}

export function getSubscriptionGroups(
  custom?: CustomCategories,
): [string, string[]][] {
  const saved = custom?.subscription || [];
  return saved.length
    ? [[CUSTOM_CATEGORY_GROUP, saved], ...SUBSCRIPTION_TYPES]
    : SUBSCRIPTION_TYPES;
}

export function getInsuranceTypes(custom?: CustomCategories): string[] {
  const saved = custom?.insurance || [];
  if (!saved.length) return INSURANCE_TYPES;
  const idx = INSURANCE_TYPES.findIndex((x) => isPlaceholderCategory(x));
  if (idx >= 0) {
    return [
      ...INSURANCE_TYPES.slice(0, idx),
      ...saved,
      ...INSURANCE_TYPES.slice(idx),
    ];
  }
  return [...INSURANCE_TYPES, ...saved];
}

export function getExpenseSuggestionGroups(
  custom?: CustomCategories,
): [string, string[]][] {
  const expenseWithoutSub = getExpenseGroups(custom).filter(
    ([group]) => group !== "Abonnement",
  );
  return [...expenseWithoutSub, ...getSubscriptionGroups(custom)];
}

export function matchCategoryInput(
  kind: CustomCategoryKind,
  rawInput: string,
  custom?: CustomCategories,
  options?: {
    preferredGroup?: string | null;
    preferredSubGroup?: string | null;
  },
): CategoryInputState {
  const trimmed = rawInput.trim().replace(/\s+/g, " ");
  if (!trimmed) return { status: "empty" };

  const norm = normalizeCategoryText(trimmed);
  const candidates: CategoryMatch[] = [];

  if (kind === "income") {
    for (const [group, items] of getIncomeGroups(custom)) {
      const isCustom = group === CUSTOM_CATEGORY_GROUP;
      for (const label of items) {
        if (isPlaceholderCategory(label)) continue;
        if (labelMatchesNorm(label, norm)) {
          candidates.push({ group, label, isCustom });
        }
      }
    }
  } else if (kind === "insurance") {
    const customSet = new Set(
      (custom?.insurance || []).map(normalizeCategoryText),
    );
    for (const label of getInsuranceTypes(custom)) {
      if (isPlaceholderCategory(label)) continue;
      if (labelMatchesNorm(label, norm)) {
        candidates.push({
          label,
          isCustom: customSet.has(normalizeCategoryText(label)),
        });
      }
    }
  } else if (kind === "subscription") {
    for (const [group, items] of getSubscriptionGroups(custom)) {
      const isCustom = group === CUSTOM_CATEGORY_GROUP;
      for (const label of items) {
        if (isPlaceholderCategory(label)) continue;
        if (labelMatchesNorm(label, norm)) {
          candidates.push({ group, label, isCustom });
        }
      }
    }
  } else {
    // expense: check standard + custom expense groups (including custom insurances under Forsikringer)
    const customInsSet = new Set(
      (custom?.insurance || []).map(normalizeCategoryText),
    );
    for (const [group, items] of getExpenseGroups(custom)) {
      if (group === "Abonnement") continue;
      for (const label of items) {
        if (isPlaceholderCategory(label)) continue;
        if (labelMatchesNorm(label, norm)) {
          candidates.push({
            group,
            label,
            isCustom:
              group === CUSTOM_CATEGORY_GROUP ||
              (group === "Forsikringer" &&
                customInsSet.has(normalizeCategoryText(label))),
          });
        }
      }
    }
    // plus subscription groups nested under Abonnement
    for (const [subGroup, items] of getSubscriptionGroups(custom)) {
      const isCustom = subGroup === CUSTOM_CATEGORY_GROUP;
      for (const label of items) {
        if (isPlaceholderCategory(label)) continue;
        if (labelMatchesNorm(label, norm)) {
          candidates.push({
            group: "Abonnement",
            subGroup,
            label,
            isCustom,
          });
        }
      }
    }
  }

  if (candidates.length > 0) {
    const preferred =
      candidates.find(
        (c) =>
          (options?.preferredSubGroup &&
            c.subGroup === options.preferredSubGroup) ||
          (options?.preferredGroup &&
            c.group === options.preferredGroup &&
            (!options.preferredSubGroup || !c.subGroup)),
      ) ||
      candidates.find(
        (c) => options?.preferredGroup && c.group === options.preferredGroup,
      ) ||
      candidates[0];
    return { status: "matched", match: preferred };
  }

  return {
    status: "custom",
    label: trimmed,
    canSave: trimmed.length >= 2 && !isPlaceholderCategory(trimmed),
  };
}

export function customCategorySaveLabel(
  kind: CustomCategoryKind,
  locale: "nb" | "en" = "nb",
): string {
  switch (kind) {
    case "income":
      return locale === "en"
        ? "Save as custom income"
        : "Lagre som egen inntekt";
    case "expense":
      return locale === "en"
        ? "Save as custom expense"
        : "Lagre som egen utgift";
    case "insurance":
      return locale === "en"
        ? "Save as custom insurance"
        : "Lagre som egen forsikring";
    case "subscription":
      return locale === "en"
        ? "Save as custom subscription"
        : "Lagre som eget abonnement";
  }
}
