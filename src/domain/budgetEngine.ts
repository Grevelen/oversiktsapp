import type {
  AppData,
  BudgetDebtBreakdown,
  BudgetItem,
  BudgetRow,
  BudgetSummary,
  Goal,
  GoalCategory,
  PersonFilter,
  PersonSplit,
} from "./types";
import {
  durationText,
  getFormattingPreferences,
  kr,
  parseDate,
  toMonthKey,
} from "./formatters";
import {
  getDebtItemSplit,
  isDebtOrLoanItem,
  isDefaultLoanSplitName,
  isLoanSplitCapable,
  type DebtItemSplit,
} from "./debtHelpers";
import { getBudgetShareForPerson } from "./statisticsEngine";

export {
  getDebtItemSplit,
  isDebtOrLoanItem,
  isDefaultLoanSplitName,
  isLoanSplitCapable,
  type DebtItemSplit,
};

function summarizeDebtBreakdown(
  debtRows: BudgetRow[],
  totalExpense: number,
  annual: boolean,
): BudgetDebtBreakdown {
  let total = 0;
  let interest = 0;
  let principal = 0;
  let unsplit = 0;

  for (const row of debtRows) {
    const shareRatio = (row.filterShare ?? 100) / 100;
    const split = getDebtItemSplit(row, annual, shareRatio);
    total += split.total;
    interest += split.interest;
    principal += split.principal;
    unsplit += split.unsplit;
  }

  const operatingExpense = Math.max(0, totalExpense - total);
  const realCost = operatingExpense + interest + unsplit;

  return {
    total,
    interest,
    principal,
    unsplit,
    operatingExpense,
    realCost,
  };
}

const isItemActiveInMonth = (item: BudgetItem, monthKey: string): boolean =>
  item.registeredPeriod !== "once" || item.monthKey === monthKey;

const isItemInYear = (item: BudgetItem, yearPrefix: string): boolean =>
  item.registeredPeriod === "once" &&
  Boolean(item.monthKey?.startsWith(yearPrefix));

const isItemActiveInPeriod = (
  item: BudgetItem,
  monthKey: string,
  annual: boolean,
): boolean => {
  if (item.registeredPeriod !== "once") return true;
  if (annual) {
    const yearPrefix = `${monthKey.slice(0, 4)}-`;
    return Boolean(item.monthKey?.startsWith(yearPrefix));
  }
  return item.monthKey === monthKey;
};

export function getIncomesForMonth(
  data: AppData,
  monthKey: string = toMonthKey(),
  annual: boolean = false,
): BudgetItem[] {
  return data.incomes.filter((item) =>
    isItemActiveInPeriod(item, monthKey, annual),
  );
}

export function getIncomesForMonthFiltered(
  data: AppData,
  monthKey: string = toMonthKey(),
  personFilter: PersonFilter = "all",
  annual: boolean = false,
): { item: BudgetItem; share: number }[] {
  const validPersonIds = new Set(data.people.map((p) => p.id));
  return getIncomesForMonth(data, monthKey, annual)
    .map((item) => ({
      item,
      share: getBudgetShareForPerson(item.splits, personFilter, validPersonIds),
    }))
    .filter((entry) => entry.share > 0);
}

