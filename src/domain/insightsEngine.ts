import type {
  AppData,
  AppLocale,
  BudgetSummary,
  Insight,
  PersonFilter,
} from "./types";
import { resolveBudgetType } from "./catalogs";
import {
  fmtPct,
  getFormattingPreferences,
  kr,
  normalizeSearchText,
} from "./formatters";
import { translateCategory } from "../i18n/translations";
import {
  findDuplicateSubscriptions,
  getBudgetShareForPerson,
  isAllPersonFilter,
  resolveItemShares,
} from "./statisticsEngine";

const TAX_OR_VAT_PATTERN =
  /(mva|merverdiavgift|skatt|arbeidsgiveravgift|\btax(?:es)?\b|\bvat\b|\bgst\b)/i;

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

function hasBusinessTaxOrVatEntries(data: AppData): boolean {
  const hasTaxExpense = data.expenses.some(
    (item) =>
      item.category === "Skatt og avgifter" ||
      TAX_OR_VAT_PATTERN.test(normalizeSearchText(item.name)),
  );
  if (hasTaxExpense) return true;

  return data.goals.some((goal) =>
    TAX_OR_VAT_PATTERN.test(normalizeSearchText(goal.name)),
  );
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
  const isBusiness = resolveBudgetType(data.budgetType) === "business";
  const recs: Insight[] = [];
  const validPersonIds = new Set(data.people.map((p) => p.id));
  const shareRatio = (splits?: { personId: string; share: number }[]) =>
    getBudgetShareForPerson(splits, personFilter, validPersonIds) / 100;

  const periodTotals = annual && budget.annual ? budget.annual : budget;
  const periodUnit = annual ? tr("/år", "/yr") : tr("/mnd", "/mo");
  const mult = annual ? 12 : 1;

  const activeIncomes = data.incomes.filter(
    (x) => isActiveForPeriod(x, monthKey, annual) && shareRatio(x.splits) > 0,
  );
  const activeExpenses = data.expenses.filter(
    (x) => isActiveForPeriod(x, monthKey, annual) && shareRatio(x.splits) > 0,
  );
  const activeInsurance = data.insurance.filter(
    (x) => shareRatio(x.splits) > 0,
  );
  const activeSubscriptions = data.subscriptions.filter(
    (x) => shareRatio(x.splits) > 0,
  );
  const activeGoals = data.goals.filter((x) => shareRatio(x.splits) > 0);

  const recurringMonthlyIncome = activeIncomes
    .filter((x) => x.registeredPeriod !== "once")
    .reduce((acc, item) => acc + item.monthly * shareRatio(item.splits), 0);
  const oneTimeIncomeInPeriod = activeIncomes
    .filter((x) => x.registeredPeriod === "once")
    .reduce((acc, item) => acc + item.monthly * shareRatio(item.splits), 0);
  const recurringMonthlyExpense =
    activeExpenses
      .filter((x) => x.registeredPeriod !== "once")
      .reduce((acc, item) => acc + item.monthly * shareRatio(item.splits), 0) +
    activeInsurance.reduce(
      (acc, item) => acc + item.monthly * shareRatio(item.splits),
      0,
    ) +
    activeSubscriptions.reduce(
      (acc, item) => acc + item.monthly * shareRatio(item.splits),
      0,
    );
  const recurringExpenseForPeriod = recurringMonthlyExpense * mult;

  // Foundation completeness insights (only shown on full budget view)
  if (isAllPersonFilter(personFilter)) {
    if (data.incomes.length === 0) {
      recs.push({
        id: "income-missing",
        kind: "action",
        icon: "cash-outline",
        title: isBusiness
          ? tr("Ingen driftsinntekter registrert", "No revenue recorded")
          : tr("Ingen inntekter registrert", "No income recorded"),
        detail: isBusiness
          ? tr(
              "Legg til salgs- eller driftsinntekter for å få et mer komplett bedriftsbudsjett.",
              "Add sales or operating revenue to get a more complete business budget.",
            )
          : tr(
              "Legg til inntekt for å få et mer komplett budsjett.",
              "Add an income to get a more complete budget.",
            ),
        target: "Budsjett",
        priority: 120,
        reason: isBusiness
          ? tr(
              "Overs finner ingen registrerte driftsinntekter.",
              "Overs found no recorded revenue.",
            )
          : tr(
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
        title: isBusiness
          ? tr("Ingen driftskostnader registrert", "No operating expenses recorded")
          : tr("Ingen utgifter registrert", "No expenses recorded"),
        detail: isBusiness
          ? tr(
              "Legg til driftskostnader for å få et mer komplett bedriftsbudsjett.",
              "Add operating expenses to get a more complete business budget.",
            )
          : tr(
              "Legg til utgift for å få et mer komplett budsjett.",
              "Add an expense to get a more complete budget.",
            ),
        target: "Budsjett",
        priority: 115,
        reason: isBusiness
          ? tr(
              "Overs finner ingen registrerte driftskostnader.",
              "Overs found no recorded operating expenses.",
            )
          : tr(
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
        title: isBusiness
          ? tr(
              "Ingen faste tjenester registrert",
              "No recurring services recorded",
            )
          : tr("Ingen abonnement registrert", "No subscriptions recorded"),
        detail: isBusiness
          ? tr(
              "Legg til programvare, lisenser eller faste tjenester for en mer komplett oversikt.",
              "Add software, licenses, or recurring services for a more complete overview.",
            )
          : tr(
              "Legg til abonnement for å få en mer komplett oversikt.",
              "Add a subscription for a more complete overview.",
            ),
        target: "Abonnement",
        priority: 110,
        reason: isBusiness
          ? tr(
              "Overs finner ingen registrerte abonnement eller lisenser.",
              "Overs found no recorded subscriptions or licenses.",
            )
          : tr(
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
        title: isBusiness
          ? tr(
              "Ingen bedriftsforsikringer registrert",
              "No business insurance recorded",
            )
          : tr("Ingen forsikringer registrert", "No insurance recorded"),
        detail: isBusiness
          ? tr(
              "Legg til ansvars-, yrkesskade- eller bedriftsforsikring for en mer komplett oversikt.",
              "Add liability, workers' compensation, or business insurance for a more complete overview.",
            )
          : tr(
              "Legg til forsikring for å få en mer komplett oversikt.",
              "Add an insurance policy for a more complete overview.",
            ),
        target: "Forsikringer",
        priority: 105,
        reason: isBusiness
          ? tr(
              "Overs finner ingen registrerte bedriftsforsikringer.",
              "Overs found no recorded business insurance policies.",
            )
          : tr(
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
      title: isBusiness
        ? tr("Negativ kontantstrøm", "Negative cash flow")
        : tr("Budsjettet går i minus", "Budget is negative"),
      detail: isBusiness
        ? tr(
            `Driftskostnader og avsetninger er ${kr(Math.round(Math.abs(periodTotals.left)))}${periodUnit} høyere enn inntektene.`,
            `Operating expenses and reserves exceed revenue by ${kr(Math.round(Math.abs(periodTotals.left)))}${periodUnit}.`,
          )
        : tr(
            `Utgifter og sparing er ${kr(Math.round(Math.abs(periodTotals.left)))}${periodUnit} høyere enn inntektene.`,
            `Expenses and savings exceed income by ${kr(Math.round(Math.abs(periodTotals.left)))}${periodUnit}.`,
          ),
      icon: "warning-outline",
      target: "Budsjett",
      kind: "action",
      priority: 100,
      reason: isBusiness
        ? tr(
            "Registrerte driftskostnader og faste avsetninger overstiger registrerte inntekter.",
            "Recorded operating expenses and fixed reserves exceed recorded revenue.",
          )
        : tr(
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
      detail: isBusiness
        ? tr(
            `Det er registrert ${topDup.count} abonnement på ${topDup.displayName} til sammen ${kr(Math.round(topDup.monthlyTotal))}/mnd (${kr(Math.round(topDup.annualTotal))}/år).`,
            `${topDup.count} ${topDup.displayName} subscriptions are recorded totaling ${kr(Math.round(topDup.monthlyTotal))}/mo (${kr(Math.round(topDup.annualTotal))}/yr).`,
          )
        : tr(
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

  // Business-specific: missing tax or VAT entries when revenue is recorded
  if (
    isBusiness &&
    isAllPersonFilter(personFilter) &&
    activeIncomes.length > 0 &&
    !hasBusinessTaxOrVatEntries(data)
  ) {
    recs.push({
      id: "business-tax-missing",
      title: tr(
        "Ingen skatt eller MVA registrert",
        "No tax or VAT recorded",
      ),
      detail: tr(
        "Det er registrert inntekter, men ingen poster for skatt, MVA eller skattetrekkskonto.",
        "Revenue is recorded, but no entries for tax, VAT, or a tax reserve account were found.",
      ),
      icon: "receipt-outline",
      target: "Budsjett",
      kind: "action",
      priority: 82,
      reason: tr(
        "Bedriftsbudsjettet har registrerte inntekter, men mangler poster for skatt eller MVA.",
        "The business budget has recorded revenue, but no tax or VAT entries.",
      ),
    });
  }

  // Business-specific: operating margin before reserves/savings
  if (isBusiness && periodTotals.income > 0 && periodTotals.expense > 0) {
    const operatingResult = periodTotals.income - periodTotals.expense;
    if (operatingResult >= 0) {
      const operatingMarginPct = Math.round(
        (operatingResult / periodTotals.income) * 100,
      );
      recs.push({
        id: "business-operating-margin",
        title: tr(
          `Driftsmargin: ${fmtPct(operatingMarginPct, locale)}`,
          `Operating margin: ${fmtPct(operatingMarginPct, locale)}`,
        ),
        detail: tr(
          `Driftsresultat før avsetninger er ${kr(Math.round(operatingResult))}${periodUnit} av ${kr(Math.round(periodTotals.income))}${periodUnit} i inntekter.`,
          `Operating result before reserves is ${kr(Math.round(operatingResult))}${periodUnit} on ${kr(Math.round(periodTotals.income))}${periodUnit} in revenue.`,
        ),
        icon: "stats-chart-outline",
        target: "Budsjett",
        kind: operatingMarginPct >= 15 ? "positive" : "observation",
        priority: 78,
        reason: tr(
          "Beregnet som registrerte inntekter minus driftskostnader før avsetninger.",
          "Calculated as recorded revenue minus operating expenses before reserves.",
        ),
      });
    }
  }

  if (debt > 0) {
    const debtShareOfIncome =
      periodTotals.income > 0
        ? Math.round((debt / periodTotals.income) * 100)
        : 0;
    recs.push({
      id: "debt-costs",
      title: isBusiness
        ? tr("Finansiering og gjeld", "Financing & debt")
        : tr("Registrerte gjeldskostnader", "Recorded debt costs"),
      detail: isBusiness
        ? periodTotals.income > 0
          ? tr(
              `Registrerte låne-, leasing- og rentekostnader er ${kr(Math.round(debt))}${periodUnit} (${fmtPct(debtShareOfIncome, locale)} av inntektene).`,
              `Recorded loan, leasing, and interest costs are ${kr(Math.round(debt))}${periodUnit} (${fmtPct(debtShareOfIncome, locale)} of revenue).`,
            )
          : tr(
              `Registrerte låne-, leasing- og rentekostnader er ${kr(Math.round(debt))}${periodUnit}.`,
              `Recorded loan, leasing, and interest costs are ${kr(Math.round(debt))}${periodUnit}.`,
            )
        : tr(
            `Registrerte gjeldsbetalinger er ${kr(Math.round(debt))}${periodUnit}.`,
            `Recorded debt payments are ${kr(Math.round(debt))}${periodUnit}.`,
          ),
      icon: "card-outline",
      target: "Budsjett",
      kind: "observation",
      priority: 75,
      reason: isBusiness
        ? tr(
            "Bedriftsbudsjettet inneholder utgifter i kategorien Gjeld.",
            "The business budget includes expenses in the Debt category.",
          )
        : tr(
            "Budsjettet inneholder utgifter i kategorien Gjeld.",
            "Your budget includes expenses in the Debt category.",
          ),
    });
  }

  // Business-specific: operating runway in months from liquid Buffer reserves
  const monthlyCostBase =
    recurringMonthlyExpense > 0 ? recurringMonthlyExpense : budget.expense;
  let showedBusinessRunway = false;
  if (
    isBusiness &&
    bufferGoals.length > 0 &&
    bufferSaved > 0 &&
    monthlyCostBase > 0
  ) {
    showedBusinessRunway = true;
    const runwayMonths = bufferSaved / monthlyCostBase;
    const roundedRunway =
      runwayMonths >= 10
        ? Math.round(runwayMonths)
        : Math.round(runwayMonths * 10) / 10;
    const formattedRunway = new Intl.NumberFormat(
      locale === "en" ? "en-US" : "nb-NO",
      {
        minimumFractionDigits: 0,
        maximumFractionDigits: 1,
      },
    ).format(roundedRunway);
    const runwayShort =
      runwayMonths < 1
        ? tr("under 1 mnd", "under 1 mo")
        : `${formattedRunway} ${tr("mnd", "mo")}`;
    const runwayLong =
      runwayMonths < 1
        ? tr("under 1 måned", "less than 1 month")
        : roundedRunway === 1
          ? tr("1 måned", "1 month")
          : `${formattedRunway} ${tr("måneder", "months")}`;
    const costLabel =
      recurringMonthlyExpense > 0
        ? tr("faste driftskostnader", "fixed operating costs")
        : tr("driftskostnader", "operating costs");
    const hasOpenTarget = bufferTarget > 0 && bufferSaved < bufferTarget;

    recs.push({
      id: "business-runway",
      title: tr(
        `Likviditetsbuffer: ${runwayShort} drift`,
        `Operating runway: ${runwayShort}`,
      ),
      detail: hasOpenTarget
        ? tr(
            `${kr(Math.round(bufferSaved))} av ${kr(Math.round(bufferTarget))} i driftsbuffer dekker ca. ${runwayLong} med ${costLabel}.`,
            `${kr(Math.round(bufferSaved))} of ${kr(Math.round(bufferTarget))} in operating reserves covers about ${runwayLong} of ${costLabel}.`,
          )
        : tr(
            `${kr(Math.round(bufferSaved))} i driftsbuffer dekker ca. ${runwayLong} med ${costLabel}.`,
            `${kr(Math.round(bufferSaved))} in operating reserves covers about ${runwayLong} of ${costLabel}.`,
          ),
      icon: "wallet-outline",
      target: "Sparing",
      kind: runwayMonths >= 3 ? "positive" : "observation",
      priority: 72,
      reason: tr(
        "Beregnet ut fra registrert saldo i kategorien Buffer delt på månedlige driftskostnader.",
        "Calculated from recorded balance in the Buffer category divided by monthly operating costs.",
      ),
    });
  }

  // Business-specific: fixed recurring cost base
  if (isBusiness && recurringExpenseForPeriod > 0) {
    const fixedSharePct =
      periodTotals.income > 0
        ? Math.round((recurringExpenseForPeriod / periodTotals.income) * 100)
        : 0;
    recs.push({
      id: "business-fixed-costs",
      title: tr("Faste driftskostnader", "Fixed operating costs"),
      detail:
        periodTotals.income > 0
          ? tr(
              `Faste løpende kostnader utgjør ${kr(Math.round(recurringExpenseForPeriod))}${periodUnit} (${fmtPct(fixedSharePct, locale)} av inntektene).`,
              `Recurring operating costs total ${kr(Math.round(recurringExpenseForPeriod))}${periodUnit} (${fmtPct(fixedSharePct, locale)} of revenue).`,
            )
          : tr(
              `Faste løpende kostnader utgjør ${kr(Math.round(recurringExpenseForPeriod))}${periodUnit}.`,
              `Recurring operating costs total ${kr(Math.round(recurringExpenseForPeriod))}${periodUnit}.`,
            ),
      icon: "layers-outline",
      target: "Budsjett",
      kind: "observation",
      priority: 71,
      reason: tr(
        "Summerer faste driftsutgifter, forsikringer og abonnement uten engangsposter.",
        "Sums recurring operating expenses, insurance, and subscriptions excluding one-time items.",
      ),
    });
  }

  if (
    !showedBusinessRunway &&
    bufferGoals.length > 0 &&
    bufferTarget > 0 &&
    bufferSaved < bufferTarget
  ) {
    recs.push({
      id: "buffer-progress",
      title: isBusiness
        ? tr("Status for driftsbuffer", "Operating reserve status")
        : tr("Status for buffer", "Emergency fund status"),
      detail: isBusiness
        ? tr(
            `${kr(Math.round(bufferSaved))} av ${kr(Math.round(bufferTarget))} er registrert på driftsbufferen.`,
            `${kr(Math.round(bufferSaved))} of ${kr(Math.round(bufferTarget))} recorded toward your operating reserve.`,
          )
        : tr(
            `${kr(Math.round(bufferSaved))} av ${kr(Math.round(bufferTarget))} er registrert på buffermålet.`,
            `${kr(Math.round(bufferSaved))} of ${kr(Math.round(bufferTarget))} saved toward your emergency fund.`,
          ),
      icon: "wallet-outline",
      target: "Sparing",
      kind: "observation",
      priority: 70,
      reason: isBusiness
        ? tr(
            "Driftsbufferen har et registrert målbeløp som ennå ikke er nådd.",
            "Your operating reserve has a target that has not yet been reached.",
          )
        : tr(
            "Bufferen har et registrert målbeløp som ennå ikke er nådd.",
            "Your emergency fund has a target that has not yet been reached.",
          ),
    });
  }

  // Business-specific: payroll & staff cost share
  if (isBusiness) {
    const payrollTotal = activeExpenses
      .filter((x) => x.category === "Lønn og personal")
      .reduce((acc, item) => {
        const itemAmt =
          item.registeredPeriod === "once"
            ? item.monthly
            : item.monthly * mult;
        return acc + itemAmt * shareRatio(item.splits);
      }, 0);
    if (payrollTotal > 0) {
      const payrollIncomePct =
        periodTotals.income > 0
          ? Math.round((payrollTotal / periodTotals.income) * 100)
          : 0;
      const payrollExpensePct =
        periodTotals.expense > 0
          ? Math.round((payrollTotal / periodTotals.expense) * 100)
          : 0;
      recs.push({
        id: "business-payroll-share",
        title: tr("Lønn og personal", "Payroll & staff"),
        detail:
          periodTotals.income > 0
            ? tr(
                `Personalkostnader utgjør ${kr(Math.round(payrollTotal))}${periodUnit} (${fmtPct(payrollIncomePct, locale)} av inntektene).`,
                `Staff costs total ${kr(Math.round(payrollTotal))}${periodUnit} (${fmtPct(payrollIncomePct, locale)} of revenue).`,
              )
            : tr(
                `Personalkostnader utgjør ${kr(Math.round(payrollTotal))}${periodUnit} (${fmtPct(payrollExpensePct, locale)} av driftskostnadene).`,
                `Staff costs total ${kr(Math.round(payrollTotal))}${periodUnit} (${fmtPct(payrollExpensePct, locale)} of operating expenses).`,
              ),
        icon: "people-outline",
        target: "Budsjett",
        kind: "observation",
        priority: 68,
        reason: tr(
          "Summerer registrerte utgifter i kategorien Lønn og personal.",
          "Sums recorded expenses in the Payroll & staff category.",
        ),
      });
    }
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
      title: isBusiness
        ? tr("Største kostnadspost", "Largest expense")
        : tr("Største utgiftspost", "Largest expense"),
      detail: tr(
        `${displayName} er registrert med ${kr(Math.round(largest.amount))} ${unitText}.`,
        `${displayName} is recorded at ${kr(Math.round(largest.amount))} ${unitText}.`,
      ),
      icon: "trending-down-outline",
      target: "Budsjett",
      kind: "observation",
      priority: 65,
      reason: isBusiness
        ? tr(
            "Dette er den høyeste registrerte manuelle kostnadsposten.",
            "This is the highest recorded manual expense.",
          )
        : tr(
            "Dette er den høyeste registrerte manuelle utgiftsposten.",
            "This is your highest recorded manual expense.",
          ),
    });
  }

  // Business-specific: revenue concentration (single source or >= 75% from one entry)
  if (isBusiness && periodTotals.income > 0 && activeIncomes.length > 0) {
    const incomeEntries = activeIncomes
      .map((item) => ({
        item,
        amount:
          (item.registeredPeriod === "once"
            ? item.monthly
            : item.monthly * mult) * shareRatio(item.splits),
      }))
      .filter((entry) => entry.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    if (incomeEntries.length === 1) {
      const only = incomeEntries[0];
      const displayName = translateCategory(only.item.name, locale);
      recs.push({
        id: "business-income-concentration",
        title: tr("Én registrert inntektskilde", "Single revenue source"),
        detail: tr(
          `Hele inntekten (${kr(Math.round(only.amount))}${periodUnit}) kommer fra én post: ${displayName}.`,
          `All recorded revenue (${kr(Math.round(only.amount))}${periodUnit}) comes from one entry: ${displayName}.`,
        ),
        icon: "pie-chart-outline",
        target: "Budsjett",
        kind: "observation",
        priority: 63,
        reason: tr(
          "Bedriftsbudsjettet har kun én registrert inntektspost i valgt periode.",
          "The business budget has only one recorded revenue entry in the selected period.",
        ),
      });
    } else if (incomeEntries.length >= 2) {
      const top = incomeEntries[0];
      const topSharePct = Math.round((top.amount / periodTotals.income) * 100);
      if (topSharePct >= 75) {
        const displayName = translateCategory(top.item.name, locale);
        recs.push({
          id: "business-income-concentration",
          title: tr("Høy inntektskonsentrasjon", "High revenue concentration"),
          detail: tr(
            `${displayName} utgjør ${fmtPct(topSharePct, locale)} av registrerte inntekter (${kr(Math.round(top.amount))}${periodUnit}).`,
            `${displayName} accounts for ${fmtPct(topSharePct, locale)} of recorded revenue (${kr(Math.round(top.amount))}${periodUnit}).`,
          ),
          icon: "pie-chart-outline",
          target: "Budsjett",
          kind: "observation",
          priority: 63,
          reason: tr(
            "Én enkelt inntektspost står for hoveddelen av de registrerte inntektene.",
            "A single revenue entry accounts for most of the recorded revenue.",
          ),
        });
      }
    }
  }

  // Business-specific: one-time revenue only (no recurring revenue)
  if (
    isBusiness &&
    oneTimeIncomeInPeriod > 0 &&
    recurringMonthlyIncome === 0
  ) {
    recs.push({
      id: "business-onetime-revenue",
      title: tr("Kun engangsinntekter i perioden", "One-time revenue only"),
      detail: tr(
        `All registrert inntekt (${kr(Math.round(oneTimeIncomeInPeriod))}) er lagt inn som enkeltposter uten faste løpende inntekter.`,
        `All recorded revenue (${kr(Math.round(oneTimeIncomeInPeriod))}) is entered as one-time items without recurring revenue.`,
      ),
      icon: "calendar-outline",
      target: "Budsjett",
      kind: "observation",
      priority: 62,
      reason: tr(
        "Ingen faste løpende inntekter er registrert i bedriftsbudsjettet.",
        "No recurring revenue is recorded in the business budget.",
      ),
    });
  }

  // Business-specific: highest-cost department / cost center
  if (
    isBusiness &&
    isAllPersonFilter(personFilter) &&
    data.people.length > 0 &&
    periodTotals.expense > 0
  ) {
    const bucketTotals = new Map<string, number>();
    const addAllocated = (
      splits: { personId: string; share: number }[] | undefined,
      amount: number,
    ) => {
      if (amount <= 0) return;
      for (const s of resolveItemShares(splits, validPersonIds)) {
        const part = amount * (s.share / 100);
        bucketTotals.set(s.bucketId, (bucketTotals.get(s.bucketId) || 0) + part);
      }
    };

    for (const item of activeExpenses) {
      const amount =
        item.registeredPeriod === "once" ? item.monthly : item.monthly * mult;
      addAllocated(item.splits, amount);
    }
    for (const item of activeInsurance) {
      addAllocated(item.splits, item.monthly * mult);
    }
    for (const item of activeSubscriptions) {
      addAllocated(item.splits, item.monthly * mult);
    }

    const totalAllocated = [...bucketTotals.values()].reduce(
      (acc, v) => acc + v,
      0,
    );
    const activeBucketCount = [...bucketTotals.values()].filter(
      (v) => v > 0,
    ).length;
    const namedBuckets = data.people
      .map((person) => ({
        person,
        amount: bucketTotals.get(person.id) || 0,
      }))
      .filter((entry) => entry.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    if (
      namedBuckets.length > 0 &&
      totalAllocated > 0 &&
      (activeBucketCount >= 2 || data.people.length >= 2)
    ) {
      const top = namedBuckets[0];
      const topPct = Math.round((top.amount / totalAllocated) * 100);
      if (topPct > 0) {
        const isDept = top.person.kind === "department";
        recs.push({
          id: "business-top-department",
          title: isDept
            ? tr("Avdeling med høyest kostnad", "Highest-cost department")
            : tr("Største kostnadsområde", "Largest cost center"),
          detail: tr(
            `${top.person.name} står for ${fmtPct(topPct, locale)} av driftskostnadene (${kr(Math.round(top.amount))}${periodUnit}).`,
            `${top.person.name} accounts for ${fmtPct(topPct, locale)} of operating expenses (${kr(Math.round(top.amount))}${periodUnit}).`,
          ),
          icon: "business-outline",
          target: "Oversikt",
          kind: "observation",
          priority: 61,
          reason: tr(
            "Beregnet ut fra kostnader fordelt på personer og avdelinger i bedriftsbudsjettet.",
            "Calculated from expenses allocated across people and departments in the business budget.",
          ),
        });
      }
    }
  }

  if (activeInsurance.length > 0) {
    recs.push({
      id: "insurance-overview",
      title: isBusiness
        ? tr("Bedriftsforsikringer", "Business insurance")
        : tr("Registrerte forsikringer", "Recorded insurance"),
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
      title: isBusiness
        ? tr("Abonnement og lisenser", "Subscriptions & licenses")
        : tr("Registrerte abonnement", "Recorded subscriptions"),
      detail: isBusiness
        ? isEn
          ? activeSubscriptions.length === 1
            ? `1 active service totals ${kr(Math.round(annualSubscriptions))} per year.`
            : `${activeSubscriptions.length} active services total ${kr(Math.round(annualSubscriptions))} per year.`
          : activeSubscriptions.length === 1
            ? `1 aktiv tjeneste utgjør ${kr(Math.round(annualSubscriptions))} per år.`
            : `${activeSubscriptions.length} aktive tjenester utgjør ${kr(Math.round(annualSubscriptions))} per år.`
        : isEn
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
      reason: isBusiness
        ? tr(
            "Overs summerer de registrerte abonnements- og lisenskostnadene.",
            "Overs sums your recorded subscription and license costs.",
          )
        : tr(
            "Overs summerer de registrerte abonnementskostnadene.",
            "Overs sums your recorded subscription costs.",
          ),
    });
  }

  if (bufferGoals.length === 0) {
    recs.push({
      id: "buffer-missing",
      title: isBusiness
        ? tr("Ingen driftsbuffer registrert", "No operating reserve recorded")
        : tr("Ingen buffer registrert", "No emergency fund recorded"),
      detail: isBusiness
        ? tr(
            "Ingen sparepost er registrert i kategorien Buffer ennå. En egen post gjør det enklere å følge oppsparte reserver.",
            "No reserve is recorded in the Buffer category yet. Adding one makes it easier to track funds set aside.",
          )
        : tr(
            "Ingen sparepost er registrert i kategorien Buffer ennå. En egen post gjør det enklere å følge oppsparte midler.",
            "No savings entry is recorded in the Buffer category yet. Adding one makes it easier to track funds set aside.",
          ),
      icon: "wallet-outline",
      target: "Sparing",
      kind: "observation",
      priority: 30,
      reason: isBusiness
        ? tr(
            "Overs finner ingen driftsbuffer i kategorien Buffer.",
            "Overs found no operating reserve in the Buffer category.",
          )
        : tr(
            "Overs finner ingen sparepost i kategorien Buffer.",
            "Overs found no emergency fund goal.",
          ),
    });
  }

  if (periodTotals.left > 0 && activeIncomes.length > 0) {
    recs.push({
      id: "budget-surplus",
      title: isBusiness
        ? tr("Overskudd etter avsetninger", "Surplus after reserves")
        : tr("Overskudd i budsjettet", "Budget surplus"),
      detail: isBusiness
        ? tr(
            `${kr(Math.round(periodTotals.left))}${periodUnit} er til overs etter registrerte driftskostnader og avsetninger.`,
            `${kr(Math.round(periodTotals.left))}${periodUnit} left over after recorded operating expenses and reserves.`,
          )
        : tr(
            `${kr(Math.round(periodTotals.left))}${periodUnit} er til overs etter registrerte utgifter og sparing.`,
            `${kr(Math.round(periodTotals.left))}${periodUnit} left over after recorded expenses and savings.`,
          ),
      icon: "sparkles-outline",
      target: "Oversikt",
      kind: "positive",
      priority: 10,
      reason: isBusiness
        ? tr(
            "Registrerte inntekter er høyere enn registrerte driftskostnader og faste avsetninger.",
            "Recorded revenue exceeds recorded operating expenses and fixed reserves.",
          )
        : tr(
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
