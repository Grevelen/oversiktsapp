import type {
  ActiveWorkspace,
  AppData,
  AppLocale,
  BudgetItem,
  BudgetType,
  CurrencyCode,
  Goal,
  Insurance,
  Person,
  Subscription,
} from "./types";

import {
  VALID_CURRENCIES,
  monthKeyFromDateText,
  toMonthKey,
} from "./formatters";
import { PERSON_COLORS, normalizeSplits } from "./peopleEngine";
import {
  EMPTY_CUSTOM_CATEGORIES,
  normalizeCustomCategories,
} from "./categoryMatcher";
import {
  getValidIdsByScope,
  normalizeCustomSortOrders,
  normalizeItemGroups,
  normalizeSortPreferences,
} from "./groupingEngine";
import { normalizeOverviewCards } from "./overviewCardsEngine";
import { normalizeBalanceHistory } from "./savingsHistoryEngine";

export const DATA_VERSION = 8;
export const STORAGE_KEY = "@oversiktsapp/v061";
export const STORAGE_OWNER_KEY = "@oversiktsapp/storageOwner";
export const WORKSPACE_STORAGE_KEY = "@oversiktsapp/activeWorkspace";
export const HOUSEHOLD_STORAGE_PREFIX = "@oversiktsapp/household/";
export const LOCAL_DEFAULT_BUDGET_ID = "__local__";
export const LOCAL_BUDGETS_INDEX_KEY = "@oversiktsapp/localBudgets";
export const LOCAL_BUDGET_STORAGE_PREFIX = "@oversiktsapp/localBudget/";

export type LocalBudgetSummary = {
  id: string;
  name: string;
};

export function householdStorageKey(householdId: string): string {
  return `${HOUSEHOLD_STORAGE_PREFIX}${householdId}`;
}

export function localBudgetStorageKey(localId: string): string {
  return localId === LOCAL_DEFAULT_BUDGET_ID
    ? STORAGE_KEY
    : `${LOCAL_BUDGET_STORAGE_PREFIX}${localId}`;
}

export function workspaceForLocalBudget(
  budget: LocalBudgetSummary,
): ActiveWorkspace {
  if (budget.id === LOCAL_DEFAULT_BUDGET_ID) {
    return { kind: "personal" };
  }
  return {
    kind: "local",
    localId: budget.id,
    name: budget.name.trim() || "Budsjett",
  };
}

export function workspaceKey(ws: ActiveWorkspace): string {
  if (ws.kind === "personal") return "personal";
  if (ws.kind === "local") return `local:${ws.localId}`;
  return `household:${ws.householdId}`;
}

export function parseLocalBudgetsIndex(
  raw: string | null,
): LocalBudgetSummary[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const seen = new Set<string>();
    const result: LocalBudgetSummary[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const id =
        typeof (item as { id?: unknown }).id === "string"
          ? (item as { id: string }).id.trim()
          : "";
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const name =
        typeof (item as { name?: unknown }).name === "string"
          ? (item as { name: string }).name.trim()
          : "";
      result.push({ id, name });
    }
    return result.length > 0 ? result : null;
  } catch {
    return null;
  }
}

export function parseStoredWorkspace(raw: string | null): ActiveWorkspace {
  if (!raw) return { kind: "personal" };
  try {
    const parsed = JSON.parse(raw) as Partial<ActiveWorkspace>;
    if (
      parsed &&
      parsed.kind === "household" &&
      typeof parsed.householdId === "string" &&
      parsed.householdId.length > 0
    ) {
      return {
        kind: "household",
        householdId: parsed.householdId,
        name:
          typeof parsed.name === "string" && parsed.name.trim()
            ? parsed.name.trim()
            : "Budsjett",
      };
    }
    if (
      parsed &&
      parsed.kind === "local" &&
      typeof parsed.localId === "string" &&
      parsed.localId.length > 0
    ) {
      if (parsed.localId === LOCAL_DEFAULT_BUDGET_ID) {
        return { kind: "personal" };
      }
      return {
        kind: "local",
        localId: parsed.localId,
        name:
          typeof parsed.name === "string" && parsed.name.trim()
            ? parsed.name.trim()
            : "Budsjett",
      };
    }
  } catch {}
  return { kind: "personal" };
}

