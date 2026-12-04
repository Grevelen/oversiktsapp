import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  AppData,
  BudgetRow,
  BudgetSummary,
  Icon,
  ItemGroup,
  ItemGroupScope,
  PersonFilter,
  SortMode,
  Tab,
} from "../domain/types";
import {
  getDebtItemSplit,
  getIncomesForMonthFiltered,
} from "../domain/budgetEngine";
import {
  expenseGroupIcon,
  goalIcon,
  incomeIcon,
  insIcon,
  subIcon,
} from "../domain/catalogs";
import {
  buildCategorizedSections,
  buildDisplayEntries,
  buildMergedGroupDraft,
  type DragEntryMeta,
} from "../domain/groupingEngine";
import { countText, fmtPct, formatShortMonth, kr } from "../domain/formatters";
import { formatSplitsSummary } from "../domain/peopleEngine";
import {
  formatFilteredShareHint,
  getBudgetShareForPerson,
  getPersonSortKey,
  getSelectedFilterIds,
  isAllPersonFilter,
  isSharedItem,
} from "../domain/statisticsEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { applyBrandTypography } from "../theme/typography";
import {
  EmptyState,
  MonthNavigator,
  Section,
  SortControl,
} from "../components/Common";
import {
  DraggableEntryItem,
  useDraggableEntries,
} from "../components/DraggableEntryList";
import { GestureBudgetLine } from "../components/GestureBudgetLine";
import { GroupLinkModal } from "../components/GroupLinkModal";
import {
  LinkedGroupCard,
  type OrganizationProps,
} from "../components/LinkedGroupCard";
import {
  BudgetDetailModal,
  type SelectedBudgetDetail,
} from "../components/BudgetDetailModal";

export type BudgetViewTab = "all" | "income" | "expense" | "debt" | "saving";

