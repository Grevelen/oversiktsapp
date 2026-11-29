import { useEffect, useMemo, useState } from "react";
import { LayoutAnimation, Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  AppData,
  BudgetRow,
  BudgetSummary,
  Icon,
  PersonFilter,
  Tab,
} from "../domain/types";
import { getIncomesForMonthFiltered } from "../domain/budgetEngine";
import { countText, formatShortMonth, kr } from "../domain/formatters";
import { formatSplitsSummary } from "../domain/peopleEngine";
import {
  formatFilteredShareHint,
  isSharedItem,
} from "../domain/statisticsEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { EmptyState, MonthNavigator } from "../components/Common";
import { GestureBudgetLine } from "../components/GestureBudgetLine";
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
  const { tr, trCat, locale } = useI18n();
  const [showLeftInfo, setShowLeftInfo] = useState(false);
  const [openSections, setOpenSections] = useState({
    income: false,
    expense: false,
    saving: false,
  });
  const [selected, setSelected] = useState<SelectedBudgetDetail | null>(null);

  useEffect(() => {
    if (!openSectionRequest) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenSections((current) => ({
      ...current,
      [openSectionRequest.section]: true,
    }));
  }, [openSectionRequest]);

  const toggleSection = (section: "income" | "expense" | "saving") => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenSections((current) => ({
      ...current,
      [section]: !current[section],
    }));
  };

  const validPersonIds = useMemo(
    () => new Set(data.people.map((p) => p.id)),
    [data.people],
  );

  const activeIncomes = useMemo(
    () => getIncomesForMonthFiltered(data, monthKey, personFilter),
    [data, monthKey, personFilter],
  );

  const filteredExpenseRows = useMemo(
    () =>
      budget.rows.map((row) => ({
        row,
        share: row.filterShare ?? 100,
      })),
    [budget.rows],
  );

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

  const peopleBadgeFor = (splits: BudgetRow["splits"]): string => {
    const summary = formatSplitsSummary(splits, data.people);
    if (summary) return summary;
    if (data.people.length > 0 && isSharedItem(splits, validPersonIds)) {
      return tr("Felles", "Shared");
    }
    return "";
  };

  return (
    <>
      <MonthNavigator
        monthKey={monthKey}
        onChange={onChangeMonth}
        annual={annual}
      />
      <BudgetHero
        label={tr("INNTEKTER", "INCOME")}
        value={totals.income}
        detail={countText(
          activeIncomes.length,
          tr("registrert inntekt", "recorded income"),
          tr("registrerte inntekter", "recorded incomes"),
        )}
        color={C.dark}
        open={openSections.income}
        onPress={() => toggleSection("income")}
        onAdd={addIncome}
      />
      {openSections.income ? (
        <>
          {activeIncomes.length === 0 ? (
            <EmptyState
              icon="cash-outline"
              title={
                personFilter !== "all" && data.incomes.length > 0
                  ? personFilter === "shared"
                    ? tr("Ingen felles inntekter", "No shared income")
                    : tr(
                        "Ingen inntekter for valgt person",
                        "No income for this person",
                      )
                  : tr("Ingen inntekter registrert", "No income recorded")
              }
              subtitle={
                personFilter !== "all" && data.incomes.length > 0
                  ? tr(
                      "Velg «Alle» i toppteksten eller legg til en inntekt.",
                      "Select “All” in the header or add an income.",
                    )
                  : tr(
                      "Legg til lønn, tillegg eller en enkeltinntekt for denne måneden.",
                      "Add salary, bonus, or a one-time payout for this month.",
                    )
              }
              actionLabel={
                personFilter !== "all" && data.incomes.length > 0
                  ? tr("Vis alle", "Show all")
                  : tr("Legg til inntekt", "Add income")
              }
              actionIcon={
                personFilter !== "all" && data.incomes.length > 0
                  ? "people-outline"
                  : "add"
              }
              onAction={
                personFilter !== "all" && data.incomes.length > 0
                  ? onResetPersonFilter
                  : addIncome
              }
            />
          ) : (
            <BudgetGroups
              annual={annual}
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
                  monthly: x.monthly * (share / 100),
                  isOneTime,
                  icon: "arrow-down-circle-outline" as Icon,
                  onPress: () =>
                    setSelected({
                      kicker: tr("INNTEKT", "INCOME"),
                      icon: "arrow-down-circle-outline",
                      title: displayName,
                      category: x.category,
                      monthly: x.monthly,
                      share,
                      isOneTime,
                      details: [
                        ...(peopleTag
                          ? [
                              {
                                label: tr("Tilknyttet", "Assigned to"),
                                value: peopleTag,
                              },
                            ]
                          : []),
                        ...(isOneTime && x.date
                          ? [{ label: tr("Dato", "Date"), value: x.date }]
                          : []),
                        ...(x.note
                          ? [{ label: tr("Notat", "Note"), value: x.note }]
                          : []),
                      ],
                      onEdit: () => editIncome(x.id),
                      onDelete: () => deleteIncome(x.id),
                      onDuplicate: isOneTime
                        ? () => duplicateIncome(x.id)
                        : undefined,
                    }),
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
        label={tr("UTGIFTER", "EXPENSES")}
        value={totals.expense}
        detail={countText(
          filteredExpenseRows.length,
          tr("registrert utgift", "recorded expense"),
          tr("registrerte utgifter", "recorded expenses"),
        )}
        color={C.red}
        open={openSections.expense}
        onPress={() => toggleSection("expense")}
        onAdd={addExpense}
      />
      {openSections.expense ? (
        <>
          {filteredExpenseRows.length === 0 ? (
            <EmptyState
              icon="card-outline"
              title={
                personFilter !== "all" &&
                data.expenses.length +
                  data.insurance.length +
                  data.subscriptions.length >
                  0
                  ? personFilter === "shared"
                    ? tr("Ingen felles utgifter", "No shared expenses")
                    : tr(
                        "Ingen utgifter for valgt person",
                        "No expenses for this person",
                      )
                  : tr("Ingen utgifter registrert", "No expenses recorded")
              }
              subtitle={
                personFilter !== "all" &&
                data.expenses.length +
                  data.insurance.length +
                  data.subscriptions.length >
                  0
                  ? tr(
                      "Velg «Alle» i toppteksten eller legg til en utgift.",
                      "Select “All” in the header or add an expense.",
                    )
                  : tr(
                      "Legg til bolig, mat, transport eller en enkeltpost for denne måneden.",
                      "Add housing, groceries, transport, or a one-time expense for this month.",
                    )
              }
              actionLabel={
                personFilter !== "all" &&
                data.expenses.length +
                  data.insurance.length +
                  data.subscriptions.length >
                  0
                  ? tr("Vis alle", "Show all")
                  : tr("Legg til utgift", "Add expense")
              }
              actionIcon={
                personFilter !== "all" &&
                data.expenses.length +
                  data.insurance.length +
                  data.subscriptions.length >
                  0
                  ? "people-outline"
                  : "add"
              }
              onAction={
                personFilter !== "all" &&
                data.expenses.length +
                  data.insurance.length +
                  data.subscriptions.length >
                  0
                  ? onResetPersonFilter
                  : addExpense
              }
            />
          ) : (
            <BudgetGroups
              annual={annual}
              rows={filteredExpenseRows.map(({ row: x, share }) => {
                const manualItem =
                  x.source === "manual"
                    ? data.expenses.find((e) => e.id === x.id)
                    : undefined;
                const isOneTime = Boolean(x.isOneTime);
                const peopleTag = peopleBadgeFor(x.splits);
                const shareHint = formatFilteredShareHint(
                  share,
                  kr(Math.round(x.monthly * (!isOneTime && annual ? 12 : 1))),
                );
                const subParts = [
                  shareHint || peopleTag || null,
                  isOneTime
                    ? `${tr("Enkeltpost", "One-time")}${x.monthKey ? ` • ${formatShortMonth(x.monthKey, locale)}` : ""}`
                    : null,
                  manualItem?.note || null,
                ].filter(Boolean);
                const rowIcon: Icon =
                  x.source === "insurance"
                    ? "shield-checkmark-outline"
                    : x.source === "subscription"
                      ? "repeat-outline"
                      : "card-outline";
                return {
                  id: x.id,
                  name: x.source === "subscription" ? x.name : trCat(x.name),
                  sub: subParts.join(" • "),
                  category: x.category,
                  monthly: x.monthly * (share / 100),
                  isOneTime,
                  icon: rowIcon,
                  onPress: () =>
                    setSelected({
                      kicker:
                        x.source === "insurance"
                          ? tr("FORSIKRING", "INSURANCE")
                          : x.source === "subscription"
                            ? tr("ABONNEMENT", "SUBSCRIPTION")
                            : tr("UTGIFT", "EXPENSE"),
                      icon: rowIcon,
                      title:
                        x.source === "subscription" ? x.name : trCat(x.name),
                      category: x.category,
                      monthly: x.monthly,
                      share,
                      isOneTime,
                      details: [
                        ...(peopleTag
                          ? [
                              {
                                label: tr("Tilknyttet", "Assigned to"),
                                value: peopleTag,
                              },
                            ]
                          : []),
                        ...(isOneTime && manualItem?.date
                          ? [
                              {
                                label: tr("Dato", "Date"),
                                value: manualItem.date,
                              },
                            ]
                          : []),
                        ...(manualItem?.interest
                          ? [
                              {
                                label: tr("Renter", "Interest"),
                                value: kr(manualItem.interest),
                              },
                            ]
                          : []),
                        ...(manualItem?.principal
                          ? [
                              {
                                label: tr("Avdrag", "Principal"),
                                value: kr(manualItem.principal),
                              },
                            ]
                          : []),
                        ...(manualItem?.note
                          ? [
                              {
                                label: tr("Notat", "Note"),
                                value: manualItem.note,
                              },
                            ]
                          : []),
                      ],
                      onOpenTab:
                        x.source === "insurance"
                          ? {
                              label: tr("Åpne i Forsikringer", "Open Insurance"),
                              onPress: () => go("Forsikringer"),
                            }
                          : x.source === "subscription"
                            ? {
                                label: tr(
                                  "Åpne i Abonnement",
                                  "Open Subscriptions",
                                ),
                                onPress: () => go("Abonnement"),
                              }
                            : undefined,
                      onEdit: () => editExpense(x),
                      onDelete: () => deleteExpense(x),
                      onDuplicate: isOneTime
                        ? () => duplicateExpense(x)
                        : undefined,
                    }),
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
              {tr("Lukk utgifter", "Collapse expenses")}
            </Text>
          </Pressable>
        </>
      ) : null}

      <BudgetHero
        label={tr("SPARING", "SAVINGS")}
        value={totals.saving}
        detail={countText(
          filteredSavingRows.length,
          tr("fast sparepost", "fixed saving"),
          tr("faste spareposter", "fixed savings"),
        )}
        color={C.savingBlue}
        open={openSections.saving}
        onPress={() => toggleSection("saving")}
        onAdd={addGoal}
      />
      {openSections.saving ? (
        <>
          {filteredSavingRows.length === 0 ? (
            <EmptyState
              icon="flag-outline"
              title={
                personFilter !== "all" && data.goals.some((g) => g.monthly > 0)
                  ? personFilter === "shared"
                    ? tr("Ingen felles sparing", "No shared savings")
                    : tr(
                        "Ingen sparing for valgt person",
                        "No savings for this person",
                      )
                  : tr("Ingen fast sparing ennå", "No fixed savings yet")
              }
              subtitle={
                personFilter !== "all" && data.goals.some((g) => g.monthly > 0)
                  ? tr(
                      "Velg «Alle» i toppteksten eller legg til et sparemål.",
                      "Select “All” in the header or add a savings goal.",
                    )
                  : tr(
                      "Opprett et sparemål eller månedlig fondstrekk for å se det i budsjettet.",
                      "Create a savings goal or recurring deposit to include it in your budget.",
                    )
              }
              actionLabel={
                personFilter !== "all" && data.goals.some((g) => g.monthly > 0)
                  ? tr("Vis alle", "Show all")
                  : tr("Legg til sparing", "Add savings")
              }
              actionIcon={
                personFilter !== "all" && data.goals.some((g) => g.monthly > 0)
                  ? "people-outline"
                  : "add"
              }
              onAction={
                personFilter !== "all" && data.goals.some((g) => g.monthly > 0)
                  ? onResetPersonFilter
                  : addGoal
              }
            />
          ) : (
            <BudgetGroups
              annual={annual}
              rows={filteredSavingRows.map(({ row: x, share }) => {
                const peopleTag = peopleBadgeFor(x.splits);
                const shareHint = formatFilteredShareHint(
                  share,
                  kr(Math.round(x.monthly * (annual ? 12 : 1))),
                );
                return {
                  id: x.id,
                  name: x.name,
                  sub: shareHint || peopleTag || "",
                  category: x.category,
                  monthly: x.monthly * (share / 100),
                  icon: "flag-outline" as Icon,
                  onPress: () =>
                    setSelected({
                      kicker: tr("SPARING", "SAVINGS"),
                      icon: "flag-outline",
                      title: x.name,
                      category: x.category,
                      monthly: x.monthly,
                      share,
                      details: [
                        ...(peopleTag
                          ? [
                              {
                                label: tr("Tilknyttet", "Assigned to"),
                                value: peopleTag,
                              },
                            ]
                          : []),
                      ],
                      onOpenTab: {
                        label: tr("Åpne i Sparing", "Open Savings"),
                        onPress: () => go("Sparing"),
                      },
                      onEdit: () => editExpense(x),
                      onDelete: () => deleteExpense(x),
                    }),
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
              {tr("Lukk sparing", "Collapse savings")}
            </Text>
          </Pressable>
        </>
      ) : null}

      <BudgetHero
        label={tr("TIL OVERS", "LEFT OVER")}
        value={totals.left}
        detail=""
        color={totals.left >= 0 ? C.dark : C.red}
        open={false}
        onInfo={() => setShowLeftInfo(true)}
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
                  name="information-outline"
                  size={22}
                  color={C.green}
                />
              </View>
              <View style={S.flex}>
                <Text style={S.moneyInfoKicker}>
                  {tr("TIL OVERS", "LEFT OVER")}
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
              {tr(
                "Til overs viser hva som er igjen etter registrerte inntekter, utgifter og fast sparing. Enkeltposter telles kun i måneden de tilhører (og én gang i årsoversikten).",
                "Left over shows what remains after recorded income, expenses, and fixed savings. One-time items count only in their month (and once in annual totals).",
              )}
            </Text>
            <View style={S.moneyInfoFormula}>
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoFormulaLabel}>
                  {tr("Inntekter", "Income")}
                </Text>
                <Text style={S.moneyInfoFormulaValue}>
                  {kr(Math.round(totals.income))}
                </Text>
              </View>
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoFormulaLabel}>
                  − {tr("Utgifter", "Expenses")}
                </Text>
                <Text style={S.moneyInfoFormulaValue}>
                  {kr(Math.round(totals.expense))}
                </Text>
              </View>
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoFormulaLabel}>
                  − {tr("Fast sparing", "Fixed savings")}
                </Text>
                <Text style={S.moneyInfoFormulaValue}>
                  {kr(Math.round(totals.saving))}
                </Text>
              </View>
              <View style={S.moneyInfoDivider} />
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoResultLabel}>
                  {tr("Til overs", "Left over")}
                </Text>
                <Text style={S.moneyInfoResultValue}>
                  {kr(Math.round(totals.left))}
                </Text>
              </View>
            </View>
            <Text style={S.moneyInfoNote}>
              {tr(
                "Beløpet bygger på det du har registrert i Overs. Endrer du inntekter, utgifter eller fast sparing, oppdateres beløpet automatisk.",
                "This figure is based on your entries in Overs and updates automatically whenever you make changes.",
              )}
            </Text>
            <Pressable
              onPress={() => setShowLeftInfo(false)}
              style={({ pressed }) => [
                S.primary,
                { marginTop: 4 },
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
        close={() => setSelected(null)}
      />

      {!annual ? (
        <View style={S.yearRow}>
          <Text style={S.yearLabel}>
            {tr(
              `Årlig inntekt (${budget.year})`,
              `Annual income (${budget.year})`,
            )}
          </Text>
          <Text style={S.yearValue}>{kr(Math.round(annualTotals.income))}</Text>
          <Text style={S.yearLabel}>
            {tr(
              `Årlige utgifter (${budget.year})`,
              `Annual expenses (${budget.year})`,
            )}
          </Text>
          <Text style={S.yearValue}>
            {kr(Math.round(annualTotals.expense))}
          </Text>
          <Text style={S.yearLabel}>
            {tr(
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
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        S.budgetHero,
        { backgroundColor: color },
        onPress && pressed && S.pressedSoft,
      ]}
    >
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
              name="information-outline"
              size={21}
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
            style={({ pressed }) => [S.heroAddButton, pressed && S.pressedSoft]}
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
    </Pressable>
  );
}

type BudgetGroupRow = {
  id: string;
  name: string;
  sub?: string;
  category: string;
  monthly: number;
  isOneTime?: boolean;
  icon: Icon;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

function BudgetGroups({
  rows,
  annual,
}: {
  rows: BudgetGroupRow[];
  annual: boolean;
}) {
  const { tr, trCat, locale } = useI18n();
  const mult = annual ? 12 : 1;
  const rowValue = (row: BudgetGroupRow) =>
    row.isOneTime ? row.monthly : row.monthly * mult;
  const totals = new Map<string, number>();
  rows.forEach((x) =>
    totals.set(x.category, (totals.get(x.category) || 0) + rowValue(x)),
  );
  const groups = [...totals.keys()].sort(
    (a, b) =>
      (totals.get(b) || 0) - (totals.get(a) || 0) ||
      trCat(a).localeCompare(trCat(b), locale === "en" ? "en" : "nb"),
  );

  return (
    <View style={S.accordion}>
      {groups.map((category) => {
        const items = rows
          .filter((x) => x.category === category)
          .sort((a, b) => rowValue(b) - rowValue(a));
        const total = totals.get(category) || 0;
        return (
          <View key={category} style={S.budgetGroup}>
            <View style={S.budgetGroupHead}>
              <Text style={S.budgetGroupTitle}>{trCat(category)}</Text>
              <Text style={S.budgetGroupTotal}>
                {kr(Math.round(total))}/{annual ? tr("år", "yr") : tr("mnd", "mo")}
              </Text>
            </View>
            {items.map((x) => (
              <GestureBudgetLine
                key={x.id}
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
            ))}
          </View>
        );
      })}
    </View>
  );
}
