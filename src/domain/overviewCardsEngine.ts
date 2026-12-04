import type {
  AppData,
  AppLocale,
  BudgetItem,
  BudgetSummary,
  BudgetType,
  FormKind,
  Icon,
  OverviewCardId,
  PersonFilter,
  Tab,
} from "./types";
import { calculateGoalMetrics } from "./budgetEngine";
import { resolveBudgetType } from "./catalogs";
import {
  countText,
  dateText,
  fmtPct,
  getFormattingPreferences,
  kr,
  normalizeSearchText,
  parseDate,
} from "./formatters";
import {
  computeStatistics,
  formatPersonFilterLabel,
  getBudgetShareForPerson,
  isAllPersonFilter,
} from "./statisticsEngine";
import { translateCategory } from "../i18n/translations";

export type OverviewCardTone = "neutral" | "positive" | "warning" | "danger";

export type OverviewCardAction =
  | { type: "statistics" }
  | { type: "budget" }
  | { type: "budgetSection"; section: "income" | "expense" | "debt" | "saving" }
  | { type: "tab"; tab: Tab }
  | { type: "add"; kind: Exclude<FormKind, null> }
  | { type: "people" };

export type OverviewStackedSegment = {
  key: string;
  label: string;
  valueText: string;
  flex: number;
  color: string;
};

export type OverviewBarItem = {
  key: string;
  label: string;
  valueText: string;
  subText?: string;
  pct: number;
  color: string;
  statusBadge?: {
    text: string;
    tone: OverviewCardTone;
  };
};

export type OverviewFactRow = {
  key: string;
  label: string;
  value: string;
  tone?: OverviewCardTone;
  dotColor?: string;
};

export type OverviewBentoPreview = {
  primary: string;
  primaryUnit?: string;
  primaryTone?: OverviewCardTone;
  meta?: string;
  metaTone?: OverviewCardTone;
  progressPct?: number;
  progressColor?: string;
};

export type OverviewSheetCardModel = {
  id: OverviewCardId;
  icon: Icon;
  kicker: string;
  title: string;
  badge?: {
    text: string;
    tone: OverviewCardTone;
  };
  bento: OverviewBentoPreview;
  headline?: string;
  headlineSub?: string;
  headlineTone?: OverviewCardTone;
  stackedBar?: OverviewStackedSegment[];
  bars?: OverviewBarItem[];
  facts?: OverviewFactRow[];
  callout?: {
    icon: Icon;
    text: string;
    tone: OverviewCardTone;
  };
  action: OverviewCardAction;
  actionLabel: string;
  secondaryAction?: {
    label: string;
    action: OverviewCardAction;
  };
};

export type OverviewCardCatalogEntry = {
  id: OverviewCardId;
  icon: Icon;
  titleNb: string;
  titleEn: string;
  descNb: string;
  descEn: string;
};

export type OverviewDashboardModel = {
  budgetType: BudgetType;
  sectionTitle: string;
  periodTag: string;
  selectedIds: OverviewCardId[];
  isCustomized: boolean;
  cards: OverviewSheetCardModel[];
};

export const DEFAULT_OVERVIEW_CARDS: Record<BudgetType, OverviewCardId[]> = {
  personal: ["money-leaks", "goals-on-track", "expense-split"],
  business: [
    "business-result",
    "break-even-runway",
    "owner-payout",
    "state-money",
  ],
};

export const OVERVIEW_CARD_CATALOG: Record<
  BudgetType,
  OverviewCardCatalogEntry[]
> = {
  personal: [
    {
      id: "money-leaks",
      icon: "pie-chart-outline",
      titleNb: "Hvor går pengene?",
      titleEn: "Where does your money go?",
      descNb: "Utgiftskategorier, andeler og mulige duplikater i budsjettet.",
      descEn: "Expense categories, shares, and possible duplicates in your budget.",
    },
    {
      id: "goals-on-track",
      icon: "flag-outline",
      titleNb: "Sparing og mål",
      titleEn: "Savings & goals",
      descNb: "Oppspart totalt, fremdrift og regneeksempler fra budsjettet.",
      descEn: "Total saved, progress, and calculation examples from your budget.",
    },
    {
      id: "expense-split",
      icon: "people-outline",
      titleNb: "Fordeling",
      titleEn: "Expense split",
      descNb: "Registrert fordeling per person og beregning etter inntektsandel.",
      descEn: "Recorded share per person and calculation by income share.",
    },
    {
      id: "weekly-safe-spend",
      icon: "wallet-outline",
      titleNb: "Per uke",
      titleEn: "Per week",
      descNb: "Registrert overskudd delt på uker og dager etter utgifter og sparing.",
      descEn: "Recorded surplus divided by weeks and days after expenses and savings.",
    },
    {
      id: "upcoming-renewals",
      icon: "calendar-outline",
      titleNb: "Fornyelser",
      titleEn: "Renewals",
      descNb: "Neste fornyelsesdatoer for forsikringer og abonnement.",
      descEn: "Next renewal dates for insurance policies and subscriptions.",
    },
    {
      id: "loan-breakdown",
      icon: "card-outline",
      titleNb: "Lån og gjeld",
      titleEn: "Loans & debt",
      descNb: "Samlet gjeldskostnad og fordeling mellom renter og avdrag.",
      descEn: "Total debt payments and split between interest and principal.",
    },
    {
      id: "fixed-baseline",
      icon: "lock-closed-outline",
      titleNb: "Faste utgifter",
      titleEn: "Fixed costs",
      descNb: "Løpende faste utgifter, forsikringer og abonnement samlet.",
      descEn: "Recurring expenses, insurance, and subscriptions combined.",
    },
    {
      id: "insurance-subs",
      icon: "shield-checkmark-outline",
      titleNb: "Faste avtaler",
      titleEn: "Recurring plans",
      descNb: "Samlet oversikt over forsikringer og abonnement per måned og år.",
      descEn: "Combined overview of insurance and subscriptions by month and year.",
    },
  ],
  business: [
    {
      id: "business-result",
      icon: "trending-up-outline",
      titleNb: "Driftsresultat",
      titleEn: "Operating result",
      descNb: "Driftsresultat, driftsmargin og de største kostnadsgruppene.",
      descEn: "Operating profit, margin, and the largest cost categories.",
    },
    {
      id: "break-even-runway",
      icon: "speedometer-outline",
      titleNb: "Nullpunkt og buffer",
      titleEn: "Break-even & runway",
      descNb: "Omsetning som dekker faste kostnader og beregnet bufferlengde.",
      descEn: "Revenue needed to cover fixed costs and calculated cash runway.",
    },
    {
      id: "owner-payout",
      icon: "cash-outline",
      titleNb: "Fritt overskudd",
      titleEn: "Available surplus",
      descNb: "Registrert overskudd etter kostnader og avsetninger — før skatt og uttak.",
      descEn: "Recorded surplus after costs and reserves — before tax and payouts.",
    },
    {
      id: "state-money",
      icon: "receipt-outline",
      titleNb: "Skatt og MVA",
      titleEn: "Taxes & VAT",
      descNb: "Registrerte poster for skatt, MVA, avgifter og skatte-/MVA-konto.",
      descEn: "Recorded entries for taxes, VAT, duties, and tax reserve accounts.",
    },
    {
      id: "departments",
      icon: "business-outline",
      titleNb: "Avdelinger",
      titleEn: "Departments",
      descNb: "Fordeling av kostnader per avdeling eller person.",
      descEn: "Cost breakdown across departments or team members.",
    },
    {
      id: "software-saas",
      icon: "layers-outline",
      titleNb: "Verktøy og avtaler",
      titleEn: "Tools & policies",
      descNb: "Løpende programvare, bedriftsforsikringer og mulige duplikater.",
      descEn: "Recurring software tools, business insurance, and duplicate notices.",
    },
    {
      id: "upcoming-renewals",
      icon: "calendar-outline",
      titleNb: "Fornyelser",
      titleEn: "Renewals",
      descNb: "Neste fornyelser på avtaler, forsikringer og programvare.",
      descEn: "Next renewals on insurance policies and software contracts.",
    },
    {
      id: "payroll-cogs",
      icon: "stats-chart-outline",
      titleNb: "Lønn og varekost",
      titleEn: "Payroll & COGS",
      descNb: "Lønnsandel av omsetning samt varekostnad og bruttomargin.",
      descEn: "Payroll share of revenue plus COGS and gross margin.",
    },
  ],
};

const VALID_CARD_IDS_BY_TYPE: Record<BudgetType, Set<OverviewCardId>> = {
  personal: new Set(OVERVIEW_CARD_CATALOG.personal.map((c) => c.id)),
  business: new Set(OVERVIEW_CARD_CATALOG.business.map((c) => c.id)),
};

