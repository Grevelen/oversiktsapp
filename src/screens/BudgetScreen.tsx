import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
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
import { getIncomesForMonthFiltered } from "../domain/budgetEngine";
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
import { countText, formatShortMonth, kr } from "../domain/formatters";
import { formatSplitsSummary } from "../domain/peopleEngine";
import {
  formatFilteredShareHint,
  getPersonSortKey,
  getSelectedFilterIds,
  isAllPersonFilter,
  isSharedItem,
} from "../domain/statisticsEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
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

export function BudgetScreen({
  annual,
  monthKey,
  onChangeMonth,
  personFilter,
  onResetPersonFilter,
  data,
  budget,
  organization,
  openSectionRequest,
  addIncome,
  addExpense,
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
  personFilter: PersonFilter;
  onResetPersonFilter: () => void;
  data: AppData;
  budget: BudgetSummary;
  organization: OrganizationProps;
  openSectionRequest?: {
    section: "income" | "expense" | "saving";
    token: number;
  } | null;
  addIncome: () => void;
  addExpense: () => void;
  addGoal: () => void;
  go: (t: Tab) => void;
  deleteIncome: (id: string) => void;
  deleteExpense: (row: BudgetRow) => void;
  editIncome: (id: string) => void;
  editExpense: (row: BudgetRow) => void;
  duplicateIncome: (id: string) => void;
  duplicateExpense: (row: BudgetRow) => void;
}) {
  const { tr, trCat, locale, isBusiness } = useI18n();
  const [showLeftInfo, setShowLeftInfo] = useState(false);
  const [openSections, setOpenSections] = useState({
    income: false,
    expense: false,
    saving: false,
  });
  const [editSections, setEditSections] = useState({
    income: false,
    expense: false,
    saving: false,
  });
  const [openSwipeRowId, setOpenSwipeRowId] = useState<string | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<{
    section: "income" | "expense" | "saving";
    id: string;
  } | null>(null);

  useEffect(() => {
    setOpenSwipeRowId(null);
  }, [monthKey, personFilter, annual]);

  useEffect(() => {
    if (!openSectionRequest) return;
    setOpenSections((current) => ({
      ...current,
      [openSectionRequest.section]: true,
    }));
  }, [openSectionRequest]);

  const toggleSection = (section: "income" | "expense" | "saving") => {
    setOpenSwipeRowId(null);
    setOpenSections((current) => {
      const nextOpen = !current[section];
      if (!nextOpen) {
        setEditSections((e) => ({ ...e, [section]: false }));
      }
      return {
        ...current,
        [section]: nextOpen,
      };
    });
  };

  const toggleEditSection = (section: "income" | "expense" | "saving") => {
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

  const sourceExpenseRows = annual ? budget.annualRows : budget.rows;
  const filteredExpenseRows = useMemo(
    () =>
      sourceExpenseRows.map((row) => ({
        row,
        share: row.filterShare ?? 100,
      })),
    [sourceExpenseRows],
  );

  const hasAnyExpensesInPeriod = useMemo(() => {
    if (data.insurance.length > 0 || data.subscriptions.length > 0) return true;
    const yearPrefix = `${budget.year}-`;
    return data.expenses.some(
      (e) =>
        e.registeredPeriod !== "once" ||
        (annual ? e.monthKey?.startsWith(yearPrefix) : e.monthKey === monthKey),
    );
  }, [data.expenses, data.insurance.length, data.subscriptions.length, annual, budget.year, monthKey]);

  const filteredSavingRows = useMemo(
    () =>
      budget.savingRows.map((row) => ({
        row,
        share: row.filterShare ?? 100,
      })),
    [budget.savingRows],
  );

  const totals = annual ? budget.annual : budget;
  const annualTotals = budget.annual;
  const operatingResult = totals.income - totals.expense;
  const operatingMarginPct =
    totals.income > 0 ? Math.round((operatingResult / totals.income) * 100) : null;
  const operatingMarginLabel =
    operatingMarginPct !== null
      ? locale === "en"
        ? `Operating margin ${operatingMarginPct}% · before reserves`
        : `Driftsmargin ${operatingMarginPct} % · før avsetninger`
      : tr(
          "Inntekter minus kostnader · før avsetninger",
          "Revenue minus costs · before reserves",
        );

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
        ? tr("DRIFTSINNTEKT (EKS. MVA)", "OPERATING REVENUE (EXCL. MVA)")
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
    return {
      kicker:
        x.source === "insurance"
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
        ...(manualItem?.interest
          ? [{ label: tr("Renter", "Interest"), value: kr(manualItem.interest) }]
          : []),
        ...(manualItem?.principal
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
        : tr("SPARING", "SAVINGS"),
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
    if (selectedTarget.section === "expense") {
      const match = filteredExpenseRows.find(
        (e) => e.row.id === selectedTarget.id,
      );
      return match ? buildExpenseDetail(match.row, match.share) : null;
    }
    const match = filteredSavingRows.find(
      (e) => e.row.id === selectedTarget.id,
    );
    return match ? buildSavingDetail(match.row, match.share) : null;
  }, [
    selectedTarget,
    activeIncomes,
    filteredExpenseRows,
    filteredSavingRows,
    data,
    locale,
    isBusiness,
  ]);

  return (
    <>
      <MonthNavigator
        monthKey={monthKey}
        onChange={onChangeMonth}
        annual={annual}
      />
      <BudgetHero
        label={
          isBusiness
            ? tr("DRIFTSINNTEKTER (EKS. MVA)", "OPERATING REVENUE (EXCL. VAT)")
            : tr("INNTEKTER", "INCOME")
        }
        value={totals.income}
        detail={countText(
          activeIncomes.length,
          isBusiness
            ? tr("registrert inntektskilde", "recorded revenue stream")
            : tr("registrert inntekt", "recorded income"),
          isBusiness
            ? tr("registrerte inntektskilder", "recorded revenue streams")
            : tr("registrerte inntekter", "recorded incomes"),
        )}
        color={C.dark}
        open={openSections.income}
        onPress={() => toggleSection("income")}
        onAdd={addIncome}
      />
      {openSections.income ? (
        <>
          {activeIncomes.length === 0 ? (() => {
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
          })() : (
            <BudgetGroups
              scope="income"
              organization={organization}
              showPersonSort={data.people.length > 0}
              kind="amount"
              annual={annual}
              editMode={editSections.income}
              onToggleEdit={() => toggleEditSection("income")}
              openRowId={openSwipeRowId}
              onOpenRow={setOpenSwipeRowId}
              rows={activeIncomes.map(({ item: x, share }) => {
                const isOneTime = x.registeredPeriod === "once";
                const peopleTag = peopleBadgeFor(x.splits);
                const shareHint = formatFilteredShareHint(
                  share,
                  kr(Math.round(x.monthly * (!isOneTime && annual ? 12 : 1))),
                );
                const hasOrigin = Boolean(
                  x.origin &&
                    x.origin !== "Ikke oppgitt" &&
                    x.origin !== "Not specified",
                );
                const displayName = hasOrigin ? x.origin! : trCat(x.category);
                const subParts = [
                  hasOrigin && isBusiness ? trCat(x.category) : null,
                  shareHint || peopleTag || null,
                  isOneTime
                    ? `${tr("Enkeltpost", "One-time")}${x.monthKey ? ` • ${formatShortMonth(x.monthKey, locale)}` : ""}`
                    : null,
                  x.note || null,
                ].filter(Boolean);
                return {
                  id: x.id,
                  name: displayName,
                  sub: subParts.join(" • "),
                  category: x.category,
                  personKey: getPersonSortKey(x.splits, data.people),
                  monthly: x.monthly * (share / 100),
                  isOneTime,
                  icon: incomeIcon(x.category),
                  onPress: () =>
                    setSelectedTarget({ section: "income", id: x.id }),
                  onEdit: () => editIncome(x.id),
                  onDelete: () => deleteIncome(x.id),
                };
              })}
            />
          )}
          <Pressable
            onPress={() => toggleSection("income")}
            style={({ pressed }) => [
              S.collapseButton,
              pressed && S.pressedSubtle,
            ]}
            accessibilityRole="button"
          >
            <Ionicons name="chevron-up" size={16} color={C.green} />
            <Text style={S.collapseButtonText}>
              {tr("Lukk inntekter", "Collapse income")}
            </Text>
          </Pressable>
        </>
      ) : null}

      <BudgetHero
        label={
          isBusiness
            ? tr("DRIFTSKOSTNADER (EKS. MVA)", "OPERATING EXPENSES (EXCL. VAT)")
            : tr("UTGIFTER", "EXPENSES")
        }
        value={totals.expense}
        detail={countText(
          filteredExpenseRows.length,
          isBusiness
            ? tr("registrert kostnad", "recorded cost")
            : tr("registrert utgift", "recorded expense"),
          isBusiness
            ? tr("registrerte kostnader", "recorded costs")
            : tr("registrerte utgifter", "recorded expenses"),
        )}
        color={C.red}
        open={openSections.expense}
        onPress={() => toggleSection("expense")}
        onAdd={addExpense}
      />
      {openSections.expense ? (
        <>
          {filteredExpenseRows.length === 0 ? (() => {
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
                        "Legg til bolig, mat, transport eller en enkeltpost for denne perioden.",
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
          })() : (
            <BudgetGroups
              scope="expense"
              organization={organization}
              showPersonSort={data.people.length > 0}
              kind="cost"
              annual={annual}
              editMode={editSections.expense}
              onToggleEdit={() => toggleEditSection("expense")}
              openRowId={openSwipeRowId}
              onOpenRow={setOpenSwipeRowId}
              rows={filteredExpenseRows.map(({ row: x, share }) => {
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
                  shareHint || peopleTag || null,
                  isOneTime
                    ? `${tr("Enkeltpost", "One-time")}${x.monthKey ? ` • ${formatShortMonth(x.monthKey, locale)}` : ""}`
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
                  sub: subParts.join(" • "),
                  category: x.category,
                  personKey: getPersonSortKey(x.splits, data.people),
                  monthly: x.monthly * (share / 100),
                  isOneTime,
                  icon: rowIcon,
                  onPress: () =>
                    setSelectedTarget({ section: "expense", id: x.id }),
                  onEdit: () => editExpense(x),
                  onDelete: () => deleteExpense(x),
                };
              })}
            />
          )}
          <Pressable
            onPress={() => toggleSection("expense")}
            style={({ pressed }) => [
              S.collapseButton,
              pressed && S.pressedSubtle,
            ]}
            accessibilityRole="button"
          >
            <Ionicons name="chevron-up" size={16} color={C.green} />
            <Text style={S.collapseButtonText}>
              {isBusiness
                ? tr("Lukk driftskostnader", "Collapse costs")
                : tr("Lukk utgifter", "Collapse expenses")}
            </Text>
          </Pressable>
        </>
      ) : null}

      {isBusiness ? (
        <BudgetHero
          label={tr("DRIFTSRESULTAT", "OPERATING RESULT")}
          value={operatingResult}
          detail={operatingMarginLabel}
          color={operatingResult >= 0 ? C.green : C.red}
          open={false}
        />
      ) : null}

      <BudgetHero
        label={
          isBusiness
            ? tr("AVSETNINGER", "RESERVES")
            : tr("SPARING", "SAVINGS")
        }
        value={totals.saving}
        detail={countText(
          filteredSavingRows.length,
          isBusiness
            ? tr("fast avsetning", "recurring reserve")
            : tr("fast sparepost", "fixed saving"),
          isBusiness
            ? tr("faste avsetninger", "recurring reserves")
            : tr("faste spareposter", "fixed savings"),
        )}
        color={C.savingBlue}
        open={openSections.saving}
        onPress={() => toggleSection("saving")}
        onAdd={addGoal}
      />
      {openSections.saving ? (
        <>
          {filteredSavingRows.length === 0 ? (() => {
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
                        "Opprett et sparemål eller månedlig fondstrekk for å se det i budsjettet.",
                        "Create a savings goal or recurring deposit to include it in your budget.",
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
          })() : (
            <BudgetGroups
              scope="goal"
              organization={organization}
              showPersonSort={data.people.length > 0}
              kind="amount"
              annual={annual}
              editMode={editSections.saving}
              onToggleEdit={() => toggleEditSection("saving")}
              openRowId={openSwipeRowId}
              onOpenRow={setOpenSwipeRowId}
              rows={filteredSavingRows.map(({ row: x, share }) => {
                const linkedGoal = data.goals.find((g) => g.id === x.sourceId);
                const peopleTag = peopleBadgeFor(x.splits);
                const shareHint = formatFilteredShareHint(
                  share,
                  kr(Math.round(x.monthly * (annual ? 12 : 1))),
                );
                return {
                  id: x.id,
                  linkId: x.sourceId || x.id,
                  name: trCat(x.name),
                  sub: shareHint || peopleTag || "",
                  category: x.category,
                  personKey: getPersonSortKey(x.splits, data.people),
                  monthly: x.monthly * (share / 100),
                  icon: linkedGoal ? goalIcon(linkedGoal) : ("flag-outline" as Icon),
                  onPress: () =>
                    setSelectedTarget({ section: "saving", id: x.id }),
                  onEdit: () => editExpense(x),
                  onDelete: () => deleteExpense(x),
                };
              })}
            />
          )}
          <Pressable
            onPress={() => toggleSection("saving")}
            style={({ pressed }) => [
              S.collapseButton,
              pressed && S.pressedSubtle,
            ]}
            accessibilityRole="button"
          >
            <Ionicons name="chevron-up" size={16} color={C.green} />
            <Text style={S.collapseButtonText}>
              {isBusiness
                ? tr("Lukk avsetninger", "Collapse reserves")
                : tr("Lukk sparing", "Collapse savings")}
            </Text>
          </Pressable>
        </>
      ) : null}

      <BudgetHero
        label={
          totals.left < 0
            ? isBusiness
              ? tr("UNDERSKUDD", "DEFICIT")
              : tr("MINUS", "DEFICIT")
            : isBusiness
              ? tr("FRITT OVERSKUDD", "NET SURPLUS")
              : tr("TIL OVERS", "LEFT OVER")
        }
        value={totals.left}
        detail={
          isBusiness
            ? totals.saving > 0
              ? tr(
                  `Etter ${kr(Math.round(totals.saving))} i avsetninger`,
                  `After ${kr(Math.round(totals.saving))} in reserves`,
                )
              : tr(
                  "Etter avsetninger (0 kr satt av)",
                  "After reserves (0 set aside)",
                )
            : ""
        }
        color={totals.left >= 0 ? C.dark : C.red}
        open={false}
      />

      <Modal
        visible={showLeftInfo}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setShowLeftInfo(false)}
      >
        <View style={S.moneyInfoRoot}>
          <Pressable
            style={S.moneyInfoBackdrop}
            onPress={() => setShowLeftInfo(false)}
          />
          <View style={S.moneyInfoCard}>
            <View style={S.moneyInfoHead}>
              <View style={S.moneyInfoIcon}>
                <Ionicons
                  name="help-circle-outline"
                  size={22}
                  color={C.green}
                />
              </View>
              <View style={S.flex}>
                <Text style={S.moneyInfoKicker}>
                  {isBusiness
                    ? tr("RESULTAT OG LIKVIDITET", "RESULT & LIQUIDITY")
                    : tr("TIL OVERS", "LEFT OVER")}
                </Text>
                <Text style={S.moneyInfoTitle}>
                  {tr("Slik regner Overs", "How Overs calculates")}
                </Text>
              </View>
              <Pressable
                onPress={() => setShowLeftInfo(false)}
                accessibilityRole="button"
                accessibilityLabel={tr("Lukk", "Close")}
                style={({ pressed }) => [
                  S.closeCircle,
                  pressed && S.pressedSoft,
                ]}
              >
                <Ionicons name="close" size={21} color={C.ink} />
              </Pressable>
            </View>
            <Text style={S.moneyInfoText}>
              {isBusiness
                ? tr(
                    "Driftsresultat er driftsinntekter minus driftskostnader (inkl. faste avtaler og forsikringer). Fritt overskudd viser hva som gjenstår etter planlagte avsetninger til skatt, MVA og buffer.",
                    "Operating result equals operating revenue minus operating costs (including software and insurance). Net surplus shows what remains after planned tax, VAT, and reserve transfers.",
                  )
                : tr(
                    "Til overs viser hva som er igjen etter registrerte inntekter, utgifter og fast sparing. Enkeltposter telles kun i måneden de tilhører (og én gang i årsoversikten).",
                    "Left over shows what remains after recorded income, expenses, and fixed savings. One-time items count only in their month (and once in annual totals).",
                  )}
            </Text>
            <View style={S.moneyInfoFormula}>
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoFormulaLabel}>
                  {isBusiness
                    ? tr("Driftsinntekter", "Operating revenue")
                    : tr("Inntekter", "Income")}
                </Text>
                <Text style={S.moneyInfoFormulaValue}>
                  {kr(Math.round(totals.income))}
                </Text>
              </View>
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoFormulaLabel}>
                  −{" "}
                  {isBusiness
                    ? tr("Driftskostnader", "Operating costs")
                    : tr("Utgifter", "Expenses")}
                </Text>
                <Text style={S.moneyInfoFormulaValue}>
                  {kr(Math.round(totals.expense))}
                </Text>
              </View>
              {isBusiness ? (
                <View style={S.moneyInfoFormulaRow}>
                  <Text style={S.moneyInfoResultLabel}>
                    = {tr("Driftsresultat", "Operating result")}
                  </Text>
                  <Text style={S.moneyInfoResultValue}>
                    {kr(Math.round(operatingResult))}
                  </Text>
                </View>
              ) : null}
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoFormulaLabel}>
                  −{" "}
                  {isBusiness
                    ? tr("Faste avsetninger", "Recurring reserves")
                    : tr("Fast sparing", "Fixed savings")}
                </Text>
                <Text style={S.moneyInfoFormulaValue}>
                  {kr(Math.round(totals.saving))}
                </Text>
              </View>
              <View style={S.moneyInfoDivider} />
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoResultLabel}>
                  {isBusiness
                    ? tr("Fritt overskudd", "Net surplus")
                    : tr("Til overs", "Left over")}
                </Text>
                <Text style={S.moneyInfoResultValue}>
                  {kr(Math.round(totals.left))}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => setShowLeftInfo(false)}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.primary,
                { marginTop: 12 },
                pressed && S.pressedSoft,
              ]}
            >
              <Text style={S.primaryText}>{tr("Forstått", "Got it")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <BudgetDetailModal
        selected={selected}
        annual={annual}
        close={() => setSelectedTarget(null)}
      />

      {!annual ? (
        <View style={S.yearRow}>
          <Text style={S.yearLabel}>
            {isBusiness
              ? tr(
                  `Årlig omsetning (${budget.year})`,
                  `Annual revenue (${budget.year})`,
                )
              : tr(
                  `Årlig inntekt (${budget.year})`,
                  `Annual income (${budget.year})`,
                )}
          </Text>
          <Text style={S.yearValue}>{kr(Math.round(annualTotals.income))}</Text>
          <Text style={S.yearLabel}>
            {isBusiness
              ? tr(
                  `Årlige kostnader (${budget.year})`,
                  `Annual costs (${budget.year})`,
                )
              : tr(
                  `Årlige utgifter (${budget.year})`,
                  `Annual expenses (${budget.year})`,
                )}
          </Text>
          <Text style={S.yearValue}>
            {kr(Math.round(annualTotals.expense))}
          </Text>
          <Text style={S.yearLabel}>
            {isBusiness
              ? tr(
                  `Årlige avsetninger (${budget.year})`,
                  `Annual reserves (${budget.year})`,
                )
              : tr(
                  `Årlig sparing (${budget.year})`,
                  `Annual savings (${budget.year})`,
                )}
          </Text>
          <Text style={S.yearValue}>{kr(Math.round(annualTotals.saving))}</Text>
        </View>
      ) : null}
    </>
  );
}

