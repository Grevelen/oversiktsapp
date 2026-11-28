import { useEffect, useMemo, useState } from "react";
import {
  LayoutAnimation,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { AppData, PersonFilter } from "../domain/types";
import { computeStatistics } from "../domain/statisticsEngine";
import { countText, fmtPct, kr } from "../domain/formatters";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { MonthNavigator, PeriodControl, SheetHandle } from "./Common";
import { PersonFilterBar } from "./PersonFilterBar";

export function StatisticsModal({
  visible,
  close,
  data,
  monthKey,
  onChangeMonth,
  annual,
  togglePeriod,
  onOpenPeople,
}: {
  visible: boolean;
  close: () => void;
  data: AppData;
  monthKey: string;
  onChangeMonth: (next: string) => void;
  annual: boolean;
  togglePeriod: () => void;
  onOpenPeople: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { tr, trCat } = useI18n();
  const [personFilter, setPersonFilter] = useState<PersonFilter>("all");
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [expandedPersonId, setExpandedPersonId] = useState<string | null>(null);
  const [expandedPersonAll, setExpandedPersonAll] = useState<string | null>(
    null,
  );
  const [expandedDupKey, setExpandedDupKey] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setPersonFilter("all");
      setShowAllCategories(false);
      setExpandedPersonId(null);
      setExpandedPersonAll(null);
      setExpandedDupKey(null);
    }
  }, [visible]);

  useEffect(() => {
    if (
      personFilter !== "all" &&
      personFilter !== "shared" &&
      !data.people.some((p) => p.id === personFilter)
    ) {
      setPersonFilter("all");
    }
  }, [data.people, personFilter]);

  const stats = useMemo(
    () => computeStatistics(data, monthKey, annual, personFilter),
    [data, monthKey, annual, personFilter],
  );

  const unit = annual ? tr("/år", "/yr") : tr("/mnd", "/mo");
  const visibleCategories = showAllCategories
    ? stats.categories
    : stats.categories.slice(0, 5);
  const topCategoriesForBar = stats.categories.slice(0, 5);
  const otherAmount = stats.categories
    .slice(5)
    .reduce((acc, c) => acc + c.amount, 0);

  const maxPersonExpense = Math.max(
    1,
    ...stats.peopleBreakdown.map((p) => p.totalExpense),
  );

  const showIncomeBar = stats.income > 0;
  const barExpenseFlex = Math.max(0, Math.min(100, stats.expensePct));
  const barSavingFlex = Math.max(
    0,
    Math.min(100 - barExpenseFlex, stats.savingPct),
  );
  const barLeftFlex = Math.max(0, 100 - barExpenseFlex - barSavingFlex);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={[S.aboutRoot, { paddingTop: insets.top + 12 }]}>
        <Pressable style={S.backdrop} onPress={close} />
        <View
          style={[
            S.statsSheet,
            { paddingBottom: Math.max(24, insets.bottom + 12) },
          ]}
        >
          <SheetHandle />
          <View style={[S.modalHead, { alignItems: "center" }]}>
            <View style={S.statsHeadLeft}>
              <Text style={S.modalTitle}>
                {tr("Statistikk", "Statistics")}
              </Text>
              <View style={S.statsPeriodPillWrap}>
                <PeriodControl annual={annual} toggle={togglePeriod} />
              </View>
            </View>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel={tr("Lukk statistikk", "Close statistics")}
              style={({ pressed }) => [S.closeCircle, pressed && S.pressedSoft]}
            >
              <Ionicons name="close" size={21} color={C.ink} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={S.aboutScroll}
          >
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

            {/* Kort 1: Slik fordeles inntekten */}
            <View style={S.statsCard}>
              <Text style={S.greenKicker}>{tr("OVERSIKT", "OVERVIEW")}</Text>
              <Text style={S.statsCardTitle}>
                {tr("Slik fordeles inntekten", "How your income is split")}
              </Text>
              {showIncomeBar ? (
                <>
                  <View style={S.stackedBar}>
                    {barExpenseFlex > 0 ? (
                      <View
                        style={[
                          S.stackedBarSeg,
                          {
                            flex: barExpenseFlex,
                            backgroundColor: C.red,
                          },
                        ]}
                      />
                    ) : null}
                    {barSavingFlex > 0 ? (
                      <View
                        style={[
                          S.stackedBarSeg,
                          {
                            flex: barSavingFlex,
                            backgroundColor: C.savingBlue,
                          },
                        ]}
                      />
                    ) : null}
                    {barLeftFlex > 0 ? (
                      <View
                        style={[
                          S.stackedBarSeg,
                          {
                            flex: barLeftFlex,
                            backgroundColor: C.green,
                          },
                        ]}
                      />
                    ) : null}
                  </View>
                  <View style={S.statsLegendRow}>
                    <View style={S.statsLegendItem}>
                      <View
                        style={[S.personDot, { backgroundColor: C.red }]}
                      />
                      <Text style={S.statsLegendText}>
                        {tr("Utgifter", "Expenses")}{" "}
                        {kr(Math.round(stats.expense))}
                      </Text>
                    </View>
                    <View style={S.statsLegendItem}>
                      <View
                        style={[
                          S.personDot,
                          { backgroundColor: C.savingBlue },
                        ]}
                      />
                      <Text style={S.statsLegendText}>
                        {tr("Sparing", "Savings")}{" "}
                        {kr(Math.round(stats.saving))}
                      </Text>
                    </View>
                    <View style={S.statsLegendItem}>
                      <View
                        style={[S.personDot, { backgroundColor: C.green }]}
                      />
                      <Text style={S.statsLegendText}>
                        {tr("Til overs", "Left over")}{" "}
                        {kr(Math.round(stats.left))}
                      </Text>
                    </View>
                  </View>
                </>
              ) : null}
              <Text style={S.statsSentence}>{stats.incomeSentence}</Text>
            </View>

            {/* Kort 2: Hvor går pengene? */}
            <View style={S.statsCard}>
              <Text style={S.greenKicker}>
                {tr("KATEGORIER", "CATEGORIES")}
              </Text>
              <View style={S.statsCardHeadRow}>
                <Text style={S.statsCardTitle}>
                  {tr("Hvor går pengene?", "Where does your money go?")}
                </Text>
                <Text style={S.statsCardTotal}>
                  {kr(Math.round(stats.expense))}
                  {unit}
                </Text>
              </View>

              {stats.categories.length === 0 ? (
                <Text style={S.aboutText}>
                  {tr(
                    "Ingen utgifter registrert for dette valget ennå.",
                    "No expenses recorded for this selection yet.",
                  )}
                </Text>
              ) : (
                <>
                  <View style={S.stackedBar}>
                    {topCategoriesForBar.map((cat) => (
                      <View
                        key={cat.name}
                        style={[
                          S.stackedBarSeg,
                          {
                            flex: Math.max(1, cat.amount),
                            backgroundColor: cat.color,
                          },
                        ]}
                      />
                    ))}
                    {otherAmount > 0 ? (
                      <View
                        style={[
                          S.stackedBarSeg,
                          {
                            flex: Math.max(1, otherAmount),
                            backgroundColor: C.muted,
                          },
                        ]}
                      />
                    ) : null}
                  </View>

                  <View style={S.statsList}>
                    {visibleCategories.map((cat) => (
                      <View key={cat.name} style={S.statsCatRow}>
                        <View style={S.statsCatTop}>
                          <View style={S.statsCatLeft}>
                            <View
                              style={[
                                S.personDot,
                                { backgroundColor: cat.color },
                              ]}
                            />
                            <Text style={S.statsRowName}>
                              {trCat(cat.name)}
                            </Text>
                          </View>
                          <Text style={S.statsRowValue}>
                            {kr(Math.round(cat.amount))} • {fmtPct(cat.pct)}
                          </Text>
                        </View>
                        <View style={S.statsMiniTrack}>
                          <View
                            style={[
                              S.statsMiniFill,
                              {
                                width: `${Math.min(100, Math.max(2, cat.pct))}%`,
                                backgroundColor: cat.color,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    ))}
                  </View>

                  {stats.categories.length > 5 ? (
                    <Pressable
                      onPress={() => {
                        LayoutAnimation.configureNext(
                          LayoutAnimation.Presets.easeInEaseOut,
                        );
                        setShowAllCategories((v) => !v);
                      }}
                      style={S.statsMoreLink}
                    >
                      <Text style={S.statsMoreLinkText}>
                        {showAllCategories
                          ? tr("Vis færre kategorier", "Show fewer categories")
                          : tr(
                              `Vis alle (${stats.categories.length})`,
                              `Show all (${stats.categories.length})`,
                            )}
                      </Text>
                      <Ionicons
                        name={showAllCategories ? "chevron-up" : "chevron-down"}
                        size={15}
                        color={C.green}
                      />
                    </Pressable>
                  ) : null}
                </>
              )}
            </View>

            {/* Kort 3: Fordeling per person (kun når personer er lagt til og filter === "all") */}
            {data.people.length > 0 && personFilter === "all" ? (
              <View style={S.statsCard}>
                <Text style={S.greenKicker}>HUSHOLDNING</Text>
                <Text style={S.statsCardTitle}>Fordeling per person</Text>
                {stats.peopleBreakdown.length === 0 ? (
                  <Text style={S.aboutText}>
                    Ingen utgifter å fordele ennå.
                  </Text>
                ) : (
                  <View style={S.statsList}>
                    {stats.peopleBreakdown.map((person) => {
                      const isExpanded = expandedPersonId === person.id;
                      const showAllItems = expandedPersonAll === person.id;
                      const itemsToShow = showAllItems
                        ? person.expenseItems
                        : person.expenseItems.slice(0, 4);
                      const barPct = Math.round(
                        (person.totalExpense / maxPersonExpense) * 100,
                      );
                      return (
                        <View key={person.id} style={S.statsPersonBlock}>
                          <Pressable
                            onPress={() =>
                              setExpandedPersonId(isExpanded ? null : person.id)
                            }
                            accessibilityRole="button"
                            accessibilityState={{ expanded: isExpanded }}
                            style={S.statsPersonHeader}
                          >
                            <View style={S.statsCatTop}>
                              <View style={S.statsCatLeft}>
                                <View
                                  style={[
                                    S.personDot,
                                    { backgroundColor: person.color },
                                  ]}
                                />
                                <Text style={S.statsRowName}>
                                  {person.name}
                                </Text>
                              </View>
                              <View style={S.statsPersonRight}>
                                <Text style={S.statsRowValue}>
                                  {kr(Math.round(person.totalExpense))}
                                  {unit}
                                </Text>
                                <Ionicons
                                  name={
                                    isExpanded ? "chevron-up" : "chevron-down"
                                  }
                                  size={16}
                                  color={C.green}
                                />
                              </View>
                            </View>
                            <View style={S.statsMiniTrack}>
                              <View
                                style={[
                                  S.statsMiniFill,
                                  {
                                    width: `${Math.min(100, Math.max(2, barPct))}%`,
                                    backgroundColor: person.color,
                                  },
                                ]}
                              />
                            </View>
                            <Text style={S.statsPersonMeta}>
                              {countText(person.itemCount, "post", "poster")}
                              {person.sharedItemCount > 0
                                ? ` • inkl. ${person.sharedItemCount} delt`
                                : ""}
                              {person.totalIncome > 0
                                ? ` • Inntekt: ${kr(Math.round(person.totalIncome))}`
                                : ""}
                            </Text>
                          </Pressable>

                          {isExpanded ? (
                            <View style={S.statsPersonDetail}>
                              {!person.isShared && person.sharedExpense > 0 ? (
                                <Text style={S.statsSplitSummary}>
                                  Eget: {kr(Math.round(person.directExpense))} •
                                  Andel av delt:{" "}
                                  {kr(Math.round(person.sharedExpense))}
                                </Text>
                              ) : null}
                              {itemsToShow.map((item) => (
                                <View
                                  key={item.id}
                                  style={S.statsDetailItemRow}
                                >
                                  <View style={S.flex}>
                                    <Text style={S.statsDetailItemName}>
                                      {item.name}
                                    </Text>
                                    <Text style={S.statsDetailItemSub}>
                                      {item.category}
                                      {item.isSharedSplit
                                        ? ` • ${item.share} % av ${kr(Math.round(item.fullAmount))}`
                                        : ""}
                                    </Text>
                                  </View>
                                  <Text style={S.statsDetailItemAmount}>
                                    {kr(Math.round(item.amount))}
                                  </Text>
                                </View>
                              ))}
                              {person.expenseItems.length > 4 ? (
                                <Pressable
                                  onPress={() =>
                                    setExpandedPersonAll(
                                      showAllItems ? null : person.id,
                                    )
                                  }
                                  style={S.statsMoreLink}
                                >
                                  <Text style={S.statsMoreLinkText}>
                                    {showAllItems
                                      ? "Vis færre"
                                      : `Vis alle (${person.expenseItems.length})`}
                                  </Text>
                                </Pressable>
                              ) : null}
                            </View>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            ) : null}

            {/* Kort 4: Løpende avtaler & mulige duplikater */}
            <View style={S.statsCard}>
              <Text style={S.greenKicker}>FAST FORPLIKTELSE</Text>
              <Text style={S.statsCardTitle}>
                Løpende avtaler & duplikater
              </Text>
              <Text style={S.statsSentence}>
                Forsikringer og abonnement utgjør{" "}
                <Text style={S.statsBold}>
                  {kr(Math.round(stats.recurringMonthlyTotal))}/mnd
                </Text>{" "}
                ({kr(Math.round(stats.recurringAnnualTotal))}/år).
              </Text>

              {stats.duplicates.length > 0 ? (
                <View style={S.statsDupList}>
                  {stats.duplicates.map((dup) => {
                    const isOpen = expandedDupKey === dup.key;
                    return (
                      <View key={dup.key} style={S.statsDupBox}>
                        <Pressable
                          onPress={() =>
                            setExpandedDupKey(isOpen ? null : dup.key)
                          }
                          accessibilityRole="button"
                          style={S.statsCatTop}
                        >
                          <View style={S.statsCatLeft}>
                            <Ionicons
                              name="copy-outline"
                              size={17}
                              color={C.amber}
                            />
                            <Text style={S.statsDupTitle}>
                              {dup.count}× {dup.displayName}
                            </Text>
                          </View>
                          <View style={S.statsPersonRight}>
                            <Text style={S.statsDupAmount}>
                              {kr(Math.round(dup.monthlyTotal))}/mnd
                            </Text>
                            <Ionicons
                              name={isOpen ? "chevron-up" : "chevron-down"}
                              size={15}
                              color={C.amber}
                            />
                          </View>
                        </Pressable>
                        <Text style={S.statsDupSub}>
                          {kr(Math.round(dup.annualTotal))}/år • Sjekk om et
                          familieabonnement lønner seg.
                        </Text>
                        {isOpen ? (
                          <View style={S.statsDupItems}>
                            {dup.items.map((item) => (
                              <View key={item.id} style={S.statsDetailItemRow}>
                                <Text style={S.statsDetailItemName}>
                                  {item.name} ({item.ownerLabel})
                                </Text>
                                <Text style={S.statsDetailItemAmount}>
                                  {kr(Math.round(item.monthly))}/mnd
                                </Text>
                              </View>
                            ))}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ) : stats.topRecurring.length > 0 ? (
                <View style={S.statsList}>
                  <Text style={S.statsSubhead}>Dyreste faste avtaler</Text>
                  {stats.topRecurring.map((item) => (
                    <View key={item.id} style={S.statsDetailItemRow}>
                      <View style={S.flex}>
                        <Text style={S.statsDetailItemName}>{item.name}</Text>
                        <Text style={S.statsDetailItemSub}>
                          {item.kind === "insurance"
                            ? "Forsikring"
                            : "Abonnement"}
                          {data.people.length > 0
                            ? ` • ${item.ownerLabel}`
                            : ""}
                        </Text>
                      </View>
                      <Text style={S.statsDetailItemAmount}>
                        {kr(Math.round(annual ? item.annual : item.monthly))}
                        {unit}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            {data.people.length === 0 ? (
              <Pressable
                onPress={() => {
                  close();
                  onOpenPeople();
                }}
                accessibilityRole="button"
                style={S.statsPeopleHint}
              >
                <Ionicons name="people-outline" size={17} color={C.green} />
                <Text style={S.statsPeopleHintText}>
                  Deler du økonomi? Legg til personer for å se fordeling per
                  person.
                </Text>
                <Ionicons name="chevron-forward" size={16} color={C.green} />
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
