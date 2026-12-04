import type {
  AppData,
  AppLocale,
  BudgetItem,
  Insurance,
  Person,
  PersonFilter,
  PersonSplit,
  Subscription,
} from "./types";
import {
  fmtPct,
  getFormattingPreferences,
  normalizeSearchText,
  toMonthKey,
} from "./formatters";
import { getDebtItemSplit, isDebtOrLoanItem } from "./debtHelpers";
import { PERSON_COLORS, normalizeSplits } from "./peopleEngine";

export type OwnerBucketId = "shared" | string;

export type AllocatedItem = {
  id: string;
  name: string;
  category: string;
  source: "manual" | "insurance" | "subscription" | "saving" | "income";
  amount: number;
  fullAmount: number;
  share: number;
  isSharedSplit: boolean;
};

export type PersonStat = {
  id: OwnerBucketId;
  name: string;
  color: string;
  isShared: boolean;
  totalExpense: number;
  directExpense: number;
  sharedExpense: number;
  totalIncome: number;
  totalSaving: number;
  itemCount: number;
  sharedItemCount: number;
  expenseItems: AllocatedItem[];
};

export type CategoryStat = {
  name: string;
  amount: number;
  pct: number;
  color: string;
};

export type DuplicateSubscriptionGroup = {
  key: string;
  displayName: string;
  count: number;
  monthlyTotal: number;
  annualTotal: number;
  items: { id: string; name: string; monthly: number; ownerLabel: string }[];
};

export type RecurringHighlight = {
  id: string;
  name: string;
  kind: "insurance" | "subscription";
  monthly: number;
  annual: number;
  ownerLabel: string;
};

export type HouseholdStatistics = {
  monthKey: string;
  year: number;
  annual: boolean;
  income: number;
  expense: number;
  operatingExpense: number;
  debtTotal: number;
  debtInterest: number;
  debtPrincipal: number;
  debtUnsplit: number;
  realCost: number;
  saving: number;
  left: number;
  expensePct: number;
  operatingExpensePct: number;
  interestPct: number;
  principalPct: number;
  unsplitDebtPct: number;
  savingPct: number;
  leftPct: number;
  incomeSentence: string;
  categories: CategoryStat[];
  peopleBreakdown: PersonStat[];
  recurringMonthlyTotal: number;
  recurringAnnualTotal: number;
  duplicates: DuplicateSubscriptionGroup[];
  topRecurring: RecurringHighlight[];
};

const CATEGORY_COLORS: Record<string, string> = {
  Bolig: "#0C624E",
  "Mat og husholdning": "#2E5E8C",
  Transport: "#95610F",
  Forsikringer: "#6B4C7A",
  Abonnement: "#2B7A78",
  Barn: "#B35C2E",
  Gjeld: "#A8453C",
  "Helse og personlig": "#4E6B4C",
  "Fritid og reise": "#3B6E8C",
  "Helse og fritid": "#4E6B4C",
  Annet: "#66716C",
  Egne: "#5A6B8C",
  // Business expense groups
  "Lønn og personal": "#0C624E",
  "Lokaler og drift": "#2E5E8C",
  "Varekostnad og innkjøp": "#95610F",
  "IT og programvare": "#3B6E8C",
  "Markedsføring og salg": "#B35C2E",
  "Regnskap og rådgivning": "#5A6B8C",
  "Transport og reise": "#7C6430",
  "Skatt og avgifter": "#8C3D4A",
};

const CATEGORY_PALETTE = [
  "#0C624E",
  "#2E5E8C",
  "#A8453C",
  "#95610F",
  "#6B4C7A",
  "#2B7A78",
  "#B35C2E",
  "#4E6B4C",
  "#66716C",
  "#5A6B8C",
];

function getCategoryColor(name: string, fallbackIndex: number): string {
  return (
    CATEGORY_COLORS[name] ||
    CATEGORY_PALETTE[fallbackIndex % CATEGORY_PALETTE.length]
  );
}

const SHARED_BUCKET_COLOR = "#66716C";

/**
 * Resolves an item's splits into mutually exclusive buckets summing to 100%.
 * Guarantees zero double-counting: Σ(all people) + Felles === total.
 */
