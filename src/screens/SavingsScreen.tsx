import { useEffect, useMemo, useState } from "react";
import {
  ImageBackground,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  Goal,
  GoalCategory,
  ItemGroup,
  Person,
  PersonFilter,
  SortMode,
} from "../domain/types";
import { calculateGoalMetrics } from "../domain/budgetEngine";
import {
  dateText,
  durationText,
  fmtPct,
  groupDigits,
  kr,
  num,
} from "../domain/formatters";
import {
  SAVINGS_BENCHMARK_SOURCES,
  buildCombinedSavingsHistory,
  calculateSavingsSuggestions,
  calculateSurplusAllocationPlan,
  classifyGoalStatus,
  computeBalanceTrend,
  getGoalProgressColors,
  sortBalanceHistory,
} from "../domain/savingsHistoryEngine";
import { GOAL_CATEGORIES, goalIcon } from "../domain/catalogs";
import {
  buildDisplayEntries,
  buildMergedGroupDraft,
  type DragEntryMeta,
} from "../domain/groupingEngine";
import { formatSplitsSummary } from "../domain/peopleEngine";
import {
  formatFilteredShareHint,
  getBudgetShareForPerson,
  getPersonSortKey,
  getSelectedFilterIds,
  isSharedItem,
} from "../domain/statisticsEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import {
  EmptyState,
  Progress,
  Section,
  SortControl,
  Summary,
  Trash,
} from "../components/Common";
import {
  DraggableEntryItem,
  useDraggableEntries,
} from "../components/DraggableEntryList";
import { FormDateField } from "../components/forms/FormDateField";
import { GroupLinkModal } from "../components/GroupLinkModal";
import {
  LinkedGroupCard,
  type OrganizationProps,
} from "../components/LinkedGroupCard";
import { SavingsHistoryChart } from "../components/SavingsHistoryChart";

const QUICK_DEPOSIT_PRESETS = [500, 1000, 2500, 5000];
const BUSINESS_DEPOSIT_PRESETS = [5000, 10000, 25000, 50000];
const SURPLUS_FRACTION_OPTIONS = [
  { value: 0.5, label: "50 %" },
  { value: 0.75, label: "75 %" },
  { value: 1, label: "100 %" },
] as const;

type SavingsViewFilter = "all" | "active" | "holdings";