export const seed: AppData = {
  dataVersion: DATA_VERSION,
  currency: "NOK",
  locale: "nb",
  people: [],
  incomes: [],
  expenses: [],
  insurance: [],
  subscriptions: [],
  goals: [],
  customCategories: { ...EMPTY_CUSTOM_CATEGORIES },
  dismissedInsights: [],
  skippedSetup: [],
  onboardingComplete: false,
};

const asArray = <T>(value: unknown): T[] =>
  Array.isArray(value) ? (value as T[]) : [];

const stableInsightId = (id: string): string =>
  id.startsWith("negative-")
    ? "negative-budget"
    : id.startsWith("subscriptions-")
      ? "subscriptions-overview"
      : id === "buffer-new"
        ? "buffer-missing"
        : id.startsWith("buffer-progress-")
          ? "buffer-progress"
          : id.startsWith("debt-")
            ? "debt-costs"
            : id.startsWith("insurance-")
              ? "insurance-overview"
              : id.startsWith("largest-")
                ? "largest-expense"
                : id.startsWith("surplus-")
                  ? "budget-surplus"
                  : id;

export function migrateAppData(input: unknown): AppData {
  const old =
    input && typeof input === "object"
      ? (input as Partial<AppData> & Record<string, unknown>)
      : {};

  const people = asArray<Person>(old.people)
    .filter((p) => p && typeof p.id === "string" && typeof p.name === "string")
    .map((p, index) => ({
      ...p,
      name: p.name.trim(),
      color: p.color || PERSON_COLORS[index % PERSON_COLORS.length],
      kind:
        p.kind === "department"
          ? ("department" as const)
          : p.kind === "person"
            ? ("person" as const)
            : undefined,
    }))
    .filter((p) => p.name.length > 0);
  const validPersonIds = new Set(people.map((p) => p.id));

  const incomes = asArray<BudgetItem>(old.incomes).map((x) => {
    const registeredPeriod = x.registeredPeriod ?? "month";
    const grossAmount =
      typeof x.grossAmount === "number" &&
      Number.isFinite(x.grossAmount) &&
      x.grossAmount > 0
        ? x.grossAmount
        : undefined;
    const taxRate =
      grossAmount !== undefined &&
      typeof x.taxRate === "number" &&
      Number.isFinite(x.taxRate) &&
      x.taxRate >= 0 &&
      x.taxRate <= 100
        ? x.taxRate
        : undefined;
    return {
      ...x,
      monthly: x.monthly ?? 0,
      registeredAmount: x.registeredAmount ?? x.monthly ?? 0,
      registeredPeriod,
      grossAmount,
      taxRate,
      monthKey:
        registeredPeriod === "once"
          ? x.monthKey || monthKeyFromDateText(x.date || "") || toMonthKey()
          : x.monthKey,
      splits: normalizeSplits(x.splits, validPersonIds),
    };
  });

  const expenses = asArray<BudgetItem>(old.expenses).map((x) => {
    const registeredPeriod = x.registeredPeriod ?? "month";
    return {
      ...x,
      monthly: x.monthly ?? 0,
      registeredAmount: x.registeredAmount ?? x.monthly ?? 0,
      registeredPeriod,
      monthKey:
        registeredPeriod === "once"
          ? x.monthKey || monthKeyFromDateText(x.date || "") || toMonthKey()
          : x.monthKey,
      splits: normalizeSplits(x.splits, validPersonIds),
    };
  });

  const insurance = asArray<Insurance>(old.insurance).map((x) => ({
    ...x,
    monthly: x.monthly ?? 0,
    registeredAmount: x.registeredAmount ?? x.monthly ?? 0,
    registeredPeriod: x.registeredPeriod ?? "month",
    insuredValueUnit: x.insuredValueUnit ?? "kr",
    splits: normalizeSplits(x.splits, validPersonIds),
  }));

  const subscriptions = asArray<Subscription>(old.subscriptions).map((x) => ({
    ...x,
    monthly: x.monthly ?? 0,
    registeredAmount: x.registeredAmount ?? x.monthly ?? 0,
    registeredPeriod: x.registeredPeriod ?? "month",
    splits: normalizeSplits(x.splits, validPersonIds),
  }));

  const goals = asArray<Goal>(old.goals).map((g) => {
    const { subType: rawSubType, holdingOnly: rawHoldingOnly, ...rest } = g;
    const cleanSubType =
      typeof rawSubType === "string" && rawSubType.trim()
        ? rawSubType.trim()
        : undefined;
    const holdingOnly = rawHoldingOnly === true ? true : undefined;
    return {
      ...rest,
      target: g.target ?? 0,
      saved: g.saved ?? 0,
      monthly: g.monthly ?? 0,
      category: g.category ?? "Sparemål",
      ...(cleanSubType ? { subType: cleanSubType } : {}),
      ...(holdingOnly ? { holdingOnly: true } : {}),
      targetDate: g.targetDate ?? "",
      balanceHistory: normalizeBalanceHistory(g.balanceHistory),
      splits: normalizeSplits(g.splits, validPersonIds),
    };
  });

  const dismissedInsights = asArray<string>(old.dismissedInsights)
    .filter((x) => typeof x === "string")
    .map(stableInsightId)
    .filter((id, i, arr) => arr.indexOf(id) === i);

  const hasData =
    incomes.length +
      expenses.length +
      insurance.length +
      subscriptions.length +
      goals.length >
    0;

  const skippedSetup = asArray<string>(old.skippedSetup).filter((x) =>
    ["income", "expense", "insurance", "subscription", "goal"].includes(x),
  );

  const currency: CurrencyCode =
    typeof old.currency === "string" &&
    VALID_CURRENCIES.has(old.currency as CurrencyCode)
      ? (old.currency as CurrencyCode)
      : "NOK";

  const locale: AppLocale = old.locale === "en" ? "en" : "nb";

  const validIdsByScope = getValidIdsByScope({
    incomes,
    expenses,
    insurance,
    subscriptions,
    goals,
  });
  const itemGroups = normalizeItemGroups(old.itemGroups, validIdsByScope);
  const validGroupIdsByScope = new Map<string, Set<string>>();
  for (const g of itemGroups) {
    if (!validGroupIdsByScope.has(g.scope)) {
      validGroupIdsByScope.set(g.scope, new Set());
    }
    validGroupIdsByScope.get(g.scope)!.add(g.id);
  }
  const rawOrders = normalizeCustomSortOrders(old.customSortOrders);
  const customSortOrders: typeof rawOrders = {};
  for (const [scope, list] of Object.entries(rawOrders)) {
    const validItems = validIdsByScope[scope as keyof typeof validIdsByScope];
    const validGroups = validGroupIdsByScope.get(scope);
    const filtered = (list || []).filter(
      (key) => validItems?.has(key) || validGroups?.has(key),
    );
    if (filtered.length > 0) {
      customSortOrders[scope as keyof typeof rawOrders] = filtered;
    }
  }
  const sortPreferences = normalizeSortPreferences(old.sortPreferences);
  const overviewCards = normalizeOverviewCards(old.overviewCards);

  const budgetName =
    typeof old.budgetName === "string" && old.budgetName.trim()
      ? old.budgetName.trim()
      : undefined;
  const budgetType: BudgetType | undefined =
    old.budgetType === "business"
      ? "business"
      : old.budgetType === "personal"
        ? "personal"
        : undefined;
  const migratedToHouseholdId =
    typeof old.migratedToHouseholdId === "string" &&
    old.migratedToHouseholdId.trim()
      ? old.migratedToHouseholdId.trim()
      : undefined;

  return {
    dataVersion: DATA_VERSION,
    currency,
    locale,
    ...(budgetName ? { budgetName } : {}),
    ...(budgetType ? { budgetType } : {}),
    ...(migratedToHouseholdId ? { migratedToHouseholdId } : {}),
    people,
    incomes,
    expenses,
    insurance,
    subscriptions,
    goals,
    customCategories: normalizeCustomCategories(
      old.customCategories,
      budgetType ?? "personal",
    ),
    itemGroups,
    customSortOrders,
    sortPreferences,
    ...(overviewCards ? { overviewCards } : {}),
    dismissedInsights,
    skippedSetup,
    onboardingComplete:
      typeof old.onboardingComplete === "boolean"
        ? old.onboardingComplete
        : hasData,
  };
}

export function parseStoredAppData(raw: string): AppData | null {
  try {
    return migrateAppData(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function countAppDataItems(data: AppData): number {
  return (
    data.incomes.length +
    data.expenses.length +
    data.insurance.length +
    data.subscriptions.length +
    data.goals.length
  );
}
