import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import {
  MODAL_SUPPORTED_ORIENTATIONS,
  useResponsiveLayout,
} from "../hooks/useResponsiveLayout";
import { Ionicons } from "@expo/vector-icons";
import type { AppData, Person, PersonFilter } from "../domain/types";
import {
  computeStatistics,
  isAllPersonFilter,
  sanitizePersonFilter,
} from "../domain/statisticsEngine";
import {
  formatRenewalCountdown,
  getUpcomingRenewals,
} from "../domain/renewalsEngine";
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
  initialPersonFilter = "all",
  onOpenPeople,
  onReorderPeople,
}: {
  visible: boolean;
  close: () => void;
  data: AppData;
  monthKey: string;
  onChangeMonth: (next: string) => void;
  annual: boolean;
  togglePeriod: () => void;
  initialPersonFilter?: PersonFilter;
  onOpenPeople: () => void;
  onReorderPeople?: (nextPeople: Person[]) => void;
}) {
  const { insets, modalHorizontalInsets, wideSheetContainerStyle } =
    useResponsiveLayout();
  const { tr, trCat, locale, isBusiness } = useI18n();
  const [personFilter, setPersonFilter] = useState<PersonFilter>("all");
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [expandedPersonId, setExpandedPersonId] = useState<string | null>(null);
  const [expandedPersonAll, setExpandedPersonAll] = useState<string | null>(
    null,
  );
  const [expandedDupKey, setExpandedDupKey] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setPersonFilter(
        data.people.length === 0 ? "all" : initialPersonFilter,
      );
    } else {
      setShowAllCategories(false);
      setExpandedPersonId(null);
      setExpandedPersonAll(null);
      setExpandedDupKey(null);
    }
  }, [visible, initialPersonFilter, data.people.length]);

  useEffect(() => {
    const validIds = new Set(data.people.map((p) => p.id));
    const sanitized = sanitizePersonFilter(personFilter, validIds);
    if (JSON.stringify(sanitized) !== JSON.stringify(personFilter)) {
      setPersonFilter(sanitized);
    }
  }, [data.people, personFilter]);

  const stats = useMemo(
    () => computeStatistics(data, monthKey, annual, personFilter),
    [data, monthKey, annual, personFilter],
  );
  const upcomingRenewals = useMemo(
    () => getUpcomingRenewals(data, new Date(), personFilter, locale),
    [data, personFilter, locale],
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
  const hasDebtSplit = stats.debtPrincipal > 0 || stats.debtInterest > 0;
  const barExpenseFlex = Math.max(0, Math.min(100, stats.expensePct));
  const barOperatingFlex = Math.max(0, Math.min(100, stats.operatingExpensePct));
  const barInterestFlex = Math.max(
    0,
    Math.min(100, stats.interestPct + stats.unsplitDebtPct),
  );
  const barPrincipalFlex = Math.max(0, Math.min(100, stats.principalPct));
  const barSavingFlex = Math.max(
    0,
    Math.min(100 - barExpenseFlex, stats.savingPct),
  );
  const barLeftFlex = Math.max(0, 100 - barExpenseFlex - barSavingFlex);

  const debtInterestAndUnsplit = stats.debtInterest + stats.debtUnsplit;
  const debtInterestSharePct =
    stats.debtTotal > 0
      ? Math.round((debtInterestAndUnsplit / stats.debtTotal) * 100)
      : 0;
  const debtPrincipalSharePct =
    stats.debtTotal > 0 ? Math.max(0, 100 - debtInterestSharePct) : 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      onRequestClose={close}
    >
      <View
        style={[
          S.aboutRoot,
          modalHorizontalInsets,
          { paddingTop: insets.top + 12 },
        ]}
      >
        <Pressable style={S.backdrop} onPress={close} />
        <View
          style={[
            S.statsSheet,
            wideSheetContainerStyle,
            { paddingBottom: Math.max(24, insets.bottom + 12) },
          ]}
        >
          <SheetHandle />
          <View style={[S.modalHead, { alignItems: "center" }]}>
            <View style={S.statsHeadLeft}>
              <Text style={S.modalTitle}>
                {tr("Statistikk", "Statistics")}
              </Text>
              <PeriodControl
                annual={annual}
                toggle={togglePeriod}
                variant="header"
              />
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
              inModal
            />

            <PersonFilterBar
              people={data.people}
              value={personFilter}
              onChange={setPersonFilter}
              onReorderPeople={onReorderPeople}
            />

            {/* Kort 1: Slik fordeles inntekten / omsetningen */}
            <View style={S.statsCard}>
              <Text style={S.greenKicker}>
                {isBusiness
                  ? tr("RESULTATFORDELING", "REVENUE SPLIT")
                  : tr("OVERSIKT", "OVERVIEW")}
              </Text>
              <Text style={S.statsCardTitle}>
                {isBusiness
                  ? tr("Slik fordeles omsetningen", "How revenue is distributed")
                  : tr("Slik fordeles inntekten", "How your income is split")}
              </Text>
              {showIncomeBar ? (
                <>
                  <View style={S.stackedBar}>
                    {hasDebtSplit ? (
                      <>
                        {barOperatingFlex > 0 ? (
                          <View
                            style={[
                              S.stackedBarSeg,
                              {
                                flex: barOperatingFlex,
                                backgroundColor: C.red,
                              },
                            ]}
                          />
                        ) : null}
                        {barInterestFlex > 0 ? (
                          <View
                            style={[
                              S.stackedBarSeg,
                              {
                                flex: barInterestFlex,
                                backgroundColor: C.amber,
                              },
                            ]}
                          />
                        ) : null}
                        {barPrincipalFlex > 0 ? (
                          <View
                            style={[
                              S.stackedBarSeg,
                              {
                                flex: barPrincipalFlex,
                                backgroundColor: C.green,
                              },
                            ]}
                          />
                        ) : null}
                      </>
                    ) : barExpenseFlex > 0 ? (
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
                            backgroundColor: hasDebtSplit ? C.dark : C.green,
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
                        {isBusiness
                          ? tr("Drift", "Costs")
                          : tr("Utgifter", "Expenses")}{" "}
                        {kr(
                          Math.round(
                            hasDebtSplit ? stats.operatingExpense : stats.expense,
                          ),
                        )}
                      </Text>
                    </View>
                    {hasDebtSplit && debtInterestAndUnsplit > 0 ? (
                      <View style={S.statsLegendItem}>
                        <View
                          style={[S.personDot, { backgroundColor: C.amber }]}
                        />
                        <Text style={S.statsLegendText}>
                          {tr("Renteutgift", "Interest")}{" "}
                          {kr(Math.round(debtInterestAndUnsplit))}
                        </Text>
                      </View>
                    ) : null}
                    {hasDebtSplit && stats.debtPrincipal > 0 ? (
                      <View style={S.statsLegendItem}>
                        <View
                          style={[S.personDot, { backgroundColor: C.green }]}
                        />
                        <Text style={S.statsLegendText}>
                          {tr("Til formue", "To wealth")}{" "}
                          {kr(Math.round(stats.debtPrincipal))}
                        </Text>
                      </View>
                    ) : null}
                    <View style={S.statsLegendItem}>
                      <View
                        style={[
                          S.personDot,
                          { backgroundColor: C.savingBlue },
                        ]}
                      />
                      <Text style={S.statsLegendText}>
                        {isBusiness
                          ? tr("Avsetninger", "Reserves")
                          : tr("Egenkapital", "Equity")}{" "}
                        {kr(Math.round(stats.saving))}
                      </Text>
                    </View>
                    <View style={S.statsLegendItem}>
                      <View
                        style={[
                          S.personDot,
                          { backgroundColor: hasDebtSplit ? C.dark : C.green },
                        ]}
                      />
                      <Text style={S.statsLegendText}>
                        {isBusiness
                          ? tr("Overskudd", "Surplus")
                          : tr("Til overs", "Left over")}{" "}
                        {kr(Math.round(stats.left))}
                      </Text>
                    </View>
                  </View>
                </>
              ) : null}
              <Text style={S.statsSentence}>{stats.incomeSentence}</Text>
            </View>

            {/* Kort 1b: Lån og gjeld — renteutgift vs. til formue */}
            {stats.debtTotal > 0 ? (
              <View style={S.statsCard}>
                <Text style={S.greenKicker}>
                  {tr("LÅN OG GJELD", "LOANS & DEBT")}
                </Text>
                <View style={S.statsCardHeadRow}>
                  <Text style={S.statsCardTitle}>
                    {tr("Renteutgift og formue", "Interest & wealth")}
                  </Text>
                  <Text style={S.statsCardTotal}>
                    {kr(Math.round(stats.debtTotal))}
                    {unit}
                  </Text>
                </View>

                <View style={S.stackedBar}>
                  {debtInterestAndUnsplit > 0 ? (
                    <View
                      style={[
                        S.stackedBarSeg,
                        {
                          flex: Math.max(1, debtInterestAndUnsplit),
                          backgroundColor: C.amber,
                        },
                      ]}
                    />
                  ) : null}
                  {stats.debtPrincipal > 0 ? (
                    <View
                      style={[
                        S.stackedBarSeg,
                        {
                          flex: Math.max(1, stats.debtPrincipal),
                          backgroundColor: C.green,
                        },
                      ]}
                    />
                  ) : null}
                </View>

                <View style={S.statsList}>
                  <View style={S.statsCatRow}>
                    <View style={S.statsCatTop}>
                      <View style={S.statsCatLeft}>
                        <View
                          style={[S.personDot, { backgroundColor: C.amber }]}
                        />
                        <Text style={S.statsRowName}>
                          {stats.debtInterest > 0
                            ? tr("Renteutgift (kostnad)", "Interest (cost)")
                            : tr("Ufordelt gjeld", "Unsplit debt")}
                        </Text>
                      </View>
                      <Text style={S.statsRowValue}>
                        {kr(Math.round(debtInterestAndUnsplit))} •{" "}
                        {fmtPct(debtInterestSharePct, locale)}
                      </Text>
                    </View>
                  </View>

                  <View style={S.statsCatRow}>
                    <View style={S.statsCatTop}>
                      <View style={S.statsCatLeft}>
                        <View
                          style={[S.personDot, { backgroundColor: C.green }]}
                        />
                        <Text style={S.statsRowName}>
                          {tr("Til formue (avdrag)", "To wealth (principal)")}
                        </Text>
                      </View>
                      <Text style={S.statsRowValue}>
                        {kr(Math.round(stats.debtPrincipal))} •{" "}
                        {fmtPct(debtPrincipalSharePct, locale)}
                      </Text>
                    </View>
                  </View>
                </View>

                <Text style={S.statsSentence}>
                  {stats.debtPrincipal > 0
                    ? tr(
                        "Renteutgift regnes som kostnad. Avdrag reduserer gjeld og bygger formue, adskilt fra egenkapital til bruk i sparing.",
                        "Interest counts as a cost. Principal reduces debt and builds net worth, separate from usable equity in savings.",
                      )
                    : tr(
                        "Fordel renter og avdrag på lånepostene i Budsjett for å skille renteutgift fra formuesbygging.",
                        "Split interest and principal on your loans in Budget to separate interest cost from wealth building.",
                      )}
                </Text>
              </View>
            ) : null}

            {/* Kort 2: Hvor går pengene? / Kostnadsdrivere */}
            <View style={S.statsCard}>
              <Text style={S.greenKicker}>
                {isBusiness
                  ? tr("KOSTNADSGRUPPER", "COST CATEGORIES")
                  : tr("KATEGORIER", "CATEGORIES")}
              </Text>
              <View style={S.statsCardHeadRow}>
                <Text style={S.statsCardTitle}>
                  {isBusiness
                    ? tr("Kostnadsdrivere", "Cost drivers")
                    : tr("Hvor går pengene?", "Where does your money go?")}
                </Text>
                <Text style={S.statsCardTotal}>
                  {kr(Math.round(stats.expense))}
                  {unit}
                </Text>
              </View>

              {stats.categories.length === 0 ? (
                <Text style={S.aboutText}>
                  {isBusiness
                    ? tr(
                        "Ingen driftskostnader registrert for dette valget ennå.",
                        "No operating costs recorded for this selection yet.",
                      )
                    : tr(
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
                        setShowAllCategories((v) => !v);
                      }}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        S.statsMoreLink,
                        pressed && S.pressedSubtle,
                      ]}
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

            {/* Kort 3: Fordeling per person / avdeling (kun når personer/avdelinger er lagt til og filter === "all") */}
            {data.people.length > 0 && isAllPersonFilter(personFilter) ? (() => {
              const hasDepts = data.people.some((p) => p.kind === "department");
              const hasPersons = data.people.some((p) => p.kind !== "department");
              const breakdownTitle =
                hasDepts && hasPersons
                  ? tr(
                      "Fordeling per person og avdeling",
                      "Breakdown by person & department",
                    )
                  : hasDepts
                    ? tr("Fordeling per avdeling", "Breakdown by department")
                    : tr("Fordeling per person", "Breakdown by person");
              return (
              <View style={S.statsCard}>
                <Text style={S.greenKicker}>
                  {tr("FORDELING", "BREAKDOWN")}
                </Text>
                <Text style={S.statsCardTitle}>
                  {breakdownTitle}
                </Text>
                {stats.peopleBreakdown.length === 0 ? (
                  <Text style={S.aboutText}>
                    {tr(
                      "Ingen utgifter å fordele ennå.",
                      "No expenses to split yet.",
                    )}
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
                            style={({ pressed }) => [
                              S.statsPersonHeader,
                              pressed && S.pressedSubtle,
                            ]}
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
                                  {person.isShared
                                    ? tr("Felles", "Shared")
                                    : person.name}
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
                              {countText(
                                person.itemCount,
                                tr("post", "item"),
                                tr("poster", "items"),
                              )}
                              {person.sharedItemCount > 0
                                ? tr(
                                    ` • inkl. ${person.sharedItemCount} delt`,
                                    ` • incl. ${person.sharedItemCount} split`,
                                  )
                                : ""}
                              {person.totalIncome > 0
                                ? ` • ${tr("Inntekt", "Income")}: ${kr(Math.round(person.totalIncome))}`
                                : ""}
                            </Text>
                          </Pressable>

                          {isExpanded ? (
                            <View style={S.statsPersonDetail}>
                              {!person.isShared && person.sharedExpense > 0 ? (
                                <Text style={S.statsSplitSummary}>
                                  {tr("Eget", "Own")}:{" "}
                                  {kr(Math.round(person.directExpense))} •{" "}
                                  {tr("Andel av delt", "Share of split")}:{" "}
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
                                      {trCat(item.name)}
                                    </Text>
                                    <Text style={S.statsDetailItemSub}>
                                      {trCat(item.category)}
                                      {item.isSharedSplit
                                        ? ` • ${fmtPct(item.share)} ${tr("av", "of")} ${kr(Math.round(item.fullAmount))}`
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
                                  accessibilityRole="button"
                                  style={({ pressed }) => [
                                    S.statsMoreLink,
                                    pressed && S.pressedSubtle,
                                  ]}
                                >
                                  <Text style={S.statsMoreLinkText}>
                                    {showAllItems
                                      ? tr("Vis færre", "Show fewer")
                                      : tr(
                                          `Vis alle (${person.expenseItems.length})`,
                                          `Show all (${person.expenseItems.length})`,
                                        )}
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
              );
            })() : null}

            {/* Kort 4: Løpende avtaler */}
            <View style={S.statsCard}>
              <Text style={S.greenKicker}>
                {isBusiness
                  ? tr("AVTALER OG LISENSER", "AGREEMENTS & LICENSES")
                  : tr("FAST FORPLIKTELSE", "RECURRING COMMITMENTS")}
              </Text>
              <Text style={S.statsCardTitle}>
                {isBusiness
                  ? tr("Programvare og forsikringer", "Software & insurance")
                  : tr("Løpende avtaler", "Recurring plans")}
              </Text>
              <Text style={S.statsSentence}>
                {isBusiness
                  ? tr(
                      "Programvare, faste tjenester og bedriftsforsikringer utgjør ",
                      "Software, recurring services, and business insurance total ",
                    )
                  : tr(
                      "Forsikringer og abonnement utgjør ",
                      "Insurance and subscriptions total ",
                    )}
                <Text style={S.statsBold}>
                  {kr(Math.round(stats.recurringMonthlyTotal))}/
                  {tr("mnd", "mo")}
                </Text>{" "}
                ({kr(Math.round(stats.recurringAnnualTotal))}/
                {tr("år", "yr")}).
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
                          accessibilityState={{ expanded: isOpen }}
                          style={({ pressed }) => [
                            S.statsCatTop,
                            pressed && S.pressedSubtle,
                          ]}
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
                              {kr(Math.round(dup.monthlyTotal))}/
                              {tr("mnd", "mo")}
                            </Text>
                            <Ionicons
                              name={isOpen ? "chevron-up" : "chevron-down"}
                              size={15}
                              color={C.amber}
                            />
                          </View>
                        </Pressable>
                        <Text style={S.statsDupSub}>
                          {kr(Math.round(dup.annualTotal))}/{tr("år", "yr")} •{" "}
                          {isBusiness
                            ? tr(
                                "Sjekk om lisensene kan samles på én felles avtale.",
                                "Check if seats can be consolidated into one plan.",
                              )
                            : tr(
                                "Vurder om et delt abonnement passer bedre.",
                                "Consider whether a shared plan fits better.",
                              )}
                        </Text>
                        {isOpen ? (
                          <View style={S.statsDupItems}>
                            {dup.items.map((item) => (
                              <View key={item.id} style={S.statsDetailItemRow}>
                                <Text style={S.statsDetailItemName}>
                                  {trCat(item.name)} ({item.ownerLabel})
                                </Text>
                                <Text style={S.statsDetailItemAmount}>
                                  {kr(Math.round(item.monthly))}/
                                  {tr("mnd", "mo")}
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
                  <Text style={S.statsSubhead}>
                    {tr("Dyreste faste avtaler", "Largest recurring plans")}
                  </Text>
                  {stats.topRecurring.map((item) => (
                    <View key={item.id} style={S.statsDetailItemRow}>
                      <View style={S.flex}>
                        <Text style={S.statsDetailItemName}>
                          {trCat(item.name)}
                        </Text>
                        <Text style={S.statsDetailItemSub}>
                          {item.kind === "insurance"
                            ? tr("Forsikring", "Insurance")
                            : isBusiness
                              ? tr("Programvare / avtale", "Software / service")
                              : tr("Abonnement", "Subscription")}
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

              {upcomingRenewals.length > 0 ? (
                <View style={S.statsList}>
                  <Text style={S.statsSubhead}>
                    {tr("Kommende fornyelser", "Upcoming renewals")}
                  </Text>
                  {upcomingRenewals.slice(0, 6).map((item) => (
                    <View key={item.id} style={S.statsDetailItemRow}>
                      <View style={S.flex}>
                        <Text style={S.statsDetailItemName}>
                          {trCat(item.name)}
                        </Text>
                        <Text style={S.statsDetailItemSub}>
                          {item.dateText} •{" "}
                          {formatRenewalCountdown(item.daysUntil, locale)}
                          {item.provider ? ` • ${item.provider}` : ""}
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
                  if (Platform.OS === "ios") {
                    setTimeout(onOpenPeople, 180);
                  } else {
                    onOpenPeople();
                  }
                }}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.statsPeopleHint,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Ionicons
                  name={isBusiness ? "briefcase-outline" : "people-outline"}
                  size={17}
                  color={C.green}
                />
                <Text style={S.statsPeopleHintText}>
                  {isBusiness
                    ? tr(
                        "Har bedriften flere avdelinger eller prosjekter? Legg til under Budsjetter for å se kostnadsfordeling.",
                        "Tracking multiple departments or projects? Add them under Budgets to see a cost breakdown.",
                      )
                    : tr(
                        "Deler du økonomi eller har flere avdelinger? Legg til under Budsjetter for å se fordeling.",
                        "Sharing finances or tracking departments? Add them under Budgets to see a breakdown.",
                      )}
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
