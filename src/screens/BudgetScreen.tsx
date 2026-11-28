import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  AppData,
  BudgetRow,
  BudgetSummary,
  Icon,
  Tab,
} from "../domain/types";
import { countText, kr } from "../domain/formatters";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { PeriodControl } from "../components/Common";
import { GestureBudgetLine } from "../components/GestureBudgetLine";
import {
  BudgetDetailModal,
  type SelectedBudgetDetail,
} from "../components/BudgetDetailModal";

export function BudgetScreen({
  annual,
  togglePeriod,
  data,
  budget,
  addIncome,
  addExpense,
  go,
  deleteIncome,
  deleteExpense,
  editIncome,
  editExpense,
}: {
  annual: boolean;
  togglePeriod: () => void;
  data: AppData;
  budget: BudgetSummary;
  addIncome: () => void;
  addExpense: () => void;
  go: (t: Tab) => void;
  deleteIncome: (id: string) => void;
  deleteExpense: (row: BudgetRow) => void;
  editIncome: (id: string) => void;
  editExpense: (row: BudgetRow) => void;
}) {
  const [showLeftInfo, setShowLeftInfo] = useState(false);
  const [openSections, setOpenSections] = useState({
    income: false,
    expense: false,
    saving: false,
  });
  const [selected, setSelected] = useState<SelectedBudgetDetail | null>(null);
  const [detailAnnual, setDetailAnnual] = useState(false);

  const toggleSection = (section: "income" | "expense" | "saving") =>
    setOpenSections((current) => ({
      ...current,
      [section]: !current[section],
    }));

  const mult = annual ? 12 : 1;

  return (
    <>
      <BudgetHero
        label="INNTEKTER"
        value={budget.income}
        annual={annual}
        togglePeriod={togglePeriod}
        detail={countText(
          data.incomes.length,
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
            rows={data.incomes.map((x) => ({
              id: x.id,
              name:
                x.origin && x.origin !== "Ikke oppgitt" ? x.origin : x.category,
              sub: x.note || "",
              category: x.category,
              monthly: x.monthly,
              icon: "arrow-down-circle-outline" as Icon,
              onPress: () =>
                setSelected({
                  title: x.category,
                  category:
                    x.origin && x.origin !== "Ikke oppgitt"
                      ? x.origin
                      : "Inntekt",
                  monthly: x.monthly,
                  details: [
                    ...(x.note ? [{ label: "Notat", value: x.note }] : []),
                  ],
                  onEdit: () => editIncome(x.id),
                  onDelete: () => deleteIncome(x.id),
                }),
              onEdit: () => editIncome(x.id),
              onDelete: () => deleteIncome(x.id),
            }))}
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
        value={budget.expense}
        annual={annual}
        detail={countText(
          budget.rows.length,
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
            rows={budget.rows.map((x) => {
              const manualItem =
                x.source === "manual"
                  ? data.expenses.find((e) => e.id === x.id)
                  : undefined;
              return {
                id: x.id,
                name: x.name,
                sub: manualItem?.note || "",
                category: x.category,
                monthly: x.monthly,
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
                            details: [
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
        value={budget.saving}
        annual={annual}
        detail={countText(
          budget.savingRows.length,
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
            rows={budget.savingRows.map((x) => ({
              id: x.id,
              name: x.name,
              category: x.category,
              monthly: x.monthly,
              icon: "flag-outline" as Icon,
              onPress: () => go("Sparing"),
              onEdit: () => editExpense(x),
              onDelete: () => deleteExpense(x),
            }))}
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
        value={budget.left}
        annual={annual}
        detail=""
        color={budget.left >= 0 ? C.dark : C.red}
        open={false}
        onInfo={() => setShowLeftInfo(true)}
      />

      <Modal
        visible={showLeftInfo}
        transparent
        animationType="fade"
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
              inntekter, utgifter og fast sparing.
            </Text>
            <View style={S.moneyInfoFormula}>
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoFormulaLabel}>Inntekter</Text>
                <Text style={S.moneyInfoFormulaValue}>
                  {kr(Math.round(budget.income * mult))}
                </Text>
              </View>
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoFormulaLabel}>− Utgifter</Text>
                <Text style={S.moneyInfoFormulaValue}>
                  {kr(Math.round(budget.expense * mult))}
                </Text>
              </View>
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoFormulaLabel}>− Fast sparing</Text>
                <Text style={S.moneyInfoFormulaValue}>
                  {kr(Math.round(budget.saving * mult))}
                </Text>
              </View>
              <View style={S.moneyInfoDivider} />
              <View style={S.moneyInfoFormulaRow}>
                <Text style={S.moneyInfoResultLabel}>Penger til overs</Text>
                <Text style={S.moneyInfoResultValue}>
                  {kr(Math.round(budget.left * mult))}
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
        <Text style={S.yearLabel}>Årlig inntekt</Text>
        <Text style={S.yearValue}>{kr(Math.round(budget.income * 12))}</Text>
        <Text style={S.yearLabel}>Årlige utgifter</Text>
        <Text style={S.yearValue}>{kr(Math.round(budget.expense * 12))}</Text>
        <Text style={S.yearLabel}>Årlig sparing</Text>
        <Text style={S.yearValue}>{kr(Math.round(budget.saving * 12))}</Text>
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
        <Text style={S.budgetHeroValue}>
          {kr(Math.round(value * (annual ? 12 : 1)))}
        </Text>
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
  const totals = new Map<string, number>();
  rows.forEach((x) =>
    totals.set(x.category, (totals.get(x.category) || 0) + x.monthly),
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
          .sort((a, b) => b.monthly - a.monthly);
        const total = totals.get(category) || 0;
        return (
          <View key={category} style={S.budgetGroup}>
            <View style={S.budgetGroupHead}>
              <Text style={S.budgetGroupTitle}>{category}</Text>
              <Text style={S.budgetGroupTotal}>
                {kr(Math.round(total * mult))}/{annual ? "år" : "mnd"}
              </Text>
            </View>
            {items.map((x) => (
              <GestureBudgetLine
                key={x.id}
                icon={x.icon}
                name={x.name}
                sub={x.sub || ""}
                value={x.monthly * mult}
                period={annual ? "år" : "mnd"}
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
