import type { ComponentProps } from "react";
import type { Ionicons } from "@expo/vector-icons";

export type Icon = ComponentProps<typeof Ionicons>["name"];

export type Tab =
  | "Oversikt"
  | "Budsjett"
  | "Resultat"
  | "Inntekter"
  | "Avtaler"
  | "Likviditet"
  | "Forsikringer"
  | "Abonnement"
  | "Sparing";

export type GoalCategory =
  | "Sparemål"
  | "Buffer"
  | "Sparekonto"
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

export type Period = "month" | "quarter" | "year" | "once";

export type CurrencyCode = "NOK" | "SEK" | "DKK" | "EUR" | "USD" | "GBP";

export type AppLocale = "nb" | "en";

export type BudgetType = "personal" | "business";

export type OverviewCardId =
  // Personal
  | "weekly-safe-spend"
  | "money-leaks"
  | "goals-on-track"
  | "expense-split"
  | "loan-breakdown"
  | "fixed-baseline"
  | "insurance-subs"
  // Business
  | "business-result"
  | "break-even-runway"
  | "owner-payout"
  | "state-money"
  | "departments"
  | "software-saas"
  | "payroll-cogs"
  // Shared optional
  | "upcoming-renewals";

export type SortMode =
  | "cost-desc"
  | "cost-asc"
  | "category-asc"
  | "category-desc"
  | "person-asc"
  | "custom";

export type ItemGroupScope =
  | "insurance"
  | "subscription"
  | "goal"
  | "income"
  | "expense";

export type ItemGroup = {
  id: string;
  scope: ItemGroupScope;
  name: string;
  /** Optional custom icon chosen for this linked group. */
  icon?: Icon;
  /** Ordered list of item IDs belonging to this linked group. */
  itemIds: string[];
};

export type CustomSortOrders = Partial<Record<ItemGroupScope, string[]>>;

export type PreferredSortModes = Partial<Record<ItemGroupScope, SortMode>>;

export type PersonFilterBucket = "shared" | string;

export type PersonFilter = "all" | PersonFilterBucket[];

export type ActiveWorkspace =
  | { kind: "personal" }
  | { kind: "local"; localId: string; name: string }
  | { kind: "household"; householdId: string; name: string };

export type CloudSyncStatus =
  | "off"
  | "loading"
  | "uploading"
  | "synced"
  | "error";

export type PersonKind = "person" | "department";

export type Person = {
  id: string;
  name: string;
  color: string;
  kind?: PersonKind;
  linkedUserId?: string;
};

export type PersonSplit = {
  personId: string;
  /** Percentage share (0-100). All splits on an item sum to 100. */
  share: number;
};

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
  splits?: PersonSplit[];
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
  splits?: PersonSplit[];
};

export type BalanceSnapshot = {
  id: string;
  /** dd.mm.yyyy date when this balance was recorded. */
  date: string;
  /** Total balance at this date. */
  amount: number;
};

export type Goal = {
  id: string;
  name: string;
  target: number;
  saved: number;
  targetDate: string;
  category: GoalCategory;
  /** Optional sub-type chosen under category (e.g. "Enkeltaksje", "Globalt indeksfond"). */
  subType?: string;
  /** Marks an entry recorded strictly as an existing holding without an active monthly plan. */
  holdingOnly?: boolean;
  monthly: number;
  imageUri?: string;
  balanceHistory?: BalanceSnapshot[];
  splits?: PersonSplit[];
};

export type BudgetItem = {
  id: string;
  name: string;
  monthly: number;
  category: string;
  origin?: string;
  interest?: number;
  principal?: number;
  /** Optional gross amount (in registeredPeriod) used to derive net income. */
  grossAmount?: number;
  /** Optional tax percentage (0-100) used to derive net income from grossAmount. */
  taxRate?: number;
  registeredAmount?: number;
  registeredPeriod?: Period;
  monthKey?: string;
  date?: string;
  ownerUserId?: string;
  note?: string;
  splits?: PersonSplit[];
};

export type CustomCategoryKind =
  | "income"
  | "expense"
  | "insurance"
  | "subscription";

export type CustomCategories = {
  income: string[];
  expense: string[];
  insurance: string[];
  subscription: string[];
};

export type AppData = {
  dataVersion: number;
  currency?: CurrencyCode;
  locale?: AppLocale;
  /** Optional custom name for the local budget when signed out. */
  budgetName?: string;
  /** Distinguishes personal/family budgets from business budgets. Defaults to "personal". */
  budgetType?: BudgetType;
  /** Set on legacy personal user_data once migrated to a regular budget. */
  migratedToHouseholdId?: string;
  people: Person[];
  insurance: Insurance[];
  subscriptions: Subscription[];
  goals: Goal[];
  incomes: BudgetItem[];
  expenses: BudgetItem[];
  customCategories?: CustomCategories;
  itemGroups?: ItemGroup[];
  customSortOrders?: CustomSortOrders;
  sortPreferences?: PreferredSortModes;
  /** User-selected & ordered overview sheets per budget type. */
  overviewCards?: Partial<Record<BudgetType, OverviewCardId[]>>;
  dismissedInsights?: string[];
  skippedSetup?: string[];
  onboardingComplete?: boolean;
};

export type BudgetRow = BudgetItem & {
  source: "income" | "manual" | "insurance" | "subscription" | "saving";
  sourceId?: string;
  isOneTime?: boolean;
  /** Effective percentage (0..100) applied under the active PersonFilter; defaults to 100. */
  filterShare?: number;
};

export type BudgetDebtBreakdown = {
  /** Total cash outflow to loans & debt (interest + principal + unsplit). */
  total: number;
  /** Recorded interest portion (renteutgift / real cost). */
  interest: number;
  /** Recorded principal repayment (avdrag / formuesbygging). */
  principal: number;
  /** Debt payments without an explicit interest/principal split yet. */
  unsplit: number;
  /** Non-debt operating/living expenses (expense - total). */
  operatingExpense: number;
  /** True economic cost: operatingExpense + interest + unsplit. */
  realCost: number;
};

export type BudgetPeriodTotals = {
  income: number;
  expense: number;
  saving: number;
  left: number;
  debt: BudgetDebtBreakdown;
};

export type BudgetSummary = BudgetPeriodTotals & {
  monthKey: string;
  year: number;
  rows: BudgetRow[];
  annualRows: BudgetRow[];
  operatingRows: BudgetRow[];
  annualOperatingRows: BudgetRow[];
  debtRows: BudgetRow[];
  annualDebtRows: BudgetRow[];
  savingRows: BudgetRow[];
  recurringIncome: number;
  oneTimeIncome: number;
  recurringExpense: number;
  oneTimeExpense: number;
  annual: BudgetPeriodTotals;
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
