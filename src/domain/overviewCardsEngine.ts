import type {
  AppData,
  AppLocale,
  BudgetItem,
  BudgetSummary,
  BudgetType,
  FormKind,
  Icon,
  PersonFilter,
  Tab,
} from "./types";
import { resolveBudgetType } from "./catalogs";
import {
  countText,
  fmtPct,
  getFormattingPreferences,
  kr,
  normalizeSearchText,
} from "./formatters";
import {
  computeStatistics,
  getBudgetShareForPerson,
  isAllPersonFilter,
} from "./statisticsEngine";
import { translateCategory } from "../i18n/translations";

export type OverviewCardTone = "neutral" | "positive" | "warning" | "danger";

export type OverviewCardAction =
  | { type: "statistics" }
  | { type: "budgetSection"; section: "income" | "expense" | "saving" }
  | { type: "tab"; tab: Tab }
  | { type: "add"; kind: Exclude<FormKind, null> };

export type OverviewMetricCardModel = {
  id: string;
  icon: Icon;
  label: string;
  value: string;
  sublabel: string;
  dotColor?: string;
  tone?: OverviewCardTone;
  progressPct?: number;
  progressColor?: string;
  action: OverviewCardAction;
  addKind?: Exclude<FormKind, null>;
  addLabel?: string;
};

export type OverviewPulseSegment = {
  key: string;
  label: string;
  valueText: string;
  flex: number;
  color: string;
  tone?: OverviewCardTone;
};

export type OverviewPulseModel = {
  icon: Icon;
  title: string;
  badgeText: string;
  badgeTone: OverviewCardTone;
  hasIncome: boolean;
  emptyPrompt: string;
  segments: OverviewPulseSegment[];
  action: OverviewCardAction;
};

export type OverviewDashboardModel = {
  budgetType: BudgetType;
  sectionTitle: string;
  periodTag: string;
  pulse: OverviewPulseModel;
  cards: OverviewMetricCardModel[];
};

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