export function resolveItemShares(
  splits: PersonSplit[] | undefined,
  validPersonIds: Set<string>,
): { bucketId: OwnerBucketId; share: number; isSharedSplit: boolean }[] {
  const normalized = normalizeSplits(splits, validPersonIds);
  if (!normalized || normalized.length === 0) {
    return [{ bucketId: "shared", share: 100, isSharedSplit: false }];
  }
  const isSharedSplit = normalized.length > 1;
  return normalized.map((s) => ({
    bucketId: s.personId,
    share: s.share,
    isSharedSplit,
  }));
}

/**
 * Returns true when no person/shared filter is active (whole budget view).
 */
export function isAllPersonFilter(filter: PersonFilter): boolean {
  return filter === "all" || (Array.isArray(filter) && filter.length === 0);
}

/**
 * Returns the active multi-select bucket IDs ("shared" and/or person IDs),
 * or an empty array when viewing the whole budget ("all").
 */
export function getSelectedFilterIds(filter: PersonFilter): OwnerBucketId[] {
  if (isAllPersonFilter(filter)) return [];
  const list = Array.isArray(filter) ? filter : [filter];
  return [...new Set(list.filter(Boolean))];
}

/**
 * Returns true when a specific bucket ("shared" or a person ID) is selected.
 */
export function isFilterBucketSelected(
  filter: PersonFilter,
  bucketId: OwnerBucketId,
): boolean {
  return getSelectedFilterIds(filter).includes(bucketId);
}

/**
 * Toggles a bucket ("shared" or a person ID) in a multi-select PersonFilter.
 * Unselecting the last active bucket returns "all" (entire budget).
 */
export function togglePersonFilterBucket(
  current: PersonFilter,
  bucketId: OwnerBucketId,
): PersonFilter {
  const selected = getSelectedFilterIds(current);
  const next = selected.includes(bucketId)
    ? selected.filter((id) => id !== bucketId)
    : [...selected, bucketId];
  return next.length === 0 ? "all" : next;
}

/**
 * Removes deleted/invalid person IDs from a filter, falling back to "all"
 * when no people exist or nothing valid remains.
 */
export function sanitizePersonFilter(
  filter: PersonFilter,
  validPersonIds: Set<string>,
): PersonFilter {
  if (validPersonIds.size === 0 || isAllPersonFilter(filter)) return "all";
  const cleaned = getSelectedFilterIds(filter).filter(
    (id) => id === "shared" || validPersonIds.has(id),
  );
  return cleaned.length === 0 ? "all" : cleaned;
}

/**
 * Human-readable summary of the active person/department filter.
 */
export function formatPersonFilterLabel(
  filter: PersonFilter,
  people: Person[],
  locale: AppLocale = getFormattingPreferences().locale,
): string {
  const isEn = locale === "en";
  const selected = getSelectedFilterIds(filter);
  if (selected.length === 0) return isEn ? "All" : "Alle";
  const byId = new Map(people.map((p) => [p.id, p.name]));
  const names = selected
    .map((id) => (id === "shared" ? (isEn ? "Shared" : "Felles") : byId.get(id)))
    .filter((n): n is string => Boolean(n));
  if (names.length === 0) return isEn ? "All" : "Alle";
  return names.join(", ");
}

/**
 * Returns the percentage (0..100) of an item that applies to a given PersonFilter.
 * - "all" -> 100 for all items
 * - ["shared"] -> 100 for Felles items only, 0 for person-assigned items
 * - [p1, ...] -> sum of assigned split shares for selected buckets (exclusive;
 *   Felles items are only included if "shared" is also selected).
 */
export function getShareForFilter(
  splits: PersonSplit[] | undefined,
  filter: PersonFilter,
  validPersonIds: Set<string>,
): number {
  if (isAllPersonFilter(filter)) return 100;
  const selected = new Set(getSelectedFilterIds(filter));
  if (selected.size === 0) return 100;
  const shares = resolveItemShares(splits, validPersonIds);
  let total = 0;
  for (const s of shares) {
    if (selected.has(s.bucketId)) {
      total += s.share;
    }
  }
  return Math.min(100, total);
}

/**
 * Returns true if an item is marked as Felles (no valid person splits).
 */
export function isSharedItem(
  splits: PersonSplit[] | undefined,
  validPersonIds: Set<string>,
): boolean {
  const normalized = normalizeSplits(splits, validPersonIds);
  return !normalized || normalized.length === 0;
}

