import type { BalanceSnapshot, Goal } from "./types";
import { parseDate, uid } from "./formatters";

const snapshotTimestamp = (dateStr: string): number => {
  const parsed = parseDate(dateStr);
  return parsed ? parsed.getTime() : 0;
};

export function sortBalanceHistory(
  entries: BalanceSnapshot[],
): BalanceSnapshot[] {
  return [...entries].sort((a, b) => {
    const diff = snapshotTimestamp(a.date) - snapshotTimestamp(b.date);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

export function normalizeBalanceHistory(
  raw: unknown,
): BalanceSnapshot[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const byDate = new Map<string, BalanceSnapshot>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Partial<BalanceSnapshot>;
    const date = typeof entry.date === "string" ? entry.date.trim() : "";
    const amount = Number(entry.amount);
    if (!date || !parseDate(date) || !Number.isFinite(amount) || amount < 0) {
      continue;
    }
    const id =
      typeof entry.id === "string" && entry.id.trim()
        ? entry.id.trim()
        : uid("bal");
    byDate.set(date, {
      id,
      date,
      amount: Math.round(amount),
    });
  }
  if (byDate.size === 0) return undefined;
  return sortBalanceHistory([...byDate.values()]);
}

export function upsertBalanceSnapshot(
  history: BalanceSnapshot[] | undefined,
  entry: { id?: string; date: string; amount: number },
): { history: BalanceSnapshot[]; latestSaved: number } {
  const cleanDate = entry.date.trim();
  const cleanAmount = Math.max(0, Math.round(entry.amount));
  const base = normalizeBalanceHistory(history) || [];

  const filtered = base.filter(
    (x) => x.date !== cleanDate && (!entry.id || x.id !== entry.id),
  );
  const existingOnDate = base.find(
    (x) => x.date === cleanDate || (entry.id && x.id === entry.id),
  );
  const nextItem: BalanceSnapshot = {
    id: entry.id || existingOnDate?.id || uid("bal"),
    date: cleanDate,
    amount: cleanAmount,
  };

  const sorted = sortBalanceHistory([...filtered, nextItem]);
  const latestSaved = sorted[sorted.length - 1]?.amount ?? cleanAmount;
  return { history: sorted, latestSaved };
}

export function removeBalanceSnapshot(
  history: BalanceSnapshot[] | undefined,
  id: string,
  fallbackSaved: number,
): { history: BalanceSnapshot[] | undefined; latestSaved: number } {
  const base = normalizeBalanceHistory(history) || [];
  const next = base.filter((x) => x.id !== id);
  if (next.length === 0) {
    return { history: undefined, latestSaved: Math.max(0, fallbackSaved) };
  }
  return {
    history: next,
    latestSaved: next[next.length - 1].amount,
  };
}

export type BalanceTrend = {
  first: BalanceSnapshot;
  latest: BalanceSnapshot;
  delta: number;
  deltaPct: number | null;
  min: number;
  max: number;
};

export function computeBalanceTrend(
  history: BalanceSnapshot[] | undefined,
): BalanceTrend | null {
  const sorted = normalizeBalanceHistory(history);
  if (!sorted || sorted.length < 2) return null;
  const first = sorted[0];
  const latest = sorted[sorted.length - 1];
  const delta = latest.amount - first.amount;
  const deltaPct =
    first.amount > 0 ? Math.round((delta / first.amount) * 100) : null;
  let min = sorted[0].amount;
  let max = sorted[0].amount;
  for (const pt of sorted) {
    if (pt.amount < min) min = pt.amount;
    if (pt.amount > max) max = pt.amount;
  }
  return { first, latest, delta, deltaPct, min, max };
}

/**
 * Builds a combined balance timeline across multiple goals using step-forward
 * carry of each goal's most recent recorded balance as of each date.
 */
export function buildCombinedSavingsHistory(
  entries: { goal: Goal; share: number }[],
): BalanceSnapshot[] {
  const perGoal = entries
    .map(({ goal, share }) => {
      const history = normalizeBalanceHistory(goal.balanceHistory);
      if (!history || history.length === 0) return null;
      return {
        ratio: share / 100,
        history,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (perGoal.length === 0) return [];

  const dateMap = new Map<number, string>();
  for (const item of perGoal) {
    for (const snap of item.history) {
      const ts = snapshotTimestamp(snap.date);
      if (ts > 0 && !dateMap.has(ts)) {
        dateMap.set(ts, snap.date);
      }
    }
  }

  const timestamps = [...dateMap.keys()].sort((a, b) => a - b);
  if (timestamps.length < 2) return [];

  return timestamps.map((ts) => {
    const date = dateMap.get(ts)!;
    let total = 0;
    for (const item of perGoal) {
      let latestAtOrBefore: number | null = null;
      for (const snap of item.history) {
        if (snapshotTimestamp(snap.date) <= ts) {
          latestAtOrBefore = snap.amount;
        } else {
          break;
        }
      }
      if (latestAtOrBefore !== null) {
        total += latestAtOrBefore * item.ratio;
      }
    }
    return {
      id: `combined-${ts}`,
      date,
      amount: Math.round(total),
    };
  });
}

export const TAXABLE_INCOME_CATEGORIES = new Set<string>([
  // Arbeid
  "Lønn",
  "Overtid / tillegg",
  "Feriepenger",
  "Bonus",
  "Honorar",
  // Bedrift og næring
  "Salgsinntekt",
  "Fakturert oppdrag",
  "Næringsinntekt",
  // Trygd og pensjon (skattepliktige ytelser)
  "Sykepenger",
  "AAP / arbeidsavklaring",
  "Uføretrygd",
  "Dagpenger",
  "Alderspensjon",
  "AFP / tjenestepensjon",
  // Familie (skattepliktig)
  "Foreldrepenger",
  // Kapital og eiendom
  "Leieinntekt",
  "Renteinntekt",
  "Utbytte",
  "Aksje- / fondssalg",
]);

const TAXABLE_INCOME_KEYWORDS = [
  "lonn",
  "salary",
  "wage",
  "overtid",
  "overtime",
  "feriepenger",
  "holiday pay",
  "bonus",
  "honorar",
  "fee",
  "sykepenger",
  "sick pay",
  "uforetrygd",
  "disability",
  "dagpenger",
  "unemployment",
  "pensjon",
  "pension",
  "foreldrepenger",
  "parental",
  "utbytte",
  "dividend",
  "renteinntekt",
  "interest income",
  "leieinntekt",
  "rental income",
  "naringsinntekt",
  "business income",
];

const foldIncomeText = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/æ/g, "ae")
    .replace(/å/g, "a");

export function isTaxableIncomeCategory(
  canonicalCategory?: string | null,
  rawCategory?: string | null,
): boolean {
  if (canonicalCategory && TAXABLE_INCOME_CATEGORIES.has(canonicalCategory)) {
    return true;
  }
  const candidate = foldIncomeText(rawCategory || canonicalCategory || "");
  if (!candidate) return false;
  return TAXABLE_INCOME_KEYWORDS.some((kw) => candidate.includes(kw));
}

export function calculateNetFromGross(
  gross: number,
  taxRate: number,
): { net: number; taxAmount: number; clampedTaxRate: number } {
  const safeGross = Number.isFinite(gross) && gross > 0 ? gross : 0;
  const clampedTaxRate = Number.isFinite(taxRate)
    ? Math.min(100, Math.max(0, taxRate))
    : 0;
  if (safeGross <= 0) {
    return { net: 0, taxAmount: 0, clampedTaxRate };
  }
  const net = Math.round(safeGross * (1 - clampedTaxRate / 100));
  const taxAmount = Math.max(0, Math.round(safeGross - net));
  return { net, taxAmount, clampedTaxRate };
}

export type SavingsSuggestion = {
  monthly: number;
  monthsToGoal: number | null;
  shareOfSurplusPct: number;
};

const roundCleanAmount = (raw: number): number => {
  if (raw <= 0) return 0;
  if (raw < 250) return Math.max(50, Math.round(raw / 50) * 50);
  if (raw < 2000) return Math.round(raw / 100) * 100;
  if (raw < 10000) return Math.round(raw / 250) * 250;
  return Math.round(raw / 500) * 500;
};

export function calculateSavingsSuggestions(params: {
  remaining: number;
  hasTarget: boolean;
  monthlySurplus: number;
  requiredMonthly?: number | null;
}): SavingsSuggestion[] {
  const surplus = Math.floor(params.monthlySurplus);
  if (surplus < 100) return [];
  if (params.hasTarget && params.remaining <= 0) return [];

  const maxUseful =
    params.hasTarget && params.remaining > 0
      ? Math.min(surplus, Math.ceil(params.remaining))
      : surplus;

  if (maxUseful < 100) {
    return [
      {
        monthly: Math.max(1, maxUseful),
        monthsToGoal:
          params.hasTarget && params.remaining > 0 ? 1 : null,
        shareOfSurplusPct: Math.min(
          100,
          Math.max(1, Math.round((maxUseful / surplus) * 100)),
        ),
      },
    ];
  }

  const rawCandidates: number[] = [];

  // If the goal has a target date whose required monthly amount fits within the budget surplus, include it.
  if (
    params.requiredMonthly &&
    params.requiredMonthly >= 100 &&
    params.requiredMonthly <= surplus
  ) {
    rawCandidates.push(Math.min(maxUseful, Math.ceil(params.requiredMonthly)));
  }

  // Calm fractions of remaining budget surplus (25%, 50%, 75%) capped at what is needed for the goal.
  for (const fraction of [0.25, 0.5, 0.75]) {
    const candidate = Math.min(maxUseful, roundCleanAmount(surplus * fraction));
    if (candidate >= 100) {
      rawCandidates.push(candidate);
    }
  }

  // If the entire remaining target can be reached within 1 month of surplus, offer that too.
  if (
    params.hasTarget &&
    params.remaining > 0 &&
    params.remaining <= surplus &&
    rawCandidates.length < 3
  ) {
    rawCandidates.push(Math.ceil(params.remaining));
  }

  const uniqueSorted = [...new Set(rawCandidates)]
    .filter((v) => v > 0 && v <= surplus)
    .sort((a, b) => a - b)
    .slice(0, 3);

  return uniqueSorted.map((monthly) => ({
    monthly,
    monthsToGoal:
      params.hasTarget && params.remaining > 0
        ? Math.ceil(params.remaining / monthly)
        : null,
    shareOfSurplusPct: Math.min(
      100,
      Math.max(1, Math.round((monthly / surplus) * 100)),
    ),
  }));
}
