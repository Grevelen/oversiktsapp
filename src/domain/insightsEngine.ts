import type { AppData, BudgetSummary, Insight } from "./types";
import { kr } from "./formatters";

/**
 * Single source of truth for economic insights.
 * Higher `priority` values are shown first.
 */
export function buildInsights(
  data: AppData,
  budget: Pick<BudgetSummary, "income" | "expense" | "saving" | "left">,
): Insight[] {
  if (!data.onboardingComplete) return [];

  const recs: Insight[] = [];

  // Foundation completeness insights (highest urgency so the budget reflects reality).
  if (data.incomes.length === 0) {
    recs.push({
      id: "income-missing",
      kind: "action",
      icon: "cash-outline",
      title: "Ingen inntekter registrert",
      detail: "Legg til inntekt for å få et mer komplett budsjett.",
      target: "Budsjett",
      priority: 120,
      reason: "Overs finner ingen registrerte inntekter.",
    });
  }
  if (data.expenses.length === 0) {
    recs.push({
      id: "expense-missing",
      kind: "action",
      icon: "card-outline",
      title: "Ingen utgifter registrert",
      detail: "Legg til utgift for å få et mer komplett budsjett.",
      target: "Budsjett",
      priority: 115,
      reason: "Overs finner ingen registrerte manuelle utgifter.",
    });
  }
  if (data.subscriptions.length === 0) {
    recs.push({
      id: "subscription-missing",
      kind: "action",
      icon: "repeat-outline",
      title: "Ingen abonnement registrert",
      detail: "Legg til abonnement for å få en mer komplett oversikt.",
      target: "Abonnement",
      priority: 110,
      reason: "Overs finner ingen registrerte abonnementer.",
    });
  }
  if (data.insurance.length === 0) {
    recs.push({
      id: "insurance-missing",
      kind: "action",
      icon: "shield-checkmark-outline",
      title: "Ingen forsikringer registrert",
      detail: "Legg til forsikring for å få en mer komplett oversikt.",
      target: "Forsikringer",
      priority: 105,
      reason: "Overs finner ingen registrerte forsikringer.",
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
  const debt = data.expenses
    .filter((x) => x.category === "Gjeld")
    .reduce((acc, item) => acc + item.monthly, 0);
  const largest = [...data.expenses].sort((a, b) => b.monthly - a.monthly)[0];

  if (budget.left < 0) {
    recs.push({
      id: "negative-budget",
      title: "Budsjettet går i minus",
      detail: `Utgifter og sparing er ${kr(Math.abs(budget.left))} høyere enn inntektene.`,
      icon: "warning-outline",
      target: "Budsjett",
      kind: "action",
      priority: 100,
      reason:
        "Registrerte utgifter og fast sparing overstiger registrerte inntekter.",
    });
  }

  if (debt > 0) {
    recs.push({
      id: "debt-costs",
      title: "Registrerte gjeldskostnader",
      detail: `Registrerte gjeldsbetalinger er ${kr(debt)} per måned.`,
      icon: "card-outline",
      target: "Budsjett",
      kind: "observation",
      priority: 75,
      reason: "Budsjettet inneholder utgifter i kategorien Gjeld.",
    });
  }

  if (buffer && buffer.target > 0 && buffer.saved < buffer.target) {
    recs.push({
      id: "buffer-progress",
      title: "Status for buffer",
      detail: `${kr(buffer.saved)} av ${kr(buffer.target)} er registrert på buffermålet.`,
      icon: "wallet-outline",
      target: "Sparing",
      kind: "observation",
      priority: 70,
      reason: "Bufferen har et registrert målbeløp som ennå ikke er nådd.",
    });
  }

  if (largest) {
    recs.push({
      id: "largest-expense",
      title: "Største utgiftspost",
      detail: `${largest.name} er registrert med ${kr(largest.monthly)} per måned.`,
      icon: "trending-down-outline",
      target: "Budsjett",
      kind: "observation",
      priority: 65,
      reason: "Dette er den høyeste registrerte manuelle utgiftsposten.",
    });
  }

  if (data.insurance.length > 0) {
    recs.push({
      id: "insurance-overview",
      title: "Registrerte forsikringer",
      detail:
        data.insurance.length === 1
          ? `1 avtale utgjør ${kr(annualInsurance)} per år.`
          : `${data.insurance.length} avtaler utgjør ${kr(annualInsurance)} per år.`,
      icon: "shield-checkmark-outline",
      target: "Forsikringer",
      kind: "observation",
      priority: 60,
      reason: "Overs summerer de registrerte forsikringspremiene.",
    });
  }

  if (data.subscriptions.length > 0) {
    recs.push({
      id: "subscriptions-overview",
      title: "Registrerte abonnementer",
      detail:
        data.subscriptions.length === 1
          ? `1 aktivt abonnement utgjør ${kr(annualSubscriptions)} per år.`
          : `${data.subscriptions.length} aktive abonnementer utgjør ${kr(annualSubscriptions)} per år.`,
      icon: "repeat-outline",
      target: "Abonnement",
      kind: "observation",
      priority: 55,
      reason: "Overs summerer de registrerte abonnementskostnadene.",
    });
  }

  if (!buffer) {
    recs.push({
      id: "buffer-missing",
      title: "Opprett et sparemål",
      detail:
        "Et sparemål gjør det enklere å følge utviklingen mot noe du ønsker å sette penger til side for.",
      icon: "wallet-outline",
      target: "Sparing",
      kind: "action",
      priority: 30,
      reason: "Overs finner ingen sparepost i kategorien Buffer.",
    });
  }

  if (budget.left > 0) {
    recs.push({
      id: "budget-surplus",
      title: "Overskudd i budsjettet",
      detail: `${kr(budget.left)} er til overs etter registrerte utgifter og sparing.`,
      icon: "sparkles-outline",
      target: "Oversikt",
      kind: "positive",
      priority: 10,
      reason:
        "Registrerte inntekter er høyere enn registrerte utgifter og fast sparing.",
    });
  }

  return recs.sort((a, b) => b.priority - a.priority);
}

export function getVisibleInsights(
  data: AppData,
  budget: Pick<BudgetSummary, "income" | "expense" | "saving" | "left">,
): Insight[] {
  const dismissed = new Set(data.dismissedInsights || []);
  return buildInsights(data, budget).filter((item) => !dismissed.has(item.id));
}