/**
 * Budget-view share (0..100) for the active multi-select PersonFilter:
 * - "all" -> 100 for all items
 * - ["shared"] -> 100 for Felles items only, 0 otherwise
 * - [personId, ...] -> sum of split shares belonging to the selected people/departments
 *   (and 100 for Felles items if "shared" is also selected).
 */
export function getBudgetShareForPerson(
  splits: PersonSplit[] | undefined,
  personFilter: PersonFilter,
  validPersonIds: Set<string>,
): number {
  return getShareForFilter(splits, personFilter, validPersonIds);
}

export function isItemInPersonBudget(
  splits: PersonSplit[] | undefined,
  personFilter: PersonFilter,
  validPersonIds: Set<string>,
): boolean {
  return getBudgetShareForPerson(splits, personFilter, validPersonIds) > 0;
}

/**
 * Formats a subtle explanation when viewing a shared split item under a single person filter.
 */
export function formatFilteredShareHint(
  share: number,
  fullAmountText: string,
): string {
  if (share >= 100) return "";
  const { locale } = getFormattingPreferences();
  return locale === "en"
    ? `${fmtPct(share, locale)} of ${fullAmountText}`
    : `${fmtPct(share, locale)} av ${fullAmountText}`;
}

/**
 * Returns a sort key for ordering items by their first assigned person (Felles last).
 */
export function getPersonSortKey(
  splits: PersonSplit[] | undefined,
  people: Person[],
): string {
  if (!splits || splits.length === 0) return "\uffff";
  const byId = new Map(people.map((p) => [p.id, p.name]));
  const names = splits
    .map((s) => byId.get(s.personId))
    .filter((n): n is string => Boolean(n))
    .sort((a, b) => a.localeCompare(b, "nb"));
  return names[0] || "\uffff";
}

const PLAN_SUFFIXES = new Set([
  "familie",
  "family",
  "duo",
  "student",
  "pluss",
  "plus",
  "premium",
  "standard",
  "basis",
  "basic",
  "pro",
  "abonnement",
  "medlemskap",
  "mobil",
  "privat",
  "jobb",
]);

function normalizeServiceCoreName(rawName: string, people: Person[]): string {
  const personTokens = new Set(
    people.flatMap((p) => normalizeSearchText(p.name).split(/\s+/)),
  );
  const cleaned = normalizeSearchText(rawName)
    .replace(/[^a-z0-9æøå+\s]/g, " ")
    .trim();
  const tokens = cleaned
    .split(/\s+/)
    .filter(
      (token) =>
        token.length > 0 &&
        !/^\d+$/.test(token) &&
        !personTokens.has(token) &&
        !PLAN_SUFFIXES.has(token),
    );
  return tokens.join(" ") || cleaned;
}

function ownerLabelForSplits(
  splits: PersonSplit[] | undefined,
  people: Person[],
): string {
  const sharedLabel =
    getFormattingPreferences().locale === "en" ? "Shared" : "Felles";
  if (!splits || splits.length === 0) return sharedLabel;
  const byId = new Map(people.map((p) => [p.id, p.name]));
  const names = splits
    .map((s) => byId.get(s.personId))
    .filter((n): n is string => Boolean(n));
  return names.length ? names.join(" • ") : sharedLabel;
}

export function findDuplicateSubscriptions(
  subscriptions: Subscription[],
  people: Person[],
): DuplicateSubscriptionGroup[] {
  const groups = new Map<
    string,
    {
      displayName: string;
      items: { id: string; name: string; monthly: number; ownerLabel: string }[];
    }
  >();

  for (const sub of subscriptions) {
    const core = normalizeServiceCoreName(sub.name, people);
    if (core.length < 2) continue;

    const existing = groups.get(core);
    const entry = {
      id: sub.id,
      name: sub.name,
      monthly: sub.monthly,
      ownerLabel: ownerLabelForSplits(sub.splits, people),
    };

    if (existing) {
      existing.items.push(entry);
    } else {
      const displayName =
        core.slice(0, 1).toLocaleUpperCase("nb-NO") + core.slice(1);
      groups.set(core, {
        displayName,
        items: [entry],
      });
    }
  }

  return [...groups.entries()]
    .filter(([, g]) => g.items.length >= 2)
    .map(([key, g]) => {
      const monthlyTotal = g.items.reduce((acc, i) => acc + i.monthly, 0);
      return {
        key,
        displayName: g.displayName,
        count: g.items.length,
        monthlyTotal,
        annualTotal: monthlyTotal * 12,
        items: g.items.sort((a, b) => b.monthly - a.monthly),
      };
    })
    .sort((a, b) => b.monthlyTotal - a.monthlyTotal);
}