function BudgetHero({
  label,
  value,
  detail,
  color,
  open,
  onPress,
  onAdd,
  onInfo,
}: {
  label: string;
  value: number;
  detail: string;
  color: string;
  open: boolean;
  onPress?: () => void;
  onAdd?: () => void;
  onInfo?: () => void;
}) {
  const { tr } = useI18n();
  const content = (
    <>
      <View style={[S.flex, { minWidth: 0, paddingRight: 10 }]}>
        <Text style={S.budgetHeroLabel}>{label}</Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          style={S.budgetHeroValue}
        >
          {kr(Math.round(value))}
        </Text>
        {detail ? <Text style={S.budgetHeroDetail}>{detail}</Text> : null}
      </View>
      <View style={S.budgetHeroRightCol}>
        <View style={S.budgetHeroActions}>
          {onInfo ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                onInfo();
              }}
              accessibilityRole="button"
              accessibilityLabel={tr(
                "Slik beregnes til overs",
                "How left over is calculated",
              )}
              style={({ pressed }) => [
                S.budgetInfoButton,
                pressed && S.pressedSoft,
              ]}
            >
              <Ionicons
                name="help-circle-outline"
                size={22}
                color={C.heroMuted}
              />
            </Pressable>
          ) : null}
          {onAdd ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                onAdd();
              }}
              accessibilityRole="button"
              accessibilityLabel={tr("Legg til", "Add")}
              style={({ pressed }) => [
                S.heroAddButton,
                pressed && S.pressedSoft,
              ]}
            >
              <Ionicons name="add" size={26} color={C.white} />
            </Pressable>
          ) : null}
          {onPress ? (
            <Ionicons
              name={open ? "chevron-up" : "chevron-down"}
              size={22}
              color={C.heroMuted}
            />
          ) : null}
        </View>
      </View>
    </>
  );

  if (!onPress) {
    return <View style={[S.budgetHero, { backgroundColor: color }]}>{content}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [
        S.budgetHero,
        { backgroundColor: color },
        pressed && S.pressedSoft,
      ]}
    >
      {content}
    </Pressable>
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

