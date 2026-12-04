import type { AppData, AppLocale, Person, PersonSplit } from "./types";
import { periodLabel } from "./formatters";
import { formatSplitsSummary } from "./peopleEngine";
import { translateCategory, translateGoalCategory } from "../i18n/translations";

export type ExportBudgetEntry = {
  id: string;
  name: string;
  storage: "local" | "cloud";
  role: "owner" | "member" | "local";
  data: AppData;
};

export type JsonExportPayload = {
  exportedAt: string;
  account: { name: string; email: string | null } | null;
  activeBudgetId?: string;
  data: AppData;
  budgets?: ExportBudgetEntry[];
};

export function buildJsonExportPayload({
  exportedAt = new Date().toISOString(),
  account,
  activeBudgetId,
  activeData,
  budgets,
}: {
  exportedAt?: string;
  account: { name: string; email: string | null } | null;
  activeBudgetId?: string;
  activeData: AppData;
  budgets?: ExportBudgetEntry[];
}): JsonExportPayload {
  return {
    exportedAt,
    account,
    ...(activeBudgetId ? { activeBudgetId } : {}),
    data: activeData,
    ...(budgets && budgets.length > 0 ? { budgets } : {}),
  };
}

/**
 * Escapes a single CSV cell safely, including spreadsheet formula-injection
 * protection for text cells starting with =, +, -, @, tab, or CR.
 */
export function escapeCsvCell(
  raw: string | number | null | undefined,
  delimiter: string,
): string {
  if (raw === null || raw === undefined) return "";
  const isNumber = typeof raw === "number";
  let text = isNumber ? (Number.isFinite(raw) ? String(raw) : "") : String(raw);
  if (!isNumber && text.length > 0 && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  const needsQuotes =
    text.includes(delimiter) ||
    text.includes('"') ||
    text.includes("\n") ||
    text.includes("\r");
  if (!needsQuotes) return text;
  return `"${text.replace(/"/g, '""')}"`;
}

function ownerText(
  splits: PersonSplit[] | undefined,
  people: Person[],
  locale: AppLocale,
): string {
  const summary = formatSplitsSummary(splits, people);
  if (summary) return summary;
  return locale === "en" ? "Shared" : "Felles";
}

function formatNum(value: number, locale: AppLocale): string {
  const rounded = Math.round(value * 100) / 100;
  const str = String(rounded);
  return locale === "nb" ? str.replace(".", ",") : str;
}

/**
 * Generates an Excel/Numbers-ready CSV string (with UTF-8 BOM) for a single budget.
 */
export function buildCsvExport(
  data: AppData,
  budgetName: string,
  locale: AppLocale = data.locale === "en" ? "en" : "nb",
): string {
  const isEn = locale === "en";
  const delimiter = isEn ? "," : ";";
  const currency = data.currency || "NOK";

  const headers = isEn
    ? [
        "Budget",
        "Type",
        "Category",
        "Name",
        "Monthly amount",
        "Recorded amount",
        "Period",
        "Currency",
        "Assigned to",
        "Provider / Source",
        "Date / Renewal",
        "Note",
      ]
    : [
        "Budsjett",
        "Type",
        "Kategori",
        "Navn",
        "Beløp per måned",
        "Registrert beløp",
        "Periode",
        "Valuta",
        "Tilknyttet",
        "Leverandør / Kilde",
        "Dato / Fornyelse",
        "Notat",
      ];

  const rows: (string | number)[][] = [headers];
  const pushRow = (row: (string | number)[]) => rows.push(row);

  for (const item of data.incomes) {
    pushRow([
      budgetName,
      isEn ? "Income" : "Inntekt",
      translateCategory(item.category, locale),
      translateCategory(item.name, locale),
      formatNum(item.monthly, locale),
      formatNum(item.registeredAmount ?? item.monthly, locale),
      periodLabel(item.registeredPeriod ?? "month", locale),
      currency,
      ownerText(item.splits, data.people, locale),
      item.origin || "",
      item.date || item.monthKey || "",
      item.note || "",
    ]);
  }

  for (const item of data.expenses) {
    pushRow([
      budgetName,
      isEn ? "Expense" : "Utgift",
      translateCategory(item.category, locale),
      translateCategory(item.name, locale),
      formatNum(item.monthly, locale),
      formatNum(item.registeredAmount ?? item.monthly, locale),
      periodLabel(item.registeredPeriod ?? "month", locale),
      currency,
      ownerText(item.splits, data.people, locale),
      item.origin || "",
      item.date || item.monthKey || "",
      item.note || "",
    ]);
  }

  for (const item of data.insurance) {
    const noteParts = [
      item.coverage || item.coverageType || "",
      item.deductible
        ? `${isEn ? "Deductible" : "Egenandel"}: ${item.deductible}`
        : "",
      item.note || "",
    ].filter(Boolean);
    pushRow([
      budgetName,
      isEn ? "Insurance" : "Forsikring",
      isEn ? "Insurance" : "Forsikringer",
      translateCategory(item.type, locale),
      formatNum(item.monthly, locale),
      formatNum(item.registeredAmount ?? item.monthly, locale),
      periodLabel(item.registeredPeriod ?? "month", locale),
      currency,
      ownerText(item.splits, data.people, locale),
      item.provider === "Ikke registrert" ? "" : item.provider || "",
      item.expiryDate || item.renewal || "",
      noteParts.join(" · "),
    ]);
  }

  for (const item of data.subscriptions) {
    pushRow([
      budgetName,
      isEn ? "Subscription" : "Abonnement",
      translateCategory(item.category, locale),
      translateCategory(item.name, locale),
      formatNum(item.monthly, locale),
      formatNum(item.registeredAmount ?? item.monthly, locale),
      periodLabel(item.registeredPeriod ?? "month", locale),
      currency,
      ownerText(item.splits, data.people, locale),
      "",
      item.renewal || "",
      item.note || "",
    ]);
  }

  for (const goal of data.goals) {
    const goalNotes = [
      `${isEn ? "Saved" : "Spart"}: ${formatNum(goal.saved, locale)} ${currency}`,
      goal.target > 0
        ? `${isEn ? "Target" : "Mål"}: ${formatNum(goal.target, locale)} ${currency}`
        : "",
    ].filter(Boolean);
    pushRow([
      budgetName,
      isEn ? "Savings" : "Sparing",
      translateGoalCategory(goal.category, locale),
      translateCategory(goal.name, locale),
      formatNum(goal.monthly, locale),
      formatNum(goal.monthly, locale),
      periodLabel("month", locale),
      currency,
      ownerText(goal.splits, data.people, locale),
      "",
      goal.targetDate || "",
      goalNotes.join(" · "),
    ]);
  }

  const lines = rows.map((row) =>
    row.map((cell) => escapeCsvCell(cell, delimiter)).join(delimiter),
  );
  return `\uFEFF${lines.join("\r\n")}`;
}
