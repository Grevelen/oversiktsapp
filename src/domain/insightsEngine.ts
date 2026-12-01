import type {
  AppData,
  AppLocale,
  BudgetSummary,
  Insight,
  PersonFilter,
} from "./types";
import { getFormattingPreferences, kr } from "./formatters";
import { translateCategory } from "../i18n/translations";
import {
  findDuplicateSubscriptions,
  getBudgetShareForPerson,
  isAllPersonFilter,
} from "./statisticsEngine";

function isActiveForPeriod(
  item: { registeredPeriod?: string; monthKey?: string },
  monthKey?: string,
  annual: boolean = false,
): boolean {
  if (item.registeredPeriod !== "once") return true;
  if (!monthKey) return true;
  if (annual) {
    const yearPrefix = `${monthKey.slice(0, 4)}-`;
    return Boolean(item.monthKey?.startsWith(yearPrefix));
  }
  return item.monthKey === monthKey;
}

/**
 * Single source of truth for economic insights.
 * Higher `priority` values are shown first.
 */
export function buildInsights(
  data: AppData,
  budget: Pick<BudgetSummary, "income" | "expense" | "saving" | "left"> & {
    annual?: BudgetSummary["annual"];
  },
  monthKey?: string,
  locale: AppLocale = getFormattingPreferences().locale,
  personFilter: PersonFilter = "all",
  annual: boolean = false,
): Insight[] {
  if (!data.onboardingComplete) return [];

  const isEn = locale === "en";
  const tr = (nb: string, en: string) => (isEn ? en : nb);
  const recs: Insight[] = [];
  const validPersonIds = new Set(data.people.map((p) => p.id));
  const shareRatio = (splits?: { personId: string; share: number }[]) =>
    getBudgetShareForPerson(splits, personFilter, validPersonIds) / 100;

  const periodTotals = annual && budget.annual ? budget.annual : budget;
  const periodUnit = annual ? tr("/år", "/yr") : tr("/mnd", "/mo");
  const mult = annual ? 12 : 1;

  const activeIncomes = data.incomes
    .filter((x) => isActiveForPeriod(x, monthKey, annual) && shareRatio(x.splits) > 0);
  const activeExpenses = data.expenses
    .filter((x) => isActiveForPeriod(x, monthKey, annual) && shareRatio(x.splits) > 0);
  const activeInsurance = data.insurance.filter(
    (x) => shareRatio(x.splits) > 0,
  );
  const activeSubscriptions = data.subscriptions.filter(
    (x) => shareRatio(x.splits) > 0,
  );
  const activeGoals = data.goals.filter((x) => shareRatio(x.splits) > 0);

  // Foundation completeness insights (only shown on full household view)
  if (isAllPersonFilter(personFilter)) {
    if (data.incomes.length === 0) {
      recs.push({
        id: "income-missing",
        kind: "action",
        icon: "cash-outline",
        title: tr("Ingen inntekter registrert", "No income recorded"),
        detail: tr(
          "Legg til inntekt for å få et mer komplett budsjett.",
          "Add an income to get a more complete budget.",
        ),
        target: "Budsjett",
        priority: 120,
        reason: tr(
          "Overs finner ingen registrerte inntekter.",
          "Overs found no recorded income.",
        ),
      });
    }
    if (
      data.expenses.length === 0 &&
      data.insurance.length === 0 &&
      data.subscriptions.length === 0
    ) {
      recs.push({
        id: "expense-missing",
        kind: "action",
        icon: "card-outline",
        title: tr("Ingen utgifter registrert", "No expenses recorded"),
        detail: tr(
          "Legg til utgift for å få et mer komplett budsjett.",
          "Add an expense to get a more complete budget.",
        ),
        target: "Budsjett",
        priority: 115,
        reason: tr(
          "Overs finner ingen registrerte utgifter.",
          "Overs found no recorded expenses.",
        ),
      });
    }
    if (data.subscriptions.length === 0) {
      recs.push({
        id: "subscription-missing",
        kind: "action",
        icon: "repeat-outline",
        title: tr("Ingen abonnement registrert", "No subscriptions recorded"),
        detail: tr(
          "Legg til abonnement for å få en mer komplett oversikt.",
          "Add a subscription for a more complete overview.",
        ),
        target: "Abonnement",
        priority: 110,
        reason: tr(
          "Overs finner ingen registrerte abonnement.",
          "Overs found no recorded subscriptions.",
        ),
      });
    }
    if (data.insurance.length === 0) {
      recs.push({
        id: "insurance-missing",
        kind: "action",
        icon: "shield-checkmark-outline",
        title: tr("Ingen forsikringer registrert", "No insurance recorded"),
        detail: tr(
          "Legg til forsikring for å få en mer komplett oversikt.",
          "Add an insurance policy for a more complete overview.",
        ),
        target: "Forsikringer",
        priority: 105,
        reason: tr(
          "Overs finner ingen registrerte forsikringer.",
          "Overs found no recorded insurance policies.",
        ),
      });
    }
  }

  const annualSubscriptions = activeSubscriptions.reduce(
    (acc, item) => acc + item.monthly * 12 * shareRatio(item.splits),
    0,
  );
  const annualInsurance = activeInsurance.reduce(
    (acc, item) => acc + item.monthly * 12 * shareRatio(item.splits),
    0,
  );
  const bufferGoals = activeGoals.filter((g) => g.category === "Buffer");
  const bufferSaved = bufferGoals.reduce(
    (acc, g) => acc + g.saved * shareRatio(g.splits),
    0,
  );
  const bufferTarget = bufferGoals.reduce(
    (acc, g) => acc + g.target * shareRatio(g.splits),
    0,
  );
  const debt = activeExpenses
    .filter((x) => x.category === "Gjeld")
    .reduce((acc, item) => {
      const itemAmt =
        item.registeredPeriod === "once"
          ? item.monthly
          : item.monthly * mult;
      return acc + itemAmt * shareRatio(item.splits);
    }, 0);
  const largest = [...activeExpenses]
    .map((x) => ({
      item: x,
      amount:
        (x.registeredPeriod === "once" ? x.monthly : x.monthly * mult) *
        shareRatio(x.splits),
    }))
    .sort((a, b) => b.amount - a.amount)[0];
  const duplicates = findDuplicateSubscriptions(
    activeSubscriptions,
    data.people,
  );

  if (periodTotals.left < 0) {
    recs.push({
      id: "negative-budget",
      title: tr("Budsjettet går i minus", "Budget is negative"),
      detail: tr(
        `Utgifter og sparing er ${kr(Math.round(Math.abs(periodTotals.left)))}${periodUnit} høyere enn inntektene.`,
        `Expenses and savings exceed income by ${kr(Math.round(Math.abs(periodTotals.left)))}${periodUnit}.`,
      ),
      icon: "warning-outline",
      target: "Budsjett",
      kind: "action",
      priority: 100,
      reason: tr(
        "Registrerte utgifter og fast sparing overstiger registrerte inntekter.",
        "Recorded expenses and fixed savings exceed recorded income.",
      ),
    });
  }

  if (duplicates.length > 0) {
    const topDup = duplicates[0];
    recs.push({
      id: `duplicate-sub-${topDup.key}`,
      title: tr(
        `Mulig duplikat: ${topDup.count}× ${topDup.displayName}`,
        `Possible duplicate: ${topDup.count}× ${topDup.displayName}`,
      ),
      detail: tr(
        `Du har ${topDup.count} abonnement på ${topDup.displayName} til sammen ${kr(Math.round(topDup.monthlyTotal))}/mnd (${kr(Math.round(topDup.annualTotal))}/år).`,
        `You have ${topDup.count} ${topDup.displayName} plans totaling ${kr(Math.round(topDup.monthlyTotal))}/mo (${kr(Math.round(topDup.annualTotal))}/yr).`,
      ),
      icon: "copy-outline",
      target: "Abonnement",
      kind: "action",
      priority: 85,
      reason: tr(
        "Flere abonnement ser ut til å være samme tjeneste.",
        "Multiple subscriptions appear to belong to the same service.",
      ),
    });
  }

  if (debt > 0) {
    recs.push({
      id: "debt-costs",
      title: tr("Registrerte gjeldskostnader", "Recorded debt costs"),
      detail: tr(
        `Registrerte gjeldsbetalinger er ${kr(Math.round(debt))}${periodUnit}.`,
        `Recorded debt payments are ${kr(Math.round(debt))}${periodUnit}.`,
      ),
      icon: "card-outline",
      target: "Budsjett",
      kind: "observation",
      priority: 75,
      reason: tr(
        "Budsjettet inneholder utgifter i kategorien Gjeld.",
        "Your budget includes expenses in the Debt category.",
      ),
    });
  }

  if (bufferGoals.length > 0 && bufferTarget > 0 && bufferSaved < bufferTarget) {
    recs.push({
      id: "buffer-progress",
      title: tr("Status for buffer", "Emergency fund status"),
      detail: tr(
        `${kr(Math.round(bufferSaved))} av ${kr(Math.round(bufferTarget))} er registrert på buffermålet.`,
        `${kr(Math.round(bufferSaved))} of ${kr(Math.round(bufferTarget))} saved toward your emergency fund.`,
      ),
      icon: "wallet-outline",
      target: "Sparing",
      kind: "observation",
      priority: 70,
      reason: tr(
        "Bufferen har et registrert målbeløp som ennå ikke er nådd.",
        "Your emergency fund has a target that has not yet been reached.",
      ),
    });
  }

  if (largest) {
    const unitText =
      largest.item.registeredPeriod === "once"
        ? annual
          ? tr("dette året", "this year")
          : tr("denne måneden", "this month")
        : annual
          ? tr("per år", "per year")
          : tr("per måned", "per month");
    const displayName = translateCategory(largest.item.name, locale);
    recs.push({
      id: "largest-expense",
      title: tr("Største utgiftspost", "Largest expense"),
      detail: tr(
        `${displayName} er registrert med ${kr(Math.round(largest.amount))} ${unitText}.`,
        `${displayName} is recorded at ${kr(Math.round(largest.amount))} ${unitText}.`,
      ),
      icon: "trending-down-outline",
      target: "Budsjett",
      kind: "observation",
      priority: 65,
      reason: tr(
        "Dette er den høyeste registrerte manuelle utgiftsposten.",
        "This is your highest recorded manual expense.",
      ),
    });
  }

  if (activeInsurance.length > 0) {
    recs.push({
      id: "insurance-overview",
      title: tr("Registrerte forsikringer", "Recorded insurance"),
      detail: isEn
        ? activeInsurance.length === 1
          ? `1 policy totals ${kr(Math.round(annualInsurance))} per year.`
          : `${activeInsurance.length} policies total ${kr(Math.round(annualInsurance))} per year.`
        : activeInsurance.length === 1
          ? `1 avtale utgjør ${kr(Math.round(annualInsurance))} per år.`
          : `${activeInsurance.length} avtaler utgjør ${kr(Math.round(annualInsurance))} per år.`,
      icon: "shield-checkmark-outline",
      target: "Forsikringer",
      kind: "observation",
      priority: 60,
      reason: tr(
        "Overs summerer de registrerte forsikringspremiene.",
        "Overs sums your recorded insurance premiums.",
      ),
    });
  }

  if (activeSubscriptions.length > 0) {
    recs.push({
      id: "subscriptions-overview",
      title: tr("Registrerte abonnement", "Recorded subscriptions"),
      detail: isEn
        ? activeSubscriptions.length === 1
          ? `1 active subscription totals ${kr(Math.round(annualSubscriptions))} per year.`
          : `${activeSubscriptions.length} active subscriptions total ${kr(Math.round(annualSubscriptions))} per year.`
        : activeSubscriptions.length === 1
          ? `1 aktivt abonnement utgjør ${kr(Math.round(annualSubscriptions))} per år.`
          : `${activeSubscriptions.length} aktive abonnement utgjør ${kr(Math.round(annualSubscriptions))} per år.`,
      icon: "repeat-outline",
      target: "Abonnement",
      kind: "observation",
      priority: 55,
      reason: tr(
        "Overs summerer de registrerte abonnementskostnadene.",
        "Overs sums your recorded subscription costs.",
      ),
    });
  }

  if (bufferGoals.length === 0) {
    recs.push({
      id: "buffer-missing",
      title: tr("Opprett en buffer", "Create an emergency fund"),
      detail: tr(
        "En buffer gjør det enklere å følge oppsparte midler til uforutsette utgifter.",
        "An emergency fund makes it easier to track savings for unexpected expenses.",
      ),
      icon: "wallet-outline",
      target: "Sparing",
      kind: "action",
      priority: 30,
      reason: tr(
        "Overs finner ingen sparepost i kategorien Buffer.",
        "Overs found no emergency fund goal.",
      ),
    });
  }

  if (periodTotals.left > 0 && activeIncomes.length > 0) {
    recs.push({
      id: "budget-surplus",
      title: tr("Overskudd i budsjettet", "Budget surplus"),
      detail: tr(
        `${kr(Math.round(periodTotals.left))}${periodUnit} er til overs etter registrerte utgifter og sparing.`,
        `${kr(Math.round(periodTotals.left))}${periodUnit} left over after recorded expenses and savings.`,
      ),
      icon: "sparkles-outline",
      target: "Oversikt",
      kind: "positive",
      priority: 10,
      reason: tr(
        "Registrerte inntekter er høyere enn registrerte utgifter og fast sparing.",
        "Recorded income exceeds recorded expenses and fixed savings.",
      ),
    });
  }

  return recs.sort((a, b) => b.priority - a.priority);
}

export function getVisibleInsights(
  data: AppData,
  budget: Pick<BudgetSummary, "income" | "expense" | "saving" | "left"> & {
    annual?: BudgetSummary["annual"];
  },
  monthKey?: string,
  locale: AppLocale = getFormattingPreferences().locale,
  personFilter: PersonFilter = "all",
  annual: boolean = false,
): Insight[] {
  const dismissed = new Set(data.dismissedInsights || []);
  return buildInsights(
    data,
    budget,
    monthKey,
    locale,
    personFilter,
    annual,
  ).filter((item) => !dismissed.has(item.id));
}
