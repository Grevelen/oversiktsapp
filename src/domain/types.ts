import type { ComponentProps } from "react";
import type { Ionicons } from "@expo/vector-icons";

export type Icon = ComponentProps<typeof Ionicons>["name"];

export type Tab =
  | "Oversikt"
  | "Budsjett"
  | "Forsikringer"
  | "Abonnement"
  | "Sparing";

export type GoalCategory =
  | "Sparemål"
  | "Buffer"
  | "Fond"
  | "Aksjer"
  | "Pensjon";

export type FormKind =
  | "insurance"
  | "subscription"
  | "goal"
  | "income"
  | "expense"
  | null;

export type InsuredValueUnit = "kr" | "G";

export type Period = "month" | "quarter" | "year";

export type SortMode =
  | "cost-desc"
  | "cost-asc"
  | "category-asc"
  | "category-desc";

export type CloudSyncStatus =
  | "off"
  | "loading"
  | "uploading"
  | "synced"
  | "error";

export type Insurance = {
  id: string;
  type: string;
  provider: string;
  monthly: number;
  coverage: string;
  renewal: string;
  registeredAmount?: number;
  registeredPeriod?: Period;
  bonus?: string;
  coverageType?: string;
  insuredValue?: string;
  insuredValueUnit?: InsuredValueUnit;
  deductible?: string;
  startDate?: string;
  expiryDate?: string;
  note?: string;
};

export type Subscription = {
  id: string;
  name: string;
  category: string;
  monthly: number;
  renewal: string;
  registeredAmount?: number;
  registeredPeriod?: Period;
  note?: string;
};

export type Goal = {
  id: string;
  name: string;
  target: number;
  saved: number;
  targetDate: string;
  category: GoalCategory;
  monthly: number;
  imageUri?: string;
};

export type BudgetItem = {
  id: string;
  name: string;
  monthly: number;
  category: string;
  origin?: string;
  interest?: number;
  principal?: number;
  registeredAmount?: number;
  registeredPeriod?: Period;
  note?: string;
};

export type AppData = {
  dataVersion: number;
  insurance: Insurance[];
  subscriptions: Subscription[];
  goals: Goal[];
  incomes: BudgetItem[];
  expenses: BudgetItem[];
  dismissedInsights?: string[];
  skippedSetup?: string[];
  onboardingComplete?: boolean;
};

export type BudgetRow = BudgetItem & {
  source: "income" | "manual" | "insurance" | "subscription" | "saving";
  sourceId?: string;
};

export type BudgetSummary = {
  rows: BudgetRow[];
  savingRows: BudgetRow[];
  income: number;
  expense: number;
  saving: number;
  left: number;
};

export type InsightKind = "action" | "observation" | "positive";

export type Insight = {
  id: string;
  title: string;
  detail: string;
  icon: Icon;
  target: Tab;
  kind: InsightKind;
  priority: number;
  reason: string;
};