export function calculateBudget(
  data: AppData,
  monthKey: string = toMonthKey(),
  personFilter: PersonFilter = "all",
): BudgetSummary {
  const year = Number(monthKey.slice(0, 4)) || new Date().getFullYear();
  const yearPrefix = `${year}-`;
  const validPersonIds = new Set(data.people.map((p) => p.id));
  const shareOf = (splits?: PersonSplit[]) =>
    getBudgetShareForPerson(splits, personFilter, validPersonIds);

  const activeIncomes = getIncomesForMonth(data, monthKey);
  const activeExpenses = data.expenses.filter((item) =>
    isItemActiveInMonth(item, monthKey),
  );
  const annualExpenses = data.expenses.filter((item) =>
    isItemActiveInPeriod(item, monthKey, true),
  );

  const buildRows = (manualList: BudgetItem[]): BudgetRow[] => {
    const list: BudgetRow[] = [
      ...manualList
        .map((x) => {
          const share = shareOf(x.splits);
          return share > 0
            ? {
                ...x,
                source: "manual" as const,
                isOneTime: x.registeredPeriod === "once",
                filterShare: share,
              }
            : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
      ...data.insurance
        .map((x) => {
          const share = shareOf(x.splits);
          return share > 0
            ? {
                id: `bi-${x.id}`,
                name: x.type,
                monthly: x.monthly,
                category: "Forsikringer",
                source: "insurance" as const,
                sourceId: x.id,
                isOneTime: false,
                splits: x.splits,
                filterShare: share,
              }
            : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
      ...data.subscriptions
        .map((x) => {
          const share = shareOf(x.splits);
          return share > 0
            ? {
                id: `bs-${x.id}`,
                name: x.name,
                monthly: x.monthly,
                category: "Abonnement",
                source: "subscription" as const,
                sourceId: x.id,
                isOneTime: false,
                splits: x.splits,
                filterShare: share,
              }
            : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    ];
    return list.sort(
      (a, b) =>
        b.monthly * ((b.filterShare ?? 100) / 100) -
        a.monthly * ((a.filterShare ?? 100) / 100),
    );
  };

  const rows = buildRows(activeExpenses);
  const annualRows = buildRows(annualExpenses);
  const isDebtRow = (row: BudgetRow) =>
    row.source === "manual" && isDebtOrLoanItem(row);
  const debtRows = rows.filter(isDebtRow);
  const operatingRows = rows.filter((r) => !isDebtRow(r));
  const annualDebtRows = annualRows.filter(isDebtRow);
  const annualOperatingRows = annualRows.filter((r) => !isDebtRow(r));

  const savingRows: BudgetRow[] = data.goals
    .filter((x) => x.monthly > 0)
    .map((x) => {
      const share = shareOf(x.splits);
      return share > 0
        ? {
            id: `bg-${x.id}`,
            name: x.name,
            monthly: x.monthly,
            category: x.category,
            source: "saving" as const,
            sourceId: x.id,
            isOneTime: false,
            splits: x.splits,
            filterShare: share,
          }
        : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort(
      (a, b) =>
        b.monthly * ((b.filterShare ?? 100) / 100) -
        a.monthly * ((a.filterShare ?? 100) / 100),
    );

  const recurringIncome = data.incomes
    .filter((x) => x.registeredPeriod !== "once")
    .reduce((acc, item) => acc + item.monthly * (shareOf(item.splits) / 100), 0);
  const oneTimeIncome = activeIncomes
    .filter((x) => x.registeredPeriod === "once")
    .reduce((acc, item) => acc + item.monthly * (shareOf(item.splits) / 100), 0);
  const income = recurringIncome + oneTimeIncome;

  const recurringExpense =
    data.expenses
      .filter((x) => x.registeredPeriod !== "once")
      .reduce(
        (acc, item) => acc + item.monthly * (shareOf(item.splits) / 100),
        0,
      ) +
    data.insurance.reduce(
      (acc, item) => acc + item.monthly * (shareOf(item.splits) / 100),
      0,
    ) +
    data.subscriptions.reduce(
      (acc, item) => acc + item.monthly * (shareOf(item.splits) / 100),
      0,
    );
  const oneTimeExpense = activeExpenses
    .filter((x) => x.registeredPeriod === "once")
    .reduce((acc, item) => acc + item.monthly * (shareOf(item.splits) / 100), 0);
  const expense = recurringExpense + oneTimeExpense;

  const saving = savingRows.reduce(
    (acc, item) => acc + item.monthly * ((item.filterShare ?? 100) / 100),
    0,
  );

  const annualOneTimeIncome = data.incomes
    .filter((x) => isItemInYear(x, yearPrefix))
    .reduce((acc, item) => acc + item.monthly * (shareOf(item.splits) / 100), 0);
  const annualOneTimeExpense = data.expenses
    .filter((x) => isItemInYear(x, yearPrefix))
    .reduce((acc, item) => acc + item.monthly * (shareOf(item.splits) / 100), 0);

  const annualIncome = recurringIncome * 12 + annualOneTimeIncome;
  const annualExpense = recurringExpense * 12 + annualOneTimeExpense;
  const annualSaving = saving * 12;

  const monthlyDebt = summarizeDebtBreakdown(debtRows, expense, false);
  const annualDebt = summarizeDebtBreakdown(annualDebtRows, annualExpense, true);

  return {
    monthKey,
    year,
    rows,
    annualRows,
    operatingRows,
    annualOperatingRows,
    debtRows,
    annualDebtRows,
    savingRows,
    recurringIncome,
    oneTimeIncome,
    recurringExpense,
    oneTimeExpense,
    income,
    expense,
    saving,
    left: income - expense - saving,
    debt: monthlyDebt,
    annual: {
      income: annualIncome,
      expense: annualExpense,
      saving: annualSaving,
      left: annualIncome - annualExpense - annualSaving,
      debt: annualDebt,
    },
  };
}

export const goalUsesTarget = (_category: GoalCategory): boolean => true;

export const goalUsesTargetDate = (category: GoalCategory): boolean =>
  category === "Sparemål" ||
  category === "Buffer" ||
  category === "Sparekonto";

export type GoalMetrics = {
  usesTarget: boolean;
  hasTarget: boolean;
  pct: number;
  remaining: number;
  months: number | null;
  forecast: string;
  requiredMonthly: number | null;
  planText: string;
};

export function calculateGoalMetrics(
  goal: Goal,
  now: Date = new Date(),
): GoalMetrics {
  const { locale } = getFormattingPreferences();
  const isEn = locale === "en";
  const usesTarget = goalUsesTarget(goal.category);
  const usesTargetDate = goalUsesTargetDate(goal.category);
  const hasTarget = goal.target > 0;
  const pct = hasTarget ? Math.round((goal.saved / goal.target) * 100) : 0;
  const remaining = Math.max(0, goal.target - goal.saved);
  const months =
    usesTarget && hasTarget && remaining > 0 && goal.monthly > 0
      ? Math.ceil(remaining / goal.monthly)
      : null;

  const forecast = !usesTarget
    ? goal.category === "Pensjon"
      ? isEn
        ? "Long-term retirement savings without a target requirement"
        : "Langsiktig pensjonssparing uten krav om måloppnåelse"
      : isEn
        ? "Fixed savings without a target requirement"
        : `Fast ${goal.category.toLowerCase()}sparing uten krav om måloppnåelse`
    : !hasTarget
      ? isEn
        ? "Add a target amount to see a forecast"
        : "Legg inn et målbeløp for å se prognose"
      : remaining <= 0
        ? isEn
          ? "Goal reached"
          : "Målet er nådd"
        : months !== null
          ? isEn
            ? `About ${durationText(months, locale)} left at current pace`
            : `Ca. ${durationText(months, locale)} igjen med dagens sparing`
          : isEn
            ? "Add fixed monthly savings to see a forecast"
            : "Legg inn fast månedlig sparing for å se prognose";

  const targetDate = usesTargetDate ? parseDate(goal.targetDate) : null;
  const monthsToDate = targetDate
    ? Math.max(
        0,
        (targetDate.getFullYear() - now.getFullYear()) * 12 +
          (targetDate.getMonth() - now.getMonth()) +
          (targetDate.getDate() > now.getDate() ? 1 : 0),
      )
    : 0;

  const requiredMonthly =
    usesTarget && usesTargetDate && hasTarget && remaining > 0 && monthsToDate > 0
      ? Math.ceil(remaining / monthsToDate)
      : null;

  const planText =
    !usesTarget || !usesTargetDate || !hasTarget || !targetDate
      ? ""
      : remaining <= 0
        ? isEn
          ? "The target amount is already reached."
          : "Målbeløpet er allerede nådd."
        : monthsToDate <= 0
          ? isEn
            ? "The target date has passed."
            : "Måldatoen er passert."
          : requiredMonthly !== null
            ? goal.monthly >= requiredMonthly
              ? isEn
                ? `On track. About ${kr(requiredMonthly)}/mo is required by the target date.`
                : `Du ligger i rute. Det kreves ca. ${kr(requiredMonthly)}/mnd frem til måldatoen.`
              : isEn
                ? `About ${kr(requiredMonthly)}/mo is required to reach the target date (${kr(requiredMonthly - goal.monthly)}/mo above current level).`
                : `For å nå måldatoen kreves ca. ${kr(requiredMonthly)}/mnd (${kr(requiredMonthly - goal.monthly)}/mnd mer enn dagens sparing).`
            : "";

  return {
    usesTarget,
    hasTarget,
    pct,
    remaining,
    months,
    forecast,
    requiredMonthly,
    planText,
  };
}