function BudgetGroups({
  rows,
  scope,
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

  const renderLine = (x: BudgetGroupRow) => (
    <GestureBudgetLine
      key={x.id}
      rowId={x.id}
      openRowId={openRowId}
      onOpenRow={onOpenRow}
      editMode={editMode}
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
            {entry.items.map(renderLine)}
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
        {renderLine(entry.item)}
      </DraggableEntryItem>
    );
  };

  const sectionHeading =
    scope === "income"
      ? isBusiness
        ? tr("Inntektsposter", "Revenue items")
        : tr("Inntektsposter", "Income items")
      : scope === "goal"
        ? isBusiness
          ? tr("Avsetninger", "Reserves")
          : tr("Spareposter", "Savings items")
        : isBusiness
          ? tr("Kostnadsposter", "Cost items")
          : tr("Utgiftsposter", "Expense items");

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
        <View>
          {displayEntries.map((entry, idx) =>
            renderDraggableEntry(entry, idx),
          )}
        </View>
      ) : (
        <View>
          {categorizedSections.map((section) => {
            const collapsed = Boolean(collapsedSections[section.id]);
            const secDragging =
              !collapsed &&
              dragController.isSectionDragging(
                section.entries.map((e) => e.key),
              );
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
                  S.budgetGroup,
                  collapsed && S.budgetGroupCollapsed,
                  secDragging && { zIndex: 100, elevation: 12 },
                ]}
              >
                <Pressable
                  onPress={() => toggleCategorySection(section.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: !collapsed }}
                  accessibilityLabel={`${section.title}, ${kr(Math.round(section.total))}`}
                  style={({ pressed }) => [
                    S.budgetGroupHead,
                    collapsed && S.budgetGroupHeadCollapsed,
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Text style={S.budgetGroupTitle} numberOfLines={1}>
                    {section.title}
                  </Text>
                  <View style={S.budgetGroupHeadRight}>
                    <Text style={S.budgetGroupTotal} numberOfLines={1}>
                      {kr(Math.round(section.total))}/
                      {annual ? tr("år", "yr") : tr("mnd", "mo")}
                    </Text>
                    <Ionicons
                      name={collapsed ? "chevron-down" : "chevron-up"}
                      size={16}
                      color={C.muted}
                    />
                  </View>
                </Pressable>
                {!collapsed
                  ? section.entries.map((entry) =>
                      renderDraggableEntry(
                        entry,
                        visualIndexByKey.get(entry.key) ?? 0,
                        section.id,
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