export function BudgetScreen({
  annual,
  monthKey,
  onChangeMonth,
  onToggleAnnual,
  personFilter,
  onResetPersonFilter,
  data,
  budget,
  organization,
  openSectionRequest,
  addIncome,
  addExpense,
  addDebt,
  addGoal,
  go,
  deleteIncome,
  deleteExpense,
  editIncome,
  editExpense,
  duplicateIncome,
  duplicateExpense,
}: {
  annual: boolean;
  monthKey: string;
  onChangeMonth: (next: string) => void;
  onToggleAnnual?: () => void;
  personFilter: PersonFilter;
  onResetPersonFilter: () => void;
  data: AppData;
  budget: BudgetSummary;
  organization: OrganizationProps;
  openSectionRequest?: {
    section: "income" | "expense" | "debt" | "saving";
    token: number;
  } | null;
  addIncome: () => void;
  addExpense: () => void;
  addDebt: () => void;
  addGoal: () => void;
  go: (t: Tab) => void;
  deleteIncome: (id: string) => void;
  deleteExpense: (row: BudgetRow) => void;
  editIncome: (id: string) => void;
  editExpense: (row: BudgetRow, opts?: { focusLoanSplit?: boolean }) => void;
  duplicateIncome: (id: string) => void;
  duplicateExpense: (row: BudgetRow) => void;
}) {
  const { tr, trCat, locale, isBusiness } = useI18n();
  const [activeTab, setActiveTab] = useState<BudgetViewTab>("all");
  const [showFormula, setShowFormula] = useState(false);
  const [editSections, setEditSections] = useState({
    income: false,
    expense: false,
    debt: false,
    saving: false,
  });
  const [openSwipeRowId, setOpenSwipeRowId] = useState<string | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<{
    section: "income" | "expense" | "debt" | "saving";
    id: string;
  } | null>(null);

  useEffect(() => {
    setOpenSwipeRowId(null);
  }, [monthKey, personFilter, annual, activeTab]);

  useEffect(() => {
    if (!openSectionRequest) return;
    setActiveTab(openSectionRequest.section);
  }, [openSectionRequest]);

  const toggleEditSection = (
    section: "income" | "expense" | "debt" | "saving",
  ) => {
    setOpenSwipeRowId(null);
    setEditSections((current) => ({
      ...current,
      [section]: !current[section],
    }));
  };

  const validPersonIds = useMemo(
    () => new Set(data.people.map((p) => p.id)),
    [data.people],
  );

  const activeIncomes = useMemo(
    () => getIncomesForMonthFiltered(data, monthKey, personFilter, annual),
    [data, monthKey, personFilter, annual],
  );

  const hasAnyIncomesInPeriod = useMemo(
    () => getIncomesForMonthFiltered(data, monthKey, "all", annual).length > 0,
    [data, monthKey, annual],
  );

  const sourceOperatingRows = annual
    ? budget.annualOperatingRows
    : budget.operatingRows;
  const filteredOperatingRows = useMemo(
    () =>
      sourceOperatingRows.map((row) => ({
        row,
        share: row.filterShare ?? 100,
      })),
    [sourceOperatingRows],
  );

  const sourceDebtRows = annual ? budget.annualDebtRows : budget.debtRows;
  const filteredDebtRows = useMemo(
    () =>
      sourceDebtRows.map((row) => ({
        row,
        share: row.filterShare ?? 100,
      })),
    [sourceDebtRows],
  );

  const hasAnyExpensesInPeriod = useMemo(() => {
    if (data.insurance.length > 0 || data.subscriptions.length > 0) return true;
    const yearPrefix = `${budget.year}-`;
    return data.expenses.some(
      (e) =>
        e.registeredPeriod !== "once" ||
        (annual ? e.monthKey?.startsWith(yearPrefix) : e.monthKey === monthKey),
    );
  }, [
    data.expenses,
    data.insurance.length,
    data.subscriptions.length,
    annual,
    budget.year,
    monthKey,
  ]);

  const filteredSavingRows = useMemo(
    () =>
      budget.savingRows.map((row) => ({
        row,
        share: row.filterShare ?? 100,
      })),
    [budget.savingRows],
  );

  const totals = annual ? budget.annual : budget;
  const debt = totals.debt;
  const annualTotals = budget.annual;
  const annualDebt = annualTotals.debt;
  const mult = annual ? 12 : 1;
  const unit = annual ? tr("/år", "/yr") : tr("/mnd", "/mo");

  const operatingResult = totals.income - totals.expense;
  const operatingMarginPct =
    totals.income > 0 ? Math.round((operatingResult / totals.income) * 100) : null;

  const safeIncome = totals.income > 0 ? totals.income : 0;
  const pctOperating =
    safeIncome > 0 ? Math.round((debt.operatingExpense / safeIncome) * 100) : 0;
  const pctInterest =
    safeIncome > 0
      ? Math.round(((debt.interest + debt.unsplit) / safeIncome) * 100)
      : 0;
  const pctPrincipal =
    safeIncome > 0 ? Math.round((debt.principal / safeIncome) * 100) : 0;
  const pctDebtTotal =
    safeIncome > 0 ? Math.round((debt.total / safeIncome) * 100) : 0;
  const pctSaving =
    safeIncome > 0 ? Math.round((totals.saving / safeIncome) * 100) : 0;
  const pctLeft =
    safeIncome > 0 && totals.left >= 0
      ? Math.max(0, Math.round((totals.left / safeIncome) * 100))
      : 0;

  const peopleBadgeFor = (splits: BudgetRow["splits"]): string => {
    const summary = formatSplitsSummary(splits, data.people);
    if (summary) return summary;
    if (data.people.length > 0 && isSharedItem(splits, validPersonIds)) {
      return tr("Felles", "Shared");
    }
    return "";
  };

  const buildIncomeDetail = (
    x: (typeof activeIncomes)[number]["item"],
    share: number,
  ): SelectedBudgetDetail => {
    const isOneTime = x.registeredPeriod === "once";
    const peopleTag = peopleBadgeFor(x.splits);
    const hasOrigin = Boolean(
      x.origin && x.origin !== "Ikke oppgitt" && x.origin !== "Not specified",
    );
    const displayName = hasOrigin ? x.origin! : trCat(x.category);
    return {
      kicker: isBusiness
        ? tr("DRIFTSINNTEKT (EKS. MVA)", "OPERATING REVENUE (EXCL. VAT)")
        : tr("INNTEKT", "INCOME"),
      icon: incomeIcon(x.category),
      title: displayName,
      category: x.category,
      monthly: x.monthly,
      share,
      isOneTime,
      details: [
        ...(peopleTag
          ? [{ label: tr("Tilknyttet", "Assigned to"), value: peopleTag }]
          : []),
        ...(x.grossAmount && x.taxRate !== undefined
          ? [
              {
                label: tr("Brutto / skatt", "Gross / tax"),
                value: `${kr(Math.round(x.grossAmount))} · ${fmtPct(x.taxRate, locale)}`,
              },
            ]
          : []),
        ...(isOneTime && x.date
          ? [{ label: tr("Dato", "Date"), value: x.date }]
          : []),
        ...(x.note ? [{ label: tr("Notat", "Note"), value: x.note }] : []),
      ],
      onOpenTab: isBusiness
        ? {
            label: tr("Åpne i Inntekter", "Open Revenue"),
            onPress: () => go("Inntekter"),
          }
        : undefined,
      onEdit: () => editIncome(x.id),
      onDelete: () => deleteIncome(x.id),
      onDuplicate: isOneTime ? () => duplicateIncome(x.id) : undefined,
    };
  };

  const buildExpenseDetail = (
    x: BudgetRow,
    share: number,
    isDebtRow = false,
  ): SelectedBudgetDetail => {
    const manualItem =
      x.source === "manual"
        ? data.expenses.find((e) => e.id === x.id)
        : undefined;
    const linkedIns =
      x.source === "insurance"
        ? data.insurance.find((i) => i.id === x.sourceId)
        : undefined;
    const linkedSub =
      x.source === "subscription"
        ? data.subscriptions.find((s) => s.id === x.sourceId)
        : undefined;
    const isOneTime = Boolean(x.isOneTime);
    const peopleTag = peopleBadgeFor(x.splits);
    const rowIcon: Icon =
      x.source === "insurance"
        ? insIcon(x.name)
        : x.source === "subscription"
          ? subIcon(x.name, linkedSub?.category)
          : expenseGroupIcon(x.category);
    const hasProvider = Boolean(
      linkedIns?.provider &&
        linkedIns.provider !== "Ikke registrert" &&
        linkedIns.provider !== "Ikke oppgitt",
    );
    const hasManualOrigin = Boolean(
      manualItem?.origin &&
        manualItem.origin !== "Ikke oppgitt" &&
        manualItem.origin !== "Ikke registrert" &&
        manualItem.origin !== "Not specified",
    );
    const loanSplit =
      isDebtRow && manualItem
        ? getDebtItemSplit(manualItem, annual, share / 100)
        : null;
    return {
      kicker: isDebtRow
        ? tr("LÅN OG GJELD", "LOANS & DEBT")
        : x.source === "insurance"
          ? isBusiness
            ? tr("BEDRIFTSFORSIKRING", "BUSINESS INSURANCE")
            : tr("FORSIKRING", "INSURANCE")
          : x.source === "subscription"
            ? isBusiness
              ? tr("PROGRAMVARE / AVTALE", "SOFTWARE / SERVICE")
              : tr("ABONNEMENT", "SUBSCRIPTION")
            : isBusiness
              ? tr("DRIFTSKOSTNAD (EKS. MVA)", "OPERATING EXPENSE (EXCL. VAT)")
              : tr("UTGIFT", "EXPENSE"),
      icon: rowIcon,
      title: trCat(x.name),
      category: x.category,
      monthly: x.monthly,
      share,
      isOneTime,
      details: [
        ...(peopleTag
          ? [{ label: tr("Tilknyttet", "Assigned to"), value: peopleTag }]
          : []),
        ...(loanSplit && loanSplit.hasSplit
          ? [
              {
                label: tr("Renteutgift (kostnad)", "Interest (cost)"),
                value: `${kr(Math.round(loanSplit.interest))}${unit}`,
              },
              {
                label: tr("Avdrag (til formue)", "Principal (to wealth)"),
                value: `${kr(Math.round(loanSplit.principal))}${unit}`,
              },
            ]
          : []),
        ...(hasProvider
          ? [{ label: tr("Selskap", "Provider"), value: linkedIns!.provider }]
          : []),
        ...(linkedIns?.renewal
          ? [{ label: tr("Fornyelse", "Renewal"), value: linkedIns.renewal }]
          : []),
        ...(linkedIns?.deductible
          ? [
              {
                label: tr("Egenandel", "Deductible"),
                value: linkedIns.deductible,
              },
            ]
          : []),
        ...(linkedSub?.category
          ? [
              {
                label: tr("Underkategori", "Subcategory"),
                value: trCat(linkedSub.category),
              },
            ]
          : []),
        ...(linkedSub?.renewal
          ? [{ label: tr("Fornyelse", "Renewal"), value: linkedSub.renewal }]
          : []),
        ...(hasManualOrigin
          ? [
              {
                label:
                  x.category === "Forsikringer"
                    ? tr("Selskap", "Provider")
                    : x.category === "Abonnement"
                      ? tr("Underkategori", "Subcategory")
                      : isBusiness
                        ? tr("Leverandør", "Vendor")
                        : tr("Kilde", "Source"),
                value: trCat(manualItem!.origin!),
              },
            ]
          : []),
        ...(isOneTime && manualItem?.date
          ? [{ label: tr("Dato", "Date"), value: manualItem.date }]
          : []),
        ...(!isDebtRow && manualItem?.interest
          ? [{ label: tr("Renteutgift", "Interest"), value: kr(manualItem.interest) }]
          : []),
        ...(!isDebtRow && manualItem?.principal
          ? [
              {
                label: tr("Avdrag", "Principal"),
                value: kr(manualItem.principal),
              },
            ]
          : []),
        ...(manualItem?.note || linkedIns?.note || linkedSub?.note
          ? [
              {
                label: tr("Notat", "Note"),
                value: (manualItem?.note || linkedIns?.note || linkedSub?.note)!,
              },
            ]
          : []),
      ],
      onOpenTab:
        x.source === "insurance"
          ? {
              label: isBusiness
                ? tr("Åpne i Avtaler", "Open Agreements")
                : tr("Åpne i Forsikringer", "Open Insurance"),
              onPress: () => go(isBusiness ? "Avtaler" : "Forsikringer"),
            }
          : x.source === "subscription"
            ? {
                label: isBusiness
                  ? tr("Åpne i Avtaler", "Open Agreements")
                  : tr("Åpne i Abonnement", "Open Subscriptions"),
                onPress: () => go(isBusiness ? "Avtaler" : "Abonnement"),
              }
            : undefined,
      onEdit: () => editExpense(x),
      onDelete: () => deleteExpense(x),
      onDuplicate: isOneTime ? () => duplicateExpense(x) : undefined,
    };
  };

  const buildSavingDetail = (
    x: BudgetRow,
    share: number,
  ): SelectedBudgetDetail => {
    const linkedGoal = data.goals.find((g) => g.id === x.sourceId);
    const peopleTag = peopleBadgeFor(x.splits);
    return {
      kicker: isBusiness
        ? tr("AVSETNING / KONTO", "RESERVE / ACCOUNT")
        : tr("SPARING (EGENKAPITAL)", "SAVINGS (EQUITY)"),
      icon: linkedGoal ? goalIcon(linkedGoal) : "flag-outline",
      title: trCat(x.name),
      category: x.category,
      monthly: x.monthly,
      share,
      details: [
        ...(peopleTag
          ? [{ label: tr("Tilknyttet", "Assigned to"), value: peopleTag }]
          : []),
        ...(linkedGoal && linkedGoal.saved > 0
          ? [
              {
                label: isBusiness
                  ? tr("Saldo avsatt", "Balance held")
                  : tr("Satt inn", "Saved"),
                value: kr(Math.round(linkedGoal.saved)),
              },
            ]
          : []),
        ...(linkedGoal && linkedGoal.target > 0
          ? [
              {
                label: tr("Målbeløp", "Target"),
                value: kr(Math.round(linkedGoal.target)),
              },
            ]
          : []),
        ...(linkedGoal?.targetDate
          ? [{ label: tr("Måldato", "Target date"), value: linkedGoal.targetDate }]
          : []),
      ],
      onOpenTab: {
        label: isBusiness
          ? tr("Åpne i Likviditet", "Open Liquidity")
          : tr("Åpne i Sparing", "Open Savings"),
        onPress: () => go(isBusiness ? "Likviditet" : "Sparing"),
      },
      onEdit: () => editExpense(x),
      onDelete: () => deleteExpense(x),
    };
  };

  const selected: SelectedBudgetDetail | null = useMemo(() => {
    if (!selectedTarget) return null;
    if (selectedTarget.section === "income") {
      const match = activeIncomes.find((e) => e.item.id === selectedTarget.id);
      return match ? buildIncomeDetail(match.item, match.share) : null;
    }
    if (selectedTarget.section === "debt") {
      const match = filteredDebtRows.find((e) => e.row.id === selectedTarget.id);
      return match ? buildExpenseDetail(match.row, match.share, true) : null;
    }
    if (selectedTarget.section === "expense") {
      const match = filteredOperatingRows.find(
        (e) => e.row.id === selectedTarget.id,
      );
      return match ? buildExpenseDetail(match.row, match.share, false) : null;
    }
    const match = filteredSavingRows.find(
      (e) => e.row.id === selectedTarget.id,
    );
    return match ? buildSavingDetail(match.row, match.share) : null;
  }, [
    selectedTarget,
    activeIncomes,
    filteredOperatingRows,
    filteredDebtRows,
    filteredSavingRows,
    data,
    locale,
    isBusiness,
    annual,
  ]);

  const incomeGroupRows: BudgetGroupRow[] = useMemo(
    () =>
      activeIncomes.map(({ item: x, share }) => {
        const isOneTime = x.registeredPeriod === "once";
        const peopleTag = peopleBadgeFor(x.splits);
        const shareHint = formatFilteredShareHint(
          share,
          kr(Math.round(x.monthly * (!isOneTime && annual ? 12 : 1))),
        );
        const hasOrigin = Boolean(
          x.origin && x.origin !== "Ikke oppgitt" && x.origin !== "Not specified",
        );
        const displayName = hasOrigin ? x.origin! : trCat(x.category);
        const subParts = [
          hasOrigin && isBusiness ? trCat(x.category) : null,
          shareHint || peopleTag || null,
          isOneTime
            ? `${tr("Enkeltpost", "One-time")}${x.monthKey ? ` · ${formatShortMonth(x.monthKey, locale)}` : ""}`
            : null,
          x.note || null,
        ].filter(Boolean);
        return {
          id: x.id,
          name: displayName,
          sub: subParts.join(" · "),
          category: x.category,
          personKey: getPersonSortKey(x.splits, data.people),
          monthly: x.monthly * (share / 100),
          isOneTime,
          icon: incomeIcon(x.category),
          onPress: () => setSelectedTarget({ section: "income", id: x.id }),
          onEdit: () => editIncome(x.id),
          onDelete: () => deleteIncome(x.id),
        };
      }),
    [activeIncomes, annual, isBusiness, locale, data.people, trCat],
  );

  const operatingGroupRows: BudgetGroupRow[] = useMemo(
    () =>
      filteredOperatingRows.map(({ row: x, share }) => {
        const manualItem =
          x.source === "manual"
            ? data.expenses.find((e) => e.id === x.id)
            : undefined;
        const linkedSub =
          x.source === "subscription"
            ? data.subscriptions.find((s) => s.id === x.sourceId)
            : undefined;
        const isOneTime = Boolean(x.isOneTime);
        const peopleTag = peopleBadgeFor(x.splits);
        const shareHint = formatFilteredShareHint(
          share,
          kr(Math.round(x.monthly * (!isOneTime && annual ? 12 : 1))),
        );
        const hasManualVendor = Boolean(
          isBusiness &&
            manualItem?.origin &&
            manualItem.origin !== "Ikke oppgitt" &&
            manualItem.origin !== "Ikke registrert" &&
            manualItem.origin !== "Not specified",
        );
        const subParts = [
          hasManualVendor ? manualItem!.origin! : null,
          trCat(x.category),
          shareHint || peopleTag || null,
          isOneTime
            ? `${tr("Enkeltpost", "One-time")}${x.monthKey ? ` · ${formatShortMonth(x.monthKey, locale)}` : ""}`
            : null,
          manualItem?.note || null,
        ].filter(Boolean);
        const rowIcon: Icon =
          x.source === "insurance"
            ? insIcon(x.name)
            : x.source === "subscription"
              ? subIcon(x.name, linkedSub?.category)
              : expenseGroupIcon(x.category);
        return {
          id: x.id,
          name: trCat(x.name),
          sub: subParts.join(" · "),
          category: x.category,
          personKey: getPersonSortKey(x.splits, data.people),
          monthly: x.monthly * (share / 100),
          isOneTime,
          icon: rowIcon,
          onPress: () => setSelectedTarget({ section: "expense", id: x.id }),
          onEdit: () => editExpense(x),
          onDelete: () => deleteExpense(x),
        };
      }),
    [
      filteredOperatingRows,
      data.expenses,
      data.subscriptions,
      data.people,
      annual,
      isBusiness,
      locale,
      trCat,
    ],
  );

  const savingGroupRows: BudgetGroupRow[] = useMemo(
    () =>
      filteredSavingRows.map(({ row: x, share }) => {
        const linkedGoal = data.goals.find((g) => g.id === x.sourceId);
        const peopleTag = peopleBadgeFor(x.splits);
        const shareHint = formatFilteredShareHint(
          share,
          kr(Math.round(x.monthly * (annual ? 12 : 1))),
        );
        const subParts = [
          trCat(x.category),
          shareHint || peopleTag || null,
        ].filter(Boolean);
        return {
          id: x.id,
          linkId: x.sourceId || x.id,
          name: trCat(x.name),
          sub: subParts.join(" · "),
          category: x.category,
          personKey: getPersonSortKey(x.splits, data.people),
          monthly: x.monthly * (share / 100),
          icon: linkedGoal ? goalIcon(linkedGoal) : ("flag-outline" as Icon),
          onPress: () => setSelectedTarget({ section: "saving", id: x.id }),
          onEdit: () => editExpense(x),
          onDelete: () => deleteExpense(x),
        };
      }),
    [filteredSavingRows, data.goals, data.people, annual, trCat],
  );

  const incomeTabSummary = useMemo(() => {
    let recurringTotal = 0;
    let oneTimeTotal = 0;
    let oneTimeCount = 0;
    const byCat = new Map<string, number>();
    for (const row of incomeGroupRows) {
      const val = row.isOneTime ? row.monthly : row.monthly * mult;
      if (row.isOneTime) {
        oneTimeTotal += val;
        oneTimeCount += 1;
      } else {
        recurringTotal += val;
      }
      byCat.set(row.category, (byCat.get(row.category) ?? 0) + val);
    }
    const total = recurringTotal + oneTimeTotal;
    let topCat: { title: string; total: number; pct: number } | null = null;
    for (const [cat, sum] of byCat.entries()) {
      if (!topCat || sum > topCat.total) {
        topCat = {
          title: trCat(cat),
          total: sum,
          pct: total > 0 ? Math.round((sum / total) * 100) : 0,
        };
      }
    }
    return {
      recurringTotal,
      oneTimeTotal,
      oneTimeCount,
      recurringPct: total > 0 ? Math.round((recurringTotal / total) * 100) : 0,
      topCategory: topCat,
      categoryCount: byCat.size,
    };
  }, [incomeGroupRows, mult, trCat]);

  const expenseTabSummary = useMemo(() => {
    let total = 0;
    const byCat = new Map<string, number>();
    for (const row of operatingGroupRows) {
      const val = row.isOneTime ? row.monthly : row.monthly * mult;
      total += val;
      byCat.set(row.category, (byCat.get(row.category) ?? 0) + val);
    }
    let topCat: { title: string; total: number; pct: number } | null = null;
    for (const [cat, sum] of byCat.entries()) {
      if (!topCat || sum > topCat.total) {
        topCat = {
          title: trCat(cat),
          total: sum,
          pct: total > 0 ? Math.round((sum / total) * 100) : 0,
        };
      }
    }
    return { total, topCategory: topCat };
  }, [operatingGroupRows, mult, trCat]);

  const filteredGoalsBalance = useMemo(
    () =>
      data.goals.reduce((sum, goal) => {
        const share = getBudgetShareForPerson(
          goal.splits,
          personFilter,
          validPersonIds,
        );
        return share > 0 ? sum + (goal.saved || 0) * (share / 100) : sum;
      }, 0),
    [data.goals, personFilter, validPersonIds],
  );

  const tabs: { key: BudgetViewTab; label: string }[] = [
    { key: "all", label: tr("Alle", "All") },
    {
      key: "income",
      label: isBusiness ? tr("Inntekt", "Revenue") : tr("Inntekter", "Income"),
    },
    {
      key: "expense",
      label: isBusiness ? tr("Drift", "Costs") : tr("Utgifter", "Expenses"),
    },
    { key: "debt", label: tr("Gjeld", "Debt") },
    {
      key: "saving",
      label: isBusiness ? tr("Avsetning", "Reserves") : tr("Sparing", "Savings"),
    },
  ];

  const primaryAddLabel =
    activeTab === "income"
      ? tr("+ Inntekt", "+ Income")
      : activeTab === "expense"
        ? isBusiness
          ? tr("+ Kostnad", "+ Cost")
          : tr("+ Utgift", "+ Expense")
        : activeTab === "debt"
          ? tr("+ Lån", "+ Loan")
          : activeTab === "saving"
            ? isBusiness
              ? tr("+ Avsetning", "+ Reserve")
              : tr("+ Sparing", "+ Savings")
            : tr("+ Legg til", "+ Add");

  const handlePrimaryAdd = () => {
    if (activeTab === "income") {
      addIncome();
      return;
    }
    if (activeTab === "expense") {
      addExpense();
      return;
    }
    if (activeTab === "debt") {
      addDebt();
      return;
    }
    if (activeTab === "saving") {
      addGoal();
      return;
    }
  };

  const listHeading =
    activeTab === "all"
      ? isBusiness
        ? tr("Resultatoversikt", "Result overview")
        : tr("Budsjettoversikt", "Budget overview")
      : activeTab === "income"
        ? isBusiness
          ? tr("Driftsinntekter", "Operating revenue")
          : tr("Inntekter", "Income")
        : activeTab === "expense"
          ? isBusiness
            ? tr("Driftskostnader", "Operating costs")
            : tr("Løpende utgifter", "Living expenses")
          : activeTab === "debt"
            ? isBusiness
              ? tr("Finans og lån", "Financing & loans")
              : tr("Lån og gjeld", "Loans & debt")
            : isBusiness
              ? tr("Avsetninger", "Reserves")
              : tr("Sparing (egenkapital)", "Savings (equity)");

  const heroTitle =
    totals.left < 0
      ? annual
        ? tr(`Underskudd i ${budget.year}`, `Deficit in ${budget.year}`)
        : tr("Underskudd denne måneden", "Deficit this month")
      : isBusiness
        ? annual
          ? tr(`Fritt overskudd i ${budget.year}`, `Net surplus in ${budget.year}`)
          : tr("Fritt overskudd denne måneden", "Net surplus this month")
        : annual
          ? tr(`Til overs i ${budget.year}`, `Left over in ${budget.year}`)
          : tr("Til overs denne måneden", "Left over this month");

  const renderDebtRow = (row: BudgetRow, share: number, isFirst: boolean) => {
    const manualItem = data.expenses.find((e) => e.id === row.id);
    const split = getDebtItemSplit(manualItem || row, annual, share / 100);
    const peopleTag = peopleBadgeFor(row.splits);
    const shareHint = formatFilteredShareHint(
      share,
      kr(Math.round(row.monthly * (!row.isOneTime && annual ? 12 : 1))),
    );
    const subParts = [
      trCat(row.category),
      shareHint || peopleTag || null,
      manualItem?.note || null,
    ].filter(Boolean);
    const interestPct =
      split.hasSplit && split.total > 0
        ? Math.round((split.interest / split.total) * 100)
        : 0;
    const principalPct = split.hasSplit ? Math.max(0, 100 - interestPct) : 0;

    return (
      <Pressable
        key={row.id}
        onPress={() => setSelectedTarget({ section: "debt", id: row.id })}
        accessibilityRole="button"
        style={({ pressed }) => [
          BS.ledgerRow,
          !isFirst && BS.ledgerRowDivider,
          pressed && S.pressedSubtle,
        ]}
      >
        <View style={BS.ledgerRowTop}>
          <View style={BS.ledgerRowLeft}>
            <Text numberOfLines={1} style={BS.rowTitle}>
              {trCat(row.name)}
            </Text>
            {subParts.length > 0 ? (
              <Text numberOfLines={1} style={BS.rowSub}>
                {subParts.join(" · ")}
              </Text>
            ) : null}
          </View>
          <View style={BS.ledgerRowRight}>
            <Text style={BS.rowValue}>{kr(Math.round(split.total))}</Text>
            <Text style={BS.rowUnit}>
              {row.isOneTime ? tr("engang", "once") : unit}
            </Text>
          </View>
        </View>

        {split.hasSplit ? (
          <View style={BS.debtBarWrap}>
            <View style={BS.debtTrack}>
              {interestPct > 0 ? (
                <View
                  style={[
                    BS.debtSeg,
                    { flex: interestPct, backgroundColor: C.amber },
                  ]}
                />
              ) : null}
              {principalPct > 0 ? (
                <View
                  style={[
                    BS.debtSeg,
                    { flex: principalPct, backgroundColor: C.green },
                  ]}
                />
              ) : null}
            </View>
            <View style={BS.debtSplitLabels}>
              <Text style={[BS.debtSplitText, { color: C.amber }]}>
                {tr("Renteutgift", "Interest")} {kr(Math.round(split.interest))}{" "}
                ({fmtPct(interestPct, locale)})
              </Text>
              <Text style={[BS.debtSplitText, { color: C.green }]}>
                {tr("Formue", "Wealth")} {kr(Math.round(split.principal))} (
                {fmtPct(principalPct, locale)})
              </Text>
            </View>
          </View>
        ) : (
          <View style={BS.debtUnsplitRow}>
            <Text style={BS.debtUnsplitHint}>
              {tr(
                "Renter og avdrag ikke fordelt",
                "Interest and principal not split",
              )}
            </Text>
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                editExpense(row, { focusLoanSplit: true });
              }}
              hitSlop={8}
              accessibilityRole="button"
              style={({ pressed }) => pressed && S.pressedSubtle}
            >
              <Text style={BS.debtSplitAction}>
                {tr("Fordel ›", "Split ›")}
              </Text>
            </Pressable>
          </View>
        )}
      </Pressable>
    );
  };

  const renderSummaryListRow = (
    item: BudgetGroupRow,
    isFirst: boolean,
    valueColor?: string,
  ) => {
    const val = item.isOneTime ? item.monthly : item.monthly * mult;
    return (
      <Pressable
        key={item.id}
        onPress={item.onPress}
        accessibilityRole="button"
        style={({ pressed }) => [
          BS.ledgerRow,
          !isFirst && BS.ledgerRowDivider,
          pressed && S.pressedSubtle,
        ]}
      >
        <View style={BS.ledgerRowTop}>
          <View style={BS.ledgerRowLeft}>
            <Text numberOfLines={1} style={BS.rowTitle}>
              {item.name}
            </Text>
            {item.sub ? (
              <Text numberOfLines={1} style={BS.rowSub}>
                {item.sub}
              </Text>
            ) : null}
          </View>
          <View style={BS.ledgerRowRight}>
            <Text
              style={[BS.rowValue, valueColor ? { color: valueColor } : null]}
            >
              {kr(Math.round(val))}
            </Text>
            <Text style={BS.rowUnit}>
              {item.isOneTime ? tr("engang", "once") : unit}
            </Text>
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <>
      <MonthNavigator
        monthKey={monthKey}
        onChange={onChangeMonth}
        annual={annual}
      />

      {/* 1. UNIFIED BALANCE SHEET */}
      <View style={BS.balanceCard}>
        <View style={BS.balanceTop}>
          <View style={BS.balanceHeroCol}>
            <Text style={BS.balanceSubtitle}>{heroTitle}</Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              style={[
                BS.balanceValue,
                { color: totals.left >= 0 ? C.dark : C.red },
              ]}
            >
              {kr(Math.round(totals.left))}
            </Text>
            {isBusiness ? (
              <Text style={BS.businessMarginLine}>
                {operatingMarginPct !== null
                  ? locale === "en"
                    ? `Operating result ${kr(Math.round(operatingResult))} · ${operatingMarginPct}% margin`
                    : `Driftsresultat ${kr(Math.round(operatingResult))} · ${operatingMarginPct} % margin`
                  : tr(
                      `Driftsresultat ${kr(Math.round(operatingResult))}`,
                      `Operating result ${kr(Math.round(operatingResult))}`,
                    )}
              </Text>
            ) : null}
          </View>
          <Pressable
            onPress={() => setShowFormula((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showFormula }}
            style={({ pressed }) => [
              BS.formulaPill,
              showFormula && BS.formulaPillOpen,
              pressed && S.pressedSubtle,
            ]}
          >
            <Text
              style={[
                BS.formulaPillText,
                showFormula && { color: C.dark },
              ]}
            >
              {tr("Regnestykke", "Formula")}
            </Text>
            <Ionicons
              name={showFormula ? "chevron-up" : "information-circle-outline"}
              size={15}
              color={showFormula ? C.dark : C.sub}
            />
          </Pressable>
        </View>

        {showFormula ? (
          <View style={BS.formulaBox}>
            <View style={BS.formulaRow}>
              <Text style={BS.formulaLabel}>
                {isBusiness
                  ? tr("Driftsinntekter", "Operating revenue")
                  : tr("Inntekter", "Income")}
              </Text>
              <Text style={[BS.formulaVal, { color: C.ink }]}>
                {kr(Math.round(totals.income))}
              </Text>
            </View>
            <View style={BS.formulaRow}>
              <Text style={BS.formulaLabel}>
                −{" "}
                {isBusiness
                  ? tr("Driftskostnader", "Operating costs")
                  : tr("Løpende utgifter", "Living expenses")}
              </Text>
              <Text style={BS.formulaVal}>
                {kr(Math.round(debt.operatingExpense))}
              </Text>
            </View>
            {debt.interest > 0 ? (
              <View style={BS.formulaRow}>
                <Text style={BS.formulaLabel}>
                  − {tr("Renteutgift (kostnad)", "Interest (cost)")}
                </Text>
                <Text style={BS.formulaVal}>
                  {kr(Math.round(debt.interest))}
                </Text>
              </View>
            ) : null}
            {debt.unsplit > 0 ? (
              <View style={BS.formulaRow}>
                <Text style={BS.formulaLabel}>
                  − {tr("Lån (ikke fordelt)", "Loans (unsplit)")}
                </Text>
                <Text style={BS.formulaVal}>
                  {kr(Math.round(debt.unsplit))}
                </Text>
              </View>
            ) : null}
            {debt.principal > 0 ? (
              <View style={BS.formulaRow}>
                <Text style={BS.formulaLabel}>
                  − {tr("Avdrag på lån (formue)", "Loan principal (wealth)")}
                </Text>
                <Text style={BS.formulaVal}>
                  {kr(Math.round(debt.principal))}
                </Text>
              </View>
            ) : null}
            <View style={BS.formulaRow}>
              <Text style={BS.formulaLabel}>
                −{" "}
                {isBusiness
                  ? tr("Faste avsetninger", "Recurring reserves")
                  : tr("Sparing (egenkapital)", "Savings (equity)")}
              </Text>
              <Text style={BS.formulaVal}>
                {kr(Math.round(totals.saving))}
              </Text>
            </View>
            <View style={BS.formulaDivider} />
            <View style={BS.formulaRow}>
              <Text style={BS.formulaResultLabel}>
                ={" "}
                {isBusiness
                  ? tr("Fritt overskudd", "Net surplus")
                  : tr("Til overs på konto", "Left over in cash")}
              </Text>
              <Text
                style={[
                  BS.formulaResultVal,
                  { color: totals.left >= 0 ? C.dark : C.red },
                ]}
              >
                {kr(Math.round(totals.left))}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Proportional Cashflow Bar */}
        {totals.income > 0 ? (
          <View style={BS.barSection}>
            <View style={BS.barHeadRow}>
              <Text style={BS.barCaption}>
                {tr(
                  `Fordeling av ${kr(Math.round(totals.income))}`,
                  `Split of ${kr(Math.round(totals.income))}`,
                )}
              </Text>
              <Text
                style={[
                  BS.barRightPct,
                  { color: totals.left >= 0 ? C.green : C.red },
                ]}
              >
                {totals.left >= 0
                  ? tr(
                      `${fmtPct(pctLeft, locale)} til overs`,
                      `${fmtPct(pctLeft, locale)} left`,
                    )
                  : tr("I minus", "In deficit")}
              </Text>
            </View>
            <View style={BS.stackedTrack}>
              {pctOperating > 0 ? (
                <View
                  style={[
                    BS.stackedSeg,
                    { flex: pctOperating, backgroundColor: C.red },
                  ]}
                />
              ) : null}
              {pctInterest > 0 ? (
                <View
                  style={[
                    BS.stackedSeg,
                    { flex: pctInterest, backgroundColor: C.amber },
                  ]}
                />
              ) : null}
              {pctPrincipal > 0 ? (
                <View
                  style={[
                    BS.stackedSeg,
                    { flex: pctPrincipal, backgroundColor: C.green },
                  ]}
                />
              ) : null}
              {pctSaving > 0 ? (
                <View
                  style={[
                    BS.stackedSeg,
                    { flex: pctSaving, backgroundColor: C.savingBlue },
                  ]}
                />
              ) : null}
              {pctLeft > 0 ? (
                <View
                  style={[
                    BS.stackedSeg,
                    { flex: pctLeft, backgroundColor: C.dark },
                  ]}
                />
              ) : null}
            </View>
            <View style={BS.legendRow}>
              <View style={BS.legendItem}>
                <View style={[BS.legendDot, { backgroundColor: C.red }]} />
                <Text style={BS.legendText}>
                  {isBusiness ? tr("Drift", "Costs") : tr("Utgifter", "Expenses")}
                </Text>
              </View>
              {debt.interest + debt.unsplit > 0 ? (
                <View style={BS.legendItem}>
                  <View style={[BS.legendDot, { backgroundColor: C.amber }]} />
                  <Text style={BS.legendText}>
                    {debt.interest > 0
                      ? tr("Renteutgift", "Interest")
                      : tr("Gjeld", "Debt")}
                  </Text>
                </View>
              ) : null}
              {debt.principal > 0 ? (
                <View style={BS.legendItem}>
                  <View style={[BS.legendDot, { backgroundColor: C.green }]} />
                  <Text style={BS.legendText}>
                    {tr("Formue", "Wealth")}
                  </Text>
                </View>
              ) : null}
              <View style={BS.legendItem}>
                <View
                  style={[BS.legendDot, { backgroundColor: C.savingBlue }]}
                />
                <Text style={BS.legendText}>
                  {isBusiness
                    ? tr("Avsetning", "Reserves")
                    : tr("Egenkapital", "Equity")}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* 3-Column Economic Separation: Costs | Equity (usable) | Wealth (principal) */}
        <View style={BS.kpiRow}>
          <View style={BS.kpiCol}>
            <Text numberOfLines={1} style={BS.kpiLabel}>
              {tr("Kostnader", "Costs")}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={BS.kpiValue}
            >
              {kr(Math.round(debt.realCost))}
            </Text>
            <Text numberOfLines={1} style={BS.kpiSub}>
              {debt.interest > 0
                ? isBusiness
                  ? tr("Drift + renter", "Ops + interest")
                  : tr("Utgifter + renter", "Living + interest")
                : isBusiness
                  ? tr("Driftskostnader", "Operating")
                  : tr("Løpende forbruk", "Living costs")}
            </Text>
          </View>

          <View style={[BS.kpiCol, BS.kpiColBorder]}>
            <Text numberOfLines={1} style={BS.kpiLabel}>
              {isBusiness
                ? tr("Avsetninger", "Reserves")
                : tr("Egenkapital", "Equity")}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[BS.kpiValue, { color: C.savingBlue }]}
            >
              {kr(Math.round(totals.saving))}
            </Text>
            <Text numberOfLines={1} style={BS.kpiSub}>
              {isBusiness
                ? tr("Faste avsetninger", "Cash reserves")
                : tr("Midler til bruk", "Usable savings")}
            </Text>
          </View>

          <Pressable
            onPress={() => {
              if (debt.total > 0) setActiveTab("debt");
            }}
            disabled={debt.total === 0}
            style={[BS.kpiCol, BS.kpiColBorder]}
          >
            <Text numberOfLines={1} style={BS.kpiLabel}>
              {isBusiness
                ? tr("Avdrag", "Principal")
                : tr("Formue", "Wealth")}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[
                BS.kpiValue,
                { color: debt.principal > 0 ? C.green : C.ink },
              ]}
            >
              {kr(Math.round(debt.principal))}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                BS.kpiSub,
                debt.principal === 0 && debt.unsplit > 0
                  ? { color: C.green, fontWeight: "600" }
                  : null,
              ]}
            >
              {debt.principal === 0 && debt.unsplit > 0
                ? tr("Fordel lån ›", "Split loan ›")
                : tr("Avdrag på lån", "Loan principal")}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* 2. CONNECTED SEGMENTED SECTION TABS */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={BS.tabsScrollContent}
        style={BS.tabsScroll}
      >
        <View style={BS.tabsTrack}>
          {tabs.map((t) => {
            const active = activeTab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setActiveTab(t.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[BS.tabItem, active && BS.tabItemActive]}
              >
                <Text
                  numberOfLines={1}
                  style={[BS.tabText, active && BS.tabTextActive]}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* 3. WORKSPACE HEADER + SINGLE PRIMARY CTA (hidden on "Alle" where each card has its own +) */}
      <View style={BS.toolbarRow}>
        <Text numberOfLines={1} style={BS.toolbarTitle}>
          {listHeading}
        </Text>
        {activeTab !== "all" ? (
          <Pressable
            onPress={handlePrimaryAdd}
            accessibilityRole="button"
            style={({ pressed }) => [BS.addPrimaryBtn, pressed && S.pressedSoft]}
          >
            <Text style={BS.addPrimaryText}>{primaryAddLabel}</Text>
          </Pressable>
        ) : null}
      </View>

      {/* 4. ACTIVE TAB CONTENT */}
      {activeTab === "all" ? (
        <View style={BS.ledgerStack}>
          {/* Incomes Section Card */}
          <View style={[BS.ledgerCard, BS.ledgerCardIncome]}>
            <Pressable
              onPress={() => setActiveTab("income")}
              style={({ pressed }) => [
                BS.ledgerCardHead,
                BS.ledgerCardHeadIncome,
                pressed && S.pressedSubtle,
              ]}
            >
              <View style={BS.ledgerHeadLeft}>
                <Ionicons name="cash-outline" size={17} color={C.green} />
                <Text style={BS.ledgerHeadTitle} numberOfLines={1}>
                  {isBusiness
                    ? tr("Driftsinntekter", "Operating revenue")
                    : tr("Inntekter", "Income")}
                </Text>
                <Text style={BS.ledgerHeadCount}>
                  {incomeGroupRows.length}
                </Text>
              </View>
              <View style={BS.ledgerHeadRight}>
                <Text style={BS.ledgerHeadTotal}>
                  {kr(Math.round(totals.income))}
                </Text>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    addIncome();
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isBusiness
                      ? tr("Legg til inntekt", "Add revenue")
                      : tr("Legg til inntekt", "Add income")
                  }
                  style={({ pressed }) => [
                    BS.ledgerHeadAddBtn,
                    BS.ledgerHeadAddIncome,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="add" size={16} color={C.green} />
                </Pressable>
              </View>
            </Pressable>
            {incomeGroupRows.length === 0 ? (
              <Pressable
                onPress={addIncome}
                style={({ pressed }) => [
                  BS.ledgerEmptyRow,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Text style={BS.ledgerEmptyText}>
                  {tr("Ingen inntekter registrert", "No income recorded")}
                </Text>
                <Text style={BS.ledgerEmptyAction}>
                  {tr("+ Legg til", "+ Add")}
                </Text>
              </Pressable>
            ) : (
              <>
                {incomeGroupRows
                  .slice(0, 3)
                  .map((item, idx) =>
                    renderSummaryListRow(item, idx === 0, C.dark),
                  )}
                {incomeGroupRows.length > 3 ? (
                  <Pressable
                    onPress={() => setActiveTab("income")}
                    style={({ pressed }) => [
                      BS.ledgerCardFooter,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Text style={BS.ledgerFooterLink}>
                      {tr(
                        `Vis alle ${incomeGroupRows.length} poster ›`,
                        `View all ${incomeGroupRows.length} items ›`,
                      )}
                    </Text>
                  </Pressable>
                ) : null}
              </>
            )}
          </View>

          {/* Operating Expenses Section Card */}
          <View style={[BS.ledgerCard, BS.ledgerCardExpense]}>
            <Pressable
              onPress={() => setActiveTab("expense")}
              style={({ pressed }) => [
                BS.ledgerCardHead,
                BS.ledgerCardHeadExpense,
                pressed && S.pressedSubtle,
              ]}
            >
              <View style={BS.ledgerHeadLeft}>
                <Ionicons name="receipt-outline" size={17} color={C.red} />
                <Text style={BS.ledgerHeadTitle} numberOfLines={1}>
                  {isBusiness
                    ? tr("Driftskostnader", "Operating costs")
                    : tr("Utgifter", "Expenses")}
                </Text>
                {totals.income > 0 ? (
                  <Text style={BS.ledgerHeadPct}>
                    {fmtPct(pctOperating, locale)}
                  </Text>
                ) : null}
              </View>
              <View style={BS.ledgerHeadRight}>
                <Text style={BS.ledgerHeadTotal}>
                  {kr(Math.round(debt.operatingExpense))}
                </Text>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    addExpense();
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isBusiness
                      ? tr("Legg til kostnad", "Add cost")
                      : tr("Legg til utgift", "Add expense")
                  }
                  style={({ pressed }) => [
                    BS.ledgerHeadAddBtn,
                    BS.ledgerHeadAddExpense,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="add" size={16} color={C.red} />
                </Pressable>
              </View>
            </Pressable>
            {operatingGroupRows.length === 0 ? (
              <Pressable
                onPress={addExpense}
                style={({ pressed }) => [
                  BS.ledgerEmptyRow,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Text style={BS.ledgerEmptyText}>
                  {isBusiness
                    ? tr("Ingen driftskostnader registrert", "No costs recorded")
                    : tr("Ingen utgifter registrert", "No expenses recorded")}
                </Text>
                <Text style={BS.ledgerEmptyAction}>
                  {tr("+ Legg til", "+ Add")}
                </Text>
              </Pressable>
            ) : (
              <>
                {operatingGroupRows
                  .slice(0, 4)
                  .map((item, idx) => renderSummaryListRow(item, idx === 0))}
                {operatingGroupRows.length > 4 ? (
                  <Pressable
                    onPress={() => setActiveTab("expense")}
                    style={({ pressed }) => [
                      BS.ledgerCardFooter,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Text style={BS.ledgerFooterLink}>
                      {tr(
                        `Vis alle ${operatingGroupRows.length} poster ›`,
                        `View all ${operatingGroupRows.length} items ›`,
                      )}
                    </Text>
                  </Pressable>
                ) : null}
              </>
            )}
          </View>

          {/* Loans & Debt Section Card */}
          <View style={[BS.ledgerCard, BS.ledgerCardDebt]}>
            <Pressable
              onPress={() => setActiveTab("debt")}
              style={({ pressed }) => [
                BS.ledgerCardHead,
                BS.ledgerCardHeadDebt,
                pressed && S.pressedSubtle,
              ]}
            >
              <View style={BS.ledgerHeadLeft}>
                <Ionicons name="card-outline" size={17} color={C.amber} />
                <Text style={BS.ledgerHeadTitle} numberOfLines={1}>
                  {isBusiness
                    ? tr("Finans og lån", "Financing & loans")
                    : tr("Lån og gjeld", "Loans & debt")}
                </Text>
                {totals.income > 0 && debt.total > 0 ? (
                  <Text style={BS.ledgerHeadPct}>
                    {fmtPct(pctDebtTotal, locale)}
                  </Text>
                ) : null}
              </View>
              <View style={BS.ledgerHeadRight}>
                <Text style={BS.ledgerHeadTotal}>
                  {kr(Math.round(debt.total))}
                </Text>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    addDebt();
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={tr("Legg til lån", "Add loan")}
                  style={({ pressed }) => [
                    BS.ledgerHeadAddBtn,
                    BS.ledgerHeadAddDebt,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="add" size={16} color={C.amber} />
                </Pressable>
              </View>
            </Pressable>
            {filteredDebtRows.length === 0 ? (
              <Pressable
                onPress={addDebt}
                style={({ pressed }) => [
                  BS.ledgerEmptyRow,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Text style={BS.ledgerEmptyText}>
                  {tr("Ingen lån registrert", "No loans recorded")}
                </Text>
                <Text style={BS.ledgerEmptyAction}>
                  {tr("+ Legg til", "+ Add")}
                </Text>
              </Pressable>
            ) : (
              <>
                {filteredDebtRows.map(({ row, share }, idx) =>
                  renderDebtRow(row, share, idx === 0),
                )}
                <View style={BS.debtFooterRow}>
                  <Text style={BS.debtFooterText}>
                    {tr("Renteutgift", "Interest")}:{" "}
                    <Text style={{ fontWeight: "700", color: C.amber }}>
                      {kr(Math.round(debt.interest + debt.unsplit))}
                    </Text>
                  </Text>
                  <Text style={BS.debtFooterText}>
                    {tr("Til formue", "To wealth")}:{" "}
                    <Text style={{ fontWeight: "700", color: C.green }}>
                      {kr(Math.round(debt.principal))}
                    </Text>
                  </Text>
                </View>
              </>
            )}
          </View>

          {/* Savings (Equity) Section Card */}
          <View style={[BS.ledgerCard, BS.ledgerCardSaving]}>
            <Pressable
              onPress={() => setActiveTab("saving")}
              style={({ pressed }) => [
                BS.ledgerCardHead,
                BS.ledgerCardHeadSaving,
                pressed && S.pressedSubtle,
              ]}
            >
              <View style={BS.ledgerHeadLeft}>
                <Ionicons
                  name={isBusiness ? "wallet-outline" : "flag-outline"}
                  size={17}
                  color={C.savingBlue}
                />
                <Text style={BS.ledgerHeadTitle} numberOfLines={1}>
                  {isBusiness
                    ? tr("Avsetninger", "Reserves")
                    : tr("Sparing", "Savings")}
                </Text>
                {totals.income > 0 && totals.saving > 0 ? (
                  <Text style={BS.ledgerHeadPct}>
                    {fmtPct(pctSaving, locale)}
                  </Text>
                ) : null}
              </View>
              <View style={BS.ledgerHeadRight}>
                <Text style={BS.ledgerHeadTotal}>
                  {kr(Math.round(totals.saving))}
                </Text>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    addGoal();
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isBusiness
                      ? tr("Legg til avsetning", "Add reserve")
                      : tr("Legg til sparing", "Add savings")
                  }
                  style={({ pressed }) => [
                    BS.ledgerHeadAddBtn,
                    BS.ledgerHeadAddSaving,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="add" size={16} color={C.savingBlue} />
                </Pressable>
              </View>
            </Pressable>
            {savingGroupRows.length === 0 ? (
              <Pressable
                onPress={addGoal}
                style={({ pressed }) => [
                  BS.ledgerEmptyRow,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Text style={BS.ledgerEmptyText}>
                  {isBusiness
                    ? tr("Ingen faste avsetninger", "No recurring reserves")
                    : tr("Ingen fast sparing ennå", "No fixed savings yet")}
                </Text>
                <Text style={BS.ledgerEmptyAction}>
                  {tr("+ Legg til", "+ Add")}
                </Text>
              </Pressable>
            ) : (
              <>
                {savingGroupRows
                  .slice(0, 3)
                  .map((item, idx) =>
                    renderSummaryListRow(item, idx === 0, C.savingBlue),
                  )}
                {savingGroupRows.length > 3 ? (
                  <Pressable
                    onPress={() => setActiveTab("saving")}
                    style={({ pressed }) => [
                      BS.ledgerCardFooter,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Text style={BS.ledgerFooterLink}>
                      {tr(
                        `Vis alle ${savingGroupRows.length} poster ›`,
                        `View all ${savingGroupRows.length} items ›`,
                      )}
                    </Text>
                  </Pressable>
                ) : null}
              </>
            )}
          </View>
        </View>
      ) : null}

      {activeTab === "income" ? (
        incomeGroupRows.length === 0 ? (
          (() => {
            const isFiltered = !isAllPersonFilter(personFilter);
            const selectedIds = getSelectedFilterIds(personFilter);
            const isSharedOnly =
              selectedIds.length === 1 && selectedIds[0] === "shared";
            return (
              <EmptyState
                icon="cash-outline"
                title={
                  isFiltered && hasAnyIncomesInPeriod
                    ? isSharedOnly
                      ? tr("Ingen felles inntekter", "No shared income")
                      : tr(
                          "Ingen inntekter for dette valget",
                          "No income for this selection",
                        )
                    : isBusiness
                      ? tr(
                          "Ingen driftsinntekter registrert",
                          "No operating revenue recorded",
                        )
                      : tr("Ingen inntekter registrert", "No income recorded")
                }
                subtitle={
                  isFiltered && hasAnyIncomesInPeriod
                    ? tr(
                        "Velg «Alle» i toppteksten eller legg til en inntekt.",
                        "Select “All” in the header or add an income.",
                      )
                    : isBusiness
                      ? tr(
                          "Legg til faste kundeavtaler, varesalg eller enkeltfakturaer (eks. mva).",
                          "Add recurring client contracts, product sales, or one-time invoices (excl. VAT).",
                        )
                      : tr(
                          "Legg til lønn, tillegg eller en enkeltinntekt for denne perioden.",
                          "Add salary, bonus, or a one-time payout for this period.",
                        )
                }
                actionLabel={
                  isFiltered && hasAnyIncomesInPeriod
                    ? tr("Vis alle", "Show all")
                    : isBusiness
                      ? tr("Legg til inntekt", "Add revenue")
                      : tr("Legg til inntekt", "Add income")
                }
                actionIcon={
                  isFiltered && hasAnyIncomesInPeriod
                    ? "people-outline"
                    : "add"
                }
                onAction={
                  isFiltered && hasAnyIncomesInPeriod
                    ? onResetPersonFilter
                    : addIncome
                }
              />
            );
          })()
        ) : (
          <View style={BS.ledgerStack}>
            <View style={[BS.debtSummaryCard, BS.ledgerCardIncome]}>
              <View style={BS.debtSummaryTop}>
                <View style={BS.flexShrink}>
                  <Text style={BS.balanceSubtitle}>
                    {isBusiness
                      ? tr(
                          "Samlede driftsinntekter",
                          "Total operating revenue",
                        )
                      : tr("Samlede inntekter", "Total income")}
                  </Text>
                  <Text style={BS.debtSummaryTotal}>
                    {kr(Math.round(totals.income))}
                    <Text style={BS.debtSummaryUnit}>{unit}</Text>
                  </Text>
                </View>
                <Text style={BS.debtSummaryCount}>
                  {countText(
                    incomeGroupRows.length,
                    tr("post", "item"),
                    tr("poster", "items"),
                  )}
                </Text>
              </View>
              {totals.income > 0 ? (
                <>
                  <View style={[BS.debtTrack, { height: 8, marginTop: 12 }]}>
                    {incomeTabSummary.oneTimeTotal > 0 ? (
                      <>
                        {incomeTabSummary.recurringTotal > 0 ? (
                          <View
                            style={[
                              BS.debtSeg,
                              {
                                flex: Math.max(
                                  1,
                                  incomeTabSummary.recurringTotal,
                                ),
                                backgroundColor: C.green,
                              },
                            ]}
                          />
                        ) : null}
                        <View
                          style={[
                            BS.debtSeg,
                            {
                              flex: Math.max(1, incomeTabSummary.oneTimeTotal),
                              backgroundColor: "#6BB39B",
                            },
                          ]}
                        />
                      </>
                    ) : incomeTabSummary.categoryCount > 1 &&
                      incomeTabSummary.topCategory ? (
                      <>
                        <View
                          style={[
                            BS.debtSeg,
                            {
                              flex: Math.max(
                                1,
                                incomeTabSummary.topCategory.total,
                              ),
                              backgroundColor: C.green,
                            },
                          ]}
                        />
                        <View
                          style={[
                            BS.debtSeg,
                            {
                              flex: Math.max(
                                1,
                                totals.income -
                                  incomeTabSummary.topCategory.total,
                              ),
                              backgroundColor: "#9CCBB9",
                            },
                          ]}
                        />
                      </>
                    ) : (
                      <View
                        style={[
                          BS.debtSeg,
                          { flex: 1, backgroundColor: C.green },
                        ]}
                      />
                    )}
                  </View>
                  <View style={BS.debtSummaryCols}>
                    <View style={BS.kpiCol}>
                      <Text numberOfLines={1} style={BS.kpiLabel}>
                        {isBusiness
                          ? tr("Faste inntekter", "Recurring revenue")
                          : tr("Faste inntekter", "Recurring income")}
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                        style={[BS.kpiValue, { color: C.green }]}
                      >
                        {kr(Math.round(incomeTabSummary.recurringTotal))}
                      </Text>
                      <Text numberOfLines={1} style={BS.kpiSub}>
                        {tr(
                          `${fmtPct(incomeTabSummary.recurringPct, locale)} av totalen`,
                          `${fmtPct(incomeTabSummary.recurringPct, locale)} of total`,
                        )}
                      </Text>
                    </View>
                    <View style={[BS.kpiCol, BS.kpiColBorder]}>
                      {incomeTabSummary.oneTimeTotal > 0 ? (
                        <>
                          <Text numberOfLines={1} style={BS.kpiLabel}>
                            {tr("Enkeltposter", "One-time")}
                          </Text>
                          <Text
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.78}
                            style={BS.kpiValue}
                          >
                            {kr(Math.round(incomeTabSummary.oneTimeTotal))}
                          </Text>
                          <Text numberOfLines={1} style={BS.kpiSub}>
                            {countText(
                              incomeTabSummary.oneTimeCount,
                              tr("enkeltpost", "one-time item"),
                              tr("enkeltposter", "one-time items"),
                            )}
                          </Text>
                        </>
                      ) : (
                        <>
                          <Text numberOfLines={1} style={BS.kpiLabel}>
                            {tr("Største kategori", "Largest category")}
                          </Text>
                          <Text
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.78}
                            style={BS.kpiValue}
                          >
                            {incomeTabSummary.topCategory
                              ? kr(
                                  Math.round(
                                    incomeTabSummary.topCategory.total,
                                  ),
                                )
                              : kr(0)}
                          </Text>
                          <Text numberOfLines={1} style={BS.kpiSub}>
                            {incomeTabSummary.topCategory
                              ? `${incomeTabSummary.topCategory.title} · ${fmtPct(incomeTabSummary.topCategory.pct, locale)}`
                              : "—"}
                          </Text>
                        </>
                      )}
                    </View>
                  </View>
                </>
              ) : null}
            </View>

            <BudgetGroups
              scope="income"
              tone="income"
              totalLabel={
                isBusiness
                  ? tr("Driftsinntekter", "Operating revenue")
                  : tr("Inntekter", "Income")
              }
              totalAmount={totals.income}
              organization={organization}
              showPersonSort={data.people.length > 0}
              kind="amount"
              annual={annual}
              editMode={editSections.income}
              onToggleEdit={() => toggleEditSection("income")}
              openRowId={openSwipeRowId}
              onOpenRow={setOpenSwipeRowId}
              rows={incomeGroupRows}
            />
          </View>
        )
      ) : null}

      {activeTab === "expense" ? (
        operatingGroupRows.length === 0 ? (
          (() => {
            const isFiltered = !isAllPersonFilter(personFilter);
            const selectedIds = getSelectedFilterIds(personFilter);
            const isSharedOnly =
              selectedIds.length === 1 && selectedIds[0] === "shared";
            return (
              <EmptyState
                icon="card-outline"
                title={
                  isFiltered && hasAnyExpensesInPeriod
                    ? isSharedOnly
                      ? isBusiness
                        ? tr("Ingen felles kostnader", "No shared costs")
                        : tr("Ingen felles utgifter", "No shared expenses")
                      : isBusiness
                        ? tr(
                            "Ingen kostnader for dette valget",
                            "No costs for this selection",
                          )
                        : tr(
                            "Ingen utgifter for dette valget",
                            "No expenses for this selection",
                          )
                    : isBusiness
                      ? tr(
                          "Ingen driftskostnader registrert",
                          "No operating expenses recorded",
                        )
                      : tr("Ingen utgifter registrert", "No expenses recorded")
                }
                subtitle={
                  isFiltered && hasAnyExpensesInPeriod
                    ? tr(
                        "Velg «Alle» i toppteksten eller legg til en post.",
                        "Select “All” in the header or add an item.",
                      )
                    : isBusiness
                      ? tr(
                          "Legg til lønn, kontorleie, varekjøp eller markedsføring (eks. mva).",
                          "Add payroll, office rent, inventory, or marketing costs (excl. VAT).",
                        )
                      : tr(
                          "Legg til boligdrift, mat, transport eller en enkeltpost for denne perioden.",
                          "Add housing, groceries, transport, or a one-time expense for this period.",
                        )
                }
                actionLabel={
                  isFiltered && hasAnyExpensesInPeriod
                    ? tr("Vis alle", "Show all")
                    : isBusiness
                      ? tr("Legg til kostnad", "Add cost")
                      : tr("Legg til utgift", "Add expense")
                }
                actionIcon={
                  isFiltered && hasAnyExpensesInPeriod
                    ? "people-outline"
                    : "add"
                }
                onAction={
                  isFiltered && hasAnyExpensesInPeriod
                    ? onResetPersonFilter
                    : addExpense
                }
              />
            );
          })()
        ) : (
          <View style={BS.ledgerStack}>
            <View style={[BS.debtSummaryCard, BS.ledgerCardExpense]}>
              <View style={BS.debtSummaryTop}>
                <View style={BS.flexShrink}>
                  <Text style={BS.balanceSubtitle}>
                    {isBusiness
                      ? tr("Samlede driftskostnader", "Total operating costs")
                      : tr("Samlede løpende utgifter", "Total living expenses")}
                  </Text>
                  <Text style={BS.debtSummaryTotal}>
                    {kr(Math.round(debt.operatingExpense))}
                    <Text style={BS.debtSummaryUnit}>{unit}</Text>
                  </Text>
                </View>
                <Text style={BS.debtSummaryCount}>
                  {countText(
                    operatingGroupRows.length,
                    tr("post", "item"),
                    tr("poster", "items"),
                  )}
                </Text>
              </View>
              {debt.operatingExpense > 0 ? (
                <>
                  <View style={[BS.debtTrack, { height: 8, marginTop: 12 }]}>
                    <View
                      style={[
                        BS.debtSeg,
                        {
                          width:
                            totals.income > 0
                              ? `${Math.min(100, Math.max(4, pctOperating))}%`
                              : "100%",
                          backgroundColor: C.red,
                          borderRadius: 99,
                        },
                      ]}
                    />
                  </View>
                  <View style={BS.debtSummaryCols}>
                    <View style={BS.kpiCol}>
                      <Text numberOfLines={1} style={BS.kpiLabel}>
                        {tr("Andel av inntekt", "Share of income")}
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                        style={[BS.kpiValue, { color: C.red }]}
                      >
                        {totals.income > 0
                          ? fmtPct(pctOperating, locale)
                          : "—"}
                      </Text>
                      <Text numberOfLines={1} style={BS.kpiSub}>
                        {totals.income > 0
                          ? tr(
                              `Av ${kr(Math.round(totals.income))}`,
                              `Of ${kr(Math.round(totals.income))}`,
                            )
                          : tr("Ingen inntekt registrert", "No income recorded")}
                      </Text>
                    </View>
                    <View style={[BS.kpiCol, BS.kpiColBorder]}>
                      <Text numberOfLines={1} style={BS.kpiLabel}>
                        {tr("Største kategori", "Largest category")}
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                        style={BS.kpiValue}
                      >
                        {expenseTabSummary.topCategory
                          ? kr(Math.round(expenseTabSummary.topCategory.total))
                          : kr(0)}
                      </Text>
                      <Text numberOfLines={1} style={BS.kpiSub}>
                        {expenseTabSummary.topCategory
                          ? `${expenseTabSummary.topCategory.title} · ${fmtPct(expenseTabSummary.topCategory.pct, locale)}`
                          : "—"}
                      </Text>
                    </View>
                  </View>
                </>
              ) : null}
            </View>

            <BudgetGroups
              scope="expense"
              tone="expense"
              totalLabel={
                isBusiness
                  ? tr("Driftskostnader", "Operating costs")
                  : tr("Utgifter", "Expenses")
              }
              totalAmount={debt.operatingExpense}
              pctOfIncome={totals.income > 0 ? pctOperating : undefined}
              organization={organization}
              showPersonSort={data.people.length > 0}
              kind="cost"
              annual={annual}
              editMode={editSections.expense}
              onToggleEdit={() => toggleEditSection("expense")}
              openRowId={openSwipeRowId}
              onOpenRow={setOpenSwipeRowId}
              rows={operatingGroupRows}
            />
          </View>
        )
      ) : null}

      {activeTab === "debt" ? (
        filteredDebtRows.length === 0 ? (
          <EmptyState
            icon="business-outline"
            title={tr("Ingen lån eller gjeld registrert", "No loans or debt recorded")}
            subtitle={tr(
              "Legg til boliglån, billån, studielån eller annen gjeld og fordel i renteutgift og avdrag.",
              "Add mortgage, car loan, student loan, or other debt and split into interest and principal.",
            )}
            actionLabel={tr("Legg til lån", "Add loan")}
            actionIcon="add"
            onAction={addDebt}
          />
        ) : (
          <View style={BS.ledgerStack}>
            {/* Debt summary card: Total payment split into Interest (cost) vs Principal (wealth) */}
            <View style={[BS.debtSummaryCard, BS.ledgerCardDebt]}>
              <View style={BS.debtSummaryTop}>
                <View style={BS.flexShrink}>
                  <Text style={BS.balanceSubtitle}>
                    {tr("Total termin til lån og gjeld", "Total loan payments")}
                  </Text>
                  <Text style={BS.debtSummaryTotal}>
                    {kr(Math.round(debt.total))}
                    <Text style={BS.debtSummaryUnit}>{unit}</Text>
                  </Text>
                </View>
                <Text style={BS.debtSummaryCount}>
                  {countText(
                    filteredDebtRows.length,
                    tr("lån", "loan"),
                    tr("lån", "loans"),
                  )}
                </Text>
              </View>
              {debt.total > 0 ? (
                <>
                  <View style={[BS.debtTrack, { height: 8, marginTop: 12 }]}>
                    {debt.interest + debt.unsplit > 0 ? (
                      <View
                        style={[
                          BS.debtSeg,
                          {
                            flex: Math.max(1, debt.interest + debt.unsplit),
                            backgroundColor: C.amber,
                          },
                        ]}
                      />
                    ) : null}
                    {debt.principal > 0 ? (
                      <View
                        style={[
                          BS.debtSeg,
                          {
                            flex: Math.max(1, debt.principal),
                            backgroundColor: C.green,
                          },
                        ]}
                      />
                    ) : null}
                  </View>
                  <View style={BS.debtSummaryCols}>
                    <View style={BS.kpiCol}>
                      <Text style={BS.kpiLabel}>
                        {tr("Renteutgift", "Interest cost")}
                      </Text>
                      <Text style={[BS.kpiValue, { color: C.amber }]}>
                        {kr(Math.round(debt.interest + debt.unsplit))}
                      </Text>
                      <Text style={BS.kpiSub}>
                        {debt.unsplit > 0 && debt.interest === 0
                          ? tr("Ikke fordelt ennå", "Not split yet")
                          : tr("Regnes som kostnad", "Counts as cost")}
                      </Text>
                    </View>
                    <View style={[BS.kpiCol, BS.kpiColBorder]}>
                      <Text style={BS.kpiLabel}>
                        {tr("Avdrag (til formue)", "Principal (to wealth)")}
                      </Text>
                      <Text style={[BS.kpiValue, { color: C.green }]}>
                        {kr(Math.round(debt.principal))}
                      </Text>
                      <Text style={BS.kpiSub}>
                        {tr("Bygger formue", "Builds net worth")}
                      </Text>
                    </View>
                  </View>
                </>
              ) : null}
            </View>

            <View style={[BS.ledgerCard, BS.ledgerCardDebt]}>
              <View style={[BS.ledgerCardHead, BS.ledgerCardHeadDebt]}>
                <View style={BS.ledgerHeadLeft}>
                  <Ionicons name="card-outline" size={17} color={C.amber} />
                  <Text style={BS.ledgerHeadTitle} numberOfLines={1}>
                    {isBusiness
                      ? tr("Finans og lån", "Financing & loans")
                      : tr("Lån og gjeld", "Loans & debt")}
                  </Text>
                  <Text style={BS.ledgerHeadCount}>
                    {filteredDebtRows.length}
                  </Text>
                </View>
                <Text style={BS.ledgerHeadTotal}>
                  {kr(Math.round(debt.total))}
                </Text>
              </View>
              {filteredDebtRows.map(({ row, share }, idx) =>
                renderDebtRow(row, share, idx === 0),
              )}
            </View>
          </View>
        )
      ) : null}

      {activeTab === "saving" ? (
        savingGroupRows.length === 0 ? (
          (() => {
            const isFiltered = !isAllPersonFilter(personFilter);
            const selectedIds = getSelectedFilterIds(personFilter);
            const isSharedOnly =
              selectedIds.length === 1 && selectedIds[0] === "shared";
            return (
              <EmptyState
                icon={isBusiness ? "wallet-outline" : "flag-outline"}
                title={
                  isFiltered && data.goals.some((g) => g.monthly > 0)
                    ? isSharedOnly
                      ? isBusiness
                        ? tr("Ingen felles avsetninger", "No shared reserves")
                        : tr("Ingen felles sparing", "No shared savings")
                      : isBusiness
                        ? tr(
                            "Ingen avsetninger for dette valget",
                            "No reserves for this selection",
                          )
                        : tr(
                            "Ingen sparing for dette valget",
                            "No savings for this selection",
                          )
                    : isBusiness
                      ? tr(
                          "Ingen faste avsetninger ennå",
                          "No recurring reserves yet",
                        )
                      : tr("Ingen fast sparing ennå", "No fixed savings yet")
                }
                subtitle={
                  isFiltered && data.goals.some((g) => g.monthly > 0)
                    ? tr(
                        "Velg «Alle» i toppteksten eller legg til en post.",
                        "Select “All” in the header or add an item.",
                      )
                    : isBusiness
                      ? tr(
                          "Sett av fast per måned til skatt, MVA, driftsbuffer eller planlagte investeringer.",
                          "Set aside monthly amounts for taxes, VAT, operating reserves, or planned investments.",
                        )
                      : tr(
                          "Opprett et sparemål eller månedlig fondstrekk for å bygge tilgjengelig egenkapital.",
                          "Create a savings goal or recurring deposit to build usable equity.",
                        )
                }
                actionLabel={
                  isFiltered && data.goals.some((g) => g.monthly > 0)
                    ? tr("Vis alle", "Show all")
                    : isBusiness
                      ? tr("Legg til avsetning", "Add reserve")
                      : tr("Legg til sparing", "Add savings")
                }
                actionIcon={
                  isFiltered && data.goals.some((g) => g.monthly > 0)
                    ? "people-outline"
                    : "add"
                }
                onAction={
                  isFiltered && data.goals.some((g) => g.monthly > 0)
                    ? onResetPersonFilter
                    : addGoal
                }
              />
            );
          })()
        ) : (
          <View style={BS.ledgerStack}>
            <View style={[BS.debtSummaryCard, BS.ledgerCardSaving]}>
              <View style={BS.debtSummaryTop}>
                <View style={BS.flexShrink}>
                  <Text style={BS.balanceSubtitle}>
                    {isBusiness
                      ? tr("Samlede faste avsetninger", "Total recurring reserves")
                      : tr("Samlet fast sparing", "Total fixed savings")}
                  </Text>
                  <Text style={BS.debtSummaryTotal}>
                    {kr(Math.round(totals.saving))}
                    <Text style={BS.debtSummaryUnit}>{unit}</Text>
                  </Text>
                </View>
                <Text style={BS.debtSummaryCount}>
                  {countText(
                    savingGroupRows.length,
                    tr("post", "item"),
                    tr("poster", "items"),
                  )}
                </Text>
              </View>
              {totals.saving > 0 ? (
                <>
                  <View style={[BS.debtTrack, { height: 8, marginTop: 12 }]}>
                    <View
                      style={[
                        BS.debtSeg,
                        {
                          width:
                            totals.income > 0
                              ? `${Math.min(100, Math.max(4, pctSaving))}%`
                              : "100%",
                          backgroundColor: C.savingBlue,
                          borderRadius: 99,
                        },
                      ]}
                    />
                  </View>
                  <View style={BS.debtSummaryCols}>
                    <View style={BS.kpiCol}>
                      <Text numberOfLines={1} style={BS.kpiLabel}>
                        {isBusiness
                          ? tr("Avsetningsgrad", "Reserve rate")
                          : tr("Sparegrad", "Savings rate")}
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                        style={[BS.kpiValue, { color: C.savingBlue }]}
                      >
                        {totals.income > 0 ? fmtPct(pctSaving, locale) : "—"}
                      </Text>
                      <Text numberOfLines={1} style={BS.kpiSub}>
                        {totals.income > 0
                          ? tr(
                              `Av ${kr(Math.round(totals.income))}`,
                              `Of ${kr(Math.round(totals.income))}`,
                            )
                          : tr("Ingen inntekt registrert", "No income recorded")}
                      </Text>
                    </View>
                    <View style={[BS.kpiCol, BS.kpiColBorder]}>
                      <Text numberOfLines={1} style={BS.kpiLabel}>
                        {isBusiness
                          ? tr("Bokført saldo", "Recorded balance")
                          : tr("Bokført beholdning", "Recorded balance")}
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                        style={BS.kpiValue}
                      >
                        {kr(Math.round(filteredGoalsBalance))}
                      </Text>
                      <Text numberOfLines={1} style={BS.kpiSub}>
                        {isBusiness
                          ? tr("Totalt avsatt", "Total held")
                          : tr("Totalt oppspart", "Total saved")}
                      </Text>
                    </View>
                  </View>
                </>
              ) : null}
            </View>

            <BudgetGroups
              scope="goal"
              tone="saving"
              totalLabel={
                isBusiness
                  ? tr("Avsetninger", "Reserves")
                  : tr("Sparing", "Savings")
              }
              totalAmount={totals.saving}
              pctOfIncome={totals.income > 0 ? pctSaving : undefined}
              organization={organization}
              showPersonSort={data.people.length > 0}
              kind="amount"
              annual={annual}
              editMode={editSections.saving}
              onToggleEdit={() => toggleEditSection("saving")}
              openRowId={openSwipeRowId}
              onOpenRow={setOpenSwipeRowId}
              rows={savingGroupRows}
            />
          </View>
        )
      ) : null}

      {/* 5. COMPACT ANNUAL OVERVIEW CARD (Monthly mode only) */}
      {!annual ? (
        <View style={BS.annualCard}>
          <View style={BS.annualHead}>
            <Text style={BS.annualTitle}>
              {tr(`Helårsbilde ${budget.year}`, `Full year ${budget.year}`)}
            </Text>
            {onToggleAnnual ? (
              <Pressable
                onPress={onToggleAnnual}
                hitSlop={8}
                accessibilityRole="button"
                style={({ pressed }) => pressed && S.pressedSubtle}
              >
                <Text style={BS.annualLink}>
                  {tr("Vis årsbudsjett ›", "View annual ›")}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <View style={BS.annualGrid}>
            <View style={BS.annualCell}>
              <Text style={BS.annualCellLabel}>
                {isBusiness ? tr("Omsetning", "Revenue") : tr("Inntekt", "Income")}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={BS.annualCellVal}
              >
                {kr(Math.round(annualTotals.income))}
              </Text>
            </View>
            <View style={BS.annualCell}>
              <Text style={BS.annualCellLabel}>
                {tr("Kostnader", "Costs")}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={BS.annualCellVal}
              >
                {kr(Math.round(annualDebt.realCost))}
              </Text>
            </View>
            <View style={BS.annualCell}>
              <Text style={BS.annualCellLabel}>
                {isBusiness
                  ? tr("Avsetninger", "Reserves")
                  : tr("Egenkapital", "Equity")}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[BS.annualCellVal, { color: C.savingBlue }]}
              >
                {kr(Math.round(annualTotals.saving))}
              </Text>
            </View>
            <View style={BS.annualCell}>
              <Text style={BS.annualCellLabel}>
                {isBusiness ? tr("Avdrag", "Principal") : tr("Formue", "Wealth")}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[BS.annualCellVal, { color: C.green }]}
              >
                {kr(Math.round(annualDebt.principal))}
              </Text>
            </View>
          </View>
        </View>
      ) : null}

      <BudgetDetailModal
        selected={selected}
        annual={annual}
        close={() => setSelectedTarget(null)}
      />
    </>
  );
}

type BudgetGroupRow = {
  id: string;
  /** Canonical ID used for ItemGroup & customSortOrders (defaults to id; saving rows pass goal.id). */
  linkId?: string;
  name: string;
  sub?: string;
  category: string;
  personKey?: string;
  monthly: number;
  isOneTime?: boolean;
  icon: Icon;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

type BudgetLedgerTone = "income" | "expense" | "saving";

function BudgetGroups({
  rows,
  scope,
  tone,
  totalLabel,
  totalAmount,
  pctOfIncome,
  organization,
  showPersonSort = false,
  kind = "cost",
  annual,
  editMode = false,
  onToggleEdit,
  openRowId,
  onOpenRow,
}: {
  rows: BudgetGroupRow[];
  scope: ItemGroupScope;
  tone: BudgetLedgerTone;
  totalLabel: string;
  totalAmount: number;
  pctOfIncome?: number;
  organization: OrganizationProps;
  showPersonSort?: boolean;
  kind?: "cost" | "amount";
  annual: boolean;
  editMode?: boolean;
  onToggleEdit?: () => void;
  openRowId?: string | null;
  onOpenRow?: (id: string | null) => void;
}) {
  const { tr, trCat, locale, isBusiness } = useI18n();
  const toneStyle =
    tone === "income"
      ? {
          dot: C.green,
          card: BS.ledgerCardIncome,
          head: BS.ledgerCardHeadIncome,
          valueColor: C.dark,
        }
      : tone === "saving"
        ? {
            dot: C.savingBlue,
            card: BS.ledgerCardSaving,
            head: BS.ledgerCardHeadSaving,
            valueColor: C.savingBlue,
          }
        : {
            dot: C.red,
            card: BS.ledgerCardExpense,
            head: BS.ledgerCardHeadExpense,
            valueColor: undefined,
          };
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [collapsedSections, setCollapsedSections] = useState<
    Record<string, boolean>
  >({});
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ItemGroup | null>(null);

  const toggleCategorySection = (sectionId: string) =>
    setCollapsedSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));

  const sort: SortMode = organization.sortPreferences?.[scope] ?? "cost-desc";

  useEffect(() => {
    if (!showPersonSort && sort === "person-asc") {
      organization.onChangeSort(scope, "cost-desc");
    }
  }, [showPersonSort, sort, scope]);

  const mult = annual ? 12 : 1;
  const rowValue = (row: BudgetGroupRow) =>
    row.isOneTime ? row.monthly : row.monthly * mult;
  const rowLinkId = (row: BudgetGroupRow) => row.linkId || row.id;

  const displayEntries = useMemo(
    () =>
      buildDisplayEntries({
        items: rows,
        groups: organization.itemGroups,
        scope,
        sort,
        customOrder: organization.customSortOrders?.[scope],
        getId: rowLinkId,
        getValue: rowValue,
        getCategory: (r) => trCat(r.category),
        getPerson: (r) => r.personKey || "zzz",
        locale,
      }),
    [
      rows,
      organization.itemGroups,
      organization.customSortOrders,
      scope,
      sort,
      locale,
      trCat,
      annual,
    ],
  );

  const entryKeys = useMemo(
    () => displayEntries.map((e) => e.key),
    [displayEntries],
  );

  const groupNameByItemId = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of organization.itemGroups || []) {
      if (g.scope !== scope) continue;
      for (const id of g.itemIds) map.set(id, g.name);
    }
    return map;
  }, [organization.itemGroups, scope]);

  const linkCandidates = useMemo(
    () =>
      rows.map((r) => ({
        id: rowLinkId(r),
        title: r.name,
        subtitle: trCat(r.category),
        amount: rowValue(r),
        existingGroupName: groupNameByItemId.get(rowLinkId(r)),
      })),
    [rows, annual, trCat, groupNameByItemId],
  );

  const handleSortChange = (nextMode: SortMode) => {
    organization.onChangeSort(
      scope,
      nextMode,
      nextMode === "custom" ? entryKeys : undefined,
    );
  };

  const renderLine = (x: BudgetGroupRow, isFirst: boolean) => (
    <GestureBudgetLine
      key={x.id}
      rowId={x.id}
      openRowId={openRowId}
      onOpenRow={onOpenRow}
      editMode={editMode}
      variant="ledger"
      isFirst={isFirst}
      valueColor={toneStyle.valueColor}
      icon={x.icon}
      name={x.name}
      sub={x.sub || ""}
      value={rowValue(x)}
      isOneTime={x.isOneTime}
      period={
        x.isOneTime
          ? tr("engang", "once")
          : annual
            ? tr("år", "yr")
            : tr("mnd", "mo")
      }
      onPress={x.onPress}
      onEdit={x.onEdit}
      onDelete={x.onDelete}
    />
  );

  const flatMode = sort === "custom";

  const categorizedSections = useMemo(
    () =>
      buildCategorizedSections({
        entries: displayEntries,
        sort,
        getCategory: (r) => r.category,
        translateCategory: trCat,
        locale,
      }),
    [displayEntries, sort, trCat, locale],
  );

  const entryToDragMeta = (
    entry: (typeof displayEntries)[number],
  ): DragEntryMeta =>
    entry.kind === "group"
      ? {
          kind: "group",
          key: entry.key,
          group: entry.group,
          title: entry.group.name,
        }
      : {
          kind: "single",
          key: entry.key,
          id: rowLinkId(entry.item),
          title: entry.item.name,
          category: entry.item.category,
        };

  const dragMetaList = useMemo<DragEntryMeta[]>(() => {
    if (flatMode) {
      return displayEntries.map(entryToDragMeta);
    }
    return categorizedSections.flatMap((sec) =>
      collapsedSections[sec.id] ? [] : sec.entries.map(entryToDragMeta),
    );
  }, [flatMode, displayEntries, categorizedSections, collapsedSections]);

  const visualIndexByKey = useMemo(() => {
    const map = new Map<string, number>();
    dragMetaList.forEach((m, idx) => map.set(m.key, idx));
    return map;
  }, [dragMetaList]);

  const dragController = useDraggableEntries({
    entries: dragMetaList,
    onReorder: (nextOrder) =>
      organization.onUpdateCustomOrder(scope, nextOrder, true),
    onMerge: (source, target) => {
      const draft = buildMergedGroupDraft({
        source,
        target,
        scope,
        translateCategory: trCat,
      });
      if (draft) organization.onSaveGroup(draft);
    },
  });

  const renderDraggableEntry = (
    entry: (typeof displayEntries)[number],
    visualIndex: number,
    sectionId?: string,
    isFirst = false,
  ) => {
    if (entry.kind === "group") {
      const expanded = Boolean(expandedGroups[entry.group.id]);
      return (
        <DraggableEntryItem
          key={entry.group.id}
          entryKey={entry.key}
          visualIndex={visualIndex}
          sectionId={sectionId}
          controller={dragController}
          mergeHintLabel={tr(
            `Legg til i «${entry.group.name}»`,
            `Add to “${entry.group.name}”`,
          )}
        >
          <LinkedGroupCard
            variant="ledger"
            isFirst={isFirst}
            accentColor={toneStyle.dot}
            valueColor={toneStyle.valueColor}
            name={entry.group.name}
            icon={entry.group.icon}
            memberNames={entry.items.map((m) => m.name)}
            totalAmount={entry.sortValue}
            period={annual ? tr("år", "yr") : tr("mnd", "mo")}
            expanded={expanded}
            onToggleExpand={() =>
              setExpandedGroups((prev) => ({
                ...prev,
                [entry.group.id]: !prev[entry.group.id],
              }))
            }
            onEditGroup={() => {
              setEditingGroup(entry.group);
              setLinkModalOpen(true);
            }}
            onDissolveGroup={() => organization.onDissolveGroup(entry.group.id)}
          >
            {entry.items.map((member, memberIdx) =>
              renderLine(member, memberIdx === 0),
            )}
          </LinkedGroupCard>
        </DraggableEntryItem>
      );
    }

    return (
      <DraggableEntryItem
        key={entry.key}
        entryKey={entry.key}
        visualIndex={visualIndex}
        sectionId={sectionId}
        controller={dragController}
      >
        {renderLine(entry.item, isFirst)}
      </DraggableEntryItem>
    );
  };

  const sectionHeading =
    scope === "income"
      ? tr("Poster", "Items")
      : scope === "goal"
        ? isBusiness
          ? tr("Avsetninger", "Reserves")
          : tr("Spareposter", "Savings items")
        : isBusiness
          ? tr("Kostnadsposter", "Cost items")
          : tr("Utgiftsposter", "Expense items");

  const flatDragging =
    flatMode && dragController.isSectionDragging(entryKeys);

  return (
    <View style={S.accordion}>
      {rows.length > 0 ? (
        <Section
          title={sectionHeading}
          compact
          right={
            <SortControl
              inline
              value={sort}
              setValue={handleSortChange}
              showPersonSort={showPersonSort}
              showSort={rows.length > 1}
              kind={kind}
              onLinkItems={
                rows.length > 1
                  ? () => {
                      setEditingGroup(null);
                      setLinkModalOpen(true);
                    }
                  : undefined
              }
              editMode={editMode}
              onToggleEdit={onToggleEdit}
            />
          }
        />
      ) : null}

      {flatMode ? (
        <View
          style={[
            BS.ledgerCard,
            toneStyle.card,
            flatDragging && { zIndex: 100, elevation: 12, overflow: "visible" },
          ]}
        >
          <View style={[BS.ledgerCardHead, toneStyle.head]}>
            <View style={BS.ledgerHeadLeft}>
              <Ionicons
                name={
                  tone === "income"
                    ? "cash-outline"
                    : tone === "saving"
                      ? isBusiness
                        ? "wallet-outline"
                        : "flag-outline"
                      : "receipt-outline"
                }
                size={17}
                color={toneStyle.dot}
              />
              <Text style={BS.ledgerHeadTitle} numberOfLines={1}>
                {totalLabel}
              </Text>
              <Text style={BS.ledgerHeadCount}>
                {pctOfIncome !== undefined
                  ? fmtPct(pctOfIncome, locale)
                  : rows.length}
              </Text>
            </View>
            <Text style={BS.ledgerHeadTotal} numberOfLines={1}>
              {kr(Math.round(totalAmount))}
            </Text>
          </View>
          {displayEntries.map((entry, idx) =>
            renderDraggableEntry(entry, idx, undefined, idx === 0),
          )}
        </View>
      ) : (
        <View style={BS.ledgerStack}>
          {categorizedSections.map((section) => {
            const collapsed = Boolean(collapsedSections[section.id]);
            const secDragging =
              !collapsed &&
              dragController.isSectionDragging(
                section.entries.map((e) => e.key),
              );
            const sectionItemCount = section.entries.reduce(
              (acc, entry) =>
                acc + (entry.kind === "group" ? entry.items.length : 1),
              0,
            );
            const sectionIcon: Icon = (() => {
              if (section.id === "groups") return "link-outline";
              const rawCat = section.id.startsWith("cat-")
                ? section.id.slice(4)
                : section.title;
              if (scope === "income") return incomeIcon(rawCat);
              if (scope === "expense") return expenseGroupIcon(rawCat);
              const firstEntry = section.entries[0];
              if (firstEntry?.kind === "single") return firstEntry.item.icon;
              if (firstEntry?.kind === "group") {
                return firstEntry.items[0]?.icon ?? "flag-outline";
              }
              return isBusiness ? "wallet-outline" : "flag-outline";
            })();
            return (
              <View
                key={section.id}
                onLayout={(e) =>
                  dragController.registerSectionOffset(
                    section.id,
                    e.nativeEvent.layout.y,
                  )
                }
                style={[
                  BS.ledgerCard,
                  toneStyle.card,
                  secDragging && {
                    zIndex: 100,
                    elevation: 12,
                    overflow: "visible",
                  },
                ]}
              >
                <Pressable
                  onPress={() => toggleCategorySection(section.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: !collapsed }}
                  accessibilityLabel={`${section.title}, ${kr(Math.round(section.total))}`}
                  style={({ pressed }) => [
                    BS.ledgerCardHead,
                    toneStyle.head,
                    collapsed && BS.ledgerCardHeadCollapsed,
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <View style={BS.ledgerHeadLeft}>
                    <Ionicons
                      name={sectionIcon}
                      size={17}
                      color={toneStyle.dot}
                    />
                    <Text style={BS.ledgerHeadTitle} numberOfLines={1}>
                      {section.title}
                    </Text>
                    <Text style={BS.ledgerHeadCount}>{sectionItemCount}</Text>
                  </View>
                  <View style={BS.ledgerHeadRight}>
                    <Text style={BS.ledgerHeadTotal} numberOfLines={1}>
                      {kr(Math.round(section.total))}
                    </Text>
                    <Ionicons
                      name={collapsed ? "chevron-down" : "chevron-up"}
                      size={15}
                      color={C.sub}
                    />
                  </View>
                </Pressable>
                {!collapsed
                  ? section.entries.map((entry, entryIdx) =>
                      renderDraggableEntry(
                        entry,
                        visualIndexByKey.get(entry.key) ?? 0,
                        section.id,
                        entryIdx === 0,
                      ),
                    )
                  : null}
              </View>
            );
          })}
        </View>
      )}

      <GroupLinkModal
        visible={linkModalOpen}
        close={() => {
          setLinkModalOpen(false);
          setEditingGroup(null);
        }}
        editingGroup={editingGroup}
        candidates={linkCandidates}
        annual={annual}
        onSave={(draft) => organization.onSaveGroup({ ...draft, scope })}
        onDissolve={organization.onDissolveGroup}
      />
    </View>
  );
}

const BS = StyleSheet.create(
  applyBrandTypography({
    balanceCard: {
      backgroundColor: C.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: C.cardHairline,
      padding: 16,
      marginBottom: 14,
    },
    balanceTop: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 12,
    },
    balanceHeroCol: {
      flex: 1,
      minWidth: 0,
    },
    balanceSubtitle: {
      fontSize: 13,
      fontWeight: "500",
      color: C.muted,
    },
    balanceValue: {
      fontSize: 32,
      fontWeight: "800",
      letterSpacing: -0.9,
      marginTop: 2,
      fontVariant: ["tabular-nums"],
    },
    businessMarginLine: {
      fontSize: 13,
      fontWeight: "500",
      color: C.sub,
      marginTop: 4,
      fontVariant: ["tabular-nums"],
    },
    formulaPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 99,
      backgroundColor: C.bg,
    },
    formulaPillOpen: {
      backgroundColor: C.pale,
    },
    formulaPillText: {
      fontSize: 13,
      fontWeight: "600",
      color: C.sub,
    },
    formulaBox: {
      marginTop: 14,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: C.cardHairline,
      gap: 6,
    },
    formulaRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 12,
    },
    formulaLabel: {
      fontSize: 13,
      color: C.sub,
      flex: 1,
    },
    formulaVal: {
      fontSize: 13,
      fontWeight: "600",
      color: C.sub,
      fontVariant: ["tabular-nums"],
    },
    formulaDivider: {
      height: 1,
      backgroundColor: C.cardHairline,
      marginVertical: 4,
    },
    formulaResultLabel: {
      fontSize: 13,
      fontWeight: "700",
      color: C.ink,
    },
    formulaResultVal: {
      fontSize: 14,
      fontWeight: "800",
      fontVariant: ["tabular-nums"],
    },
    barSection: {
      marginTop: 16,
    },
    barHeadRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 7,
      gap: 8,
    },
    barCaption: {
      fontSize: 13,
      color: C.sub,
      fontVariant: ["tabular-nums"],
    },
    barRightPct: {
      fontSize: 13,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    stackedTrack: {
      height: 9,
      borderRadius: 99,
      backgroundColor: C.track,
      flexDirection: "row",
      overflow: "hidden",
      gap: 2,
    },
    stackedSeg: {
      height: "100%",
    },
    legendRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
      rowGap: 6,
      marginTop: 9,
    },
    legendItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    legendDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    legendText: {
      fontSize: 13,
      color: C.sub,
    },
    kpiRow: {
      flexDirection: "row",
      marginTop: 16,
      paddingTop: 14,
      borderTopWidth: 1,
      borderTopColor: C.cardHairline,
    },
    kpiCol: {
      flex: 1,
      minWidth: 0,
      paddingRight: 8,
    },
    kpiColBorder: {
      paddingLeft: 10,
      paddingRight: 4,
      borderLeftWidth: 1,
      borderLeftColor: C.cardHairline,
    },
    kpiLabel: {
      fontSize: 13,
      fontWeight: "500",
      color: C.muted,
    },
    kpiValue: {
      fontSize: 16,
      fontWeight: "800",
      color: C.ink,
      marginTop: 3,
      fontVariant: ["tabular-nums"],
    },
    kpiSub: {
      fontSize: 12.5,
      color: C.sub,
      marginTop: 2,
    },
    tabsScroll: {
      marginHorizontal: -20,
      marginBottom: 14,
    },
    tabsScrollContent: {
      paddingHorizontal: 20,
      minWidth: "100%",
    },
    tabsTrack: {
      flexDirection: "row",
      backgroundColor: C.surfaceStrong,
      borderRadius: 14,
      padding: 3,
      borderWidth: 1,
      borderColor: C.cardHairline,
      flex: 1,
    },
    tabItem: {
      flex: 1,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 11,
      alignItems: "center",
      justifyContent: "center",
    },
    tabItemActive: {
      backgroundColor: C.surface,
      shadowColor: C.ink,
      shadowOpacity: 0.06,
      shadowRadius: 3,
      shadowOffset: { width: 0, height: 1 },
      elevation: 1,
    },
    tabText: {
      fontSize: 13,
      fontWeight: "600",
      color: C.sub,
    },
    tabTextActive: {
      color: C.dark,
      fontWeight: "700",
    },
    toolbarRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 10,
      gap: 10,
    },
    toolbarTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: C.ink,
      flex: 1,
    },
    addPrimaryBtn: {
      backgroundColor: C.dark,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 11,
    },
    addPrimaryText: {
      fontSize: 13,
      fontWeight: "700",
      color: C.white,
    },
    quickChooser: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 12,
      backgroundColor: C.surface,
      borderRadius: 14,
      padding: 10,
      borderWidth: 1,
      borderColor: C.cardHairline,
    },
    quickChooserBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: C.bg,
    },
    quickChooserText: {
      fontSize: 13,
      fontWeight: "600",
      color: C.ink,
    },
    ledgerStack: {
      gap: 12,
    },
    ledgerCard: {
      backgroundColor: C.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: C.cardHairline,
      overflow: "hidden",
    },
    ledgerCardIncome: {
      borderColor: "rgba(11, 107, 80, 0.28)",
    },
    ledgerCardExpense: {
      borderColor: "rgba(179, 58, 58, 0.28)",
    },
    ledgerCardDebt: {
      borderColor: "rgba(148, 95, 11, 0.28)",
    },
    ledgerCardSaving: {
      borderColor: "rgba(31, 94, 122, 0.28)",
    },
    ledgerCardHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 15,
      paddingVertical: 13,
      borderBottomWidth: 1,
      borderBottomColor: C.cardHairline,
      gap: 10,
    },
    ledgerCardHeadIncome: {
      backgroundColor: C.pale,
      borderBottomColor: "rgba(11, 107, 80, 0.16)",
    },
    ledgerCardHeadExpense: {
      backgroundColor: C.redPale,
      borderBottomColor: "rgba(179, 58, 58, 0.16)",
    },
    ledgerCardHeadDebt: {
      backgroundColor: C.amberPale,
      borderBottomColor: "rgba(148, 95, 11, 0.16)",
    },
    ledgerCardHeadSaving: {
      backgroundColor: "#E7F2F7",
      borderBottomColor: "rgba(31, 94, 122, 0.16)",
    },
    ledgerCardHeadCollapsed: {
      borderBottomWidth: 0,
    },
    ledgerHeadLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flex: 1,
      minWidth: 0,
    },
    ledgerHeadRight: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 0,
    },
    ledgerHeadAddBtn: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: C.surface,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    ledgerHeadAddIncome: {
      borderColor: "rgba(11, 107, 80, 0.28)",
    },
    ledgerHeadAddExpense: {
      borderColor: "rgba(179, 58, 58, 0.28)",
    },
    ledgerHeadAddDebt: {
      borderColor: "rgba(148, 95, 11, 0.28)",
    },
    ledgerHeadAddSaving: {
      borderColor: "rgba(31, 94, 122, 0.28)",
    },
    flexShrink: {
      flex: 1,
      minWidth: 0,
    },
    sectionDot: {
      width: 9,
      height: 9,
      borderRadius: 5,
    },
    ledgerHeadTitle: {
      fontSize: 15,
      fontWeight: "700",
      color: C.ink,
    },
    ledgerHeadPct: {
      fontSize: 13,
      fontWeight: "500",
      color: C.muted,
      fontVariant: ["tabular-nums"],
    },
    ledgerHeadCount: {
      fontSize: 13,
      fontWeight: "500",
      color: C.muted,
      fontVariant: ["tabular-nums"],
    },
    ledgerHeadTotal: {
      fontSize: 15,
      fontWeight: "800",
      color: C.ink,
      fontVariant: ["tabular-nums"],
    },
    ledgerRow: {
      paddingHorizontal: 15,
      paddingVertical: 12,
    },
    ledgerRowDivider: {
      borderTopWidth: 1,
      borderTopColor: C.cardHairline,
    },
    ledgerRowTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    ledgerRowLeft: {
      flex: 1,
      minWidth: 0,
    },
    rowTitle: {
      fontSize: 15,
      fontWeight: "600",
      color: C.ink,
    },
    rowSub: {
      fontSize: 13,
      color: C.muted,
      marginTop: 2,
    },
    ledgerRowRight: {
      alignItems: "flex-end",
      flexShrink: 0,
    },
    rowValue: {
      fontSize: 15,
      fontWeight: "700",
      color: C.ink,
      fontVariant: ["tabular-nums"],
    },
    rowUnit: {
      fontSize: 12.5,
      color: C.muted,
      marginTop: 1,
    },
    ledgerEmptyRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 15,
      paddingVertical: 14,
    },
    ledgerEmptyText: {
      fontSize: 13,
      color: C.muted,
    },
    ledgerEmptyAction: {
      fontSize: 13,
      fontWeight: "700",
      color: C.green,
    },
    ledgerCardFooter: {
      paddingHorizontal: 15,
      paddingVertical: 11,
      borderTopWidth: 1,
      borderTopColor: C.cardHairline,
      backgroundColor: "#F8FAF8",
    },
    ledgerFooterLink: {
      fontSize: 13,
      fontWeight: "700",
      color: C.green,
    },
    debtBarWrap: {
      marginTop: 10,
    },
    debtTrack: {
      height: 5,
      borderRadius: 99,
      backgroundColor: C.track,
      flexDirection: "row",
      overflow: "hidden",
      gap: 2,
    },
    debtSeg: {
      height: "100%",
    },
    debtSplitLabels: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 6,
      gap: 8,
    },
    debtSplitText: {
      fontSize: 12.5,
      fontWeight: "600",
      fontVariant: ["tabular-nums"],
    },
    debtUnsplitRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 8,
      gap: 8,
    },
    debtUnsplitHint: {
      fontSize: 12.5,
      color: C.muted,
    },
    debtSplitAction: {
      fontSize: 13,
      fontWeight: "700",
      color: C.green,
    },
    debtFooterRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 15,
      paddingVertical: 11,
      borderTopWidth: 1,
      borderTopColor: C.cardHairline,
      backgroundColor: "#F8FAF8",
      gap: 10,
    },
    debtFooterText: {
      fontSize: 13,
      color: C.sub,
      fontVariant: ["tabular-nums"],
    },
    debtSummaryCard: {
      backgroundColor: C.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: C.cardHairline,
      padding: 15,
    },
    debtSummaryTop: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      gap: 10,
    },
    debtSummaryTotal: {
      fontSize: 22,
      fontWeight: "800",
      color: C.ink,
      marginTop: 2,
      fontVariant: ["tabular-nums"],
    },
    debtSummaryUnit: {
      fontSize: 14,
      fontWeight: "600",
      color: C.muted,
    },
    debtSummaryCount: {
      fontSize: 13,
      fontWeight: "600",
      color: C.muted,
    },
    debtSummaryCols: {
      flexDirection: "row",
      marginTop: 14,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: C.cardHairline,
    },
    annualCard: {
      backgroundColor: C.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: C.cardHairline,
      padding: 15,
      marginTop: 16,
    },
    annualHead: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
    },
    annualTitle: {
      fontSize: 14,
      fontWeight: "700",
      color: C.ink,
    },
    annualLink: {
      fontSize: 13,
      fontWeight: "700",
      color: C.green,
    },
    annualGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      rowGap: 12,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: C.cardHairline,
    },
    annualCell: {
      width: "50%",
      paddingRight: 8,
    },
    annualCellLabel: {
      fontSize: 13,
      color: C.muted,
    },
    annualCellVal: {
      fontSize: 15,
      fontWeight: "700",
      color: C.ink,
      marginTop: 2,
      fontVariant: ["tabular-nums"],
    },
  }),
);
