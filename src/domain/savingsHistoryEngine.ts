import type { BalanceSnapshot, Goal, GoalCategory } from "./types";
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

export type GoalStatus = "completed" | "active" | "paused" | "holding";

/**
 * Classifies a savings entry so the UI can cleanly separate:
 * - completed goals (target > 0 && saved >= target)
 * - pure recorded holdings (existing stock/fund/account balance without a monthly plan or target)
 * - active recurring savings (monthly > 0)
 * - paused goals (target > 0 && saved < target && monthly === 0)
 */
export function classifyGoalStatus(
  goal: Pick<Goal, "target" | "saved" | "monthly" | "holdingOnly">,
): GoalStatus {
  if (goal.target > 0 && goal.saved >= goal.target) {
    return "completed";
  }
  if (goal.monthly > 0) {
    return "active";
  }
  if (goal.target > 0) {
    return "paused";
  }
  if (goal.holdingOnly || goal.saved > 0) {
    return "holding";
  }
  return "paused";
}

export type GoalProgressColors = {
  /** Muted card background color interpolated from red (0%) -> yellow (50%) -> green (100%). */
  background: string;
  /** Subtle matching card border color. */
  border: string;
  /** Progress bar fill & icon accent color. */
  accent: string;
  /** Translucent badge background color. */
  badgeBg: string;
  /** High-contrast badge text color. */
  badgeText: string;
};

type Rgb = readonly [number, number, number];

const PROGRESS_STOPS: {
  0: { bg: Rgb; border: Rgb; accent: Rgb; badgeText: Rgb };
  50: { bg: Rgb; border: Rgb; accent: Rgb; badgeText: Rgb };
  100: { bg: Rgb; border: Rgb; accent: Rgb; badgeText: Rgb };
} = {
  // 0% — dus rød (warm muted rose harmonizing with #EEE7D6 / #A8453C)
  0: {
    bg: [247, 227, 225], // #F7E3E1
    border: [227, 184, 179], // #E3B8B3
    accent: [178, 75, 66], // #B24B42
    badgeText: [143, 53, 46], // #8F352E
  },
  // 50% — dus gul (warm muted amber harmonizing with #FFF3D7 / #95610F)
  50: {
    bg: [251, 240, 210], // #FBF0D2
    border: [229, 202, 135], // #E5CA87
    accent: [184, 125, 20], // #B87D14
    badgeText: [133, 88, 10], // #85580A
  },
  // 100% — dus grønn (warm muted sage-mint harmonizing with #DDF3E9 / #0C624E)
  100: {
    bg: [223, 241, 230], // #DFF1E6
    border: [169, 212, 190], // #A9D4BE
    accent: [12, 98, 78], // #0C624E
    badgeText: [12, 98, 78], // #0C624E
  },
};

const lerpRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

