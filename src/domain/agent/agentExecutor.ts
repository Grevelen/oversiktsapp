import type {
  AppData,
  BudgetItem,
  Goal,
  GoalCategory,
  Insurance,
  PersonFilter,
  Subscription,
} from "../types";
import { GOAL_CATEGORIES } from "../catalogs";
import { calculateBudget } from "../budgetEngine";
import { periodToMonthly, toMonthKey, uid } from "../formatters";
import { pruneItemGroupsAndOrders } from "../groupingEngine";
import { upsertBalanceSnapshot } from "../savingsHistoryEngine";
import type {
  AgentBudgetNumbers,
  AgentOperation,
  AgentSimulationImpact,
} from "./agentTypes";

const VALID_GOAL_CATEGORIES = new Set<GoalCategory>(GOAL_CATEGORIES);

function normalizeGoalCategory(category?: string): GoalCategory {
  if (category && VALID_GOAL_CATEGORIES.has(category as GoalCategory)) {
    return category as GoalCategory;
  }
  return "Sparemål";
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export type AgentApplyResult = {
  data: AppData;
  appliedCount: number;
};

/**
 * Deterministically applies a validated list of AgentOperations to an AppData
 * snapshot without mutating the input object.
 */
export function applyAgentOperations(
  current: AppData,
  operations: AgentOperation[],
  activeMonthKey: string = toMonthKey(),
): AgentApplyResult {
  if (operations.length === 0) {
    return { data: current, appliedCount: 0 };
  }

  let incomes: BudgetItem[] = [...current.incomes];
  let expenses: BudgetItem[] = [...current.expenses];
  let insurance: Insurance[] = [...current.insurance];
  let subscriptions: Subscription[] = [...current.subscriptions];
  let goals: Goal[] = [...current.goals];
  let appliedCount = 0;
  let removedAny = false;

  for (const op of operations) {
    if (op.kind === "add_item") {
      const cleanName = op.name.trim();
      if (!cleanName || !Number.isFinite(op.amount) || op.amount <= 0) {
        continue;
      }
      const monthly = roundMoney(periodToMonthly(op.amount, op.period));
      const splits = op.splits && op.splits.length > 0 ? op.splits : undefined;

      if (op.scope === "income") {
        incomes.push({
          id: uid("inc"),
          name: cleanName,
          monthly,
          category: op.category || "Annet",
          origin: op.origin,
          registeredAmount: op.amount,
          registeredPeriod: op.period,
          monthKey: op.period === "once" ? op.monthKey || activeMonthKey : undefined,
          note: op.note,
          splits,
        });
        appliedCount += 1;
      } else if (op.scope === "expense") {
        expenses.push({
          id: uid("ex"),
          name: cleanName,
          monthly,
          category: op.category || "Annet",
          origin: op.origin,
          registeredAmount: op.amount,
          registeredPeriod: op.period,
          monthKey: op.period === "once" ? op.monthKey || activeMonthKey : undefined,
          note: op.note,
          splits,
        });
        appliedCount += 1;
      } else if (op.scope === "insurance") {
        insurance.push({
          id: uid("i"),
          type: op.origin || cleanName,
          provider: op.provider || op.category || "Ikke registrert",
          monthly,
          registeredAmount: op.amount,
          registeredPeriod: op.period === "once" ? "month" : op.period,
          coverage: "",
          renewal: "",
          note: op.note,
          splits,
        });
        appliedCount += 1;
      } else if (op.scope === "subscription") {
        subscriptions.push({
          id: uid("s"),
          name: cleanName,
          category: op.category || "Annet",
          monthly,
          renewal: "",
          registeredAmount: op.amount,
          registeredPeriod: op.period === "once" ? "month" : op.period,
          note: op.note,
          splits,
        });
        appliedCount += 1;
      } else if (op.scope === "goal") {
        goals.push({
          id: uid("g"),
          name: cleanName,
          target: op.target ?? Math.max(Math.round(monthly * 12), 0),
          saved: op.saved ?? 0,
          targetDate: "",
          category: normalizeGoalCategory(op.category),
          monthly,
          splits,
        });
        appliedCount += 1;
      }
      continue;
    }

    if (op.kind === "update_item") {
      if (!Number.isFinite(op.nextAmount) || op.nextAmount < 0) continue;
      const nextMonthly = roundMoney(periodToMonthly(op.nextAmount, op.nextPeriod));
      const patchSplits =
        op.nextSplits && op.nextSplits.length > 0 ? { splits: op.nextSplits } : {};

      if (op.scope === "income") {
        let hit = false;
        incomes = incomes.map((item) => {
          if (item.id !== op.targetId) return item;
          hit = true;
          return {
            ...item,
            monthly: nextMonthly,
            registeredAmount: op.nextAmount,
            registeredPeriod: op.nextPeriod,
            ...patchSplits,
          };
        });
        if (hit) appliedCount += 1;
      } else if (op.scope === "expense") {
        let hit = false;
        expenses = expenses.map((item) => {
          if (item.id !== op.targetId) return item;
          hit = true;
          return {
            ...item,
            monthly: nextMonthly,
            registeredAmount: op.nextAmount,
            registeredPeriod: op.nextPeriod,
            ...patchSplits,
          };
        });
        if (hit) appliedCount += 1;
      } else if (op.scope === "insurance") {
        let hit = false;
        insurance = insurance.map((item) => {
          if (item.id !== op.targetId) return item;
          hit = true;
          return {
            ...item,
            monthly: nextMonthly,
            registeredAmount: op.nextAmount,
            registeredPeriod: op.nextPeriod === "once" ? "month" : op.nextPeriod,
            ...patchSplits,
          };
        });
        if (hit) appliedCount += 1;
      } else if (op.scope === "subscription") {
        let hit = false;
        subscriptions = subscriptions.map((item) => {
          if (item.id !== op.targetId) return item;
          hit = true;
          return {
            ...item,
            monthly: nextMonthly,
            registeredAmount: op.nextAmount,
            registeredPeriod: op.nextPeriod === "once" ? "month" : op.nextPeriod,
            ...patchSplits,
          };
        });
        if (hit) appliedCount += 1;
      } else if (op.scope === "goal") {
        let hit = false;
        goals = goals.map((item) => {
          if (item.id !== op.targetId) return item;
          hit = true;
          return {
            ...item,
            monthly: nextMonthly,
            ...(nextMonthly > 0 ? { holdingOnly: undefined } : {}),
            ...patchSplits,
          };
        });
        if (hit) appliedCount += 1;
      }
      continue;
    }

    if (op.kind === "remove_item") {
      if (op.scope === "income") {
        const before = incomes.length;
        incomes = incomes.filter((item) => item.id !== op.targetId);
        if (incomes.length < before) {
          appliedCount += 1;
          removedAny = true;
        }
      } else if (op.scope === "expense") {
        const before = expenses.length;
        expenses = expenses.filter((item) => item.id !== op.targetId);
        if (expenses.length < before) {
          appliedCount += 1;
          removedAny = true;
        }
      } else if (op.scope === "insurance") {
        const before = insurance.length;
        insurance = insurance.filter((item) => item.id !== op.targetId);
        if (insurance.length < before) {
          appliedCount += 1;
          removedAny = true;
        }
      } else if (op.scope === "subscription") {
        const before = subscriptions.length;
        subscriptions = subscriptions.filter((item) => item.id !== op.targetId);
        if (subscriptions.length < before) {
          appliedCount += 1;
          removedAny = true;
        }
      } else if (op.scope === "goal") {
        const before = goals.length;
        goals = goals.filter((item) => item.id !== op.targetId);
        if (goals.length < before) {
          appliedCount += 1;
          removedAny = true;
        }
      }
      continue;
    }

    if (op.kind === "record_goal_balance") {
      if (!Number.isFinite(op.nextSaved) || op.nextSaved < 0) continue;
      let hit = false;
      goals = goals.map((goal) => {
        if (goal.id !== op.goalId) return goal;
        hit = true;
        const { history, latestSaved } = upsertBalanceSnapshot(
          goal.balanceHistory,
          { date: op.date, amount: op.nextSaved },
        );
        return {
          ...goal,
          saved: latestSaved,
          balanceHistory: history,
        };
      });
      if (hit) appliedCount += 1;
    }
  }

  let nextData: AppData = {
    ...current,
    incomes,
    expenses,
    insurance,
    subscriptions,
    goals,
  };

  if (removedAny) {
    nextData = pruneItemGroupsAndOrders(nextData);
  }

  return { data: nextData, appliedCount };
}

function extractNumbers(
  data: AppData,
  activeMonthKey: string,
  personFilter: PersonFilter,
): AgentBudgetNumbers {
  const summary = calculateBudget(data, activeMonthKey, personFilter);
  return {
    income: Math.round(summary.income),
    expense: Math.round(summary.expense),
    saving: Math.round(summary.saving),
    left: Math.round(summary.left),
    annualLeft: Math.round(summary.annual.left),
  };
}

/**
 * Pure what-if simulator: computes exact monthly and annual before/after impact
 * of a set of proposed operations using the canonical calculateBudget engine.
 */
export function simulateAgentOperations(
  current: AppData,
  operations: AgentOperation[],
  activeMonthKey: string = toMonthKey(),
  personFilter: PersonFilter = "all",
): AgentSimulationImpact {
  const before = extractNumbers(current, activeMonthKey, personFilter);
  const { data: simulated } = applyAgentOperations(
    current,
    operations,
    activeMonthKey,
  );
  const after = extractNumbers(simulated, activeMonthKey, personFilter);
  return {
    before,
    after,
    deltaMonthlyLeft: after.left - before.left,
    deltaAnnualLeft: after.annualLeft - before.annualLeft,
  };
}
