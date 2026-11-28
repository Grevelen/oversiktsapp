import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  AppData,
  BudgetRow,
  BudgetSummary,
  Icon,
  PersonFilter,
  Tab,
} from "../domain/types";
import { getIncomesForMonth } from "../domain/budgetEngine";
import { countText, formatShortMonth, kr } from "../domain/formatters";
import { formatSplitsSummary } from "../domain/peopleEngine";
import {
  computeStatistics,
  formatFilteredShareHint,
  getShareForFilter,
} from "../domain/statisticsEngine";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { MonthNavigator, PeriodControl } from "../components/Common";
import { PersonFilterBar } from "../components/PersonFilterBar";
import { GestureBudgetLine } from "../components/GestureBudgetLine";
import {
  BudgetDetailModal,
  type SelectedBudgetDetail,
} from "../components/BudgetDetailModal";

export function BudgetScreen({
  annual,
  togglePeriod,
  monthKey,
  onChangeMonth,
  data,
  budget,
  addIncome,
  addExpense,
  go,
  deleteIncome,
  deleteExpense,
  editIncome,
  editExpense,
  duplicateIncome,
  duplicateExpense,
}: {
  annual: boolean;
  togglePeriod: () => void;
  monthKey: string;
  onChangeMonth: (next: string) => void;
  data: AppData;
  budget: BudgetSummary;
  addIncome: () => void;
  addExpense: () => void;
  go: (t: Tab) => void;
  deleteIncome: (id: string) => void;
  deleteExpense: (row: BudgetRow) => void;
  editIncome: (id: string) => void;
  editExpense: (row: BudgetRow) => void;
  duplicateIncome: (id: string) => void;
  duplicateExpense: (row: BudgetRow) => void;
}) {
  const [personFilter, setPersonFilter] = useState<PersonFilter>("all");
  const [showLeftInfo, setShowLeftInfo] = useState(false);
  const [openSections, setOpenSections] = useState({
    income: false,
    expense: false,
    saving: false,
  });
  const [selected, setSelected] = useState<SelectedBudgetDetail | null>(null);
  const [detailAnnual, setDetailAnnual] = useState(false);

  useEffect(() => {
    if (
      personFilter !== "all" &&
      personFilter !== "shared" &&
      !data.people.some((p) => p.id === personFilter)
    ) {
      setPersonFilter("all");
    }
  }, [data.people, personFilter]);

  const toggleSection = (section: "income" | "expense" | "saving") =>
    setOpenSections((current) => ({
      ...current,
      [section]: !current[section],
    }));

  const validPersonIds = useMemo(
    () => new Set(data.people.map((p) => p.id)),
    [data.people],
  );

  const filteredStats = useMemo(
    () => computeStatistics(data, monthKey, annual, personFilter),
    [data, monthKey, annual, personFilter],
  );

  const annualFilteredStats = useMemo(
    () => computeStatistics(data, monthKey, true, personFilter),
    [data, monthKey, personFilter],
  );

  const activeIncomes = useMemo(
    () =>
      getIncomesForMonth(data, monthKey)
        .map((item) => ({
          item,
          share: getShareForFilter(item.splits, personFilter, validPersonIds),
        }))
        .filter((x) => x.share > 0),
    [data, monthKey, personFilter, validPersonIds],
  );

  const filteredExpenseRows = useMemo(
    () =>
      budget.rows
        .map((row) => ({
          row,
          share: getShareForFilter(row.splits, personFilter, validPersonIds),
        }))
        .filter((x) => x.share > 0),
    [budget.rows, personFilter, validPersonIds],
  );

  const filteredSavingRows = useMemo(
    () =>
      budget.savingRows
        .map((row) => ({
          row,
          share: getShareForFilter(row.splits, personFilter, validPersonIds),
        }))
        .filter((x) => x.share > 0),
    [budget.savingRows, personFilter, validPersonIds],
  );

  const totals =
    personFilter === "all"
      ? annual
        ? budget.annual
        : budget
      : {
          income: filteredStats.income,
          expense: filteredStats.expense,
          saving: filteredStats.saving,
          left: filteredStats.left,
        };

  const annualTotals =
    personFilter === "all"
      ? budget.annual
      : {
          income: annualFilteredStats.income,
          expense: annualFilteredStats.expense,
          saving: annualFilteredStats.saving,
          left: annualFilteredStats.left,
        };

  return (
    <>
      <MonthNavigator
        monthKey={monthKey}
        onChange={onChangeMonth}
        annual={annual}
      />
      <PersonFilterBar
        people={data.people}
        value={personFilter}
        onChange={setPersonFilter}
      />
      <BudgetHero
        label="INNTEKTER"
        value={totals.income}
        annual={annual}
        togglePeriod={togglePeriod}
        detail={countText(
          activeIncomes.length,
          "registrert inntekt",
          "registrerte inntekter",
        )}
        color={C.dark}
        open={openSections.income}
        onPress={() => toggleSection("income")}
        onAdd={openSections.income ? addIncome : undefined}
      />
      {openSections.income ? (
        <>
          <BudgetGroups
            annual={annual}
            rows={activeIncomes.map(({ item: x, share }) => {
              const isOneTime = x.registeredPeriod === "once";
              const peopleTag = formatSplitsSummary(x.splits, data.people);
              const shareHint = formatFilteredShareHint(
                share,
                kr(Math.round(x.monthly * (!isOneTime && annual ? 12 : 1))),
              );
              const subParts = [
                shareHint || peopleTag || null,
                isOneTime
                  ? `Enkeltpost${x.monthKey ? ` • ${formatShortMonth(x.monthKey)}` : ""}`
                  : null,
                x.note || null,
              ].filter(Boolean);
              return {
                id: x.id,
                name:
                  x.origin && x.origin !== "Ikke oppgitt"
                    ? x.origin
                    : x.category,
                sub: subParts.join(" • "),
                category: x.category,
                monthly: x.monthly * (share / 100),
                isOneTime,
                icon: "arrow-down-circle-outline" as Icon,
                onPress: () =>
                  setSelected({
                    title: x.category,
                    category:
                      x.origin && x.origin !== "Ikke oppgitt"
                        ? x.origin
                        : "Inntekt",
                    monthly: x.monthly,
                    isOneTime,
                    details: [
                      ...(peopleTag
                        ? [{ label: "Tilknyttet", value: peopleTag }]
                        : []),
                      ...(isOneTime && x.date
                        ? [{ label: "Dato", value: x.date }]
                        : []),
                      ...(x.note ? [{ label: "Notat", value: x.note }] : []),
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
          <Pressable
            onPress={() => toggleSection("income")}
            style={S.collapseButton}
            accessibilityRole="button"
          >
            <Ionicons name="chevron-up" size={16} color={C.green} />
            <Text style={S.collapseButtonText}>Lukk inntekter</Text>
          </Pressable>
        </>
      ) : null}

      <BudgetHero
        label="UTGIFTER"
        value={totals.expense}
        annual={annual}
        detail={countText(
          filteredExpenseRows.length,
          "registrert utgift",
          "registrerte utgifter",
        )}
        color={C.red}
        open={openSections.expense}
        onPress={() => toggleSection("expense")}
        onAdd={openSections.expense ? addExpense : undefined}
      />
      {openSections.expense ? (
        <>
          <BudgetGroups
            annual={annual}
            rows={filteredExpenseRows.map(({ row: x, share }) => {
              const manualItem =
                x.source === "manual"
                  ? data.expenses.find((e) => e.id === x.id)
                  : undefined;
              const isOneTime = Boolean(x.isOneTime);
              const peopleTag = formatSplitsSummary(x.splits, data.people);
              const shareHint = formatFilteredShareHint(
                share,
                kr(Math.round(x.monthly * (!isOneTime && annual ? 12 : 1))),
              );
              const subParts = [
                shareHint || peopleTag || null,
                isOneTime
                  ? `Enkeltpost${x.monthKey ? ` • ${formatShortMonth(x.monthKey)}` : ""}`
                  : null,
                manualItem?.note || null,
              ].filter(Boolean);
              return {
                id: x.id,
                name: x.name,
                sub: subParts.join(" • "),
                category: x.category,
                monthly: x.monthly * (share / 100),
                isOneTime,
                icon: (x.source === "insurance"
                  ? "shield-checkmark-outline"
                  : x.source === "subscription"
                    ? "repeat-outline"
                    : "card-outline") as Icon,
                onPress:
                  x.source === "insurance"
                    ? () => go("Forsikringer")
                    : x.source === "subscription"
                      ? () => go("Abonnement")
                      : () =>
                          setSelected({
                            title: x.name,
                            category: x.category,
                            monthly: x.monthly,
                            isOneTime,
                            details: [
                              ...(peopleTag
                                ? [{ label: "Tilknyttet", value: peopleTag }]
                                : []),
                              ...(isOneTime && manualItem?.date
                                ? [{ label: "Dato", value: manualItem.date }]
                                : []),
                              ...(manualItem?.interest
                                ? [
                                    {
                                      label: "Renter",
                                      value: kr(manualItem.interest),
                                    },
                                  ]
                                : []),
                              ...(manualItem?.principal
                                ? [
                                    {
                                      label: "Avdrag",
                                      value: kr(manualItem.principal),
                                    },
                                  ]
                                : []),
                              ...(manualItem?.note
                                ? [{ label: "Notat", value: manualItem.note }]
                                : []),
                            ],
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
          <Pressable
            onPress={() => toggleSection("expense")}
            style={S.collapseButton}
            accessibilityRole="button"
          >
            <Ionicons name="chevron-up" size={16} color={C.green} />
            <Text style={S.collapseButtonText}>Lukk utgifter</Text>
          </Pressable>
        </>
      ) : null}

      <BudgetHero
        label="SPARING"
        value={totals.saving}
        annual={annual}
        detail={countText(
          filteredSavingRows.length,
          "fast sparepost",
          "faste spareposter",
        )}
        color="#365F8D"
        open={openSections.saving}
        onPress={() => toggleSection("saving")}
        onAdd={openSections.saving ? () => go("Sparing") : undefined}
      />
      {openSections.saving ? (
        <>
          <BudgetGroups
            annual={annual}
            rows={filteredSavingRows.map(({ row: x, share }) => {
              const peopleTag = formatSplitsSummary(x.splits, data.people);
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
                onPress: () => go("Sparing"),
                onEdit: () => editExpense(x),
                onDelete: () => deleteExpense(x),
              };
            })}
          />
          <Pressable
            onPress={() => toggleSection("saving")}
            style={S.collapseButton}
            accessibilityRole="button"
          >
            <Ionicons name="chevron-up" size={16} color={C.green} />
            <Text style={S.collapseButtonText}>Lukk sparing</Text>
          </Pressable>
        </>
      ) : null}

      <BudgetHero
        label="PENGER TIL OVERS"
        value={totals.left}
        annual={annual}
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
                <Text style={S.moneyInfoKicker}>PENGER TIL OVERS</Text>
                <Text style={S.moneyInfoTitle}>Slik regner Overs</Text>
              </View>
              <Pressable
                onPress={() => setShowLeftInfo(false)}
                style={S.closeCircle}
              >
                <Ionicons name="close" size={20} color={C.ink} />
              </Pressable>
            </View>
            <Text style={S.moneyInfoText}>
              Penger til overs viser hva som er igjen etter registrerte
              inntekter, utgifter og fast sparing. Enkeltposter telles kun i
              måneden de tilhører (og én gang i årsoversikten).
            </Text>
            <View style={S.moneyInfoFormula}>
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoFormulaLabel}>Inntekter</Text>
                <Text style={S.moneyInfoFormulaValue}>
                  {kr(Math.round(totals.income))}
                </Text>
              </View>
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoFormulaLabel}>− Utgifter</Text>
                <Text style={S.moneyInfoFormulaValue}>
                  {kr(Math.round(totals.expense))}
                </Text>
              </View>
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoFormulaLabel}>− Fast sparing</Text>
                <Text style={S.moneyInfoFormulaValue}>
                  {kr(Math.round(totals.saving))}
                </Text>
              </View>
              <View style={S.moneyInfoDivider} />
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoResultLabel}>Penger til overs</Text>
                <Text style={S.moneyInfoResultValue}>
                  {kr(Math.round(totals.left))}
                </Text>
              </View>
            </View>
            <Text style={S.moneyInfoNote}>
              Beløpet bygger på det du har registrert i Overs. Endrer du
              inntekter, utgifter eller fast sparing, oppdateres beløpet
              automatisk.
            </Text>
            <Pressable
              onPress={() => setShowLeftInfo(false)}
              style={[S.primary, { marginTop: 4 }]}
            >
              <Text style={S.primaryText}>Forstått</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <BudgetDetailModal
        selected={selected}
        close={() => setSelected(null)}
        annual={detailAnnual}
        toggle={() => setDetailAnnual((v) => !v)}
      />

      <View style={S.yearRow}>
        <Text style={S.yearLabel}>Årlig inntekt ({budget.year})</Text>
        <Text style={S.yearValue}>{kr(Math.round(annualTotals.income))}</Text>
        <Text style={S.yearLabel}>Årlige utgifter ({budget.year})</Text>
        <Text style={S.yearValue}>{kr(Math.round(annualTotals.expense))}</Text>
        <Text style={S.yearLabel}>Årlig sparing ({budget.year})</Text>
        <Text style={S.yearValue}>{kr(Math.round(annualTotals.saving))}</Text>
      </View>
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
  annual,
  togglePeriod,
}: {
  label: string;
  value: number;
  detail: string;
  color: string;
  open: boolean;
  onPress?: () => void;
  onAdd?: () => void;
  onInfo?: () => void;
  annual: boolean;
  togglePeriod?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[S.budgetHero, { backgroundColor: color }]}
    >
      <View style={S.flex}>
        <View style={S.inlinePeriodRow}>
          <Text style={S.budgetHeroLabel}>{label}</Text>
          {togglePeriod ? (
            <PeriodControl annual={annual} toggle={togglePeriod} />
          ) : (
            <Text style={S.inlinePeriodStatic}>/{annual ? "år" : "mnd"}</Text>
          )}
        </View>
        <Text style={S.budgetHeroValue}>{kr(Math.round(value))}</Text>
        <Text style={S.budgetHeroDetail}>{detail}</Text>
      </View>
      <View style={S.budgetHeroActions}>
        {onInfo ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onInfo();
            }}
            accessibilityRole="button"
            accessibilityLabel="Slik beregnes penger til overs"
            style={S.budgetInfoButton}
          >
            <Ionicons name="information-outline" size={21} color="#EFE8DD" />
          </Pressable>
        ) : null}
        {onAdd ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onAdd();
            }}
            style={S.heroAddButton}
          >
            <Ionicons name="add" size={28} color={C.white} />
          </Pressable>
        ) : null}
        {onPress ? (
          <Ionicons
            name={open ? "chevron-up" : "chevron-down"}
            size={22}
            color="#EFE8DD"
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
  const mult = annual ? 12 : 1;
  const rowValue = (row: BudgetGroupRow) =>
    row.isOneTime ? row.monthly : row.monthly * mult;
  const totals = new Map<string, number>();
  rows.forEach((x) =>
    totals.set(x.category, (totals.get(x.category) || 0) + rowValue(x)),
  );
  const groups = [...totals.keys()].sort(
    (a, b) =>
      (totals.get(b) || 0) - (totals.get(a) || 0) || a.localeCompare(b, "nb"),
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
              <Text style={S.budgetGroupTitle}>{category}</Text>
              <Text style={S.budgetGroupTotal}>
                {kr(Math.round(total))}/{annual ? "år" : "mnd"}
              </Text>
            </View>
            {items.map((x) => (
              <GestureBudgetLine
                key={x.id}
                icon={x.icon}
                name={x.name}
                sub={x.sub || ""}
                value={rowValue(x)}
                period={x.isOneTime ? "engang" : annual ? "år" : "mnd"}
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