const rgbToHex = ([r, g, b]: Rgb): string =>
  `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;

/**
 * Returns muted warm-paper card colors interpolated continuously along:
 * 0% (dus rød) -> 50% (dus gul) -> 100% (dus grønn).
 */
export function getGoalProgressColors(rawPct: number): GoalProgressColors {
  const pct = Number.isFinite(rawPct) ? Math.min(100, Math.max(0, rawPct)) : 0;
  const from = pct <= 50 ? PROGRESS_STOPS[0] : PROGRESS_STOPS[50];
  const to = pct <= 50 ? PROGRESS_STOPS[50] : PROGRESS_STOPS[100];
  const t = pct <= 50 ? pct / 50 : (pct - 50) / 50;

  const bg = lerpRgb(from.bg, to.bg, t);
  const border = lerpRgb(from.border, to.border, t);
  const accent = lerpRgb(from.accent, to.accent, t);
  const badgeText = lerpRgb(from.badgeText, to.badgeText, t);

  return {
    background: rgbToHex(bg),
    border: rgbToHex(border),
    accent: rgbToHex(accent),
    badgeBg: `rgba(${accent[0]}, ${accent[1]}, ${accent[2]}, 0.14)`,
    badgeText: rgbToHex(badgeText),
  };
}

export type SavingsBenchmarkSource = {
  id: "buffer" | "funds" | "pension";
  categoryLabelNb: string;
  categoryLabelEn: string;
  targetNb: string;
  targetEn: string;
  sourcesNb: string;
  sourcesEn: string;
};

export const SAVINGS_BENCHMARK_SOURCES: SavingsBenchmarkSource[] = [
  {
    id: "buffer",
    categoryLabelNb: "Bufferkonto (høyest prioritet)",
    categoryLabelEn: "Emergency fund (highest priority)",
    targetNb:
      "1–3 måneders faste utgifter (eller 1–2 månedslønner) på lett tilgjengelig høyrentekonto; 3–6 mnd ved variabel inntekt, bolig eller forsørgeransvar.",
    targetEn:
      "1–3 months of fixed expenses (or 1–2 monthly salaries) in an accessible high-yield account; 3–6 months with variable income, home ownership, or dependents.",
    sourcesNb: "Forbrukerrådet, Finansportalen og SIFOs referansebudsjett (OsloMet)",
    sourcesEn: "Norwegian Consumer Council (Forbrukerrådet), Finansportalen & SIFO (OsloMet)",
  },
  {
    id: "funds",
    categoryLabelNb: "Fond og langsiktig sparing",
    categoryLabelEn: "Funds & long-term investing",
    targetNb:
      "Tommelfingerregel på 10–20 % samlet sparing av nettoinntekt når buffer er på plass. Aksjefond/indeksfond anbefales for tidshorisont på minst 5–10 år.",
    targetEn:
      "Rule of thumb of 10–20% total savings of net income once a buffer is in place. Equity/index funds are generally suggested for a 5–10+ year horizon.",
    sourcesNb: "Forbrukerrådet (veileder for fondssparing) og Finans Norge",
    sourcesEn: "Forbrukerrådet (fund savings guide) & Finance Norway (Finans Norge)",
  },
  {
    id: "pension",
    categoryLabelNb: "Egen pensjonssparing",
    categoryLabelEn: "Private pension savings",
    targetNb:
      "Lovpålagt tjenestepensjon (OTP) er minst 2 % av lønn (snitt i privat sektor ca. 4 %). Samlet folketrygd og OTP utgjør ofte 50–60 % av sluttlønn, så tidlig egen sparing anbefales ved behov.",
    targetEn:
      "Statutory occupational pension (OTP) is at least 2% of salary (private-sector average ~4%). Public + OTP often equals 50–60% of final salary, making early voluntary saving helpful.",
    sourcesNb: "Finans Norge og Norsk Pensjon / NAV",
    sourcesEn: "Finance Norway (Finans Norge) & Norsk Pensjon / NAV",
  },
];

const PRIORITY_WEIGHTS_BUFFER_FIRST: Record<GoalCategory, number> = {
  Buffer: 50,
  Sparemål: 22,
  Sparekonto: 20,
  Fond: 20,
  Pensjon: 15,
  Aksjer: 10,
};

const PRIORITY_WEIGHTS_BUFFER_MET: Record<GoalCategory, number> = {
  Fond: 45,
  Sparemål: 30,
  Sparekonto: 25,
  Pensjon: 25,
  Buffer: 20,
  Aksjer: 15,
};

export type SurplusAllocationItem = {
  goalId: string;
  goalName: string;
  category: GoalCategory;
  currentMonthly: number;
  suggestedAddition: number;
  suggestedTotalMonthly: number;
  shareOfPoolPct: number;
  weightRank: "high" | "medium" | "long-term";
  monthsToGoal: number | null;
  remaining: number | null;
};

export type SurplusAllocationPlan = {
  monthlySurplus: number;
  surplusFraction: number;
  allocatedPool: number;
  unallocatedSurplus: number;
  bufferNeedsPriority: boolean;
  bufferMonthsCovered: number | null;
  items: SurplusAllocationItem[];
};

const roundAllocationStep = (raw: number, maxAllowed: number): number => {
  if (raw <= 0 || maxAllowed <= 0) return 0;
  let rounded: number;
  if (raw < 250) rounded = Math.round(raw / 50) * 50;
  else if (raw < 2000) rounded = Math.round(raw / 100) * 100;
  else rounded = Math.round(raw / 250) * 250;
  if (rounded <= 0) rounded = Math.min(maxAllowed, Math.floor(raw));
  return Math.min(maxAllowed, rounded);
};

/**
 * Computes a benchmark-weighted suggestion for how to allocate a monthly budget
 * surplus across active/paused savings goals.
 * - Completed goals (saved >= target) and pure recorded holdings are excluded.
 * - Incomplete Buffer goals receive priority weight until filled.
 * - Once buffer is covered, weight shifts toward Fond, Sparemål, and Pensjon.
 */
export function calculateSurplusAllocationPlan(params: {
  goals: Goal[];
  monthlySurplus: number;
  monthlyOperatingExpense?: number;
  surplusFraction?: number;
}): SurplusAllocationPlan {
  const surplus = Math.max(0, Math.floor(params.monthlySurplus));
  const fraction = Math.min(1, Math.max(0.1, params.surplusFraction ?? 0.75));
  const targetPool = Math.floor(surplus * fraction);

  const bufferSaved = params.goals
    .filter((g) => g.category === "Buffer")
    .reduce((acc, g) => acc + Math.max(0, g.saved), 0);
  const monthlyExpense = Math.max(0, params.monthlyOperatingExpense ?? 0);
  const bufferMonthsCovered =
    monthlyExpense > 0
      ? Math.round((bufferSaved / monthlyExpense) * 10) / 10
      : null;

  const eligible = params.goals.filter((g) => {
    const status = classifyGoalStatus(g);
    return status !== "completed" && status !== "holding";
  });

  const hasIncompleteBufferGoal = eligible.some(
    (g) => g.category === "Buffer" && (g.target <= 0 || g.saved < g.target),
  );
  const bufferBelowBenchmark =
    bufferMonthsCovered !== null && bufferMonthsCovered < 2;
  const bufferNeedsPriority =
    hasIncompleteBufferGoal &&
    (eligible.some((g) => g.category === "Buffer" && g.target > g.saved) ||
      bufferBelowBenchmark);

  if (targetPool < 100 || eligible.length === 0) {
    return {
      monthlySurplus: surplus,
      surplusFraction: fraction,
      allocatedPool: 0,
      unallocatedSurplus: surplus,
      bufferNeedsPriority,
      bufferMonthsCovered,
      items: [],
    };
  }

  const weightTable = bufferNeedsPriority
    ? PRIORITY_WEIGHTS_BUFFER_FIRST
    : PRIORITY_WEIGHTS_BUFFER_MET;

  const weighted = eligible.map((g) => {
    const remaining = g.target > 0 ? Math.max(0, g.target - g.saved) : null;
    // Slight boost for paused goals (monthly === 0) with a concrete target so they get momentum.
    const baseWeight = weightTable[g.category] ?? 20;
    const pausedBoost =
      g.monthly === 0 && remaining !== null && remaining > 0 ? 1.15 : 1;
    return {
      goal: g,
      remaining,
      weight: baseWeight * pausedBoost,
      assigned: 0,
      capped: false,
    };
  });

  // Iterative proportional allocation respecting per-goal remaining caps.
  let remainingPool = targetPool;
  for (let pass = 0; pass < 4 && remainingPool >= 50; pass++) {
    const open = weighted.filter((w) => !w.capped);
    if (open.length === 0) break;
    const weightSum = open.reduce((acc, w) => acc + w.weight, 0);
    if (weightSum <= 0) break;

    let distributedThisPass = 0;
    let anyCapped = false;
    for (const w of open) {
      const shareRaw = (remainingPool * w.weight) / weightSum;
      const cap =
        w.remaining !== null ? Math.max(0, w.remaining - w.assigned) : Infinity;
      if (shareRaw >= cap) {
        w.assigned += cap;
        w.capped = true;
        distributedThisPass += cap;
        anyCapped = true;
      } else {
        w.assigned += shareRaw;
        distributedThisPass += shareRaw;
      }
    }
    remainingPool = Math.max(0, remainingPool - distributedThisPass);
    if (!anyCapped) break;
  }

  // Round cleanly without exceeding targetPool.
  let runningAllocated = 0;
  const preliminary = weighted
    .map((w) => {
      const cap = w.remaining !== null ? Math.ceil(w.remaining) : targetPool;
      const maxForItem = Math.min(cap, Math.max(0, targetPool - runningAllocated));
      const addition = roundAllocationStep(w.assigned, maxForItem);
      runningAllocated += addition;
      return {
        goal: w.goal,
        remaining: w.remaining,
        addition,
      };
    })
    .filter((x) => x.addition > 0);

  const allocatedPool = preliminary.reduce((acc, x) => acc + x.addition, 0);

  const items: SurplusAllocationItem[] = preliminary
    .map(({ goal, remaining, addition }) => {
      const nextMonthly = Math.round(goal.monthly + addition);
      const weightRank: SurplusAllocationItem["weightRank"] =
        goal.category === "Buffer" && bufferNeedsPriority
          ? "high"
          : goal.category === "Fond" ||
              goal.category === "Pensjon" ||
              goal.category === "Aksjer"
            ? "long-term"
            : "medium";
      return {
        goalId: goal.id,
        goalName: goal.name,
        category: goal.category,
        currentMonthly: goal.monthly,
        suggestedAddition: addition,
        suggestedTotalMonthly: nextMonthly,
        shareOfPoolPct:
          allocatedPool > 0
            ? Math.max(1, Math.round((addition / allocatedPool) * 100))
            : 0,
        weightRank,
        monthsToGoal:
          remaining !== null && remaining > 0 && nextMonthly > 0
            ? Math.ceil(remaining / nextMonthly)
            : null,
        remaining,
      };
    })
    .sort((a, b) => b.suggestedAddition - a.suggestedAddition);

  return {
    monthlySurplus: surplus,
    surplusFraction: fraction,
    allocatedPool,
    unallocatedSurplus: Math.max(0, surplus - allocatedPool),
    bufferNeedsPriority,
    bufferMonthsCovered,
    items,
  };
}
