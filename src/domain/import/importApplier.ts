import type {
  AppData,
  BudgetItem,
  Goal,
  GoalCategory,
  Insurance,
  Subscription,
} from "../types";
import { GOAL_CATEGORIES } from "../catalogs";
import { periodToMonthly, toMonthKey, uid } from "../formatters";
import type { ImportDraftItem } from "./importTypes";

const VALID_GOAL_CATEGORIES = new Set<GoalCategory>(GOAL_CATEGORIES);

function normalizeGoalCategory(category: string): GoalCategory {
  return VALID_GOAL_CATEGORIES.has(category as GoalCategory)
    ? (category as GoalCategory)
    : "Sparemål";
}

export type ImportApplySummary = {
  data: AppData;
  addedCount: number;
  counts: {
    income: number;
    expense: number;
    insurance: number;
    subscription: number;
    goal: number;
  };
};

export function applyImportedItems(
  current: AppData,
  drafts: ImportDraftItem[],
  activeMonthKey: string = toMonthKey(),
): ImportApplySummary {
  const approved = drafts.filter(
    (item) => item.selected && item.name.trim().length > 0 && item.amount > 0,
  );

  if (approved.length === 0) {
    return {
      data: current,
      addedCount: 0,
      counts: { income: 0, expense: 0, insurance: 0, subscription: 0, goal: 0 },
    };
  }

  const newIncomes: BudgetItem[] = [];
  const newExpenses: BudgetItem[] = [];
  const newInsurance: Insurance[] = [];
  const newSubscriptions: Subscription[] = [];
  const newGoals: Goal[] = [];

  for (const item of approved) {
    const cleanName = item.name.trim();
    const monthly =
      Math.round(periodToMonthly(item.amount, item.period) * 100) / 100;

    if (item.targetKind === "income") {
      newIncomes.push({
        id: uid("inc"),
        name: cleanName,
        monthly,
        category: item.category || "Annet",
        origin: item.origin,
        registeredAmount: item.amount,
        registeredPeriod: item.period,
        monthKey:
          item.period === "once"
            ? item.monthKey || activeMonthKey
            : undefined,
        date: item.period === "once" ? item.date : undefined,
        note: item.note,
      });
    } else if (item.targetKind === "expense") {
      newExpenses.push({
        id: uid("ex"),
        name: cleanName,
        monthly,
        category: item.category || "Annet",
        origin: item.origin,
        registeredAmount: item.amount,
        registeredPeriod: item.period,
        monthKey:
          item.period === "once"
            ? item.monthKey || activeMonthKey
            : undefined,
        date: item.period === "once" ? item.date : undefined,
        note: item.note,
      });
    } else if (item.targetKind === "insurance") {
      newInsurance.push({
        id: uid("i"),
        type: item.origin || cleanName,
        provider: item.category || "Ikke registrert",
        monthly,
        registeredAmount: item.amount,
        registeredPeriod: item.period === "once" ? "month" : item.period,
        coverage: "",
        renewal: "",
        note: item.note,
      });
    } else if (item.targetKind === "subscription") {
      newSubscriptions.push({
        id: uid("s"),
        name: cleanName,
        category: item.category || "Annet",
        monthly,
        renewal: "",
        registeredAmount: item.amount,
        registeredPeriod: item.period === "once" ? "month" : item.period,
        note: item.note,
      });
    } else if (item.targetKind === "goal") {
      newGoals.push({
        id: uid("g"),
        name: cleanName,
        target: Math.max(Math.round(monthly * 12), 0),
        saved: 0,
        targetDate: "",
        category: normalizeGoalCategory(item.category),
        monthly,
      });
    }
  }

  return {
    data: {
      ...current,
      incomes: [...current.incomes, ...newIncomes],
      expenses: [...current.expenses, ...newExpenses],
      insurance: [...current.insurance, ...newInsurance],
      subscriptions: [...current.subscriptions, ...newSubscriptions],
      goals: [...current.goals, ...newGoals],
    },
    addedCount: approved.length,
    counts: {
      income: newIncomes.length,
      expense: newExpenses.length,
      insurance: newInsurance.length,
      subscription: newSubscriptions.length,
      goal: newGoals.length,
    },
  };
}