function isBudgetItemActive(
  item: BudgetItem,
  monthKey: string,
  yearPrefix: string,
  annual: boolean,
): boolean {
  if (item.registeredPeriod !== "once") return true;
  if (annual) return Boolean(item.monthKey?.startsWith(yearPrefix));
  return item.monthKey === monthKey;
}

function itemPeriodAmount(item: BudgetItem, annual: boolean): number {
  if (item.registeredPeriod === "once") return item.monthly;
  return annual ? item.monthly * 12 : item.monthly;
}

export function computeStatistics(
  data: AppData,
  monthKey: string = toMonthKey(),
  annual = false,
  personFilter: PersonFilter = "all",
): HouseholdStatistics {
  const year = Number(monthKey.slice(0, 4)) || new Date().getFullYear();
  const yearPrefix = `${year}-`;
  const mult = annual ? 12 : 1;
  const validPersonIds = new Set(data.people.map((p) => p.id));

  // Build person buckets (used for exact per-person comparison without double-counting)
  const bucketMap = new Map<OwnerBucketId, PersonStat>();
  for (let i = 0; i < data.people.length; i += 1) {
    const p = data.people[i];
    bucketMap.set(p.id, {
      id: p.id,
      name: p.name,
      color: p.color || PERSON_COLORS[i % PERSON_COLORS.length],
      isShared: false,
      totalExpense: 0,
      directExpense: 0,
      sharedExpense: 0,
      totalIncome: 0,
      totalSaving: 0,
      itemCount: 0,
      sharedItemCount: 0,
      expenseItems: [],
    });
  }
  bucketMap.set("shared", {
    id: "shared",
    name: "Felles",
    color: SHARED_BUCKET_COLOR,
    isShared: true,
    totalExpense: 0,
    directExpense: 0,
    sharedExpense: 0,
    totalIncome: 0,
    totalSaving: 0,
    itemCount: 0,
    sharedItemCount: 0,
    expenseItems: [],
  });

  let filteredIncome = 0;
  let filteredExpense = 0;
  let filteredSaving = 0;
  let debtTotal = 0;
  let debtInterest = 0;
  let debtPrincipal = 0;
  let debtUnsplit = 0;
  const categoryTotals = new Map<string, number>();

  const allocateExpense = (params: {
    id: string;
    name: string;
    category: string;
    source: "manual" | "insurance" | "subscription";
    fullAmount: number;
    splits?: PersonSplit[];
  }) => {
    const { id, name, category, source, fullAmount, splits } = params;
    const shares = resolveItemShares(splits, validPersonIds);

    for (const s of shares) {
      const allocated = fullAmount * (s.share / 100);
      const bucket = bucketMap.get(s.bucketId);
      if (bucket) {
        bucket.totalExpense += allocated;
        if (s.isSharedSplit) {
          bucket.sharedExpense += allocated;
          bucket.sharedItemCount += 1;
        } else {
          bucket.directExpense += allocated;
        }
        bucket.itemCount += 1;
        bucket.expenseItems.push({
          id: `${id}-${s.bucketId}`,
          name,
          category,
          source,
          amount: allocated,
          fullAmount,
          share: s.share,
          isSharedSplit: s.isSharedSplit,
        });
      }
    }

    const filterShare = getBudgetShareForPerson(
      splits,
      personFilter,
      validPersonIds,
    );
    if (filterShare > 0) {
      const amountForFilter = fullAmount * (filterShare / 100);
      filteredExpense += amountForFilter;
      categoryTotals.set(
        category,
        (categoryTotals.get(category) || 0) + amountForFilter,
      );
    }
  };

  // 1. Incomes
  for (const inc of data.incomes) {
    if (!isBudgetItemActive(inc, monthKey, yearPrefix, annual)) continue;
    const fullAmount = itemPeriodAmount(inc, annual);
    for (const s of resolveItemShares(inc.splits, validPersonIds)) {
      const bucket = bucketMap.get(s.bucketId);
      if (bucket) bucket.totalIncome += fullAmount * (s.share / 100);
    }
    const filterShare = getBudgetShareForPerson(
      inc.splits,
      personFilter,
      validPersonIds,
    );
    if (filterShare > 0) {
      filteredIncome += fullAmount * (filterShare / 100);
    }
  }

  // 2. Manual expenses
  for (const exp of data.expenses) {
    if (!isBudgetItemActive(exp, monthKey, yearPrefix, annual)) continue;
    allocateExpense({
      id: exp.id,
      name: exp.name,
      category: exp.category,
      source: "manual",
      fullAmount: itemPeriodAmount(exp, annual),
      splits: exp.splits,
    });
    if (isDebtOrLoanItem(exp)) {
      const filterShare = getBudgetShareForPerson(
        exp.splits,
        personFilter,
        validPersonIds,
      );
      if (filterShare > 0) {
        const split = getDebtItemSplit(exp, annual, filterShare / 100);
        debtTotal += split.total;
        debtInterest += split.interest;
        debtPrincipal += split.principal;
        debtUnsplit += split.unsplit;
      }
    }
  }

  // 3. Insurances
  const recurringHighlights: RecurringHighlight[] = [];
  let recurringMonthlyTotal = 0;

  for (const ins of data.insurance) {
    allocateExpense({
      id: `bi-${ins.id}`,
      name: ins.type,
      category: "Forsikringer",
      source: "insurance",
      fullAmount: ins.monthly * mult,
      splits: ins.splits,
    });
    const filterShare = getBudgetShareForPerson(
      ins.splits,
      personFilter,
      validPersonIds,
    );
    if (filterShare > 0) {
      const m = ins.monthly * (filterShare / 100);
      recurringMonthlyTotal += m;
      recurringHighlights.push({
        id: `ins-${ins.id}`,
        name: ins.type,
        kind: "insurance",
        monthly: m,
        annual: m * 12,
        ownerLabel: ownerLabelForSplits(ins.splits, data.people),
      });
    }
  }

  // 4. Subscriptions
  const filteredSubscriptions: Subscription[] = [];
  for (const sub of data.subscriptions) {
    allocateExpense({
      id: `bs-${sub.id}`,
      name: sub.name,
      category: "Abonnement",
      source: "subscription",
      fullAmount: sub.monthly * mult,
      splits: sub.splits,
    });
    const filterShare = getBudgetShareForPerson(
      sub.splits,
      personFilter,
      validPersonIds,
    );
    if (filterShare > 0) {
      const m = sub.monthly * (filterShare / 100);
      recurringMonthlyTotal += m;
      filteredSubscriptions.push({ ...sub, monthly: m });
      recurringHighlights.push({
        id: `sub-${sub.id}`,
        name: sub.name,
        kind: "subscription",
        monthly: m,
        annual: m * 12,
        ownerLabel: ownerLabelForSplits(sub.splits, data.people),
      });
    }
  }

  // 5. Savings
  for (const goal of data.goals) {
    if (goal.monthly <= 0) continue;
    const fullAmount = goal.monthly * mult;
    for (const s of resolveItemShares(goal.splits, validPersonIds)) {
      const bucket = bucketMap.get(s.bucketId);
      if (bucket) bucket.totalSaving += fullAmount * (s.share / 100);
    }
    const filterShare = getBudgetShareForPerson(
      goal.splits,
      personFilter,
      validPersonIds,
    );
    if (filterShare > 0) {
      filteredSaving += fullAmount * (filterShare / 100);
    }
  }

  const left = filteredIncome - filteredExpense - filteredSaving;
  const operatingExpense = Math.max(0, filteredExpense - debtTotal);
  const realCost = operatingExpense + debtInterest + debtUnsplit;

  // Income distribution percentages
  const baseIncome = filteredIncome > 0 ? filteredIncome : 0;
  const expensePct =
    baseIncome > 0 ? Math.round((filteredExpense / baseIncome) * 100) : 0;
  const operatingExpensePct =
    baseIncome > 0 ? Math.round((operatingExpense / baseIncome) * 100) : 0;
  const interestPct =
    baseIncome > 0 ? Math.round((debtInterest / baseIncome) * 100) : 0;
  const principalPct =
    baseIncome > 0 ? Math.round((debtPrincipal / baseIncome) * 100) : 0;
  const unsplitDebtPct =
    baseIncome > 0 ? Math.round((debtUnsplit / baseIncome) * 100) : 0;
  const savingPct =
    baseIncome > 0 ? Math.round((filteredSaving / baseIncome) * 100) : 0;
  const leftPct =
    baseIncome > 0 ? Math.max(0, 100 - expensePct - savingPct) : 0;

  const { locale } = getFormattingPreferences();
  const isBusiness = data.budgetType === "business";
  const incomeSentence =
    filteredIncome <= 0
      ? isBusiness
        ? locale === "en"
          ? "Add operating revenue to see how revenue is distributed."
          : "Legg til driftsinntekter for å se hvordan omsetningen fordeles."
        : locale === "en"
          ? "Add income to see how your money is distributed."
          : "Legg til inntekt for å se hvordan inntekten fordeles."
      : left < 0
        ? isBusiness
          ? locale === "en"
            ? `Operating costs and reserves exceed revenue this period (${fmtPct(expensePct, locale)} to costs and ${fmtPct(savingPct, locale)} to reserves).`
            : `Driftskostnader og avsetninger overstiger omsetningen denne perioden (${fmtPct(expensePct, locale)} til drift og ${fmtPct(savingPct, locale)} til avsetninger).`
          : locale === "en"
            ? `Expenses and savings exceed income this period (${fmtPct(expensePct, locale)} to expenses and ${fmtPct(savingPct, locale)} to savings).`
            : `Utgifter og sparing er høyere enn inntektene denne perioden (${fmtPct(expensePct, locale)} til utgifter og ${fmtPct(savingPct, locale)} til sparing).`
        : isBusiness
          ? locale === "en"
            ? `${fmtPct(expensePct, locale)} goes to operating costs, ${fmtPct(savingPct, locale)} to reserves, and ${fmtPct(leftPct, locale)} is net surplus.`
            : `${fmtPct(expensePct, locale)} går til driftskostnader, ${fmtPct(savingPct, locale)} til avsetninger og ${fmtPct(leftPct, locale)} er fritt overskudd.`
          : locale === "en"
            ? `${fmtPct(expensePct, locale)} goes to expenses, ${fmtPct(savingPct, locale)} to savings, and ${fmtPct(leftPct, locale)} is left over.`
            : `${fmtPct(expensePct, locale)} går til utgifter, ${fmtPct(savingPct, locale)} til sparing og ${fmtPct(leftPct, locale)} er til overs.`;

  // Categories sorted desc with stable category-identity colors
  const categories: CategoryStat[] = [...categoryTotals.entries()]
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([name, amount], idx) => ({
      name,
      amount,
      pct:
        filteredExpense > 0
          ? Math.round((amount / filteredExpense) * 100)
          : 0,
      color: getCategoryColor(name, idx),
    }));

  // Per-person breakdown (only non-empty buckets, sorted desc by expense)
  const peopleBreakdown = [...bucketMap.values()]
    .filter((b) => b.totalExpense > 0 || b.totalIncome > 0 || b.totalSaving > 0)
    .map((b) => ({
      ...b,
      expenseItems: [...b.expenseItems].sort((a, bItem) => bItem.amount - a.amount),
    }))
    .sort((a, b) => b.totalExpense - a.totalExpense);

  const duplicates = findDuplicateSubscriptions(
    filteredSubscriptions,
    data.people,
  );
  const topRecurring = [...recurringHighlights]
    .sort((a, b) => b.monthly - a.monthly)
    .slice(0, 3);

  return {
    monthKey,
    year,
    annual,
    income: filteredIncome,
    expense: filteredExpense,
    operatingExpense,
    debtTotal,
    debtInterest,
    debtPrincipal,
    debtUnsplit,
    realCost,
    saving: filteredSaving,
    left,
    expensePct,
    operatingExpensePct,
    interestPct,
    principalPct,
    unsplitDebtPct,
    savingPct,
    leftPct,
    incomeSentence,
    categories,
    peopleBreakdown,
    recurringMonthlyTotal,
    recurringAnnualTotal: recurringMonthlyTotal * 12,
    duplicates,
    topRecurring,
  };
}