export function SavingsScreen({
  annual,
  personFilter,
  onResetPersonFilter,
  goals,
  people,
  monthlyOperatingExpense = 0,
  monthlySurplus = 0,
  organization,
  add,
  del,
  edit,
  update,
  onSetMonthly,
  onRecordBalance,
  onDeleteBalanceSnapshot,
}: {
  annual: boolean;
  personFilter: PersonFilter;
  onResetPersonFilter: () => void;
  goals: Goal[];
  people: Person[];
  monthlyOperatingExpense?: number;
  monthlySurplus?: number;
  organization: OrganizationProps;
  add: () => void;
  del: (id: string, title: string) => void;
  edit: (id: string) => void;
  update: (id: string, amount: number) => void;
  onSetMonthly?: (id: string, monthly: number) => void;
  onRecordBalance?: (id: string, amount: number, date: string) => void;
  onDeleteBalanceSnapshot?: (goalId: string, snapshotId: string) => void;
}) {
  const { tr, trCat, trGoalCat, locale, isBusiness } = useI18n();
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [showCombinedChart, setShowCombinedChart] = useState(false);
  const [showAllocationGuide, setShowAllocationGuide] = useState(false);
  const [showBenchmarkSources, setShowBenchmarkSources] = useState(false);
  const [surplusFraction, setSurplusFraction] = useState<number>(0.75);
  const [viewFilter, setViewFilter] = useState<SavingsViewFilter>("all");
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ItemGroup | null>(null);

  const sort: SortMode = organization.sortPreferences?.goal ?? "cost-desc";

  useEffect(() => {
    if (people.length === 0 && sort === "person-asc") {
      organization.onChangeSort("goal", "cost-desc");
    }
  }, [people.length, sort]);

  const validPersonIds = useMemo(
    () => new Set(people.map((p) => p.id)),
    [people],
  );

  const filteredGoals = useMemo(
    () =>
      goals
        .map((goal) => ({
          goal,
          share: getBudgetShareForPerson(
            goal.splits,
            personFilter,
            validPersonIds,
          ),
        }))
        .filter((x) => x.share > 0),
    [goals, personFilter, validPersonIds],
  );

  const activeBucketCount = useMemo(
    () =>
      filteredGoals.filter(({ goal }) => {
        const st = classifyGoalStatus(goal);
        return st === "active" || st === "paused";
      }).length,
    [filteredGoals],
  );
  const holdingsBucketCount = useMemo(
    () =>
      filteredGoals.filter(({ goal }) => {
        const st = classifyGoalStatus(goal);
        return st === "holding" || st === "completed";
      }).length,
    [filteredGoals],
  );
  const showViewFilterBar =
    !isBusiness && activeBucketCount > 0 && holdingsBucketCount > 0;

  useEffect(() => {
    if (!showViewFilterBar && viewFilter !== "all") {
      setViewFilter("all");
    }
  }, [showViewFilterBar, viewFilter]);

  const visibleGoals = useMemo(() => {
    if (!showViewFilterBar || viewFilter === "all") return filteredGoals;
    return filteredGoals.filter(({ goal }) => {
      const st = classifyGoalStatus(goal);
      if (viewFilter === "active") return st === "active" || st === "paused";
      return st === "holding" || st === "completed";
    });
  }, [filteredGoals, showViewFilterBar, viewFilter]);

  const mult = annual ? 12 : 1;

  const displayEntries = useMemo(
    () =>
      buildDisplayEntries({
        items: visibleGoals,
        groups: organization.itemGroups,
        scope: "goal",
        sort,
        customOrder: organization.customSortOrders?.goal,
        getId: (x) => x.goal.id,
        getValue: (x) => x.goal.monthly * (x.share / 100),
        getCategory: (x) => trGoalCat(x.goal.category),
        getPerson: (x) => getPersonSortKey(x.goal.splits, people),
        locale,
      }),
    [
      visibleGoals,
      organization.itemGroups,
      organization.customSortOrders?.goal,
      sort,
      people,
      locale,
      trGoalCat,
    ],
  );

  const entryKeys = useMemo(
    () => displayEntries.map((e) => e.key),
    [displayEntries],
  );

  const groupNameByItemId = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of organization.itemGroups || []) {
      if (g.scope !== "goal") continue;
      for (const id of g.itemIds) map.set(id, g.name);
    }
    return map;
  }, [organization.itemGroups]);

  const linkCandidates = useMemo(
    () =>
      filteredGoals.map(({ goal: g, share }) => ({
        id: g.id,
        title: trCat(g.name),
        subtitle: trGoalCat(g.category),
        amount: g.monthly * (share / 100) * mult,
        existingGroupName: groupNameByItemId.get(g.id),
      })),
    [filteredGoals, mult, trCat, trGoalCat, groupNameByItemId],
  );

  const handleSortChange = (nextMode: SortMode) => {
    organization.onChangeSort(
      "goal",
      nextMode,
      nextMode === "custom" ? entryKeys : undefined,
    );
  };

  const groups = useMemo(
    () =>
      [...GOAL_CATEGORIES].sort((a, b) =>
        sort === "category-desc"
          ? trGoalCat(b).localeCompare(
              trGoalCat(a),
              locale === "en" ? "en" : "nb",
            )
          : trGoalCat(a).localeCompare(
              trGoalCat(b),
              locale === "en" ? "en" : "nb",
            ),
      ),
    [sort, trGoalCat, locale],
  );

  const sortGoalList = (
    list: { goal: Goal; share: number }[],
  ): { goal: Goal; share: number }[] =>
    [...list].sort((a, b) => {
      if (sort === "person-asc") {
        return (
          getPersonSortKey(a.goal.splits, people).localeCompare(
            getPersonSortKey(b.goal.splits, people),
            locale === "en" ? "en" : "nb",
          ) || b.goal.monthly - a.goal.monthly
        );
      }
      return sort === "cost-asc"
        ? a.goal.monthly * (a.share / 100) -
            b.goal.monthly * (b.share / 100) ||
            a.goal.saved - b.goal.saved
        : b.goal.monthly * (b.share / 100) -
            a.goal.monthly * (a.share / 100) ||
            b.goal.saved - a.goal.saved;
    });

  const hasGoalGroups = useMemo(
    () => displayEntries.some((e) => e.kind === "group"),
    [displayEntries],
  );
  const groupByCategory =
    !hasGoalGroups && (sort === "category-asc" || sort === "category-desc");

  const categorizedSections = useMemo(() => {
    if (!groupByCategory) return [];
    const out: {
      category: GoalCategory;
      items: { goal: Goal; share: number }[];
    }[] = [];
    for (const category of groups) {
      const list = sortGoalList(
        visibleGoals.filter((x) => x.goal.category === category),
      );
      if (list.length > 0) {
        out.push({ category, items: list });
      }
    }
    return out;
  }, [groupByCategory, groups, visibleGoals, sort, people, locale]);

  const dragMetaList = useMemo<DragEntryMeta[]>(() => {
    if (groupByCategory) {
      return categorizedSections.flatMap((sec) =>
        sec.items.map(({ goal }) => ({
          kind: "single" as const,
          key: goal.id,
          id: goal.id,
          title: trCat(goal.name),
          category: goal.category,
        })),
      );
    }
    return displayEntries.map((entry) =>
      entry.kind === "group"
        ? {
            kind: "group" as const,
            key: entry.key,
            group: entry.group,
            title: entry.group.name,
          }
        : {
            kind: "single" as const,
            key: entry.key,
            id: entry.item.goal.id,
            title: trCat(entry.item.goal.name),
            category: entry.item.goal.category,
          },
    );
  }, [groupByCategory, categorizedSections, displayEntries, trCat]);

  const visualIndexByKey = useMemo(() => {
    const map = new Map<string, number>();
    dragMetaList.forEach((m, idx) => map.set(m.key, idx));
    return map;
  }, [dragMetaList]);

  const dragController = useDraggableEntries({
    entries: dragMetaList,
    onReorder: (nextOrder) => {
      if (viewFilter === "all") {
        organization.onUpdateCustomOrder("goal", nextOrder, true);
      }
    },
    onMerge: (source, target) => {
      if (viewFilter !== "all") return;
      const draft = buildMergedGroupDraft({
        source,
        target,
        scope: "goal",
        translateCategory: (cat) => trGoalCat(cat as GoalCategory),
      });
      if (draft) organization.onSaveGroup(draft);
    },
  });

  const monthlyTotal = filteredGoals.reduce(
    (a, b) => a + b.goal.monthly * (b.share / 100),
    0,
  );
  const savedTotal = filteredGoals.reduce(
    (a, b) => a + b.goal.saved * (b.share / 100),
    0,
  );
  const nonRecurringSaved = useMemo(
    () =>
      filteredGoals
        .filter(({ goal }) => goal.monthly <= 0)
        .reduce((acc, x) => acc + x.goal.saved * (x.share / 100), 0),
    [filteredGoals],
  );
  const completedCount = useMemo(
    () =>
      filteredGoals.filter(({ goal }) => classifyGoalStatus(goal) === "completed")
        .length,
    [filteredGoals],
  );
  const targetedCount = useMemo(
    () => filteredGoals.filter(({ goal }) => goal.target > 0).length,
    [filteredGoals],
  );
  const activeRecurringCount = useMemo(
    () => filteredGoals.filter(({ goal }) => goal.monthly > 0).length,
    [filteredGoals],
  );

  const allocationPlan = useMemo(
    () =>
      !isBusiness
        ? calculateSurplusAllocationPlan({
            goals: filteredGoals.map((x) => x.goal),
            monthlySurplus,
            monthlyOperatingExpense,
            surplusFraction,
          })
        : null,
    [
      isBusiness,
      filteredGoals,
      monthlySurplus,
      monthlyOperatingExpense,
      surplusFraction,
    ],
  );

  const stateTaxSaved = useMemo(
    () =>
      isBusiness
        ? filteredGoals
            .filter(
              ({ goal }) =>
                goal.category === "Sparekonto" ||
                /(skatt|mva|merverdiavgift|feriepenger|tax|vat)/i.test(
                  goal.name,
                ),
            )
            .reduce((acc, x) => acc + x.goal.saved * (x.share / 100), 0)
        : 0,
    [isBusiness, filteredGoals],
  );
  const freeReserveSaved = Math.max(0, savedTotal - stateTaxSaved);
  const bufferOnlySaved = useMemo(
    () =>
      isBusiness
        ? filteredGoals
            .filter(({ goal }) => goal.category === "Buffer")
            .reduce((acc, x) => acc + x.goal.saved * (x.share / 100), 0)
        : 0,
    [isBusiness, filteredGoals],
  );
  const runwayMonths =
    isBusiness && bufferOnlySaved > 0 && monthlyOperatingExpense > 0
      ? Math.round((bufferOnlySaved / monthlyOperatingExpense) * 10) / 10
      : null;

  const combinedHistory = useMemo(
    () => buildCombinedSavingsHistory(filteredGoals),
    [filteredGoals],
  );
  const combinedTrend = useMemo(
    () => computeBalanceTrend(combinedHistory),
    [combinedHistory],
  );

  const renderGoalCard = ({ goal: g, share }: { goal: Goal; share: number }) => (
    <GoalCard
      key={g.id}
      annual={annual}
      goal={g}
      share={share}
      monthlySurplus={monthlySurplus}
      peopleTag={
        formatSplitsSummary(g.splits, people) ||
        (people.length > 0 && isSharedItem(g.splits, validPersonIds)
          ? tr("Felles", "Shared")
          : "")
      }
      del={() => del(g.id, trCat(g.name))}
      edit={() => edit(g.id)}
      update={(n) => update(g.id, n)}
      onSetMonthly={onSetMonthly ? (m) => onSetMonthly(g.id, m) : undefined}
      onRecordBalance={
        onRecordBalance ? (amt, dt) => onRecordBalance(g.id, amt, dt) : undefined
      }
      onDeleteBalanceSnapshot={
        onDeleteBalanceSnapshot
          ? (snapId) => onDeleteBalanceSnapshot(g.id, snapId)
          : undefined
      }
    />
  );

  const personalSummaryDetail = (() => {
    const parts: string[] = [];
    if (savedTotal > 0) {
      parts.push(
        tr(
          `${kr(Math.round(savedTotal))} i bokført beholdning`,
          `${kr(Math.round(savedTotal))} in recorded balances`,
        ),
      );
    }
    if (monthlyTotal === 0 && savedTotal > 0) {
      parts.push(
        tr("ingen fast månedlig sparing", "no fixed monthly saving"),
      );
    } else if (completedCount > 0) {
      parts.push(
        tr(
          `${completedCount} ferdig`,
          `${completedCount} completed`,
        ),
      );
    }
    if (parts.length === 0) {
      return tr(
        `${kr(Math.round(savedTotal))} satt inn totalt`,
        `${kr(Math.round(savedTotal))} saved in total`,
      );
    }
    return parts.join(" • ");
  })();

  const businessSummaryDetail = (() => {
    const parts: string[] = [];
    if (monthlyTotal > 0 && savedTotal > 0) {
      parts.push(
        tr(
          `${kr(Math.round(savedTotal))} står på konto`,
          `${kr(Math.round(savedTotal))} held in accounts`,
        ),
      );
    } else if (monthlyTotal > 0) {
      parts.push(
        annual
          ? `${kr(Math.round(monthlyTotal))}/${tr("mnd", "mo")}`
          : `${kr(Math.round(monthlyTotal * 12))}/${tr("år", "yr")}`,
      );
    } else {
      parts.push(
        tr(
          "Ingen fast månedlig avsetning registrert",
          "No recurring monthly transfer recorded",
        ),
      );
    }
    if (runwayMonths !== null) {
      const rwText = Number.isInteger(runwayMonths)
        ? String(runwayMonths)
        : locale === "en"
          ? runwayMonths.toFixed(1)
          : runwayMonths.toFixed(1).replace(".", ",");
      parts.push(
        tr(
          `Driftsbuffer dekker ca. ${rwText} mnd`,
          `Buffer covers ~${rwText} mo`,
        ),
      );
    }
    return parts.join(" • ");
  })();

  const formatMonthsNum = (val: number) =>
    Number.isInteger(val)
      ? String(val)
      : locale === "en"
        ? val.toFixed(1)
        : val.toFixed(1).replace(".", ",");

  return (
    <>
      {isBusiness && monthlyTotal === 0 && savedTotal > 0 ? (
        <View
          style={[
            S.summary,
            {
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            },
          ]}
        >
          <View style={[S.flex, { minWidth: 0, paddingRight: 12 }]}>
            <Text style={S.kicker}>
              {tr("SALDO PÅ KONTOER OG BUFFER", "ACCOUNT & RESERVE BALANCES")}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              style={S.summaryAmount}
            >
              {kr(Math.round(savedTotal))}
            </Text>
            <Text style={S.summaryText}>{businessSummaryDetail}</Text>
          </View>
          <Pressable
            onPress={add}
            accessibilityRole="button"
            accessibilityLabel={tr("Legg til", "Add")}
            style={({ pressed }) => [S.heroAddButton, pressed && S.pressedSoft]}
          >
            <Ionicons name="add" size={26} color={C.white} />
          </Pressable>
        </View>
      ) : (
        <Summary
          annual={annual}
          kicker={
            isBusiness
              ? tr("AVSETNINGER OG LIKVIDITET", "RESERVES & LIQUIDITY")
              : tr("FAST SPARING", "FIXED SAVINGS")
          }
          monthlyAmount={monthlyTotal}
          detail={isBusiness ? businessSummaryDetail : personalSummaryDetail}
          onAdd={add}
        />
      )}

      {!isBusiness && savedTotal > 0 ? (
        <View
          style={{
            flexDirection: "row",
            gap: 8,
            marginTop: 10,
          }}
        >
          <View style={[S.monthMetric, { flex: 1 }]}>
            <Text numberOfLines={1} style={S.monthMetricLabel}>
              {tr("Bokført beholdning", "Recorded balance")}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={S.monthMetricValue}
            >
              {kr(Math.round(savedTotal))}
            </Text>
          </View>
          <View style={[S.monthMetric, { flex: 1 }]}>
            <Text numberOfLines={1} style={S.monthMetricLabel}>
              {nonRecurringSaved > 0
                ? tr("Uten fast trekk", "No monthly transfer")
                : targetedCount > 0
                  ? tr("Ferdige mål", "Completed goals")
                  : tr("Faste trekk", "Active plans")}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={S.monthMetricValue}
            >
              {nonRecurringSaved > 0
                ? kr(Math.round(nonRecurringSaved))
                : targetedCount > 0
                  ? `${completedCount} ${tr("av", "of")} ${targetedCount}`
                  : String(activeRecurringCount)}
            </Text>
          </View>
        </View>
      ) : null}

      {isBusiness && savedTotal > 0 ? (
        <View
          style={{
            flexDirection: "row",
            gap: 8,
            marginTop: 10,
          }}
        >
          <View style={[S.monthMetric, { flex: 1 }]}>
            <Text numberOfLines={1} style={S.monthMetricLabel}>
              {tr("Skatt, MVA og bundet", "Tax, VAT & restricted")}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={S.monthMetricValue}
            >
              {kr(Math.round(stateTaxSaved))}
            </Text>
          </View>
          <View style={[S.monthMetric, { flex: 1 }]}>
            <Text numberOfLines={1} style={S.monthMetricLabel}>
              {tr("Driftsbuffer og kapital", "Buffer & free reserves")}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={S.monthMetricValue}
            >
              {kr(Math.round(freeReserveSaved))}
            </Text>
          </View>
        </View>
      ) : null}

      {!isBusiness &&
      allocationPlan &&
      allocationPlan.items.length > 0 &&
      onSetMonthly ? (
        <View style={{ marginTop: 10 }}>
          <Pressable
            onPress={() => setShowAllocationGuide((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showAllocationGuide }}
            style={({ pressed }) => [
              S.extraToggle,
              { marginTop: 0, backgroundColor: C.surface },
              pressed && S.pressedSubtle,
            ]}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                flex: 1,
              }}
            >
              <Ionicons name="calculator-outline" size={17} color={C.green} />
              <Text style={S.extraToggleText} numberOfLines={1}>
                {tr(
                  "Forslag til fordeling av overskudd",
                  "Suggested surplus allocation",
                )}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: C.green,
                  fontVariant: ["tabular-nums"],
                }}
              >
                +{kr(allocationPlan.allocatedPool)}/{tr("mnd", "mo")}
              </Text>
            </View>
            <Ionicons
              name={showAllocationGuide ? "chevron-up" : "chevron-down"}
              size={17}
              color={C.green}
            />
          </Pressable>

          {showAllocationGuide ? (
            <View
              style={{
                marginTop: 8,
                padding: 14,
                borderRadius: 18,
                backgroundColor: C.surface,
                borderWidth: 1,
                borderColor: C.cardHairline,
              }}
            >
              <Text style={{ fontSize: 12.5, color: C.ink, lineHeight: 18 }}>
                {tr(
                  `Registrert overskudd i budsjettet: ${kr(allocationPlan.monthlySurplus)}/mnd.`,
                  `Recorded budget surplus: ${kr(allocationPlan.monthlySurplus)}/mo.`,
                )}{" "}
                <Text style={{ color: C.sub }}>
                  {allocationPlan.bufferNeedsPriority
                    ? tr(
                        "Buffer er vektet høyest frem til målet er nådd, deretter sparemål, fond og pensjon.",
                        "Emergency buffer is weighted highest until reached, followed by goals, funds, and pension.",
                      )
                    : tr(
                        "Buffer er dekket — hovedvekten legges på fond, sparemål og pensjon.",
                        "Buffer is covered — primary weight shifts to funds, goals, and pension.",
                      )}
                </Text>
              </Text>

              {allocationPlan.bufferMonthsCovered !== null ? (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    marginTop: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 11,
                    backgroundColor: C.bg,
                  }}
                >
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={15}
                    color={
                      allocationPlan.bufferMonthsCovered >= 2
                        ? C.green
                        : C.amber
                    }
                  />
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 11.5,
                      color: C.ink,
                      fontWeight: "600",
                    }}
                  >
                    {tr(
                      `Registrert buffer dekker ca. ${formatMonthsNum(allocationPlan.bufferMonthsCovered)} mnd utgifter (referansemål: 1–3 mnd).`,
                      `Recorded buffer covers ~${formatMonthsNum(allocationPlan.bufferMonthsCovered)} mo of expenses (reference: 1–3 mo).`,
                    )}
                  </Text>
                </View>
              ) : null}

              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  marginTop: 11,
                }}
              >
                <Text style={{ fontSize: 11.5, fontWeight: "700", color: C.sub }}>
                  {tr("Andel av overskudd:", "Share of surplus:")}
                </Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {SURPLUS_FRACTION_OPTIONS.map((opt) => {
                    const active = surplusFraction === opt.value;
                    return (
                      <Pressable
                        key={opt.label}
                        onPress={() => setSurplusFraction(opt.value)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={({ pressed }) => [
                          {
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 10,
                            backgroundColor: active ? C.green : C.bg,
                            borderWidth: 1,
                            borderColor: active ? C.green : C.line,
                          },
                          pressed && S.pressedSubtle,
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: "800",
                            color: active ? C.white : C.ink,
                          }}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ marginTop: 11, gap: 8 }}>
                {allocationPlan.items.map((item) => {
                  const priorityLabel =
                    item.weightRank === "high"
                      ? tr("Prioritet 1 · Buffer", "Priority 1 · Buffer")
                      : item.weightRank === "long-term"
                        ? tr(
                            `Langsiktig · ${trGoalCat(item.category)}`,
                            `Long-term · ${trGoalCat(item.category)}`,
                          )
                        : trGoalCat(item.category);
                  return (
                    <View
                      key={item.goalId}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        padding: 11,
                        borderRadius: 14,
                        backgroundColor: C.bg,
                        borderWidth: 1,
                        borderColor: C.cardHairline,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          numberOfLines={1}
                          style={{
                            fontSize: 13.5,
                            fontWeight: "800",
                            color: C.ink,
                          }}
                        >
                          {trCat(item.goalName)}
                        </Text>
                        <Text
                          style={{
                            fontSize: 11.5,
                            color: C.sub,
                            marginTop: 2,
                          }}
                        >
                          {priorityLabel} • {item.shareOfPoolPct} %
                          {item.monthsToGoal !== null
                            ? ` • ca. ${durationText(item.monthsToGoal, locale)}`
                            : ""}
                        </Text>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: C.green,
                            marginTop: 3,
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          +{kr(item.suggestedAddition)}/{tr("mnd", "mo")}
                          {item.currentMonthly > 0
                            ? ` (${tr("totalt", "total")} ${kr(item.suggestedTotalMonthly)}/${tr("mnd", "mo")})`
                            : ""}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() =>
                          onSetMonthly(item.goalId, item.suggestedTotalMonthly)
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`${tr("Bruk forslag for", "Apply suggestion for")} ${trCat(item.goalName)}`}
                        style={({ pressed }) => [
                          {
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            borderRadius: 11,
                            backgroundColor: C.green,
                          },
                          pressed && S.pressedSoft,
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: C.white,
                          }}
                        >
                          {tr("Bruk", "Apply")}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>

              {allocationPlan.unallocatedSurplus > 0 ? (
                <Text
                  style={{
                    fontSize: 11.5,
                    color: C.sub,
                    marginTop: 9,
                  }}
                >
                  {tr(
                    `Gjenstående fri margin i budsjettet: ${kr(allocationPlan.unallocatedSurplus)}/mnd.`,
                    `Remaining unallocated buffer in budget: ${kr(allocationPlan.unallocatedSurplus)}/mo.`,
                  )}
                </Text>
              ) : null}

              <Pressable
                onPress={() => setShowBenchmarkSources((v) => !v)}
                accessibilityRole="button"
                accessibilityState={{ expanded: showBenchmarkSources }}
                style={({ pressed }) => [
                  {
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginTop: 11,
                    paddingTop: 10,
                    borderTopWidth: 1,
                    borderTopColor: C.cardHairline,
                  },
                  pressed && S.pressedSubtle,
                ]}
              >
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <Ionicons
                    name="book-outline"
                    size={15}
                    color={C.green}
                  />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "800",
                      color: C.green,
                    }}
                  >
                    {tr(
                      "Kilder og anbefalte måltall",
                      "Sources & reference benchmarks",
                    )}
                  </Text>
                </View>
                <Ionicons
                  name={showBenchmarkSources ? "chevron-up" : "chevron-down"}
                  size={15}
                  color={C.green}
                />
              </Pressable>

              {showBenchmarkSources ? (
                <View style={{ marginTop: 9, gap: 9 }}>
                  {SAVINGS_BENCHMARK_SOURCES.map((src) => (
                    <View
                      key={src.id}
                      style={{
                        padding: 10,
                        borderRadius: 12,
                        backgroundColor: C.bg,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "800",
                          color: C.ink,
                        }}
                      >
                        {locale === "en"
                          ? src.categoryLabelEn
                          : src.categoryLabelNb}
                      </Text>
                      <Text
                        style={{
                          fontSize: 11.5,
                          color: C.sub,
                          marginTop: 3,
                          lineHeight: 16,
                        }}
                      >
                        {locale === "en" ? src.targetEn : src.targetNb}
                      </Text>
                      <Text
                        style={{
                          fontSize: 10.5,
                          fontWeight: "700",
                          color: C.green,
                          marginTop: 4,
                        }}
                      >
                        {tr("Kilde:", "Source:")}{" "}
                        {locale === "en" ? src.sourcesEn : src.sourcesNb}
                      </Text>
                    </View>
                  ))}
                  <Text
                    style={{
                      fontSize: 10.5,
                      color: C.muted,
                      lineHeight: 15,
                    }}
                  >
                    {tr(
                      "Veiledende regneeksempel basert på generelle tommelfingerregler fra kildene over — ikke personlig finansiell rådgivning. Nedbetaling av dyr gjeld bør alltid vurderes først.",
                      "Indicative calculation based on general rules of thumb from the sources above — not personal financial advice. Paying down high-interest debt should always be considered first.",
                    )}
                  </Text>
                </View>
              ) : (
                <Text
                  style={{
                    fontSize: 10.5,
                    color: C.muted,
                    marginTop: 6,
                    lineHeight: 15,
                  }}
                >
                  {tr(
                    "Basert på måltall fra Forbrukerrådet, Finansportalen, SIFO, Finans Norge og Norsk Pensjon. Kun veiledende regneeksempel.",
                    "Based on benchmarks from Forbrukerrådet, Finansportalen, SIFO, Finance Norway, and Norsk Pensjon. Calculation example only.",
                  )}
                </Text>
              )}
            </View>
          ) : null}
        </View>
      ) : null}

      {combinedHistory.length >= 2 ? (
        <View style={{ marginTop: 10 }}>
          <Pressable
            onPress={() => setShowCombinedChart((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showCombinedChart }}
            style={({ pressed }) => [
              S.extraToggle,
              { marginTop: 0, backgroundColor: C.surface },
              pressed && S.pressedSubtle,
            ]}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                flex: 1,
              }}
            >
              <Ionicons name="trending-up-outline" size={17} color={C.green} />
              <Text style={S.extraToggleText}>
                {isBusiness
                  ? tr("Samlet saldoutvikling", "Combined balance trend")
                  : tr("Samlet spareutvikling", "Combined savings trend")}
              </Text>
              {combinedTrend ? (
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "800",
                    color: combinedTrend.delta >= 0 ? C.green : C.red,
                  }}
                >
                  {combinedTrend.delta >= 0 ? "+" : ""}
                  {kr(combinedTrend.delta)}
                </Text>
              ) : null}
            </View>
            <Ionicons
              name={showCombinedChart ? "chevron-up" : "chevron-down"}
              size={17}
              color={C.green}
            />
          </Pressable>
          {showCombinedChart ? (
            <SavingsHistoryChart entries={combinedHistory} height={128} />
          ) : null}
        </View>
      ) : null}

      <Section
        title={
          isBusiness
            ? tr("Kontoer, buffer og avsetninger", "Accounts, reserves & goals")
            : tr("Sparing og beholdning", "Savings & holdings")
        }
        right={
          filteredGoals.length > 1 ? (
            <SortControl
              inline
              value={sort}
              setValue={handleSortChange}
              showPersonSort={people.length > 0}
              kind="amount"
              onLinkItems={() => {
                setEditingGroup(null);
                setLinkModalOpen(true);
              }}
            />
          ) : undefined
        }
      />

      {showViewFilterBar ? (
        <View
          style={{
            flexDirection: "row",
            backgroundColor: C.surfaceStrong,
            borderRadius: 13,
            padding: 3,
            gap: 4,
            marginBottom: 10,
            borderWidth: 1,
            borderColor: C.cardHairline,
          }}
        >
          {(
            [
              ["all", tr(`Alle (${filteredGoals.length})`, `All (${filteredGoals.length})`)],
              [
                "active",
                tr(
                  `Sparemål (${activeBucketCount})`,
                  `Active (${activeBucketCount})`,
                ),
              ],
              [
                "holdings",
                tr(
                  `Beholdning & ferdig (${holdingsBucketCount})`,
                  `Holdings & done (${holdingsBucketCount})`,
                ),
              ],
            ] as const
          ).map(([key, label]) => {
            const active = viewFilter === key;
            return (
              <Pressable
                key={key}
                onPress={() => setViewFilter(key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  {
                    flex: 1,
                    paddingVertical: 7,
                    paddingHorizontal: 6,
                    borderRadius: 10,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: active ? C.white : "transparent",
                  },
                  pressed && S.pressedSubtle,
                ]}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.82}
                  style={{
                    fontSize: 11.5,
                    fontWeight: active ? "800" : "600",
                    color: active ? C.green : C.sub,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {filteredGoals.length === 0 ? (() => {
        const selectedIds = getSelectedFilterIds(personFilter);
        const isSharedOnly =
          selectedIds.length === 1 && selectedIds[0] === "shared";
        return (
          <EmptyState
            icon={isBusiness ? "wallet-outline" : "flag-outline"}
            title={
              goals.length === 0
                ? isBusiness
                  ? tr(
                      "Ingen kontoer eller avsetninger ennå",
                      "No reserve accounts yet",
                    )
                  : tr("Ingen sparing eller beholdning ennå", "No savings or holdings yet")
                : isSharedOnly
                  ? isBusiness
                    ? tr("Ingen felles avsetninger", "No shared reserves")
                    : tr("Ingen felles sparemål", "No shared savings goals")
                  : isBusiness
                    ? tr(
                        "Ingen avsetninger for dette valget",
                        "No reserves for this selection",
                      )
                    : tr(
                        "Ingen sparemål for dette valget",
                        "No goals for this selection",
                      )
            }
            subtitle={
              goals.length === 0
                ? isBusiness
                  ? tr(
                      "Opprett skattetrekkskonto, MVA-konto, driftsbuffer eller avsetning til utstyr og utbytte.",
                      "Track your tax withholding account, VAT reserve, operating buffer, or planned investments.",
                    )
                  : tr(
                      "Legg inn buffer, sparemål, fast fondssparing eller beholdning i aksjer og kontoer.",
                      "Add an emergency fund, savings goal, recurring fund investment, or existing stock and account holdings.",
                    )
                : isSharedOnly
                  ? tr(
                      "Velg «Alle» i toppteksten eller merk posten som Felles.",
                      "Select “All” in the header or mark an item as Shared.",
                    )
                  : tr(
                      "Velg «Alle» i toppteksten eller knytt posten til valgt person eller avdeling.",
                      "Select “All” in the header or assign an item to the selected person or department.",
                    )
            }
            actionLabel={
              goals.length === 0
                ? isBusiness
                  ? tr("Opprett konto / avsetning", "Add reserve / account")
                  : tr("Legg til sparing", "Add savings")
                : tr("Vis alle", "Show all")
            }
            actionIcon={goals.length === 0 ? "add" : "people-outline"}
            onAction={goals.length === 0 ? add : onResetPersonFilter}
          />
        );
      })() : groupByCategory ? (
        <View>
          {categorizedSections.map(({ category, items: list }) => {
            const sectionId = `goal-cat-${category}`;
            const secDragging = dragController.isSectionDragging(
              list.map((x) => x.goal.id),
            );
            return (
              <View
                key={category}
                onLayout={(e) =>
                  dragController.registerSectionOffset(
                    sectionId,
                    e.nativeEvent.layout.y,
                  )
                }
                style={secDragging ? { zIndex: 100, elevation: 12 } : undefined}
              >
                <Text style={S.groupTitle}>{trGoalCat(category)}</Text>
                {list.map((entry) => (
                  <DraggableEntryItem
                    key={entry.goal.id}
                    entryKey={entry.goal.id}
                    visualIndex={visualIndexByKey.get(entry.goal.id) ?? 0}
                    sectionId={sectionId}
                    controller={dragController}
                  >
                    {renderGoalCard(entry)}
                  </DraggableEntryItem>
                ))}
              </View>
            );
          })}
        </View>
      ) : (
        <View>
          {displayEntries.map((entry, idx) => {
            if (entry.kind === "group") {
              const expanded = Boolean(expandedGroups[entry.group.id]);
              return (
                <DraggableEntryItem
                  key={entry.group.id}
                  entryKey={entry.key}
                  visualIndex={idx}
                  controller={dragController}
                  mergeHintLabel={tr(
                    `Legg til i «${entry.group.name}»`,
                    `Add to “${entry.group.name}”`,
                  )}
                >
                  <LinkedGroupCard
                    name={entry.group.name}
                    icon={entry.group.icon}
                    memberNames={entry.items.map((m) => trCat(m.goal.name))}
                    totalAmount={entry.sortValue * mult}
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
                    onDissolveGroup={() =>
                      organization.onDissolveGroup(entry.group.id)
                    }
                  >
                    {entry.items.map(renderGoalCard)}
                  </LinkedGroupCard>
                </DraggableEntryItem>
              );
            }

            return (
              <DraggableEntryItem
                key={entry.key}
                entryKey={entry.key}
                visualIndex={idx}
                controller={dragController}
              >
                {renderGoalCard(entry.item)}
              </DraggableEntryItem>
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
        onSave={(draft) =>
          organization.onSaveGroup({ ...draft, scope: "goal" })
        }
        onDissolve={organization.onDissolveGroup}
      />
    </>
  );
}

function GoalCard({
  goal,
  annual,
  share,
  monthlySurplus,
  peopleTag,
  del,
  edit,
  update,
  onSetMonthly,
  onRecordBalance,
  onDeleteBalanceSnapshot,
}: {
  goal: Goal;
  annual: boolean;
  share: number;
  monthlySurplus: number;
  peopleTag: string;
  del: () => void;
  edit: () => void;
  update: (n: number) => void;
  onSetMonthly?: (monthly: number) => void;
  onRecordBalance?: (amount: number, date: string) => void;
  onDeleteBalanceSnapshot?: (snapshotId: string) => void;
}) {
  const { tr, trCat, trGoalCat, locale, isBusiness } = useI18n();
  const presets = isBusiness ? BUSINESS_DEPOSIT_PRESETS : QUICK_DEPOSIT_PRESETS;
  const defaultPreset = isBusiness ? 5000 : 500;
  const [depositInput, setDepositInput] = useState(
    groupDigits(
      String(
        Math.max(defaultPreset, Math.round(goal.monthly || defaultPreset * 2)),
      ),
    ),
  );
  const [balanceInput, setBalanceInput] = useState(
    goal.saved > 0 ? groupDigits(String(Math.round(goal.saved))) : "",
  );
  const [balanceDate, setBalanceDate] = useState(dateText(new Date()));
  const [showBalanceDatePicker, setShowBalanceDatePicker] = useState(false);
  const [drawerMode, setDrawerMode] = useState<"balance" | "deposit">(
    "balance",
  );
  const [showExtra, setShowExtra] = useState(false);
  const [showPausedSuggestions, setShowPausedSuggestions] = useState(false);
  const [selectedSuggestionIdx, setSelectedSuggestionIdx] = useState<
    number | null
  >(null);

  const displayName = trCat(goal.name);
  const ratio = share / 100;
  const scaledMonthly = goal.monthly * ratio;
  const scaledSaved = Math.round(goal.saved * ratio);
  const scaledTarget = Math.round(goal.target * ratio);
  const status = classifyGoalStatus(goal);
  const isCompleted = status === "completed";
  const isPaused = status === "paused";
  const isHolding = status === "holding";
  const isZeroMonthly = goal.monthly <= 0;

  const shareHint =
    goal.monthly > 0
      ? formatFilteredShareHint(
          share,
          kr(Math.round(goal.monthly * (annual ? 12 : 1))),
        )
      : share < 100
        ? peopleTag
        : "";

  const {
    usesTarget,
    hasTarget,
    pct,
    remaining,
    forecast,
    requiredMonthly,
    planText,
  } = calculateGoalMetrics(
    share < 100
      ? {
          ...goal,
          monthly: scaledMonthly,
          saved: goal.saved * ratio,
          target: goal.target * ratio,
        }
      : goal,
  );

  // Smooth muted card gradient: 0% dus rød -> 50% dus gul -> 100% dus grønn for targeted goals.
  const progressColors =
    usesTarget && hasTarget ? getGoalProgressColors(pct) : null;
  const tintedInnerSurface = progressColors
    ? "rgba(255, 255, 255, 0.68)"
    : C.pale;
  const tintedToggleSurface = progressColors
    ? "rgba(255, 255, 255, 0.62)"
    : C.surfaceStrong;

  const suggestions = useMemo(
    () =>
      isPaused && usesTarget && hasTarget
        ? calculateSavingsSuggestions({
            remaining: Math.max(0, goal.target - goal.saved),
            hasTarget: true,
            monthlySurplus,
            requiredMonthly,
          })
        : [],
    [
      isPaused,
      usesTarget,
      hasTarget,
      goal.target,
      goal.saved,
      monthlySurplus,
      requiredMonthly,
    ],
  );

  const activeSuggestionIdx =
    selectedSuggestionIdx !== null &&
    selectedSuggestionIdx >= 0 &&
    selectedSuggestionIdx < suggestions.length
      ? selectedSuggestionIdx
      : suggestions.length >= 2
        ? 1
        : 0;
  const activeSuggestion = suggestions[activeSuggestionIdx];

  const sortedHistory = useMemo(
    () =>
      goal.balanceHistory && goal.balanceHistory.length > 0
        ? sortBalanceHistory(goal.balanceHistory)
        : [],
    [goal.balanceHistory],
  );

  const parsedDeposit = num(depositInput);
  const parsedBalance = num(balanceInput);
  const hasBalanceInput = balanceInput.trim().length > 0;

  const subTypeDisplay =
    goal.subType &&
    trCat(goal.subType).trim().toLowerCase() !==
      displayName.trim().toLowerCase()
      ? trCat(goal.subType)
      : null;

  const metaParts = [
    trGoalCat(goal.category),
    subTypeDisplay,
    shareHint || peopleTag || null,
    goal.targetDate || null,
  ].filter(Boolean);

  const statusPill: {
    icon: "checkmark-circle" | "pause-circle-outline" | "wallet-outline" | "repeat-outline" | "flag-outline";
    label: string;
    bg: string;
    color: string;
  } = isCompleted
    ? {
        icon: "checkmark-circle",
        label: tr("Ferdig", "Done"),
        bg: "rgba(12, 98, 78, 0.16)",
        color: C.green,
      }
    : isHolding
      ? {
          icon: "wallet-outline",
          label: isBusiness ? tr("Saldo", "Balance") : tr("Beholdning", "Holding"),
          bg: "rgba(46, 94, 140, 0.12)",
          color: C.savingBlue,
        }
      : isPaused
        ? {
            icon: "pause-circle-outline",
            label: tr("Pauset", "Paused"),
            bg: progressColors ? progressColors.badgeBg : "rgba(149, 97, 15, 0.14)",
            color: progressColors ? progressColors.badgeText : C.amber,
          }
        : hasTarget && progressColors
          ? {
              icon: "flag-outline",
              label: `${tr("Aktivt mål", "Active")} • ${fmtPct(Math.min(100, pct), locale)}`,
              bg: progressColors.badgeBg,
              color: progressColors.badgeText,
            }
          : {
              icon: "repeat-outline",
              label: isBusiness
                ? tr("Fast avsetning", "Recurring")
                : tr("Fast sparing", "Recurring"),
              bg: "rgba(12, 98, 78, 0.12)",
              color: C.green,
            };

  const submitCustomDeposit = () => {
    if (parsedDeposit <= 0) return;
    update(parsedDeposit);
    setShowExtra(false);
  };

  const submitBalanceSnapshot = () => {
    if (!onRecordBalance || !hasBalanceInput) return;
    onRecordBalance(parsedBalance, balanceDate || dateText(new Date()));
    setShowBalanceDatePicker(false);
    setShowExtra(false);
  };

  return (
    <View
      style={[
        S.goal,
        progressColors
          ? {
              backgroundColor: progressColors.background,
              borderColor: progressColors.border,
            }
          : null,
      ]}
    >
      {goal.imageUri ? (
        <ImageBackground
          source={{ uri: goal.imageUri }}
          style={S.goalImage}
          imageStyle={S.goalImageInner}
        >
          <View style={S.overlay} />
          <View style={S.goalText}>
            <Text style={S.goalLight}>{displayName}</Text>
            <Text style={S.goalMeta}>{metaParts.join(" • ")}</Text>
          </View>
        </ImageBackground>
      ) : (
        <View style={S.goalFallback}>
          <Ionicons
            name={goalIcon(goal)}
            size={30}
            color={
              progressColors
                ? progressColors.accent
                : isHolding
                  ? C.savingBlue
                  : C.green
            }
          />
          <View style={S.flex}>
            <Text style={S.goalFallbackTitle}>{displayName}</Text>
            <Text style={S.cardSub}>{metaParts.join(" • ")}</Text>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                alignSelf: "flex-start",
                gap: 4,
                marginTop: 6,
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 99,
                backgroundColor: statusPill.bg,
              }}
            >
              <Ionicons
                name={statusPill.icon}
                size={13}
                color={statusPill.color}
              />
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "800",
                  color: statusPill.color,
                }}
              >
                {statusPill.label}
              </Text>
            </View>
          </View>
        </View>
      )}
      <View style={S.trashFloat}>
        <Pressable
          onPress={edit}
          accessibilityRole="button"
          accessibilityLabel={`${tr("Rediger", "Edit")} ${displayName}`}
          style={({ pressed }) => [S.editMini, pressed && S.pressedSoft]}
        >
          <Ionicons name="pencil-outline" size={18} color={C.green} />
        </Pressable>
        <Trash onPress={del} />
      </View>

      <View style={[S.goalBody, !goal.imageUri && { paddingTop: 4 }]}>
        {isCompleted ? (
          <>
            <Text style={S.goalMonthly}>
              {kr(scaledSaved)}
              <Text style={[S.goalTarget, { fontSize: 14, fontWeight: "700" }]}>
                {" "}
                {tr("av", "of")} {kr(scaledTarget)}
              </Text>
            </Text>
            <Progress val={100} color={progressColors?.accent ?? C.green} />
            <Text style={[S.cardSub, { marginTop: 6 }]}>
              {goal.monthly > 0
                ? tr(
                    `Ferdig · Fast ${kr(Math.round(scaledMonthly * (annual ? 12 : 1)))}/${annual ? "år" : "mnd"} inngår fortsatt i budsjettet`,
                    `Done · Fixed ${kr(Math.round(scaledMonthly * (annual ? 12 : 1)))}/${annual ? "yr" : "mo"} still included in budget`,
                  )
                : tr(
                    "Målet er oppnådd · ingen månedlig innbetaling",
                    "Goal reached · no recurring monthly transfer",
                  )}
            </Text>
          </>
        ) : isHolding ? (
          <>
            <Text style={S.goalMonthly}>{kr(scaledSaved)}</Text>
            <Text style={[S.cardSub, { marginTop: 4 }]}>
              {isBusiness
                ? tr(
                    "Bokført saldo · ingen fast månedlig avsetning",
                    "Recorded balance · no recurring monthly transfer",
                  )
                : tr(
                    "Bokført beholdning · ingen fast månedlig sparing",
                    "Recorded holding · no fixed monthly saving",
                  )}
            </Text>
          </>
        ) : isPaused ? (
          <>
            <Text style={S.goalMonthly}>
              {kr(scaledSaved)}
              {usesTarget && hasTarget ? (
                <Text
                  style={[S.goalTarget, { fontSize: 14, fontWeight: "700" }]}
                >
                  {" "}
                  {tr("av", "of")} {kr(scaledTarget)}
                </Text>
              ) : null}
            </Text>
            {usesTarget && hasTarget ? (
              <>
                <Text style={S.goalSaved}>
                  {fmtPct(pct, locale)} {tr("oppnådd", "reached")}
                  {remaining > 0 ? (
                    <Text style={S.goalTarget}>
                      {" · "}
                      {kr(Math.round(remaining))} {tr("gjenstår", "left")}
                    </Text>
                  ) : null}
                </Text>
                <Progress
                  val={Math.min(100, pct)}
                  color={progressColors?.accent}
                />
              </>
            ) : null}
            <Text style={[S.cardSub, { marginTop: 6 }]}>
              {isBusiness
                ? tr(
                    "Avsetning satt på pause · sporadiske overføringer",
                    "Transfer paused · occasional transfers",
                  )
                : tr(
                    "Sparing satt på pause · sporadiske innbetalinger",
                    "Saving paused · occasional deposits",
                  )}
            </Text>
          </>
        ) : (
          <>
            <Text style={S.goalMonthly}>
              {isBusiness
                ? tr("Fast avsetning", "Recurring transfer")
                : tr("Fast", "Fixed")}{" "}
              {kr(Math.round(scaledMonthly * (annual ? 12 : 1)))}/
              {annual ? tr("år", "yr") : tr("mnd", "mo")}
            </Text>
            <Text style={S.goalSaved}>
              {isBusiness
                ? tr("Saldo avsatt", "Balance held")
                : tr("Beholdning", "Balance")}
              : {kr(scaledSaved)}
              {usesTarget && hasTarget ? (
                <Text style={S.goalTarget}>
                  {" "}
                  {tr("av", "of")} {kr(scaledTarget)}
                  {remaining > 0
                    ? ` · ${kr(Math.round(remaining))} ${tr("gjenstår", "left")}`
                    : ""}
                </Text>
              ) : null}
            </Text>
            {usesTarget && hasTarget ? (
              <>
                <Progress
                  val={Math.min(100, pct)}
                  color={progressColors?.accent}
                />
                <Text style={[S.cardSub, { marginTop: 6 }]}>
                  {fmtPct(pct, locale)} {tr("oppnådd", "reached")}
                  {` • ${
                    isBusiness
                      ? tr("inngår i Resultat", "included in Result")
                      : tr("lagt til i budsjettet", "included in budget")
                  }`}
                </Text>
              </>
            ) : (
              <Text style={[S.cardSub, { marginTop: 4 }]}>
                {isBusiness
                  ? tr("Inngår i Resultat", "Included in Result")
                  : tr("Lagt til i budsjettet", "Included in budget")}
              </Text>
            )}
          </>
        )}

        {isPaused && suggestions.length > 0 && activeSuggestion && onSetMonthly ? (
          <View style={{ marginTop: 10 }}>
            <Pressable
              onPress={() => setShowPausedSuggestions((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showPausedSuggestions }}
              style={({ pressed }) => [
                {
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  paddingHorizontal: 11,
                  paddingVertical: 9,
                  borderRadius: 12,
                  backgroundColor: tintedInnerSurface,
                  borderWidth: 1,
                  borderColor: "rgba(19, 35, 30, 0.08)",
                },
                pressed && S.pressedSubtle,
              ]}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  flex: 1,
                }}
              >
                <Ionicons name="calculator-outline" size={15} color={C.green} />
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "800",
                    color: C.green,
                  }}
                >
                  {tr(
                    "Gjenoppta med forslag fra overskuddet",
                    "Resume with suggestion from surplus",
                  )}
                </Text>
              </View>
              <Ionicons
                name={showPausedSuggestions ? "chevron-up" : "chevron-down"}
                size={15}
                color={C.green}
              />
            </Pressable>

            {showPausedSuggestions ? (
              <View
                style={{
                  marginTop: 8,
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: tintedInnerSurface,
                  borderWidth: 1,
                  borderColor: "rgba(12, 98, 78, 0.16)",
                }}
              >
                <Text style={{ fontSize: 12, color: C.sub, lineHeight: 17 }}>
                  {tr(
                    `Registrert til overs: ${kr(Math.round(monthlySurplus))}/mnd.`,
                    `Recorded surplus: ${kr(Math.round(monthlySurplus))}/mo.`,
                  )}
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 6,
                    marginTop: 9,
                  }}
                >
                  {suggestions.map((opt, idx) => {
                    const active = idx === activeSuggestionIdx;
                    return (
                      <Pressable
                        key={opt.monthly}
                        onPress={() => setSelectedSuggestionIdx(idx)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={({ pressed }) => [
                          {
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            borderRadius: 12,
                            backgroundColor: active ? C.green : C.white,
                            borderWidth: 1,
                            borderColor: active ? C.green : C.line,
                            alignItems: "center",
                          },
                          pressed && S.pressedSubtle,
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "800",
                            color: active ? C.white : C.ink,
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {kr(opt.monthly)}/{tr("mnd", "mo")}
                        </Text>
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: "700",
                            color: active ? "rgba(255,255,255,0.82)" : C.muted,
                            marginTop: 1,
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {fmtPct(opt.shareOfSurplusPct, locale)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text
                  style={{
                    fontSize: 12,
                    color: C.ink,
                    marginTop: 8,
                    lineHeight: 17,
                  }}
                >
                  {activeSuggestion.monthsToGoal !== null
                    ? tr(
                        `Med ${kr(activeSuggestion.monthly)}/mnd nås målbeløpet på ca. ${durationText(activeSuggestion.monthsToGoal, locale)} (uten renter/avkastning).`,
                        `At ${kr(activeSuggestion.monthly)}/mo, contributions reach the target in about ${durationText(activeSuggestion.monthsToGoal, locale)} (excluding interest/returns).`,
                      )
                    : tr(
                        `Tilsvarer ${fmtPct(activeSuggestion.shareOfSurplusPct, locale)} av registrert overskudd per måned.`,
                        `Equals ${fmtPct(activeSuggestion.shareOfSurplusPct, locale)} of your recorded monthly surplus.`,
                      )}
                </Text>
                <Pressable
                  onPress={() => {
                    onSetMonthly(activeSuggestion.monthly);
                    setShowPausedSuggestions(false);
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    S.primarySmall,
                    { marginTop: 9 },
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Text style={S.primaryText}>
                    {isBusiness
                      ? tr(
                          `Sett fast avsetning til ${kr(activeSuggestion.monthly)}/mnd`,
                          `Set monthly transfer to ${kr(activeSuggestion.monthly)}/mo`,
                        )
                      : tr(
                          `Sett fast sparing til ${kr(activeSuggestion.monthly)}/mnd`,
                          `Set monthly saving to ${kr(activeSuggestion.monthly)}/mo`,
                        )}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}

        {!isZeroMonthly && !isCompleted && hasTarget ? (
          <View
            style={[
              S.goalForecast,
              { backgroundColor: tintedInnerSurface },
            ]}
          >
            <Ionicons
              name="time-outline"
              size={18}
              color={progressColors?.accent ?? C.green}
            />
            <Text
              style={[
                S.goalForecastText,
                { color: progressColors?.badgeText ?? C.green },
              ]}
            >
              {forecast}
            </Text>
          </View>
        ) : null}

        {planText && !isZeroMonthly && !isCompleted ? (
          <View
            style={[
              S.goalPlan,
              progressColors
                ? { backgroundColor: tintedInnerSurface, borderColor: progressColors.border }
                : null,
            ]}
          >
            <Ionicons
              name={
                scaledMonthly >= Number(requiredMonthly || 0)
                  ? "checkmark-circle-outline"
                  : "calculator-outline"
              }
              size={18}
              color={C.green}
            />
            <Text style={S.goalPlanText}>{planText}</Text>
          </View>
        ) : null}

        {sortedHistory.length > 0 ? (
          <SavingsHistoryChart entries={sortedHistory} share={share} />
        ) : null}

        <Pressable
          onPress={() => {
            setShowExtra((v) => {
              const next = !v;
              if (next) {
                setBalanceInput(
                  goal.saved > 0
                    ? groupDigits(String(Math.round(goal.saved)))
                    : "",
                );
                setBalanceDate(dateText(new Date()));
                setShowBalanceDatePicker(false);
                setDepositInput(
                  groupDigits(
                    String(
                      Math.max(
                        defaultPreset,
                        Math.round(goal.monthly || defaultPreset * 2),
                      ),
                    ),
                  ),
                );
              }
              return next;
            });
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded: showExtra }}
          style={({ pressed }) => [
            S.extraToggle,
            progressColors ? { backgroundColor: tintedToggleSurface } : null,
            pressed && S.pressedSubtle,
          ]}
        >
          <Text style={S.extraToggleText}>
            {showExtra
              ? tr("Skjul oppdatering", "Hide update")
              : isBusiness
                ? tr("Oppdater saldo / overføring", "Update balance / transfer")
                : tr(
                    "Oppdater beholdning / innbetaling",
                    "Update balance / deposit",
                  )}
          </Text>
          <Ionicons
            name={showExtra ? "chevron-up" : "chevron-down"}
            size={17}
            color={C.green}
          />
        </Pressable>

        {showExtra ? (
          <View
            style={[
              S.sliderBox,
              progressColors ? { backgroundColor: tintedInnerSurface } : null,
            ]}
          >
            <View
              style={{
                flexDirection: "row",
                backgroundColor: C.bg,
                borderRadius: 11,
                padding: 3,
                gap: 4,
                marginBottom: 10,
                borderWidth: 1,
                borderColor: C.cardHairline,
              }}
            >
              <Pressable
                onPress={() => setDrawerMode("balance")}
                accessibilityRole="button"
                accessibilityState={{ selected: drawerMode === "balance" }}
                style={({ pressed }) => [
                  {
                    flex: 1,
                    paddingVertical: 7,
                    paddingHorizontal: 8,
                    borderRadius: 8,
                    alignItems: "center",
                    backgroundColor:
                      drawerMode === "balance" ? C.white : "transparent",
                  },
                  pressed && S.pressedSubtle,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 12,
                    fontWeight: drawerMode === "balance" ? "800" : "600",
                    color: drawerMode === "balance" ? C.green : C.sub,
                  }}
                >
                  {isBusiness
                    ? tr("Oppdater saldo", "Update balance")
                    : tr("Oppdater beholdning", "Update balance")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setDrawerMode("deposit")}
                accessibilityRole="button"
                accessibilityState={{ selected: drawerMode === "deposit" }}
                style={({ pressed }) => [
                  {
                    flex: 1,
                    paddingVertical: 7,
                    paddingHorizontal: 8,
                    borderRadius: 8,
                    alignItems: "center",
                    backgroundColor:
                      drawerMode === "deposit" ? C.white : "transparent",
                  },
                  pressed && S.pressedSubtle,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 12,
                    fontWeight: drawerMode === "deposit" ? "800" : "600",
                    color: drawerMode === "deposit" ? C.green : C.sub,
                  }}
                >
                  {isBusiness
                    ? tr("Ekstra overføring", "Extra transfer")
                    : tr("Ekstra innbetaling", "Extra deposit")}
                </Text>
              </Pressable>
            </View>

            {drawerMode === "balance" ? (
              <>
                <Text style={[S.cardSub, { marginBottom: 8 }]}>
                  {tr(
                    "Legg inn ny total beholdning for en dato, så oppdateres utviklingsgrafen automatisk.",
                    "Record the total balance for a date to automatically update the progress chart.",
                  )}
                </Text>
                <TextInput
                  value={balanceInput}
                  onChangeText={(v) => setBalanceInput(groupDigits(v))}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                  onSubmitEditing={submitBalanceSnapshot}
                  placeholder={tr("Ny beholdning", "New balance")}
                  placeholderTextColor={C.muted}
                  style={[S.input, { marginBottom: 4 }]}
                />
                <FormDateField
                  label={tr("Dato", "Date")}
                  value={balanceDate}
                  placeholder={dateText(new Date())}
                  accessibilityLabel={tr(
                    "Velg dato for beholdning",
                    "Choose balance date",
                  )}
                  open={showBalanceDatePicker}
                  onOpen={() => setShowBalanceDatePicker(true)}
                  onClose={() => setShowBalanceDatePicker(false)}
                  onChange={(d) => setBalanceDate(d)}
                />
                <Pressable
                  onPress={submitBalanceSnapshot}
                  disabled={!hasBalanceInput || !onRecordBalance}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    S.primarySmall,
                    { marginTop: 8 },
                    (!hasBalanceInput || !onRecordBalance) && { opacity: 0.5 },
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Text style={S.primaryText}>
                    {hasBalanceInput
                      ? tr(
                          `Lagre ${kr(parsedBalance)} (${balanceDate})`,
                          `Save ${kr(parsedBalance)} (${balanceDate})`,
                        )
                      : tr("Lagre beholdning", "Save balance")}
                  </Text>
                </Pressable>

                {sortedHistory.length > 0 ? (
                  <View
                    style={{
                      marginTop: 12,
                      paddingTop: 10,
                      borderTopWidth: 1,
                      borderTopColor: C.cardHairline,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "800",
                        letterSpacing: 0.5,
                        textTransform: "uppercase",
                        color: C.muted,
                        marginBottom: 6,
                      }}
                    >
                      {tr("Registrert historikk", "Recorded history")} (
                      {sortedHistory.length})
                    </Text>
                    {[...sortedHistory].reverse().map((snap) => (
                      <View
                        key={snap.id}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          paddingVertical: 5,
                          gap: 8,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12.5,
                            color: C.sub,
                            fontWeight: "600",
                          }}
                        >
                          {snap.date}
                        </Text>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 13,
                              fontWeight: "800",
                              color: C.ink,
                            }}
                          >
                            {kr(Math.round(snap.amount * ratio))}
                          </Text>
                          {onDeleteBalanceSnapshot ? (
                            <Pressable
                              onPress={() => onDeleteBalanceSnapshot(snap.id)}
                              hitSlop={8}
                              accessibilityRole="button"
                              accessibilityLabel={tr(
                                "Slett historikkpunkt",
                                "Delete history entry",
                              )}
                              style={({ pressed }) => [
                                { padding: 4 },
                                pressed && S.pressedSubtle,
                              ]}
                            >
                              <Ionicons
                                name="trash-outline"
                                size={15}
                                color={C.muted}
                              />
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            ) : (
              <>
                {share < 100 ? (
                  <Text style={S.cardSub}>
                    {isBusiness
                      ? tr(
                          "Overføringen legges til hele kontoen.",
                          "Transfers apply to the full account balance.",
                        )
                      : tr(
                          "Innbetalingen legges til hele sparemålet.",
                          "Deposits apply to the full savings goal.",
                        )}
                  </Text>
                ) : null}
                <View style={S.extraChipsRow}>
                  {presets.map((preset) => (
                    <Pressable
                      key={preset}
                      onPress={() => {
                        update(preset);
                        setShowExtra(false);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`${tr("Legg til", "Add")} ${kr(preset)}`}
                      style={({ pressed }) => [
                        S.extraChip,
                        pressed && S.pressedSoft,
                      ]}
                    >
                      <Text style={S.extraChipText}>+{kr(preset)}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={depositInput}
                  onChangeText={(v) => setDepositInput(groupDigits(v))}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                  onSubmitEditing={submitCustomDeposit}
                  placeholder={tr("Eget beløp", "Custom amount")}
                  style={[S.input, { marginBottom: 8 }]}
                />
                <Pressable
                  onPress={submitCustomDeposit}
                  disabled={parsedDeposit <= 0}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isBusiness
                      ? tr("Registrer overføring", "Record transfer")
                      : tr("Registrer ekstra innbetaling", "Record extra deposit")
                  }
                  style={({ pressed }) => [
                    S.primarySmall,
                    parsedDeposit <= 0 && { opacity: 0.5 },
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Text style={S.primaryText}>
                    {isBusiness
                      ? tr(
                          `Registrer ${parsedDeposit > 0 ? kr(parsedDeposit) : "overføring"}`,
                          `Add ${parsedDeposit > 0 ? kr(parsedDeposit) : "transfer"}`,
                        )
                      : tr(
                          `Registrer ${parsedDeposit > 0 ? kr(parsedDeposit) : "innbetaling"}`,
                          `Add ${parsedDeposit > 0 ? kr(parsedDeposit) : "deposit"}`,
                        )}
                  </Text>
                </Pressable>
              </>
            )}

            {goal.monthly > 0 && onSetMonthly ? (
              <Pressable
                onPress={() => {
                  onSetMonthly(0);
                  setShowExtra(false);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [
                  {
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    marginTop: 12,
                    paddingVertical: 9,
                    borderRadius: 11,
                    borderWidth: 1,
                    borderColor: C.line,
                    backgroundColor: C.white,
                  },
                  pressed && S.pressedSubtle,
                ]}
              >
                <Ionicons
                  name="pause-circle-outline"
                  size={16}
                  color={C.sub}
                />
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: "700",
                    color: C.sub,
                  }}
                >
                  {isBusiness
                    ? tr(
                        "Sett fast avsetning på pause (0 kr/mnd)",
                        "Pause monthly transfer (0/mo)",
                      )
                    : tr(
                        "Sett fast sparing på pause (0 kr/mnd)",
                        "Pause monthly saving (0/mo)",
                      )}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}
