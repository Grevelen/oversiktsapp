import type { Period, PersonSplit } from "../types";

export type AgentTargetScope =
  | "income"
  | "expense"
  | "insurance"
  | "subscription"
  | "goal";

export type AgentAddItemOp = {
  id: string;
  kind: "add_item";
  scope: AgentTargetScope;
  name: string;
  amount: number;
  period: Period;
  category: string;
  origin?: string;
  provider?: string;
  target?: number;
  saved?: number;
  splits?: PersonSplit[];
  note?: string;
  monthKey?: string;
};

export type AgentUpdateItemOp = {
  id: string;
  kind: "update_item";
  scope: AgentTargetScope;
  targetId: string;
  targetName: string;
  previousMonthly: number;
  nextAmount: number;
  nextPeriod: Period;
  nextSplits?: PersonSplit[];
};

export type AgentRemoveItemOp = {
  id: string;
  kind: "remove_item";
  scope: AgentTargetScope;
  targetId: string;
  targetName: string;
  previousMonthly: number;
};

export type AgentRecordGoalBalanceOp = {
  id: string;
  kind: "record_goal_balance";
  goalId: string;
  goalName: string;
  previousSaved: number;
  nextSaved: number;
  date: string;
};

export type AgentOperation =
  | AgentAddItemOp
  | AgentUpdateItemOp
  | AgentRemoveItemOp
  | AgentRecordGoalBalanceOp;

export type AgentBudgetNumbers = {
  income: number;
  expense: number;
  saving: number;
  left: number;
  annualLeft: number;
};

export type AgentSimulationImpact = {
  before: AgentBudgetNumbers;
  after: AgentBudgetNumbers;
  deltaMonthlyLeft: number;
  deltaAnnualLeft: number;
};

export type AgentChangeSet = {
  id: string;
  sourceInput: string;
  mode: "propose" | "simulate";
  operations: AgentOperation[];
  impact: AgentSimulationImpact;
  warnings: string[];
};

export type AgentMetricTone = "neutral" | "positive" | "negative" | "saving";

export type AgentQueryMetric = {
  label: string;
  value: string;
  tone?: AgentMetricTone;
};

export type AgentQueryResult = {
  headline: string;
  detail: string;
  metrics: AgentQueryMetric[];
  simulation?: AgentSimulationImpact;
  nonAdvisoryNotice?: boolean;
};

export type AgentTurnResult =
  | {
      kind: "proposal";
      summary: string;
      changeSet: AgentChangeSet;
    }
  | {
      kind: "query";
      query: AgentQueryResult;
      optionalProposal?: AgentChangeSet;
    }
  | {
      kind: "unrecognized";
      message: string;
      examples: string[];
    };
