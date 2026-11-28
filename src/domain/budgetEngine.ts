import type {
  AppData,
  BudgetRow,
  BudgetSummary,
  Goal,
  GoalCategory,
} from "./types";
import { durationText, kr, parseDate } from "./formatters";

export function calculateBudget(data: AppData): BudgetSummary {
  const baseRows: BudgetRow[] = [
    ...data.expenses.map((x) => ({ ...x, source: "manual" as const })),
    ...data.insurance.map((x) => ({
      id: `bi-${x.id}`,
      name: x.type,
      monthly: x.monthly,
      category: "Forsikringer",
      source: "insurance" as const,
      sourceId: x.id,
    })),
    ...data.subscriptions.map((x) => ({
      id: `bs-${x.id}`,
      name: x.name,
      monthly: x.monthly,
      category: "Abonnement",
      source: "subscription" as const,
      sourceId: x.id,
    })),
  ];

  const rows = [...baseRows].sort((a, b) => b.monthly - a.monthly);

  const savingRows: BudgetRow[] = data.goals
    .filter((x) => x.monthly > 0)
    .map((x) => ({
      id: `bg-${x.id}`,
      name: x.name,
      monthly: x.monthly,
      category: x.category,
      source: "saving" as const,
      sourceId: x.id,
    }))
    .sort((a, b) => b.monthly - a.monthly);

  const income = data.incomes.reduce((acc, item) => acc + item.monthly, 0);
  const expense = rows.reduce((acc, item) => acc + item.monthly, 0);
  const saving = savingRows.reduce((acc, item) => acc + item.monthly, 0);

  return {
    rows,
    savingRows,
    income,
    expense,
    saving,
    left: income - expense - saving,
  };
}

export const goalUsesTarget = (_category: GoalCategory): boolean => true;

export const goalUsesTargetDate = (category: GoalCategory): boolean =>
  category === "Sparemål" || category === "Buffer";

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
  const usesTarget = goalUsesTarget(goal.category);
  const hasTarget = goal.target > 0;
  const pct = hasTarget ? Math.round((goal.saved / goal.target) * 100) : 0;
  const remaining = Math.max(0, goal.target - goal.saved);
  const months =
    usesTarget && hasTarget && remaining > 0 && goal.monthly > 0
      ? Math.ceil(remaining / goal.monthly)
      : null;

  const forecast = !usesTarget
    ? goal.category === "Pensjon"
      ? "Langsiktig pensjonssparing uten krav om måloppnåelse"
      : `Fast ${goal.category.toLowerCase()}sparing uten krav om måloppnåelse`
    : !hasTarget
      ? "Legg inn et målbeløp for å se prognose"
      : remaining <= 0
        ? "Målet er nådd"
        : months !== null
          ? `Ca. ${durationText(months)} igjen med dagens sparing`
          : "Legg inn fast månedlig sparing for å se prognose";

  const targetDate = parseDate(goal.targetDate);
  const monthsToDate = targetDate
    ? Math.max(
        0,
        (targetDate.getFullYear() - now.getFullYear()) * 12 +
          (targetDate.getMonth() - now.getMonth()) +
          (targetDate.getDate() > now.getDate() ? 1 : 0),
      )
    : 0;

  const requiredMonthly =
    usesTarget && hasTarget && remaining > 0 && monthsToDate > 0
      ? Math.ceil(remaining / monthsToDate)
      : null;

  const planText =
    !usesTarget || !hasTarget || !targetDate
      ? ""
      : remaining <= 0
        ? "Målbeløpet er allerede nådd."
        : monthsToDate <= 0
          ? "Måldatoen er passert."
          : requiredMonthly !== null
            ? goal.monthly >= requiredMonthly
              ? `Du ligger i rute. Minst ca. ${kr(requiredMonthly)}/mnd trengs frem til måldatoen.`
              : `For å nå målet innen måldatoen bør du spare ca. ${kr(requiredMonthly)}/mnd. Det er ca. ${kr(requiredMonthly - goal.monthly)}/mnd mer enn dagens sparing.`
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
