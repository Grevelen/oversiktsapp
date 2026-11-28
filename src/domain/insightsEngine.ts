import type { AppData, AppLocale, BudgetSummary, Insight } from "./types";
import { getFormattingPreferences, kr } from "./formatters";
import { findDuplicateSubscriptions } from "./statisticsEngine";

function isActiveForMonth(
  item: { registeredPeriod?: string; monthKey?: string },
  monthKey?: string,
): boolean {
  if (item.registeredPeriod !== "once") return true;
  if (!monthKey) return true;
  return item.monthKey === monthKey;
}

/**
 * Single source of truth for economic insights.
 * Higher `priority` values are shown first.
 */
export function buildInsights(
  data: AppData,
  budget: Pick<BudgetSummary, "income" | "expense" | "saving" | "left">,
  monthKey?: string,
  locale: AppLocale = getFormattingPreferences().locale,
): Insight[] {
  if (!data.onboardingComplete) return [];

  const isEn = locale === "en";
  const tr = (nb: string, en: string) => (isEn ? en : nb);
  const recs: Insight[] = [];

  const activeIncomes = data.incomes.filter((x) =>
    isActiveForMonth(x, monthKey),
  );
  const activeExpenses = data.expenses.filter((x) =>
    isActiveForMonth(x, monthKey),
  );

  // Foundation completeness insights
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
  if (data.expenses.length === 0) {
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
        "Overs finner ingen registrerte manuelle utgifter.",
        "Overs found no recorded manual expenses.",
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
        "Overs finner ingen registrerte abonnementer.",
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

  const annualSubscriptions = data.subscriptions.reduce(
    (acc, item) => acc + item.monthly * 12,
    0,
  );
  const annualInsurance = data.insurance.reduce(
    (acc, item) => acc + item.monthly * 12,
    0,
  );
  const buffer = data.goals.find((g) => g.category === "Buffer");
  const debt = activeExpenses
    .filter((x) => x.category === "Gjeld")
    .reduce((acc, item) => acc + item.monthly, 0);
  const largest = [...activeExpenses].sort((a, b) => b.monthly - a.monthly)[0];
  const duplicates = findDuplicateSubscriptions(
    data.subscriptions,
    data.people,
  );

  if (budget.left < 0) {
    recs.push({
      id: "negative-budget",
      title: tr("Budsjettet går i minus", "Budget is negative"),
      detail: tr(
        `Utgifter og sparing er ${kr(Math.abs(budget.left))} høyere enn inntektene.`,
        `Expenses and savings exceed income by ${kr(Math.abs(budget.left))}.`,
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
        `Registrerte gjeldsbetalinger er ${kr(debt)} per måned.`,
        `Recorded debt payments are ${kr(debt)} per month.`,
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

  if (buffer && buffer.target > 0 && buffer.saved < buffer.target) {
    recs.push({
      id: "buffer-progress",
      title: tr("Status for buffer", "Emergency fund status"),
      detail: tr(
        `${kr(buffer.saved)} av ${kr(buffer.target)} er registrert på buffermålet.`,
        `${kr(buffer.saved)} of ${kr(buffer.target)} saved toward your emergency fund.`,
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
      largest.registeredPeriod === "once"
        ? tr("denne måneden", "this month")
        : tr("per måned", "per month");
    recs.push({
      id: "largest-expense",
      title: tr("Største utgiftspost", "Largest expense"),
      detail: tr(
        `${largest.name} er registrert med ${kr(largest.monthly)} ${unitText}.`,
        `${largest.name} is recorded at ${kr(largest.monthly)} ${unitText}.`,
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

  if (data.insurance.length > 0) {
    recs.push({
      id: "insurance-overview",
      title: tr("Registrerte forsikringer", "Recorded insurance"),
      detail: isEn
        ? data.insurance.length === 1
          ? `1 policy totals ${kr(annualInsurance)} per year.`
          : `${data.insurance.length} policies total ${kr(annualInsurance)} per year.`
        : data.insurance.length === 1
          ? `1 avtale utgjør ${kr(annualInsurance)} per år.`
          : `${data.insurance.length} avtaler utgjør ${kr(annualInsurance)} per år.`,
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

  if (data.subscriptions.length > 0) {
    recs.push({
      id: "subscriptions-overview",
      title: tr("Registrerte abonnementer", "Recorded subscriptions"),
      detail: isEn
        ? data.subscriptions.length === 1
          ? `1 active subscription totals ${kr(annualSubscriptions)} per year.`
          : `${data.subscriptions.length} active subscriptions total ${kr(annualSubscriptions)} per year.`
        : data.subscriptions.length === 1
          ? `1 aktivt abonnement utgjør ${kr(annualSubscriptions)} per år.`
          : `${data.subscriptions.length} aktive abonnementer utgjør ${kr(annualSubscriptions)} per år.`,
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

  if (!buffer) {
    recs.push({
      id: "buffer-missing",
      title: tr("Opprett et sparemål", "Create a savings goal"),
      detail: tr(
        "Et sparemål gjør det enklere å følge utviklingen mot noe du ønsker å sette penger til side for.",
        "A savings goal makes it easier to track progress toward what you are saving for.",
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

  if (budget.left > 0 && activeIncomes.length > 0) {
    recs.push({
      id: "budget-surplus",
      title: tr("Overskudd i budsjettet", "Budget surplus"),
      detail: tr(
        `${kr(budget.left)} er til overs etter registrerte utgifter og sparing.`,
        `${kr(budget.left)} left over after recorded expenses and savings.`,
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
  budget: Pick<BudgetSummary, "income" | "expense" | "saving" | "left">,
  monthKey?: string,
  locale: AppLocale = getFormattingPreferences().locale,
): Insight[] {
  const dismissed = new Set(data.dismissedInsights || []);
  return buildInsights(data, budget, monthKey, locale).filter(
    (item) => !dismissed.has(item.id),
  );
}
