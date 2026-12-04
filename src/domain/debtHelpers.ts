import type { BudgetItem } from "./types";
import { normalizeSearchText } from "./formatters";

const DEBT_ITEM_KEYWORDS = [
  "boliglan",
  "billan",
  "studielan",
  "forbrukslan",
  "kredittkort",
  "bedriftslan",
  "kassekreditt",
  "rammelan",
  "mellomfinansiering",
  "hyttelan",
  "batlan",
  "annen gjeld",
  "mortgage",
  "bridge loan",
  "student loan",
  "car loan",
  "consumer loan",
  "business loan",
  "credit card",
  "other debt",
  "loan",
];

/**
 * Returns true when an expense item represents a loan or debt obligation
 * that should be grouped under "Lån og gjeld" on the budget screen.
 */
export function isDebtOrLoanItem(
  item: Pick<BudgetItem, "name" | "category" | "interest" | "principal">,
): boolean {
  if (item.category === "Gjeld") return true;
  if ((item.interest ?? 0) > 0 || (item.principal ?? 0) > 0) return true;
  const norm = normalizeSearchText(item.name || "");
  if (!norm) return false;
  return DEBT_ITEM_KEYWORDS.some((kw) => norm.includes(kw));
}

/**
 * Returns true when an expense entry supports splitting into interest (renter)
 * and principal (avdrag) in the expense form.
 */
export function isLoanSplitCapable(
  name: string,
  category?: string | null,
): boolean {
  const norm = normalizeSearchText(name || "");
  if (
    norm === "renter og gebyrer" ||
    norm === "interest and fees" ||
    norm === "leasing"
  ) {
    return false;
  }
  if (category === "Gjeld") return true;
  if (!norm) return false;
  return DEBT_ITEM_KEYWORDS.some((kw) => norm.includes(kw));
}

/**
 * Returns true for primary mortgage / business loans where interest + principal
 * split fields should be shown immediately by default.
 */
export function isDefaultLoanSplitName(
  name: string,
  isBusiness = false,
): boolean {
  const norm = normalizeSearchText(name || "");
  return isBusiness
    ? norm === "bedriftslan" || norm === "business loan"
    : norm === "boliglan" || norm === "mortgage";
}

export type DebtItemSplit = {
  total: number;
  interest: number;
  principal: number;
  unsplit: number;
  hasSplit: boolean;
};

/**
 * Computes interest (renteutgift) vs. principal (avdrag / formuesbygging)
 * for a debt item scaled to period (month/annual) and active person share.
 */
export function getDebtItemSplit(
  item: Pick<
    BudgetItem,
    "monthly" | "interest" | "principal" | "registeredPeriod"
  >,
  annual = false,
  shareRatio = 1,
): DebtItemSplit {
  const mult = item.registeredPeriod === "once" ? 1 : annual ? 12 : 1;
  const total = item.monthly * mult * shareRatio;
  const rawInterest = Math.max(0, item.interest ?? 0);
  const rawPrincipal = Math.max(0, item.principal ?? 0);
  const rawSum = rawInterest + rawPrincipal;

  if (rawSum > 0) {
    const interest = total * (rawInterest / rawSum);
    const principal = total - interest;
    return {
      total,
      interest,
      principal,
      unsplit: 0,
      hasSplit: true,
    };
  }

  return {
    total,
    interest: 0,
    principal: 0,
    unsplit: total,
    hasSplit: false,
  };
}