export function normalizeOverviewCards(
  raw: unknown,
): Partial<Record<BudgetType, OverviewCardId[]>> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const record = raw as Record<string, unknown>;
  const out: Partial<Record<BudgetType, OverviewCardId[]>> = {};

  for (const type of ["personal", "business"] as BudgetType[]) {
    const candidate = record[type];
    if (!Array.isArray(candidate)) continue;
    const validSet = VALID_CARD_IDS_BY_TYPE[type];
    const seen = new Set<OverviewCardId>();
    const cleaned: OverviewCardId[] = [];
    for (const item of candidate) {
      if (
        typeof item === "string" &&
        validSet.has(item as OverviewCardId) &&
        !seen.has(item as OverviewCardId)
      ) {
        seen.add(item as OverviewCardId);
        cleaned.push(item as OverviewCardId);
      }
    }
    if (cleaned.length > 0) {
      out[type] = cleaned;
    }
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

export function resolveSelectedOverviewCards(
  budgetType: BudgetType,
  configured?: Partial<Record<BudgetType, OverviewCardId[]>>,
): { ids: OverviewCardId[]; isCustomized: boolean } {
  const custom = configured?.[budgetType];
  if (custom && custom.length > 0) {
    const validSet = VALID_CARD_IDS_BY_TYPE[budgetType];
    const filtered = custom.filter((id) => validSet.has(id));
    if (filtered.length > 0) {
      const defaults = DEFAULT_OVERVIEW_CARDS[budgetType];
      const isSameAsDefault =
        filtered.length === defaults.length &&
        filtered.every((id, idx) => id === defaults[idx]);
      return { ids: filtered, isCustomized: !isSameAsDefault };
    }
  }
  return { ids: DEFAULT_OVERVIEW_CARDS[budgetType], isCustomized: false };
}

const LOAN_KEYWORDS = [
  "boliglan",
  "billan",
  "studielan",
  "forbrukslan",
  "kredittkort",
  "bedriftslan",
  "kassekreditt",
  "mortgage",
  "loan",
];

const STATE_EXPENSE_KEYWORDS = [
  "arbeidsgiveravgift",
  "forskuddsskatt",
  "skattetrekk",
  "mva",
  "merverdiavgift",
  "offentlige avgifter",
  "selskapsskatt",
  "payroll tax",
  "vat",
  "tax",
];

const STATE_GOAL_KEYWORDS = [
  "skatt",
  "mva",
  "merverdiavgift",
  "feriepenger",
  "tax",
  "vat",
];

const COLORS = {
  green: "#0B6B50",
  savingBlue: "#1F5E7A",
  red: "#B33A3A",
  amber: "#945F0B",
  muted: "#5B6B65",
  purple: "#5E4973",
  teal: "#236B6E",
} as const;

function isLoanOrDebtItem(item: BudgetItem): boolean {
  if (item.category === "Gjeld") return true;
  if ((item.interest ?? 0) > 0 || (item.principal ?? 0) > 0) return true;
  const norm = normalizeSearchText(item.name);
  return LOAN_KEYWORDS.some((kw) => norm.includes(kw));
}

function isStateExpenseItem(item: BudgetItem): boolean {
  if (item.category === "Skatt og avgifter") return true;
  const norm = normalizeSearchText(item.name);
  return STATE_EXPENSE_KEYWORDS.some((kw) => norm.includes(kw));
}

function isStateGoalName(name: string): boolean {
  const norm = normalizeSearchText(name);
  return STATE_GOAL_KEYWORDS.some((kw) => norm.includes(kw));
}

function isItemActiveForPeriod(
  item: BudgetItem,
  monthKey: string,
  annual: boolean,
): boolean {
  if (item.registeredPeriod !== "once") return true;
  if (annual) {
    const yearPrefix = `${monthKey.slice(0, 4)}-`;
    return Boolean(item.monthKey?.startsWith(yearPrefix));
  }
  return item.monthKey === monthKey;
}

function itemPeriodAmount(item: BudgetItem, annual: boolean): number {
  if (item.registeredPeriod === "once") return item.monthly;
  return annual ? item.monthly * 12 : item.monthly;
}

function formatRunwayMonths(months: number, locale: AppLocale): string {
  const isEn = locale === "en";
  if (months >= 120) return isEn ? "> 10 yr" : "> 10 år";
  if (months >= 10) {
    return `${Math.round(months)} ${isEn ? "mo" : "mnd"}`;
  }
  const rounded = Math.round(months * 10) / 10;
  const numStr = Number.isInteger(rounded)
    ? String(rounded)
    : isEn
      ? rounded.toFixed(1)
      : rounded.toFixed(1).replace(".", ",");
  return `${numStr} ${isEn ? "mo" : "mnd"}`;
}

function nextRenewalOccurrence(dateStr: string, now: Date): Date | null {
  const parsed = parseDate(dateStr);
  if (!parsed) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (parsed >= today) return parsed;
  const candidate = new Date(
    today.getFullYear(),
    parsed.getMonth(),
    parsed.getDate(),
  );
  if (candidate < today) {
    candidate.setFullYear(today.getFullYear() + 1);
  }
  return candidate;
}

export function buildOverviewDashboard({
  data,
  budget,
  monthKey,
  annual,
  personFilter,
  locale = getFormattingPreferences().locale,
  now = new Date(),
}: {
  data: AppData;
  budget: BudgetSummary;
  monthKey: string;
  annual: boolean;
  personFilter: PersonFilter;
  locale?: AppLocale;
  now?: Date;
}): OverviewDashboardModel {
  const isEn = locale === "en";
  const tr = (nb: string, en: string) => (isEn ? en : nb);
  const budgetType = resolveBudgetType(data.budgetType);
  const isBusiness = budgetType === "business";
  const mult = annual ? 12 : 1;
  const totals = annual ? budget.annual : budget;
  const unit = annual ? tr("/år", "/yr") : tr("/mnd", "/mo");

  const validPersonIds = new Set(data.people.map((p) => p.id));
  const shareRatio = (splits?: { personId: string; share: number }[]) =>
    getBudgetShareForPerson(splits, personFilter, validPersonIds) / 100;

  const stats = computeStatistics(data, monthKey, annual, personFilter);

  const activeExpenses = data.expenses.filter(
    (item) =>
      isItemActiveForPeriod(item, monthKey, annual) &&
      shareRatio(item.splits) > 0,
  );
  const activeInsurance = data.insurance.filter(
    (item) => shareRatio(item.splits) > 0,
  );
  const activeSubscriptions = data.subscriptions.filter(
    (item) => shareRatio(item.splits) > 0,
  );
  const activeGoals = data.goals.filter((item) => shareRatio(item.splits) > 0);

  const totalInsuranceMonthly = activeInsurance.reduce(
    (acc, item) => acc + item.monthly * shareRatio(item.splits),
    0,
  );
  const totalSubscriptionsMonthly = activeSubscriptions.reduce(
    (acc, item) => acc + item.monthly * shareRatio(item.splits),
    0,
  );

  const totalSaved = activeGoals.reduce(
    (acc, g) => acc + g.saved * shareRatio(g.splits),
    0,
  );
  const bufferSaved = activeGoals
    .filter((g) => g.category === "Buffer")
    .reduce((acc, g) => acc + g.saved * shareRatio(g.splits), 0);
  const liquidReserveSaved = activeGoals
    .filter((g) => g.category === "Buffer" || g.category === "Sparekonto")
    .reduce((acc, g) => acc + g.saved * shareRatio(g.splits), 0);

  const monthlyBaselineExpense =
    budget.recurringExpense > 0 ? budget.recurringExpense : budget.expense;

  const sumExpenseCategory = (category: string): number =>
    activeExpenses
      .filter((item) => item.category === category)
      .reduce(
        (acc, item) =>
          acc + itemPeriodAmount(item, annual) * shareRatio(item.splits),
        0,
      );

  const barExpenseFlex = Math.max(0, Math.min(100, stats.expensePct));
  const barSavingFlex = Math.max(
    0,
    Math.min(100 - barExpenseFlex, stats.savingPct),
  );
  const barLeftFlex = Math.max(0, 100 - barExpenseFlex - barSavingFlex);

  const buildCard = (cardId: OverviewCardId): OverviewSheetCardModel => {
    switch (cardId) {
      case "weekly-safe-spend": {
        const hasIncome = budget.income > 0 || totals.income > 0;
        const monthlyLeft = budget.left;
        const weeklyLeft = Math.max(0, Math.round(monthlyLeft / 4.3333));
        const dailyLeft = Math.max(0, Math.round(monthlyLeft / 30));

        if (!hasIncome) {
          return {
            id: cardId,
            icon: "wallet-outline",
            kicker: tr("OVERSIKT", "BUDGET"),
            title: tr("Per uke", "Per week"),
            bento: {
              primary: "—",
              meta: tr("Legg til inntekt", "Add income"),
            },
            callout: {
              icon: "add-circle-outline",
              tone: "neutral",
              text: tr(
                "Legg til inntekt for å se registrert overskudd per uke og dag.",
                "Add an income to see recorded surplus per week and day.",
              ),
            },
            action: { type: "add", kind: "income" },
            actionLabel: tr("Legg til inntekt", "Add income"),
          };
        }

        const isNegative = monthlyLeft < 0;
        const badge = isNegative
          ? {
              text: tr("I minus", "In deficit"),
              tone: "danger" as const,
            }
          : totals.saving > 0
            ? {
                text: tr(
                  `Sparekvote ${fmtPct(stats.savingPct, locale)}`,
                  `Savings ${fmtPct(stats.savingPct, locale)}`,
                ),
                tone: "positive" as const,
              }
            : {
                text: tr(
                  `${fmtPct(stats.leftPct, locale)} til overs`,
                  `${fmtPct(stats.leftPct, locale)} left over`,
                ),
                tone: "positive" as const,
              };

        return {
          id: cardId,
          icon: "wallet-outline",
          kicker: tr("OVERSIKT", "BUDGET"),
          title: tr("Per uke", "Per week"),
          badge,
          bento: {
            primary: isNegative ? kr(0) : kr(weeklyLeft),
            primaryUnit: tr("/ uke", "/ wk"),
            primaryTone: isNegative ? "danger" : "positive",
            meta: isNegative
              ? tr(
                  `${kr(Math.round(Math.abs(monthlyLeft)))} i minus/mnd`,
                  `${kr(Math.round(Math.abs(monthlyLeft)))} short/mo`,
                )
              : tr(
                  `Ca. ${kr(dailyLeft)} per dag`,
                  `About ${kr(dailyLeft)} / day`,
                ),
            metaTone: isNegative ? "danger" : "neutral",
            progressPct: isNegative ? 100 : Math.min(100, Math.max(4, stats.leftPct)),
            progressColor: isNegative ? COLORS.red : COLORS.green,
          },
          headline: isNegative
            ? `${kr(0)}${tr(" / uke", " / wk")}`
            : `${kr(weeklyLeft)}${tr(" / uke", " / wk")}`,
          headlineTone: isNegative ? "danger" : "positive",
          headlineSub: isNegative
            ? tr(
                `Registrert minus på ${kr(Math.round(Math.abs(monthlyLeft)))}/mnd`,
                `Recorded deficit of ${kr(Math.round(Math.abs(monthlyLeft)))}/mo`,
              )
            : annual
              ? tr(
                  `Ca. ${kr(dailyLeft)} per dag · ${kr(Math.round(totals.left))} til overs i år`,
                  `About ${kr(dailyLeft)} per day · ${kr(Math.round(totals.left))} left over this year`,
                )
              : tr(
                  `Ca. ${kr(dailyLeft)} per dag · ${kr(Math.round(monthlyLeft))} til overs denne mnd`,
                  `About ${kr(dailyLeft)} per day · ${kr(Math.round(monthlyLeft))} left this month`,
                ),
          stackedBar: [
            {
              key: "expense",
              label: tr("Utgifter", "Expenses"),
              valueText: fmtPct(stats.expensePct, locale),
              flex: barExpenseFlex,
              color: COLORS.red,
            },
            {
              key: "saving",
              label: tr("Sparing", "Savings"),
              valueText: fmtPct(stats.savingPct, locale),
              flex: barSavingFlex,
              color: COLORS.savingBlue,
            },
            {
              key: "left",
              label: isNegative
                ? tr("Minus", "Deficit")
                : tr("Til overs", "Left over"),
              valueText: isNegative
                ? `-${fmtPct(Math.round((Math.abs(totals.left) / Math.max(1, totals.income)) * 100), locale)}`
                : fmtPct(stats.leftPct, locale),
              flex: barLeftFlex,
              color: isNegative ? COLORS.red : COLORS.green,
            },
          ],
          action: { type: "statistics" },
          actionLabel: tr("Se fordeling", "View breakdown"),
        };
      }

      case "money-leaks": {
        const allCategories = stats.categories;
        const annualSubs = totalSubscriptionsMonthly * 12;
        const annualIns = totalInsuranceMonthly * 12;
        const topDup = stats.duplicates[0];

        if (allCategories.length === 0) {
          return {
            id: cardId,
            icon: "pie-chart-outline",
            kicker: tr("KATEGORIER", "CATEGORIES"),
            title: tr("Hvor går pengene?", "Where does your money go?"),
            bento: {
              primary: "—",
              meta: tr("Ingen utgifter ennå", "No expenses yet"),
            },
            callout: {
              icon: "add-circle-outline",
              tone: "neutral",
              text: tr(
                "Registrer utgifter eller abonnement for å se fordelingen.",
                "Add expenses or subscriptions to see the breakdown.",
              ),
            },
            action: { type: "add", kind: "expense" },
            actionLabel: tr("Legg til utgift", "Add expense"),
          };
        }

        const topCat = allCategories[0];
        const topCatLabel = translateCategory(topCat.name, locale);
        const facts: OverviewFactRow[] = [];
        if (activeSubscriptions.length > 0) {
          facts.push({
            key: "subs-yr",
            label: tr(
              `Abonnement (${countText(activeSubscriptions.length, "tjeneste", "tjenester")})`,
              `Subscriptions (${countText(activeSubscriptions.length, "plan", "plans")})`,
            ),
            value: `${kr(Math.round(annualSubs))}${tr("/år", "/yr")}`,
            dotColor: COLORS.teal,
          });
        }
        if (activeInsurance.length > 0) {
          facts.push({
            key: "ins-yr",
            label: tr(
              `Forsikringer (${countText(activeInsurance.length, "avtale", "avtaler")})`,
              `Insurance (${countText(activeInsurance.length, "policy", "policies")})`,
            ),
            value: `${kr(Math.round(annualIns))}${tr("/år", "/yr")}`,
            dotColor: COLORS.purple,
          });
        }

        return {
          id: cardId,
          icon: "pie-chart-outline",
          kicker: tr("KATEGORIER", "CATEGORIES"),
          title: tr("Hvor går pengene?", "Where does your money go?"),
          headline: `${kr(Math.round(totals.expense))}${unit}`,
          badge: topDup
            ? {
                text: tr(
                  `${stats.duplicates.length} mulig duplikat`,
                  `${stats.duplicates.length} possible duplicate`,
                ),
                tone: "warning",
              }
            : {
                text: `${kr(Math.round(totals.expense))}${unit}`,
                tone: "neutral",
              },
          bento: {
            primary: topCatLabel,
            meta: topDup
              ? tr(
                  `${fmtPct(topCat.pct, locale)} · mulig duplikat`,
                  `${fmtPct(topCat.pct, locale)} · duplicate`,
                )
              : `${kr(Math.round(topCat.amount))} · ${fmtPct(topCat.pct, locale)}`,
            metaTone: topDup ? "warning" : "neutral",
            progressPct: Math.min(100, Math.max(4, topCat.pct)),
            progressColor: topCat.color,
          },
          bars: allCategories.map((cat) => ({
            key: cat.name,
            label: translateCategory(cat.name, locale),
            valueText: `${kr(Math.round(cat.amount))} · ${fmtPct(cat.pct, locale)}`,
            pct: Math.min(100, Math.max(2, cat.pct)),
            color: cat.color,
          })),
          facts: facts.length > 0 ? facts : undefined,
          callout: topDup
            ? {
                icon: "copy-outline",
                tone: "warning",
                text: tr(
                  `Mulig duplikat: ${topDup.count}× ${topDup.displayName} (${kr(Math.round(topDup.annualTotal))}/år).`,
                  `Possible duplicate: ${topDup.count}× ${topDup.displayName} (${kr(Math.round(topDup.annualTotal))}/yr).`,
                ),
              }
            : undefined,
          action: { type: "statistics" },
          actionLabel: tr("Se kategorier", "View categories"),
          secondaryAction: topDup
            ? {
                label: tr("Abonnement", "Subscriptions"),
                action: { type: "tab", tab: "Abonnement" },
              }
            : undefined,
        };
      }

      case "goals-on-track": {
        if (activeGoals.length === 0) {
          return {
            id: cardId,
            icon: "flag-outline",
            kicker: tr("SPARING", "SAVINGS"),
            title: tr("Sparing og mål", "Savings & goals"),
            bento: {
              primary: kr(0),
              meta: tr("Ingen mål registrert", "No goals yet"),
            },
            callout: {
              icon: "flag-outline",
              tone: "neutral",
              text: tr(
                "Legg til et sparemål eller en buffer for å følge fremdrift her.",
                "Add a savings goal or emergency fund to track progress here.",
              ),
            },
            action: { type: "add", kind: "goal" },
            actionLabel: tr("Legg til mål", "Add goal"),
          };
        }

        const evaluated = activeGoals.map((goal) => {
          const share = shareRatio(goal.splits);
          const scaledGoal = {
            ...goal,
            saved: goal.saved * share,
            target: goal.target * share,
            monthly: goal.monthly * share,
          };
          const metrics = calculateGoalMetrics(scaledGoal, now);
          const isBehind =
            metrics.requiredMonthly !== null &&
            scaledGoal.monthly < metrics.requiredMonthly;
          const isOnTrack =
            metrics.requiredMonthly !== null &&
            scaledGoal.monthly >= metrics.requiredMonthly;
          const isReached = metrics.hasTarget && metrics.remaining <= 0;
          return {
            goal: scaledGoal,
            metrics,
            isBehind,
            isOnTrack,
            isReached,
          };
        });

        const behindCount = evaluated.filter((x) => x.isBehind).length;
        const bufferMonths =
          bufferSaved > 0 && monthlyBaselineExpense > 0
            ? bufferSaved / monthlyBaselineExpense
            : null;

        const topGoals = [...evaluated]
          .sort((a, b) => {
            const score = (x: (typeof evaluated)[number]) =>
              (x.isBehind ? 4 : 0) +
              (x.metrics.requiredMonthly !== null ? 3 : 0) +
              (x.goal.category === "Buffer" ? 2 : 0) +
              (x.metrics.hasTarget ? 1 : 0);
            return score(b) - score(a) || b.goal.saved - a.goal.saved;
          })
          .slice(0, 3);

        const targetedGoals = evaluated.filter((x) => x.metrics.hasTarget);
        const avgGoalPct =
          targetedGoals.length > 0
            ? Math.round(
                targetedGoals.reduce(
                  (acc, x) => acc + Math.min(100, x.metrics.pct),
                  0,
                ) / targetedGoals.length,
              )
            : 100;

        const badge =
          behindCount > 0
            ? {
                text: tr(
                  `${behindCount} bak plan`,
                  `${behindCount} behind plan`,
                ),
                tone: "warning" as const,
              }
            : bufferMonths !== null
              ? {
                  text: `Buffer: ${formatRunwayMonths(bufferMonths, locale)}`,
                  tone: "positive" as const,
                }
              : {
                  text: countText(
                    activeGoals.length,
                    tr("mål", "goal"),
                    tr("mål", "goals"),
                  ),
                  tone: "positive" as const,
                };

        return {
          id: cardId,
          icon: "flag-outline",
          kicker: tr("SPARING", "SAVINGS"),
          title: tr("Sparing og mål", "Savings & goals"),
          badge,
          bento: {
            primary: kr(Math.round(totalSaved)),
            meta:
              behindCount > 0
                ? tr(`${behindCount} bak plan`, `${behindCount} behind plan`)
                : bufferMonths !== null
                  ? `Buffer: ${formatRunwayMonths(bufferMonths, locale)}`
                  : `${kr(Math.round(totals.saving))}${unit}`,
            metaTone: behindCount > 0 ? "warning" : "neutral",
            progressPct: Math.min(100, Math.max(4, avgGoalPct)),
            progressColor: behindCount > 0 ? COLORS.amber : COLORS.savingBlue,
          },
          headline: kr(Math.round(totalSaved)),
          headlineSub:
            bufferMonths !== null
              ? tr(
                  `Oppspart totalt · Buffer dekker ${formatRunwayMonths(bufferMonths, locale)} utgifter`,
                  `Total saved · Buffer covers ${formatRunwayMonths(bufferMonths, locale)} of expenses`,
                )
              : tr(
                  `Oppspart totalt · ${kr(Math.round(totals.saving))}${unit} i fast sparing`,
                  `Total saved · ${kr(Math.round(totals.saving))}${unit} in fixed savings`,
                ),
          bars: topGoals.map(({ goal, metrics, isBehind, isOnTrack, isReached }) => {
            const statusBadge = isReached
              ? { text: tr("Nådd", "Reached"), tone: "positive" as const }
              : isBehind && metrics.requiredMonthly !== null
                ? {
                    text: `+${kr(Math.ceil(metrics.requiredMonthly - goal.monthly))}${tr("/mnd", "/mo")}`,
                    tone: "warning" as const,
                  }
                : isOnTrack
                  ? { text: tr("I rute", "On track"), tone: "positive" as const }
                  : metrics.months !== null
                    ? {
                        text: formatRunwayMonths(metrics.months, locale),
                        tone: "neutral" as const,
                      }
                    : undefined;

            return {
              key: goal.id,
              label: translateCategory(goal.name, locale),
              valueText: metrics.hasTarget
                ? `${kr(Math.round(goal.saved))} / ${kr(Math.round(goal.target))}`
                : kr(Math.round(goal.saved)),
              pct: metrics.hasTarget ? Math.min(100, Math.max(2, metrics.pct)) : 100,
              color: isBehind ? COLORS.amber : COLORS.savingBlue,
              statusBadge,
            };
          }),
          action: { type: "tab", tab: "Sparing" },
          actionLabel: tr("Åpne sparing", "Open savings"),
        };
      }

      case "expense-split": {
        const peopleBuckets = stats.peopleBreakdown.filter((b) => !b.isShared);
        const sharedBucket = stats.peopleBreakdown.find((b) => b.isShared);

        if (!isAllPersonFilter(personFilter)) {
          const filterLabel = formatPersonFilterLabel(
            personFilter,
            data.people,
            locale,
          );
          return {
            id: cardId,
            icon: "people-outline",
            kicker: tr("FORDELING", "SPLIT"),
            title: tr("Fordeling", "Expense split"),
            badge: { text: filterLabel, tone: "neutral" },
            bento: {
              primary: kr(Math.round(totals.expense)),
              primaryUnit: unit,
              meta: filterLabel,
            },
            headline: `${kr(Math.round(totals.expense))}${unit}`,
            headlineSub: tr(
              `Registrerte utgifter for ${filterLabel}`,
              `Recorded expenses for ${filterLabel}`,
            ),
            facts: [
              {
                key: "inc",
                label: tr("Inntekter", "Income"),
                value: `${kr(Math.round(totals.income))}${unit}`,
                dotColor: COLORS.green,
              },
              {
                key: "left",
                label: tr("Til overs", "Left over"),
                value: `${kr(Math.round(totals.left))}${unit}`,
                tone: totals.left < 0 ? "danger" : "positive",
              },
            ],
            action: { type: "statistics" },
            actionLabel: tr("Se fordeling", "View breakdown"),
          };
        }

        if (data.people.length < 2) {
          return {
            id: cardId,
            icon: "people-outline",
            kicker: tr("FORDELING", "SPLIT"),
            title: tr("Fordeling", "Expense split"),
            bento: {
              primary: tr("1 person", "1 person"),
              meta: tr("Legg til i Personer", "Add in People"),
            },
            callout: {
              icon: "people-outline",
              tone: "neutral",
              text: tr(
                "Legg til flere personer under Personer og avdelinger for å se fordeling per person.",
                "Add more people under People & departments to compare shares per person.",
              ),
            },
            action: { type: "people" },
            actionLabel: tr("Personer og avdelinger", "People & departments"),
          };
        }

        const totalAllExpense = stats.peopleBreakdown.reduce(
          (acc, b) => acc + b.totalExpense,
          0,
        );
        const incomeEarners = peopleBuckets.filter((p) => p.totalIncome > 0);
        const totalEarnersIncome = incomeEarners.reduce(
          (acc, p) => acc + p.totalIncome,
          0,
        );

        let proportionalCallout: OverviewSheetCardModel["callout"];
        if (incomeEarners.length >= 2 && totalEarnersIncome > 0 && totalAllExpense > 0) {
          const sharedPool =
            sharedBucket && sharedBucket.totalExpense > 0
              ? sharedBucket.totalExpense
              : totalAllExpense;
          const isSharedOnly = Boolean(
            sharedBucket && sharedBucket.totalExpense > 0,
          );
          const parts = incomeEarners.slice(0, 3).map((p) => {
            const pct = Math.round((p.totalIncome / totalEarnersIncome) * 100);
            const shareAmt = Math.round(sharedPool * (p.totalIncome / totalEarnersIncome));
            return `${p.name} ${fmtPct(pct, locale)} (${kr(shareAmt)})`;
          });
          proportionalCallout = {
            icon: "scale-outline",
            tone: "positive",
            text: isSharedOnly
              ? tr(
                  `Beregnet etter inntektsandel av fellesutgifter (${kr(Math.round(sharedPool))}${unit}): ${parts.join(" · ")}.`,
                  `Calculated by income share of shared costs (${kr(Math.round(sharedPool))}${unit}): ${parts.join(" · ")}.`,
                )
              : tr(
                  `Beregnet etter inntektsandel av registrerte utgifter: ${parts.join(" · ")}.`,
                  `Calculated by income share of recorded expenses: ${parts.join(" · ")}.`,
                ),
          };
        } else {
          proportionalCallout = {
            icon: "information-circle-outline",
            tone: "neutral",
            text: tr(
              "Knytt inntekter til hver person for å se beregning etter inntektsandel.",
              "Assign income to each person to see a calculation by income share.",
            ),
          };
        }

        const primaryBucket = stats.peopleBreakdown[0];
        const primaryPct =
          primaryBucket && totalAllExpense > 0
            ? Math.round((primaryBucket.totalExpense / totalAllExpense) * 100)
            : 0;

        return {
          id: cardId,
          icon: "people-outline",
          kicker: tr("FORDELING", "SPLIT"),
          title: tr("Fordeling", "Expense split"),
          badge: {
            text: countText(
              data.people.length,
              tr("person", "person"),
              tr("personer", "people"),
            ),
            tone: "neutral",
          },
          bento: {
            primary: primaryBucket
              ? primaryBucket.isShared
                ? `${fmtPct(primaryPct, locale)} ${tr("felles", "shared")}`
                : `${primaryBucket.name} ${fmtPct(primaryPct, locale)}`
              : countText(
                  data.people.length,
                  tr("person", "person"),
                  tr("personer", "people"),
                ),
            meta: `${kr(Math.round(totalAllExpense))}${unit}`,
            progressPct: Math.min(100, Math.max(4, primaryPct)),
            progressColor: primaryBucket?.color ?? COLORS.green,
          },
          bars: stats.peopleBreakdown.slice(0, 4).map((b) => {
            const pct =
              totalAllExpense > 0
                ? Math.round((b.totalExpense / totalAllExpense) * 100)
                : 0;
            return {
              key: b.id,
              label: b.isShared ? tr("Felles", "Shared") : b.name,
              valueText: `${kr(Math.round(b.totalExpense))} · ${fmtPct(pct, locale)}`,
              pct: Math.min(100, Math.max(3, pct)),
              color: b.color,
            };
          }),
          callout: proportionalCallout,
          action: { type: "statistics" },
          actionLabel: tr("Se fordeling", "View split"),
        };
      }

      case "business-result": {
        const operatingProfit = totals.income - totals.expense;
        const operatingMarginPct =
          totals.income > 0
            ? Math.round((operatingProfit / totals.income) * 100)
            : 0;
        const topCosts = stats.categories.slice(0, 3);

        if (totals.income <= 0 && totals.expense <= 0) {
          return {
            id: cardId,
            icon: "trending-up-outline",
            kicker: tr("DRIFT", "OPERATIONS"),
            title: tr("Driftsresultat", "Operating result"),
            bento: {
              primary: kr(0),
              meta: tr("Legg til omsetning", "Add revenue"),
            },
            callout: {
              icon: "add-circle-outline",
              tone: "neutral",
              text: tr(
                "Legg til inntekter og kostnader for å se driftsresultat og margin.",
                "Add revenue and costs to see operating profit and margin.",
              ),
            },
            action: { type: "add", kind: "income" },
            actionLabel: tr("Legg til inntekt", "Add revenue"),
          };
        }

        const marginTone: OverviewCardTone =
          totals.income <= 0
            ? "neutral"
            : operatingMarginPct < 0
              ? "danger"
              : operatingMarginPct < 10
                ? "warning"
                : "positive";

        return {
          id: cardId,
          icon: "trending-up-outline",
          kicker: tr("DRIFT", "OPERATIONS"),
          title: tr("Driftsresultat", "Operating result"),
          badge:
            totals.income > 0
              ? {
                  text: `${fmtPct(operatingMarginPct, locale)} margin`,
                  tone: marginTone,
                }
              : { text: tr("Mangler inntekt", "No revenue"), tone: "neutral" },
          bento: {
            primary: kr(Math.round(operatingProfit)),
            primaryUnit: unit,
            primaryTone: operatingProfit < 0 ? "danger" : "positive",
            meta:
              totals.income > 0
                ? `${fmtPct(operatingMarginPct, locale)} margin`
                : tr("Mangler omsetning", "No revenue"),
            metaTone: marginTone,
            progressPct:
              totals.income > 0
                ? Math.min(100, Math.max(4, Math.abs(operatingMarginPct)))
                : 0,
            progressColor: operatingProfit < 0 ? COLORS.red : COLORS.green,
          },
          headline: `${kr(Math.round(operatingProfit))}${unit}`,
          headlineTone: operatingProfit < 0 ? "danger" : "positive",
          headlineSub: tr(
            `Omsetning ${kr(Math.round(totals.income))} − Kostnader ${kr(Math.round(totals.expense))}`,
            `Revenue ${kr(Math.round(totals.income))} − Costs ${kr(Math.round(totals.expense))}`,
          ),
          stackedBar:
            totals.income > 0
              ? [
                  {
                    key: "expense",
                    label: tr("Kostnader", "Costs"),
                    valueText: fmtPct(stats.expensePct, locale),
                    flex: barExpenseFlex,
                    color: COLORS.red,
                  },
                  {
                    key: "saving",
                    label: tr("Avsetninger", "Reserves"),
                    valueText: fmtPct(stats.savingPct, locale),
                    flex: barSavingFlex,
                    color: COLORS.savingBlue,
                  },
                  {
                    key: "left",
                    label: tr("Fri kontantstrøm", "Free cash"),
                    valueText: fmtPct(stats.leftPct, locale),
                    flex: barLeftFlex,
                    color: operatingProfit < 0 ? COLORS.red : COLORS.green,
                  },
                ]
              : undefined,
          bars:
            topCosts.length > 0
              ? topCosts.map((cat) => ({
                  key: cat.name,
                  label: translateCategory(cat.name, locale),
                  valueText: `${kr(Math.round(cat.amount))} · ${fmtPct(cat.pct, locale)}`,
                  pct: Math.min(100, Math.max(4, cat.pct)),
                  color: cat.color,
                }))
              : undefined,
          action: { type: "statistics" },
          actionLabel: tr("Se fordeling", "View breakdown"),
        };
      }

      case "break-even-runway": {
        const cogsPeriod = sumExpenseCategory("Varekostnad og innkjøp");
        const recurringCogsMonthly = activeExpenses
          .filter(
            (item) =>
              item.category === "Varekostnad og innkjøp" &&
              item.registeredPeriod !== "once",
          )
          .reduce(
            (acc, item) => acc + item.monthly * shareRatio(item.splits),
            0,
          );
        const fixedCostsPeriod = budget.recurringExpense * mult;

        let breakEvenPeriod = fixedCostsPeriod;
        let usesGrossMargin = false;
        if (cogsPeriod > 0 && totals.income > cogsPeriod) {
          const cmRatio = (totals.income - cogsPeriod) / totals.income;
          const fixedExCogs = Math.max(
            0,
            fixedCostsPeriod - recurringCogsMonthly * mult,
          );
          if (cmRatio > 0 && fixedExCogs > 0) {
            breakEvenPeriod = fixedExCogs / cmRatio;
            usesGrossMargin = true;
          }
        }

        const deltaToBreakEven = totals.income - breakEvenPeriod;
        const coveredPct =
          breakEvenPeriod > 0
            ? Math.round((totals.income / breakEvenPeriod) * 100)
            : totals.income > 0
              ? 100
              : 0;
        const isAboveBreakEven = breakEvenPeriod > 0 && deltaToBreakEven >= 0;

        const runwayBase =
          liquidReserveSaved > 0 ? liquidReserveSaved : totalSaved;
        const runwayMonths =
          runwayBase > 0 && monthlyBaselineExpense > 0
            ? runwayBase / monthlyBaselineExpense
            : null;

        return {
          id: cardId,
          icon: "speedometer-outline",
          kicker: tr("LIKVIDITET", "RUNWAY"),
          title: tr("Nullpunkt og buffer", "Break-even & runway"),
          badge:
            breakEvenPeriod > 0
              ? {
                  text: isAboveBreakEven
                    ? tr("Over nullpunkt", "Above break-even")
                    : tr("Under nullpunkt", "Below break-even"),
                  tone: isAboveBreakEven ? "positive" : "danger",
                }
              : undefined,
          bento: {
            primary:
              runwayMonths !== null
                ? formatRunwayMonths(runwayMonths, locale)
                : kr(Math.round(breakEvenPeriod)),
            primaryUnit: runwayMonths !== null ? undefined : unit,
            primaryTone:
              breakEvenPeriod > 0 && !isAboveBreakEven ? "danger" : "neutral",
            meta:
              breakEvenPeriod > 0
                ? isAboveBreakEven
                  ? tr("Over nullpunkt", "Above break-even")
                  : tr("Under nullpunkt", "Below break-even")
                : tr("Ingen buffer ennå", "No reserve yet"),
            metaTone:
              breakEvenPeriod > 0
                ? isAboveBreakEven
                  ? "positive"
                  : "danger"
                : "neutral",
            progressPct: Math.min(100, Math.max(4, coveredPct)),
            progressColor: isAboveBreakEven ? COLORS.green : COLORS.red,
          },
          headline: `${kr(Math.round(breakEvenPeriod))}${unit}`,
          headlineSub: usesGrossMargin
            ? tr(
                "Beregnet omsetning for å dekke faste kostnader (inkl. dekningsbidrag)",
                "Calculated revenue to cover fixed costs (including gross margin)",
              )
            : tr(
                "Beregnet omsetning for å dekke faste driftskostnader",
                "Calculated revenue to cover fixed operating costs",
              ),
          bars:
            breakEvenPeriod > 0
              ? [
                  {
                    key: "break-even-bar",
                    label: tr("Omsetning mot nullpunkt", "Revenue vs. break-even"),
                    valueText: isAboveBreakEven
                      ? `+${kr(Math.round(deltaToBreakEven))}`
                      : tr(
                          `Mangler ${kr(Math.round(Math.abs(deltaToBreakEven)))}`,
                          `Short ${kr(Math.round(Math.abs(deltaToBreakEven)))}`,
                        ),
                    pct: Math.min(100, Math.max(3, coveredPct)),
                    color: isAboveBreakEven ? COLORS.green : COLORS.red,
                    statusBadge: {
                      text: fmtPct(Math.min(999, coveredPct), locale),
                      tone: isAboveBreakEven ? "positive" : "danger",
                    },
                  },
                ]
              : undefined,
          facts: [
            {
              key: "runway",
              label: tr("Likviditetsbuffer (runway)", "Cash runway"),
              value:
                runwayMonths !== null
                  ? `${formatRunwayMonths(runwayMonths, locale)} (${kr(Math.round(runwayBase))})`
                  : tr("Ingen buffer registrert", "No reserve recorded"),
              tone:
                runwayMonths === null
                  ? "neutral"
                  : runwayMonths < 1.5
                    ? "warning"
                    : "positive",
              dotColor: COLORS.savingBlue,
            },
            {
              key: "burn",
              label: tr("Fast kostnadsbase", "Monthly burn rate"),
              value: `${kr(Math.round(budget.recurringExpense))}${tr("/mnd", "/mo")}`,
              dotColor: COLORS.amber,
            },
          ],
          action: { type: "budgetSection", section: "expense" },
          actionLabel: tr("Se kostnader", "View costs"),
          secondaryAction:
            runwayMonths === null
              ? {
                  label: tr("Legg til buffer", "Add reserve"),
                  action: { type: "add", kind: "goal" },
                }
              : undefined,
        };
      }

      case "owner-payout": {
        const operatingProfit = totals.income - totals.expense;
        const availableSurplus = totals.left;
        const payrollTotal = sumExpenseCategory("Lønn og personal");
        const isNegative = availableSurplus < 0;
        const surplusPct =
          totals.income > 0
            ? Math.round((availableSurplus / totals.income) * 100)
            : 0;

        const facts: OverviewFactRow[] = [
          {
            key: "op-profit",
            label: tr(
              "Driftsresultat før avsetninger",
              "Operating profit before reserves",
            ),
            value: `${kr(Math.round(operatingProfit))}${unit}`,
            dotColor: operatingProfit < 0 ? COLORS.red : COLORS.green,
          },
          {
            key: "reserves",
            label: tr("Planlagte avsetninger", "Planned reserves"),
            value: `${kr(Math.round(totals.saving))}${unit}`,
            dotColor: COLORS.savingBlue,
          },
        ];

        if (payrollTotal > 0) {
          facts.push({
            key: "payroll",
            label: tr("Registrert lønn", "Recorded payroll"),
            value: `${kr(Math.round(payrollTotal))}${unit}`,
            dotColor: COLORS.amber,
          });
        }

        return {
          id: cardId,
          icon: "cash-outline",
          kicker: tr("OVERSKUDD", "SURPLUS"),
          title: tr("Fritt overskudd", "Available surplus"),
          badge:
            totals.income > 0
              ? {
                  text: isNegative
                    ? tr("Underskudd", "Deficit")
                    : tr(
                        `${fmtPct(surplusPct, locale)} av omsetning`,
                        `${fmtPct(surplusPct, locale)} of revenue`,
                      ),
                  tone: isNegative ? "danger" : "positive",
                }
              : undefined,
          bento: {
            primary: isNegative ? kr(0) : kr(Math.round(availableSurplus)),
            primaryUnit: unit,
            primaryTone: isNegative ? "danger" : "positive",
            meta: isNegative
              ? tr("Underskudd", "Deficit")
              : tr("Før skatt og uttak", "Before tax & payouts"),
            metaTone: isNegative ? "danger" : "neutral",
            progressPct: isNegative
              ? 100
              : Math.min(100, Math.max(4, Math.max(0, surplusPct))),
            progressColor: isNegative ? COLORS.red : COLORS.green,
          },
          headline: isNegative
            ? `${kr(0)}${unit}`
            : `${kr(Math.round(availableSurplus))}${unit}`,
          headlineTone: isNegative ? "danger" : "positive",
          headlineSub: isNegative
            ? tr(
                `Registrert underskudd på ${kr(Math.round(Math.abs(availableSurplus)))}${unit}`,
                `Recorded deficit of ${kr(Math.round(Math.abs(availableSurplus)))}${unit}`,
              )
            : tr(
                "Etter registrerte kostnader og avsetninger — før skatt og uttak",
                "After recorded costs and reserves — before tax and payouts",
              ),
          facts,
          callout: {
            icon: "information-circle-outline",
            tone: "neutral",
            text: tr(
              "Beregnet kun ut fra registrerte tall, før selskapsskatt, arbeidsgiveravgift, feriepenger og utbyttevurdering.",
              "Calculated from recorded figures only, before corporate tax, payroll duties, and payout decisions.",
            ),
          },
          action: { type: "budget" },
          actionLabel: tr("Åpne resultat", "Open result"),
        };
      }

      case "state-money": {
        const stateExpenses = activeExpenses.filter(isStateExpenseItem);
        const stateExpensePeriod = stateExpenses.reduce(
          (acc, item) =>
            acc + itemPeriodAmount(item, annual) * shareRatio(item.splits),
          0,
        );
        const stateGoals = activeGoals.filter((g) => isStateGoalName(g.name));
        const stateGoalFlowPeriod = stateGoals.reduce(
          (acc, g) => acc + g.monthly * mult * shareRatio(g.splits),
          0,
        );
        const stateGoalSaved = stateGoals.reduce(
          (acc, g) => acc + g.saved * shareRatio(g.splits),
          0,
        );
        const stateTotalPeriod = stateExpensePeriod + stateGoalFlowPeriod;
        const shareOfRevenue =
          totals.income > 0
            ? Math.round((stateTotalPeriod / totals.income) * 100)
            : null;

        if (stateTotalPeriod <= 0 && stateGoalSaved <= 0) {
          return {
            id: cardId,
            icon: "receipt-outline",
            kicker: tr("SKATT OG MVA", "TAXES & VAT"),
            title: tr("Skatt og MVA", "Taxes & VAT"),
            bento: {
              primary: kr(0),
              meta: tr("Ikke registrert ennå", "None recorded yet"),
            },
            callout: {
              icon: "receipt-outline",
              tone: "neutral",
              text: tr(
                "Ingen skatt, MVA eller skattetrekkskonto registrert ennå.",
                "No taxes, VAT, or tax reserve accounts recorded yet.",
              ),
            },
            action: { type: "add", kind: "expense" },
            actionLabel: tr("Legg til skatt / MVA", "Add tax / VAT"),
            secondaryAction: {
              label: tr("Skattekonto", "Tax reserve"),
              action: { type: "add", kind: "goal" },
            },
          };
        }

        const facts: OverviewFactRow[] = [
          {
            key: "state-exp",
            label: tr("Registrert skatt og MVA", "Recorded taxes & VAT"),
            value: `${kr(Math.round(stateExpensePeriod))}${unit}`,
            dotColor: COLORS.red,
          },
          {
            key: "state-flow",
            label: tr("Avsetning til skattekonto", "Tax reserve transfer"),
            value: `${kr(Math.round(stateGoalFlowPeriod))}${unit}`,
            dotColor: COLORS.savingBlue,
          },
        ];

        if (stateGoalSaved > 0) {
          facts.push({
            key: "state-saved",
            label: tr("Avsatt på skatt-/MVA-konto", "Held in tax / VAT accounts"),
            value: kr(Math.round(stateGoalSaved)),
            tone: "positive",
            dotColor: COLORS.green,
          });
        }

        return {
          id: cardId,
          icon: "receipt-outline",
          kicker: tr("SKATT OG MVA", "TAXES & VAT"),
          title: tr("Skatt og MVA", "Taxes & VAT"),
          badge:
            shareOfRevenue !== null
              ? {
                  text: tr(
                    `${fmtPct(shareOfRevenue, locale)} av omsetning`,
                    `${fmtPct(shareOfRevenue, locale)} of revenue`,
                  ),
                  tone: "warning",
                }
              : undefined,
          bento: {
            primary: kr(Math.round(stateTotalPeriod)),
            primaryUnit: unit,
            meta:
              stateGoalSaved > 0
                ? tr(
                    `Avsatt: ${kr(Math.round(stateGoalSaved))}`,
                    `Held: ${kr(Math.round(stateGoalSaved))}`,
                  )
                : tr("Registrerte poster", "Recorded entries"),
            progressPct:
              shareOfRevenue !== null
                ? Math.min(100, Math.max(4, shareOfRevenue))
                : 0,
            progressColor: COLORS.amber,
          },
          headline: `${kr(Math.round(stateTotalPeriod))}${unit}`,
          headlineSub: tr(
            "Registrerte skatte- og MVA-poster (kun tall du selv har lagt inn)",
            "Recorded tax and VAT entries (based solely on your entered figures)",
          ),
          facts,
          action: { type: "budgetSection", section: "expense" },
          actionLabel: tr("Se skatt og avgifter", "View taxes & duties"),
          secondaryAction: {
            label: tr("Likviditet", "Liquidity"),
            action: { type: "tab", tab: "Likviditet" },
          },
        };
      }

      case "upcoming-renewals": {
        const upcoming: {
          id: string;
          name: string;
          kind: "insurance" | "subscription";
          date: Date;
          daysAway: number;
          annualCost: number;
        }[] = [];

        const today = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
        );

        for (const ins of activeInsurance) {
          const rawDate = ins.renewal || ins.expiryDate || "";
          const nextDate = nextRenewalOccurrence(rawDate, now);
          if (!nextDate) continue;
          const daysAway = Math.round(
            (nextDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
          );
          upcoming.push({
            id: `ins-${ins.id}`,
            name: translateCategory(ins.type, locale),
            kind: "insurance",
            date: nextDate,
            daysAway,
            annualCost: ins.monthly * 12 * shareRatio(ins.splits),
          });
        }

        for (const sub of activeSubscriptions) {
          const nextDate = nextRenewalOccurrence(sub.renewal || "", now);
          if (!nextDate) continue;
          const daysAway = Math.round(
            (nextDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
          );
          upcoming.push({
            id: `sub-${sub.id}`,
            name: translateCategory(sub.name, locale),
            kind: "subscription",
            date: nextDate,
            daysAway,
            annualCost: sub.monthly * 12 * shareRatio(sub.splits),
          });
        }

        upcoming.sort((a, b) => a.daysAway - b.daysAway);
        const topUpcoming = upcoming.slice(0, 3);

        if (topUpcoming.length === 0) {
          return {
            id: cardId,
            icon: "calendar-outline",
            kicker: tr("AVTALER", "RENEWALS"),
            title: tr("Fornyelser", "Renewals"),
            bento: {
              primary: "—",
              meta: tr("Ingen datoer lagt inn", "No dates added"),
            },
            callout: {
              icon: "calendar-outline",
              tone: "neutral",
              text: isBusiness
                ? tr(
                    "Legg inn fornyelsesdato på programvare eller forsikringer for å se hva som forfaller snart.",
                    "Add renewal dates on software or insurance to see what renews next.",
                  )
                : tr(
                    "Legg inn fornyelsesdato på forsikringer eller abonnement for å se hva som forfaller snart.",
                    "Add a renewal date on insurance or subscriptions to see what renews next.",
                  ),
            },
            action: {
              type: "tab",
              tab: isBusiness ? "Avtaler" : "Forsikringer",
            },
            actionLabel: isBusiness
              ? tr("Åpne avtaler", "Open agreements")
              : tr("Åpne forsikringer", "Open insurance"),
          };
        }

        const soonCount = upcoming.filter((u) => u.daysAway <= 30).length;
        const firstUp = topUpcoming[0];
        const firstDaysText =
          firstUp.daysAway === 0
            ? tr("I dag", "Today")
            : firstUp.daysAway === 1
              ? tr("I morgen", "Tomorrow")
              : tr(`Om ${firstUp.daysAway} d`, `In ${firstUp.daysAway}d`);

        return {
          id: cardId,
          icon: "calendar-outline",
          kicker: tr("AVTALER", "RENEWALS"),
          title: tr("Fornyelser", "Renewals"),
          badge:
            soonCount > 0
              ? {
                  text: tr(`${soonCount} innen 30 dager`, `${soonCount} within 30d`),
                  tone: "warning",
                }
              : {
                  text: countText(
                    upcoming.length,
                    tr("dato", "date"),
                    tr("datoer", "dates"),
                  ),
                  tone: "neutral",
                },
          bento: {
            primary: firstDaysText,
            primaryTone: firstUp.daysAway <= 14 ? "warning" : "neutral",
            meta: firstUp.name,
          },
          facts: topUpcoming.map((item) => ({
            key: item.id,
            label: `${item.name} · ${dateText(item.date)}`,
            value:
              item.daysAway === 0
                ? tr("I dag", "Today")
                : item.daysAway === 1
                  ? tr("I morgen", "Tomorrow")
                  : tr(`Om ${item.daysAway} d`, `In ${item.daysAway}d`),
            tone: item.daysAway <= 14 ? "warning" : "neutral",
            dotColor: item.kind === "insurance" ? COLORS.purple : COLORS.teal,
          })),
          action: {
            type: "tab",
            tab: isBusiness
              ? "Avtaler"
              : topUpcoming[0].kind === "insurance"
                ? "Forsikringer"
                : "Abonnement",
          },
          actionLabel: isBusiness
            ? tr("Åpne avtaler", "Open agreements")
            : topUpcoming[0].kind === "insurance"
              ? tr("Åpne forsikringer", "Open insurance")
              : tr("Åpne abonnement", "Open subscriptions"),
        };
      }

      case "loan-breakdown": {
        const loans = activeExpenses.filter(isLoanOrDebtItem);
        const loanTotal = loans.reduce(
          (acc, item) =>
            acc + itemPeriodAmount(item, annual) * shareRatio(item.splits),
          0,
        );
        const interestTotal = loans.reduce(
          (acc, item) =>
            acc +
            (item.interest ?? 0) *
              (item.registeredPeriod === "once" ? 1 : mult) *
              shareRatio(item.splits),
          0,
        );
        const principalTotal = loans.reduce(
          (acc, item) =>
            acc +
            (item.principal ?? 0) *
              (item.registeredPeriod === "once" ? 1 : mult) *
              shareRatio(item.splits),
          0,
        );
        const hasSplitDetails = interestTotal > 0 || principalTotal > 0;
        const shareOfIncome =
          totals.income > 0 ? Math.round((loanTotal / totals.income) * 100) : null;

        if (loanTotal <= 0) {
          return {
            id: cardId,
            icon: "card-outline",
            kicker: tr("GJELD", "DEBT"),
            title: tr("Lån og gjeld", "Loans & debt"),
            bento: {
              primary: kr(0),
              meta: tr("Ingen lån registrert", "No loans recorded"),
            },
            callout: {
              icon: "checkmark-circle-outline",
              tone: "positive",
              text: tr(
                "Ingen lån eller gjeldsposter er registrert i dette budsjettet.",
                "No loans or debt items recorded in this budget.",
              ),
            },
            action: { type: "budgetSection", section: "expense" },
            actionLabel: tr("Se utgifter", "View expenses"),
          };
        }

        const ipTotal = interestTotal + principalTotal;
        const interestPct =
          ipTotal > 0 ? Math.round((interestTotal / ipTotal) * 100) : 0;
        const principalPct = ipTotal > 0 ? 100 - interestPct : 0;

        return {
          id: cardId,
          icon: "card-outline",
          kicker: tr("GJELD", "DEBT"),
          title: tr("Lån og gjeld", "Loans & debt"),
          badge:
            shareOfIncome !== null
              ? {
                  text: tr(
                    `${fmtPct(shareOfIncome, locale)} av inntekt`,
                    `${fmtPct(shareOfIncome, locale)} of income`,
                  ),
                  tone: shareOfIncome > 35 ? "warning" : "neutral",
                }
              : undefined,
          bento: {
            primary: kr(Math.round(loanTotal)),
            primaryUnit: unit,
            meta: hasSplitDetails
              ? tr(
                  `Renter ${fmtPct(interestPct, locale)} · Avdrag ${fmtPct(principalPct, locale)}`,
                  `Interest ${fmtPct(interestPct, locale)} · Principal ${fmtPct(principalPct, locale)}`,
                )
              : shareOfIncome !== null
                ? tr(
                    `${fmtPct(shareOfIncome, locale)} av inntekt`,
                    `${fmtPct(shareOfIncome, locale)} of income`,
                  )
                : countText(loans.length, tr("post", "item"), tr("poster", "items")),
            progressPct:
              shareOfIncome !== null
                ? Math.min(100, Math.max(4, shareOfIncome))
                : undefined,
            progressColor: COLORS.red,
          },
          headline: `${kr(Math.round(loanTotal))}${unit}`,
          headlineSub: countText(
            loans.length,
            tr("registrert lån / gjeldspost", "recorded loan / debt item"),
            tr("registrerte lån / gjeldsposter", "recorded loan / debt items"),
          ),
          stackedBar: hasSplitDetails
            ? [
                {
                  key: "interest",
                  label: tr("Renter", "Interest"),
                  valueText: `${kr(Math.round(interestTotal))} · ${fmtPct(interestPct, locale)}`,
                  flex: Math.max(1, interestPct),
                  color: COLORS.red,
                },
                {
                  key: "principal",
                  label: tr("Avdrag", "Principal"),
                  valueText: `${kr(Math.round(principalTotal))} · ${fmtPct(principalPct, locale)}`,
                  flex: Math.max(1, principalPct),
                  color: COLORS.green,
                },
              ]
            : undefined,
          callout: !hasSplitDetails
            ? {
                icon: "information-circle-outline",
                tone: "neutral",
                text: tr(
                  "Legg inn renter og avdrag på lånet for å se fordelingen mellom rente og avdrag.",
                  "Enter interest and principal on your loan to see the split here.",
                ),
              }
            : undefined,
          action: { type: "budgetSection", section: "debt" },
          actionLabel: tr("Se lån og gjeld", "View loans & debt"),
        };
      }

      case "fixed-baseline": {
        const fixedTotalPeriod = budget.recurringExpense * mult;
        const fixedPct =
          totals.income > 0
            ? Math.round((fixedTotalPeriod / totals.income) * 100)
            : null;
        const manualFixedPeriod =
          (budget.recurringExpense -
            totalInsuranceMonthly -
            totalSubscriptionsMonthly) *
          mult;

        return {
          id: cardId,
          icon: "lock-closed-outline",
          kicker: tr("FAST NIVÅ", "FIXED"),
          title: tr("Faste utgifter", "Fixed costs"),
          badge:
            fixedPct !== null
              ? {
                  text: tr(
                    `${fmtPct(fixedPct, locale)} av inntekt`,
                    `${fmtPct(fixedPct, locale)} of income`,
                  ),
                  tone:
                    fixedPct > 80
                      ? "danger"
                      : fixedPct > 65
                        ? "warning"
                        : "positive",
                }
              : undefined,
          bento: {
            primary: kr(Math.round(fixedTotalPeriod)),
            primaryUnit: unit,
            meta:
              fixedPct !== null
                ? tr(
                    `${fmtPct(fixedPct, locale)} av inntekt`,
                    `${fmtPct(fixedPct, locale)} of income`,
                  )
                : tr("Løpende poster", "Recurring items"),
            progressPct:
              fixedPct !== null ? Math.min(100, Math.max(4, fixedPct)) : 0,
            progressColor:
              fixedPct !== null && fixedPct > 80 ? COLORS.red : COLORS.green,
          },
          headline: `${kr(Math.round(fixedTotalPeriod))}${unit}`,
          headlineSub: tr(
            "Løpende utgifter utenom engangsposter og sparing",
            "Recurring costs excluding one-time items and savings",
          ),
          facts: [
            {
              key: "manual-fixed",
              label: tr("Faste utgifter", "Fixed expenses"),
              value: `${kr(Math.round(Math.max(0, manualFixedPeriod)))}${unit}`,
              dotColor: COLORS.green,
            },
            {
              key: "ins-fixed",
              label: tr("Forsikringer", "Insurance"),
              value: `${kr(Math.round(totalInsuranceMonthly * mult))}${unit}`,
              dotColor: COLORS.purple,
            },
            {
              key: "sub-fixed",
              label: tr("Abonnement", "Subscriptions"),
              value: `${kr(Math.round(totalSubscriptionsMonthly * mult))}${unit}`,
              dotColor: COLORS.teal,
            },
          ],
          action: { type: "budgetSection", section: "expense" },
          actionLabel: tr("Se faste utgifter", "View fixed expenses"),
        };
      }

      case "insurance-subs": {
        const combinedPeriod =
          (totalInsuranceMonthly + totalSubscriptionsMonthly) * mult;
        const combinedAnnual =
          (totalInsuranceMonthly + totalSubscriptionsMonthly) * 12;

        return {
          id: cardId,
          icon: "shield-checkmark-outline",
          kicker: tr("AVTALER", "PLANS"),
          title: tr("Faste avtaler", "Recurring plans"),
          badge:
            stats.duplicates.length > 0
              ? {
                  text: tr(
                    `${stats.duplicates.length} mulig duplikat`,
                    `${stats.duplicates.length} possible duplicate`,
                  ),
                  tone: "warning",
                }
              : undefined,
          bento: {
            primary: kr(Math.round(combinedPeriod)),
            primaryUnit: unit,
            meta: !annual
              ? `${kr(Math.round(combinedAnnual))}${tr("/år", "/yr")}`
              : `${kr(Math.round(combinedAnnual / 12))}${tr("/mnd", "/mo")}`,
          },
          headline: `${kr(Math.round(combinedPeriod))}${unit}`,
          headlineSub: !annual
            ? tr(
                `Til sammen ${kr(Math.round(combinedAnnual))} per år`,
                `Totaling ${kr(Math.round(combinedAnnual))} per year`,
              )
            : tr(
                `Til sammen ${kr(Math.round(combinedAnnual / 12))} per måned`,
                `Totaling ${kr(Math.round(combinedAnnual / 12))} per month`,
              ),
          facts: [
            {
              key: "ins",
              label: tr(
                `Forsikringer (${countText(activeInsurance.length, "avtale", "avtaler")})`,
                `Insurance (${countText(activeInsurance.length, "policy", "policies")})`,
              ),
              value: `${kr(Math.round(totalInsuranceMonthly * mult))}${unit}`,
              dotColor: COLORS.purple,
            },
            {
              key: "subs",
              label: tr(
                `Abonnement (${countText(activeSubscriptions.length, "tjeneste", "tjenester")})`,
                `Subscriptions (${countText(activeSubscriptions.length, "plan", "plans")})`,
              ),
              value: `${kr(Math.round(totalSubscriptionsMonthly * mult))}${unit}`,
              dotColor: COLORS.teal,
            },
          ],
          action: { type: "tab", tab: "Forsikringer" },
          actionLabel: tr("Forsikringer", "Insurance"),
          secondaryAction: {
            label: tr("Abonnement", "Subscriptions"),
            action: { type: "tab", tab: "Abonnement" },
          },
        };
      }

      case "departments": {
        const deptBuckets = stats.peopleBreakdown.filter((b) => b.totalExpense > 0);
        const totalAllExpense = deptBuckets.reduce(
          (acc, b) => acc + b.totalExpense,
          0,
        );

        if (data.people.length === 0 || deptBuckets.length === 0) {
          return {
            id: cardId,
            icon: "business-outline",
            kicker: tr("AVDELINGER", "DEPARTMENTS"),
            title: tr("Avdelinger", "Departments"),
            bento: {
              primary: "—",
              meta: tr("Legg til avdeling", "Add department"),
            },
            callout: {
              icon: "business-outline",
              tone: "neutral",
              text: tr(
                "Legg til avdelinger under Personer og avdelinger for å se kostnader per avdeling.",
                "Add departments under People & departments to track costs by department.",
              ),
            },
            action: { type: "people" },
            actionLabel: tr("Personer og avdelinger", "People & departments"),
          };
        }

        const topDept = deptBuckets[0];
        const topPct =
          totalAllExpense > 0
            ? Math.round((topDept.totalExpense / totalAllExpense) * 100)
            : 0;

        return {
          id: cardId,
          icon: "business-outline",
          kicker: tr("AVDELINGER", "DEPARTMENTS"),
          title: tr("Avdelinger", "Departments"),
          badge: {
            text: countText(
              deptBuckets.length,
              tr("gruppe", "group"),
              tr("grupper", "groups"),
            ),
            tone: "neutral",
          },
          bento: {
            primary: topDept.isShared ? tr("Felles", "Shared") : topDept.name,
            meta: `${kr(Math.round(topDept.totalExpense))} · ${fmtPct(topPct, locale)}`,
            progressPct: Math.min(100, Math.max(4, topPct)),
            progressColor: topDept.color,
          },
          bars: deptBuckets.slice(0, 4).map((b) => {
            const pct =
              totalAllExpense > 0
                ? Math.round((b.totalExpense / totalAllExpense) * 100)
                : 0;
            return {
              key: b.id,
              label: b.isShared ? tr("Felles", "Shared") : b.name,
              valueText: `${kr(Math.round(b.totalExpense))} · ${fmtPct(pct, locale)}`,
              pct: Math.min(100, Math.max(3, pct)),
              color: b.color,
            };
          }),
          action: { type: "statistics" },
          actionLabel: tr("Se fordeling", "View breakdown"),
        };
      }

      case "software-saas": {
        const combinedPeriod =
          (totalSubscriptionsMonthly + totalInsuranceMonthly) * mult;
        const topDup = stats.duplicates[0];

        return {
          id: cardId,
          icon: "layers-outline",
          kicker: tr("AVTALER", "POLICIES"),
          title: tr("Verktøy og avtaler", "Tools & policies"),
          badge: topDup
            ? {
                text: tr("Mulig duplikat", "Possible duplicate"),
                tone: "warning",
              }
            : undefined,
          bento: {
            primary: kr(Math.round(combinedPeriod)),
            primaryUnit: unit,
            meta: tr(
              `${activeSubscriptions.length} tjenester · ${activeInsurance.length} forsikringer`,
              `${activeSubscriptions.length} tools · ${activeInsurance.length} policies`,
            ),
          },
          headline: `${kr(Math.round(combinedPeriod))}${unit}`,
          headlineSub: tr(
            `${countText(activeSubscriptions.length, "tjeneste", "tjenester")} og ${countText(activeInsurance.length, "forsikring", "forsikringer")}`,
            `${countText(activeSubscriptions.length, "subscription", "subscriptions")} and ${countText(activeInsurance.length, "policy", "policies")}`,
          ),
          facts: [
            {
              key: "saas",
              label: tr("Programvare og SaaS", "Software & SaaS"),
              value: `${kr(Math.round(totalSubscriptionsMonthly * mult))}${unit}`,
              dotColor: COLORS.teal,
            },
            {
              key: "ins",
              label: tr("Bedriftsforsikringer", "Business insurance"),
              value: `${kr(Math.round(totalInsuranceMonthly * mult))}${unit}`,
              dotColor: COLORS.purple,
            },
          ],
          callout: topDup
            ? {
                icon: "copy-outline",
                tone: "warning",
                text: tr(
                  `Mulig duplikat: ${topDup.count}× ${topDup.displayName} (${kr(Math.round(topDup.annualTotal))}/år).`,
                  `Possible duplicate: ${topDup.count}× ${topDup.displayName} (${kr(Math.round(topDup.annualTotal))}/yr).`,
                ),
              }
            : undefined,
          action: { type: "tab", tab: "Avtaler" },
          actionLabel: tr("Åpne avtaler", "Open agreements"),
        };
      }

      case "payroll-cogs": {
        const payrollTotal = sumExpenseCategory("Lønn og personal");
        const cogsTotal = sumExpenseCategory("Varekostnad og innkjøp");
        const payrollPct =
          totals.income > 0
            ? Math.round((payrollTotal / totals.income) * 100)
            : 0;
        const grossMarginPct =
          totals.income > 0 && cogsTotal > 0
            ? Math.round(((totals.income - cogsTotal) / totals.income) * 100)
            : null;

        return {
          id: cardId,
          icon: "stats-chart-outline",
          kicker: tr("KOSTNADER", "COSTS"),
          title: tr("Lønn og varekost", "Payroll & COGS"),
          badge:
            grossMarginPct !== null
              ? {
                  text: tr(
                    `Bruttomargin ${fmtPct(grossMarginPct, locale)}`,
                    `Gross margin ${fmtPct(grossMarginPct, locale)}`,
                  ),
                  tone: grossMarginPct >= 40 ? "positive" : "neutral",
                }
              : undefined,
          bento: {
            primary: kr(Math.round(payrollTotal + cogsTotal)),
            primaryUnit: unit,
            meta:
              grossMarginPct !== null
                ? tr(
                    `Bruttomargin ${fmtPct(grossMarginPct, locale)}`,
                    `Gross margin ${fmtPct(grossMarginPct, locale)}`,
                  )
                : tr(
                    `Lønn ${fmtPct(payrollPct, locale)} av omsetning`,
                    `Payroll ${fmtPct(payrollPct, locale)} of revenue`,
                  ),
          },
          facts: [
            {
              key: "payroll",
              label: tr("Lønn og personal", "Payroll & staff"),
              value:
                totals.income > 0 && payrollTotal > 0
                  ? `${kr(Math.round(payrollTotal))} (${fmtPct(payrollPct, locale)})`
                  : `${kr(Math.round(payrollTotal))}${unit}`,
              dotColor: COLORS.green,
            },
            {
              key: "cogs",
              label: tr("Varekostnad og innkjøp", "Cost of goods"),
              value: `${kr(Math.round(cogsTotal))}${unit}`,
              dotColor: COLORS.amber,
            },
          ],
          action: { type: "budgetSection", section: "expense" },
          actionLabel: tr("Se kostnader", "View costs"),
        };
      }
    }
  };

  const { ids: rawSelectedIds, isCustomized } = resolveSelectedOverviewCards(
    budgetType,
    data.overviewCards,
  );
  const selectedIds: OverviewCardId[] =
    !isCustomized && budgetType === "personal" && data.people.length < 2
      ? rawSelectedIds.map((id) =>
          id === "expense-split" ? "fixed-baseline" : id,
        )
      : rawSelectedIds;

  return {
    budgetType,
    sectionTitle: isBusiness
      ? tr("Bedriftens økonomi", "Business finances")
      : tr("Økonomien din", "Your finances"),
    periodTag: annual ? tr("Per år", "Per year") : tr("Per måned", "Per month"),
    selectedIds,
    isCustomized,
    cards: selectedIds.map(buildCard),
  };
}
