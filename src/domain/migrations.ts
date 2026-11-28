import type {
  AppData,
  BudgetItem,
  Goal,
  Insurance,
  Subscription,
} from "./types";

export const DATA_VERSION = 4;
export const STORAGE_KEY = "@oversiktsapp/v061";

export const seed: AppData = {
  dataVersion: DATA_VERSION,
  incomes: [],
  expenses: [],
  insurance: [],
  subscriptions: [],
  goals: [],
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

  const incomes = asArray<BudgetItem>(old.incomes).map((x) => ({
    ...x,
    monthly: x.monthly ?? 0,
    registeredAmount: x.registeredAmount ?? x.monthly ?? 0,
    registeredPeriod: x.registeredPeriod ?? "month",
  }));

  const expenses = asArray<BudgetItem>(old.expenses).map((x) => ({
    ...x,
    monthly: x.monthly ?? 0,
    registeredAmount: x.registeredAmount ?? x.monthly ?? 0,
    registeredPeriod: x.registeredPeriod ?? "month",
  }));

  const insurance = asArray<Insurance>(old.insurance).map((x) => ({
    ...x,
    monthly: x.monthly ?? 0,
    registeredAmount: x.registeredAmount ?? x.monthly ?? 0,
    registeredPeriod: x.registeredPeriod ?? "month",
    insuredValueUnit: x.insuredValueUnit ?? "kr",
  }));

  const subscriptions = asArray<Subscription>(old.subscriptions).map((x) => ({
    ...x,
    monthly: x.monthly ?? 0,
    registeredAmount: x.registeredAmount ?? x.monthly ?? 0,
    registeredPeriod: x.registeredPeriod ?? "month",
  }));

  const goals = asArray<Goal>(old.goals).map((g) => ({
    ...g,
    target: g.target ?? 0,
    saved: g.saved ?? 0,
    monthly: g.monthly ?? 0,
    category: g.category ?? "Sparemål",
    targetDate: g.targetDate ?? "",
  }));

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

  return {
    dataVersion: DATA_VERSION,
    incomes,
    expenses,
    insurance,
    subscriptions,
    goals,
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