function isLoanOrDebtItem(item: BudgetItem): boolean {
  if (item.category === "Gjeld") return true;
  if ((item.interest ?? 0) > 0 || (item.principal ?? 0) > 0) return true;
  const norm = normalizeSearchText(item.name);
  return LOAN_KEYWORDS.some((kw) => norm.includes(kw));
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

const PULSE_COLORS = {
  expense: "#A8453C",
  saving: "#2E5E8C",
  left: "#0C624E",
  warning: "#95610F",
} as const;

export function buildOverviewDashboard({
  data,
  budget,
  monthKey,
  annual,
  personFilter,
  locale = getFormattingPreferences().locale,
}: {
  data: AppData;
  budget: BudgetSummary;
  monthKey: string;
  annual: boolean;
  personFilter: PersonFilter;
  locale?: AppLocale;
}): OverviewDashboardModel {
  const isEn = locale === "en";
  const tr = (nb: string, en: string) => (isEn ? en : nb);
  const budgetType = resolveBudgetType(data.budgetType);
  const isBusiness = budgetType === "business";
  const mult = annual ? 12 : 1;
  const totals = annual ? budget.annual : budget;

  const validPersonIds = new Set(data.people.map((p) => p.id));
  const shareRatio = (splits?: { personId: string; share: number }[]) =>
    getBudgetShareForPerson(splits, personFilter, validPersonIds) / 100;

  const stats = computeStatistics(data, monthKey, annual, personFilter);
  const topCategory = stats.categories[0] ?? null;

  // Filtered collections & totals
  const activeExpenses = data.expenses.filter(
    (item) =>
      isItemActiveForPeriod(item, monthKey, annual) &&
      shareRatio(item.splits) > 0,
  );
  const activeRecurringIncomes = data.incomes.filter(
    (item) => item.registeredPeriod !== "once" && shareRatio(item.splits) > 0,
  );
  const activeInsurance = data.insurance.filter(
    (item) => shareRatio(item.splits) > 0,
  );
  const activeSubscriptions = data.subscriptions.filter(
    (item) => shareRatio(item.splits) > 0,
  );
  const activeGoals = data.goals.filter((item) => shareRatio(item.splits) > 0);

  const totalInsurancePeriod = activeInsurance.reduce(
    (acc, item) => acc + item.monthly * mult * shareRatio(item.splits),
    0,
  );
  const totalSubscriptionsPeriod = activeSubscriptions.reduce(
    (acc, item) => acc + item.monthly * mult * shareRatio(item.splits),
    0,
  );

  const totalSaved = activeGoals.reduce(
    (acc, g) => acc + g.saved * shareRatio(g.splits),
    0,
  );
  const totalGoalTarget = activeGoals.reduce(
    (acc, g) => acc + g.target * shareRatio(g.splits),
    0,
  );
  const bufferSaved = activeGoals
    .filter((g) => g.category === "Buffer")
    .reduce((acc, g) => acc + g.saved * shareRatio(g.splits), 0);
  const liquidReserveSaved = activeGoals
    .filter((g) => g.category === "Buffer" || g.category === "Sparekonto")
    .reduce((acc, g) => acc + g.saved * shareRatio(g.splits), 0);

  const fixedExpensePeriod = budget.recurringExpense * mult;
  const fixedShareOfIncomePct =
    totals.income > 0
      ? Math.round((fixedExpensePeriod / totals.income) * 100)
      : null;
  const fixedShareOfExpensePct =
    totals.expense > 0
      ? Math.round((fixedExpensePeriod / totals.expense) * 100)
      : null;

  const insShareOfExpensePct =
    totals.expense > 0
      ? Math.round((totalInsurancePeriod / totals.expense) * 100)
      : 0;
  const subShareOfExpensePct =
    totals.expense > 0
      ? Math.round((totalSubscriptionsPeriod / totals.expense) * 100)
      : 0;

  const sumExpenseCategory = (category: string): number =>
    activeExpenses
      .filter((item) => item.category === category)
      .reduce(
        (acc, item) =>
          acc + itemPeriodAmount(item, annual) * shareRatio(item.splits),
        0,
      );

  const loanAndDebtItems = activeExpenses.filter(isLoanOrDebtItem);
  const loanAndDebtTotal = loanAndDebtItems.reduce(
    (acc, item) =>
      acc + itemPeriodAmount(item, annual) * shareRatio(item.splits),
    0,
  );
  const housingTotal = sumExpenseCategory("Bolig");
  const payrollTotal = sumExpenseCategory("Lønn og personal");
  const taxTotal = sumExpenseCategory("Skatt og avgifter");
  const cogsTotal = sumExpenseCategory("Varekostnad og innkjøp");

  const oneTimeExpensePeriod = annual
    ? totals.expense - fixedExpensePeriod
    : budget.oneTimeExpense;

  const monthlyBaselineExpense =
    budget.recurringExpense > 0 ? budget.recurringExpense : budget.expense;

  const goalProgressPct =
    totalGoalTarget > 0
      ? Math.min(100, Math.round((totalSaved / totalGoalTarget) * 100))
      : undefined;

  // Segmented pulse bar
  const barExpenseFlex = Math.max(0, Math.min(100, stats.expensePct));
  const barSavingFlex = Math.max(
    0,
    Math.min(100 - barExpenseFlex, stats.savingPct),
  );
  const barLeftFlex = Math.max(0, 100 - barExpenseFlex - barSavingFlex);

  const duplicateCount = stats.duplicates.length;

  // Shared cards builders
  const insuranceCard: OverviewMetricCardModel = {
    id: "insurance",
    icon: "shield-checkmark-outline",
    label: tr("Forsikringer", "Insurance"),
    value: kr(Math.round(totalInsurancePeriod)),
    sublabel:
      activeInsurance.length === 0
        ? tr("Ingen registrert", "None recorded")
        : totals.expense > 0
          ? `${countText(activeInsurance.length, tr("avtale", "policy"), tr("avtaler", "policies"))} · ${fmtPct(insShareOfExpensePct, locale)}`
          : countText(
              activeInsurance.length,
              tr("avtale", "policy"),
              tr("avtaler", "policies"),
            ),
    action: { type: "tab", tab: "Forsikringer" },
    addKind: "insurance",
    addLabel: tr("Legg til forsikring", "Add insurance"),
  };

  const subscriptionCard: OverviewMetricCardModel = {
    id: "subscriptions",
    icon: "repeat-outline",
    label: isBusiness
      ? tr("Programvare og SaaS", "Software & SaaS")
      : tr("Abonnement", "Subscriptions"),
    value: kr(Math.round(totalSubscriptionsPeriod)),
    sublabel:
      duplicateCount > 0
        ? tr(
            `Mulig duplikat (${duplicateCount})`,
            `Possible duplicate (${duplicateCount})`,
          )
        : activeSubscriptions.length === 0
          ? tr("Ingen registrert", "None recorded")
          : totals.expense > 0
            ? `${countText(activeSubscriptions.length, tr("tjeneste", "service"), tr("tjenester", "services"))} · ${fmtPct(subShareOfExpensePct, locale)}`
            : countText(
                activeSubscriptions.length,
                tr("tjeneste", "service"),
                tr("tjenester", "services"),
              ),
    tone: duplicateCount > 0 ? "warning" : "neutral",
    action: { type: "tab", tab: "Abonnement" },
    addKind: "subscription",
    addLabel: tr("Legg til abonnement", "Add subscription"),
  };

  const topCategoryCard: OverviewMetricCardModel = {
    id: "top-category",
    icon: "stats-chart-outline",
    label: isBusiness
      ? tr("Største kostnad", "Top cost driver")
      : tr("Største utgift", "Top category"),
    value: topCategory ? kr(Math.round(topCategory.amount)) : "–",
    sublabel: topCategory
      ? `${translateCategory(topCategory.name, locale)} · ${fmtPct(topCategory.pct, locale)}`
      : tr("Ingen utgifter ennå", "No expenses yet"),
    dotColor: topCategory?.color,
    progressPct: topCategory ? Math.min(100, Math.max(4, topCategory.pct)) : undefined,
    progressColor: topCategory?.color,
    action: { type: "statistics" },
  };

  const fixedCostsProgressColor =
    fixedShareOfIncomePct === null
      ? undefined
      : fixedShareOfIncomePct > 80
        ? PULSE_COLORS.expense
        : fixedShareOfIncomePct > 65
          ? PULSE_COLORS.warning
          : PULSE_COLORS.left;

  const fixedCostsCard: OverviewMetricCardModel = {
    id: "fixed-costs",
    icon: isBusiness ? "pulse-outline" : "calendar-outline",
    label: isBusiness
      ? tr("Faste driftskostnader", "Fixed operating costs")
      : tr("Faste kostnader", "Fixed costs"),
    value: kr(Math.round(fixedExpensePeriod)),
    sublabel:
      fixedShareOfIncomePct !== null
        ? isBusiness
          ? tr(
              `${fmtPct(fixedShareOfIncomePct, locale)} av omsetning`,
              `${fmtPct(fixedShareOfIncomePct, locale)} of revenue`,
            )
          : tr(
              `${fmtPct(fixedShareOfIncomePct, locale)} av inntekt`,
              `${fmtPct(fixedShareOfIncomePct, locale)} of income`,
            )
        : fixedShareOfExpensePct !== null
          ? isBusiness
            ? annual
              ? tr("Fast kostnadsbase/år", "Annual fixed base")
              : tr("Månedlig burn rate", "Monthly burn rate")
            : tr(
                `${fmtPct(fixedShareOfExpensePct, locale)} av utgifter`,
                `${fmtPct(fixedShareOfExpensePct, locale)} of expenses`,
              )
          : tr("Ingen faste poster", "No fixed items"),
    progressPct:
      fixedShareOfIncomePct !== null
        ? Math.min(100, Math.max(0, fixedShareOfIncomePct))
        : undefined,
    progressColor: fixedCostsProgressColor,
    tone:
      fixedShareOfIncomePct !== null && fixedShareOfIncomePct > 85
        ? "danger"
        : "neutral",
    action: { type: "budgetSection", section: "expense" },
    addKind: "expense",
    addLabel: tr("Legg til utgift", "Add expense"),
  };

  const periodTag = annual
    ? tr("Per år", "Per year")
    : tr("Per måned", "Per month");

  if (isBusiness) {
    const operatingProfit = totals.income - totals.expense;
    const operatingMarginPct =
      totals.income > 0
        ? Math.round((operatingProfit / totals.income) * 100)
        : 0;

    const pulse: OverviewPulseModel = {
      icon: "trending-up-outline",
      title: tr("Driftsmargin", "Operating margin"),
      badgeText:
        totals.income > 0
          ? fmtPct(operatingMarginPct, locale)
          : tr("Mangler inntekt", "No revenue"),
      badgeTone:
        totals.income <= 0
          ? "neutral"
          : operatingMarginPct < 0
            ? "danger"
            : operatingMarginPct < 10
              ? "warning"
              : "positive",
      hasIncome: totals.income > 0,
      emptyPrompt: tr(
        "Legg til inntekter for å se driftsmargin og kostnadsandel.",
        "Add revenue to see operating margin and cost share.",
      ),
      segments: [
        {
          key: "expense",
          label: tr("Kostnader", "Costs"),
          valueText: fmtPct(stats.expensePct, locale),
          flex: barExpenseFlex,
          color: PULSE_COLORS.expense,
        },
        {
          key: "saving",
          label: tr("Avsetninger", "Reserves"),
          valueText: fmtPct(stats.savingPct, locale),
          flex: barSavingFlex,
          color: PULSE_COLORS.saving,
        },
        {
          key: "operating",
          label: tr("Driftsresultat", "Operating profit"),
          valueText: kr(Math.round(operatingProfit)),
          flex: barLeftFlex,
          color: operatingProfit < 0 ? PULSE_COLORS.expense : PULSE_COLORS.left,
          tone: operatingProfit < 0 ? "danger" : "positive",
        },
      ],
      action:
        totals.income > 0
          ? { type: "statistics" }
          : { type: "add", kind: "income" },
    };

    const runwayBase = liquidReserveSaved > 0 ? liquidReserveSaved : totalSaved;
    const runwayMonths =
      runwayBase > 0 && monthlyBaselineExpense > 0
        ? runwayBase / monthlyBaselineExpense
        : null;

    const liquidityCard: OverviewMetricCardModel = {
      id: "liquidity-runway",
      icon: "wallet-outline",
      label: tr("Likviditet og buffer", "Liquidity & runway"),
      value: kr(Math.round(totalSaved)),
      sublabel:
        runwayMonths !== null
          ? tr(
              `Dekker ${formatRunwayMonths(runwayMonths, locale)} drift`,
              `Covers ${formatRunwayMonths(runwayMonths, locale)} runway`,
            )
          : activeGoals.length > 0
            ? countText(
                activeGoals.length,
                tr("avsetning", "reserve"),
                tr("avsetninger", "reserves"),
              )
            : tr("Ingen buffer registrert", "No reserve recorded"),
      progressPct: goalProgressPct,
      progressColor: PULSE_COLORS.saving,
      tone:
        runwayMonths !== null && runwayMonths < 1
          ? "warning"
          : runwayMonths !== null && runwayMonths >= 3
            ? "positive"
            : "neutral",
      action: { type: "tab", tab: "Sparing" },
      addKind: "goal",
      addLabel: tr("Legg til avsetning", "Add reserve"),
    };

    // Adaptive 4th business card
    let adaptiveBusinessCard: OverviewMetricCardModel;
    const departmentBreakdown = isAllPersonFilter(personFilter)
      ? stats.peopleBreakdown.filter((b) => {
          if (b.isShared || b.totalExpense <= 0) return false;
          const person = data.people.find((p) => p.id === b.id);
          return person?.kind === "department";
        })
      : [];

    if (payrollTotal > 0) {
      const share =
        totals.income > 0
          ? Math.round((payrollTotal / totals.income) * 100)
          : totals.expense > 0
            ? Math.round((payrollTotal / totals.expense) * 100)
            : 0;
      adaptiveBusinessCard = {
        id: "payroll",
        icon: "people-outline",
        label: tr("Lønn og personal", "Payroll & staff"),
        value: kr(Math.round(payrollTotal)),
        sublabel:
          totals.income > 0
            ? tr(
                `${fmtPct(share, locale)} av omsetning`,
                `${fmtPct(share, locale)} of revenue`,
              )
            : tr(
                `${fmtPct(share, locale)} av kostnader`,
                `${fmtPct(share, locale)} of costs`,
              ),
        action: { type: "budgetSection", section: "expense" },
      };
    } else if (taxTotal > 0) {
      const share =
        totals.income > 0
          ? Math.round((taxTotal / totals.income) * 100)
          : totals.expense > 0
            ? Math.round((taxTotal / totals.expense) * 100)
            : 0;
      adaptiveBusinessCard = {
        id: "taxes",
        icon: "receipt-outline",
        label: tr("Skatt og avgifter", "Taxes & duties"),
        value: kr(Math.round(taxTotal)),
        sublabel:
          totals.income > 0
            ? tr(
                `${fmtPct(share, locale)} av omsetning`,
                `${fmtPct(share, locale)} of revenue`,
              )
            : tr(
                `${fmtPct(share, locale)} av kostnader`,
                `${fmtPct(share, locale)} of costs`,
              ),
        action: { type: "budgetSection", section: "expense" },
      };
    } else if (cogsTotal > 0) {
      const grossMarginPct =
        totals.income > 0
          ? Math.round(((totals.income - cogsTotal) / totals.income) * 100)
          : null;
      adaptiveBusinessCard = {
        id: "cogs",
        icon: "cube-outline",
        label: tr("Varekostnad", "Cost of goods"),
        value: kr(Math.round(cogsTotal)),
        sublabel:
          grossMarginPct !== null
            ? tr(
                `Bruttomargin ${fmtPct(grossMarginPct, locale)}`,
                `Gross margin ${fmtPct(grossMarginPct, locale)}`,
              )
            : tr(
                `${fmtPct(totals.expense > 0 ? Math.round((cogsTotal / totals.expense) * 100) : 0, locale)} av kostnader`,
                `${fmtPct(totals.expense > 0 ? Math.round((cogsTotal / totals.expense) * 100) : 0, locale)} of costs`,
              ),
        action: { type: "budgetSection", section: "expense" },
      };
    } else if (departmentBreakdown.length > 0) {
      const topDept = departmentBreakdown[0];
      const deptPct =
        totals.expense > 0
          ? Math.round((topDept.totalExpense / totals.expense) * 100)
          : 0;
      adaptiveBusinessCard = {
        id: "top-department",
        icon: "business-outline",
        label: tr("Største avdeling", "Top department"),
        value: kr(Math.round(topDept.totalExpense)),
        sublabel: `${topDept.name} · ${fmtPct(deptPct, locale)}`,
        dotColor: topDept.color,
        action: { type: "statistics" },
      };
    } else {
      const recurringIncomePeriod = budget.recurringIncome * mult;
      const recurringShare =
        totals.income > 0
          ? Math.round((recurringIncomePeriod / totals.income) * 100)
          : 0;
      adaptiveBusinessCard = {
        id: "recurring-revenue",
        icon: "cash-outline",
        label: tr("Faste inntekter", "Recurring revenue"),
        value: kr(Math.round(recurringIncomePeriod)),
        sublabel:
          activeRecurringIncomes.length === 0
            ? tr("Ingen faste kilder", "No recurring streams")
            : totals.income > 0
              ? `${countText(activeRecurringIncomes.length, tr("kilde", "stream"), tr("kilder", "streams"))} · ${fmtPct(recurringShare, locale)}`
              : countText(
                  activeRecurringIncomes.length,
                  tr("kilde", "stream"),
                  tr("kilder", "streams"),
                ),
        action: { type: "budgetSection", section: "income" },
        addKind: "income",
        addLabel: tr("Legg til inntekt", "Add income"),
      };
    }

    return {
      budgetType,
      sectionTitle: tr("Bedriftens økonomi", "Business finances"),
      periodTag,
      pulse,
      cards: [
        fixedCostsCard,
        liquidityCard,
        topCategoryCard,
        adaptiveBusinessCard,
        subscriptionCard,
        insuranceCard,
      ],
    };
  }

  // Personal budget model
  const personalBadgeText =
    totals.income <= 0
      ? tr("Mangler inntekt", "No income")
      : totals.left < 0
        ? tr(
            `Minus ${fmtPct(Math.round((Math.abs(totals.left) / totals.income) * 100), locale)}`,
            `Deficit ${fmtPct(Math.round((Math.abs(totals.left) / totals.income) * 100), locale)}`,
          )
        : totals.saving > 0
          ? tr(
              `Sparekvote ${fmtPct(stats.savingPct, locale)}`,
              `Savings rate ${fmtPct(stats.savingPct, locale)}`,
            )
          : tr(
              `Utgifter ${fmtPct(stats.expensePct, locale)}`,
              `Expenses ${fmtPct(stats.expensePct, locale)}`,
            );

  const personalPulse: OverviewPulseModel = {
    icon: "pie-chart-outline",
    title: tr("Inntektsfordeling", "Income split"),
    badgeText: personalBadgeText,
    badgeTone:
      totals.income <= 0
        ? "neutral"
        : totals.left < 0
          ? "danger"
          : "positive",
    hasIncome: totals.income > 0,
    emptyPrompt: tr(
      "Legg til inntekt for å se hvordan pengene fordeles.",
      "Add income to see how your money is distributed.",
    ),
    segments: [
      {
        key: "expense",
        label: tr("Utgifter", "Expenses"),
        valueText: fmtPct(stats.expensePct, locale),
        flex: barExpenseFlex,
        color: PULSE_COLORS.expense,
      },
      {
        key: "saving",
        label: tr("Sparing", "Savings"),
        valueText: fmtPct(stats.savingPct, locale),
        flex: barSavingFlex,
        color: PULSE_COLORS.saving,
      },
      {
        key: "left",
        label:
          totals.left < 0 ? tr("Minus", "Deficit") : tr("Til overs", "Left over"),
        valueText:
          totals.left < 0
            ? `-${fmtPct(Math.round((Math.abs(totals.left) / Math.max(1, totals.income)) * 100), locale)}`
            : fmtPct(stats.leftPct, locale),
        flex: barLeftFlex,
        color: totals.left < 0 ? PULSE_COLORS.expense : PULSE_COLORS.left,
        tone: totals.left < 0 ? "danger" : "positive",
      },
    ],
    action:
      totals.income > 0
        ? { type: "statistics" }
        : { type: "add", kind: "income" },
  };

  const bufferRunwayMonths =
    bufferSaved > 0 && monthlyBaselineExpense > 0
      ? bufferSaved / monthlyBaselineExpense
      : null;

  const savedCapitalCard: OverviewMetricCardModel = {
    id: "saved-capital",
    icon: "wallet-outline",
    label: tr("Oppspart kapital", "Total saved"),
    value: kr(Math.round(totalSaved)),
    sublabel:
      bufferRunwayMonths !== null
        ? tr(
            `Buffer: ${formatRunwayMonths(bufferRunwayMonths, locale)}`,
            `Buffer: ${formatRunwayMonths(bufferRunwayMonths, locale)}`,
          )
        : goalProgressPct !== undefined
          ? tr(
              `${fmtPct(goalProgressPct, locale)} av sparemål`,
              `${fmtPct(goalProgressPct, locale)} of goal`,
            )
          : activeGoals.length > 0
            ? countText(
                activeGoals.length,
                tr("sparemål", "goal"),
                tr("sparemål", "goals"),
              )
            : tr("Ingen sparemål ennå", "No goals yet"),
    progressPct: goalProgressPct,
    progressColor: PULSE_COLORS.saving,
    action: { type: "tab", tab: "Sparing" },
    addKind: "goal",
    addLabel: tr("Legg til sparemål", "Add savings goal"),
  };

  // Adaptive 4th personal card
  let adaptivePersonalCard: OverviewMetricCardModel;
  if (loanAndDebtTotal > 0) {
    const shareOfIncome =
      totals.income > 0
        ? Math.round((loanAndDebtTotal / totals.income) * 100)
        : null;
    adaptivePersonalCard = {
      id: "loans-debt",
      icon: "card-outline",
      label: tr("Lån og gjeld", "Loans & debt"),
      value: kr(Math.round(loanAndDebtTotal)),
      sublabel:
        shareOfIncome !== null
          ? tr(
              `${fmtPct(shareOfIncome, locale)} av inntekt`,
              `${fmtPct(shareOfIncome, locale)} of income`,
            )
          : countText(
              loanAndDebtItems.length,
              tr("post", "item"),
              tr("poster", "items"),
            ),
      action: { type: "budgetSection", section: "expense" },
    };
  } else if (housingTotal > 0) {
    const share =
      totals.income > 0
        ? Math.round((housingTotal / totals.income) * 100)
        : totals.expense > 0
          ? Math.round((housingTotal / totals.expense) * 100)
          : 0;
    adaptivePersonalCard = {
      id: "housing",
      icon: "home-outline",
      label: tr("Boligkostnader", "Housing"),
      value: kr(Math.round(housingTotal)),
      sublabel:
        totals.income > 0
          ? tr(
              `${fmtPct(share, locale)} av inntekt`,
              `${fmtPct(share, locale)} of income`,
            )
          : tr(
              `${fmtPct(share, locale)} av utgifter`,
              `${fmtPct(share, locale)} of expenses`,
            ),
      action: { type: "budgetSection", section: "expense" },
    };
  } else if (oneTimeExpensePeriod > 0) {
    adaptivePersonalCard = {
      id: "one-time-expenses",
      icon: "flash-outline",
      label: tr("Enkeltutgifter", "One-time costs"),
      value: kr(Math.round(oneTimeExpensePeriod)),
      sublabel: annual
        ? tr("Engangsposter i år", "One-time this year")
        : tr("Engangsposter denne mnd", "One-time this month"),
      action: { type: "budgetSection", section: "expense" },
    };
  } else {
    const recurringIncomePeriod = budget.recurringIncome * mult;
    adaptivePersonalCard = {
      id: "fixed-income",
      icon: "cash-outline",
      label: tr("Faste inntekter", "Fixed income"),
      value: kr(Math.round(recurringIncomePeriod)),
      sublabel:
        activeRecurringIncomes.length === 0
          ? tr("Ingen registrert", "None recorded")
          : countText(
              activeRecurringIncomes.length,
              tr("inntektskilde", "income source"),
              tr("inntektskilder", "income sources"),
            ),
      action: { type: "budgetSection", section: "income" },
      addKind: "income",
      addLabel: tr("Legg til inntekt", "Add income"),
    };
  }

  return {
    budgetType,
    sectionTitle: tr("Økonomien din", "Your finances"),
    periodTag,
    pulse: personalPulse,
    cards: [
      fixedCostsCard,
      savedCapitalCard,
      topCategoryCard,
      adaptivePersonalCard,
      insuranceCard,
      subscriptionCard,
    ],
  };
}
