import type { GoalCategory, Period } from "../types";

export type ImportSourceKind = "excel" | "csv" | "paste" | "pdf" | "image";

export type ImportTargetKind =
  | "income"
  | "expense"
  | "insurance"
  | "subscription"
  | "goal";

export type ImportConfidence = "high" | "medium" | "low";

export type ImportSkippedReason =
  | "summary"
  | "empty"
  | "header"
  | "no_amount"
  | "transfer";

export type ImportDraftItem = {
  id: string;
  name: string;
  amount: number;
  period: Period;
  monthly: number;
  targetKind: ImportTargetKind;
  /**
   * Canonical Overs group/category:
   * - income: INCOME_TYPES group (e.g. "Arbeid")
   * - expense: EXPENSE_TYPES group (e.g. "Bolig")
   * - insurance: provider name (e.g. "Gjensidige") or ""
   * - subscription: SUBSCRIPTION_TYPES group (e.g. "TV og strømming")
   * - goal: GoalCategory (e.g. "Sparemål", "Buffer", "Fond")
   */
  category: string;
  /** Optional specific label / sub-type (e.g. "Lønn", "Strøm / nettleie"). */
  origin?: string;
  note?: string;
  date?: string;
  monthKey?: string;
  confidence: ImportConfidence;
  duplicateOf?: string;
  selected: boolean;
  sourceRow?: number;
};

export type ImportSkippedRow = {
  rowNumber: number;
  text: string;
  reason: ImportSkippedReason;
};

export type ImportSheetInfo = {
  name: string;
  rowCount: number;
};

export type ImportParseWarning =
  | "multi_month_averaged"
  | "truncated_rows"
  | "empty_sheet";

export type ImportParseResult = {
  source: ImportSourceKind;
  fileName?: string;
  sheets: ImportSheetInfo[];
  selectedSheet?: string;
  items: ImportDraftItem[];
  skippedRows: ImportSkippedRow[];
  warnings: ImportParseWarning[];
};

export const IMPORT_GOAL_CATEGORIES: GoalCategory[] = [
  "Sparemål",
  "Buffer",
  "Sparekonto",
  "Fond",
  "Aksjer",
  "Pensjon",
];
