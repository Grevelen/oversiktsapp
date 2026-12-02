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
  buildCombinedSavingsHistory,
  calculateSavingsSuggestions,
  computeBalanceTrend,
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

  const mult = annual ? 12 : 1;

  const displayEntries = useMemo(
    () =>
      buildDisplayEntries({
        items: filteredGoals,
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
      filteredGoals,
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
        filteredGoals.filter((x) => x.goal.category === category),
      );
      if (list.length > 0) {
        out.push({ category, items: list });
      }
    }
    return out;
  }, [groupByCategory, groups, filteredGoals, sort, people, locale]);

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
    onReorder: (nextOrder) =>
      organization.onUpdateCustomOrder("goal", nextOrder, true),
    onMerge: (source, target) => {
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

  return (
    <>
      {isBusiness && monthlyTotal === 0 && savedTotal > 0 ? (
        <View style={S.summary}>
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
      ) : (
        <Summary
          annual={annual}
          kicker={
            isBusiness
              ? tr(
                  "AVSETNINGER OG LIKVIDITET",
                  "RESERVES & LIQUIDITY",
                )
              : tr("FAST SPARING", "FIXED SAVINGS")
          }
          monthlyAmount={monthlyTotal}
          detail={
            isBusiness
              ? businessSummaryDetail
              : tr(
                  `${kr(Math.round(savedTotal))} satt inn totalt`,
                  `${kr(Math.round(savedTotal))} saved in total`,
                )
          }
        />
      )}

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
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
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
            <SavingsHistoryChart
              entries={combinedHistory}
              height={128}
            />
          ) : null}
        </View>
      ) : null}

      <Section
        title={
          isBusiness
            ? tr("Kontoer, buffer og avsetninger", "Accounts, reserves & goals")
            : tr("Sparing og investering", "Savings & investments")
        }
        action={tr("Legg til", "Add")}
        onPress={add}
      />
      {filteredGoals.length > 1 ? (
        <SortControl
          value={sort}
          setValue={handleSortChange}
          showPersonSort={people.length > 0}
          kind="amount"
          onLinkItems={() => {
            setEditingGroup(null);
            setLinkModalOpen(true);
          }}
        />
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
                : tr("Ingen sparemål ennå", "No savings goals yet")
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
                    "Opprett en buffer, et sparemål eller fast fondssparing for å følge utviklingen.",
                    "Create an emergency fund, savings goal, or recurring investment to track your progress.",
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
                : tr("Opprett sparemål", "Create savings goal")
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
      String(Math.max(defaultPreset, Math.round(goal.monthly || defaultPreset * 2))),
    ),
  );
  const [balanceInput, setBalanceInput] = useState(
    goal.saved > 0 ? groupDigits(String(Math.round(goal.saved))) : "",
  );
  const [balanceDate, setBalanceDate] = useState(dateText(new Date()));
  const [showBalanceDatePicker, setShowBalanceDatePicker] = useState(false);
  const [drawerMode, setDrawerMode] = useState<"balance" | "deposit">("balance");
  const [showExtra, setShowExtra] = useState(false);
  const [selectedSuggestionIdx, setSelectedSuggestionIdx] = useState<number | null>(
    null,
  );

  const displayName = trCat(goal.name);
  const ratio = share / 100;
  const scaledMonthly = goal.monthly * ratio;
  const scaledSaved = Math.round(goal.saved * ratio);
  const scaledTarget = Math.round(goal.target * ratio);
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

  const suggestions = useMemo(
    () =>
      isZeroMonthly
        ? calculateSavingsSuggestions({
            remaining: Math.max(0, goal.target - goal.saved),
            hasTarget: usesTarget && hasTarget,
            monthlySurplus,
            requiredMonthly,
          })
        : [],
    [
      isZeroMonthly,
      goal.target,
      goal.saved,
      usesTarget,
      hasTarget,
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
  const metaParts = [
    trGoalCat(goal.category),
    shareHint || peopleTag || null,
    goal.targetDate || null,
  ].filter(Boolean);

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
    <View style={S.goal}>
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
          <Ionicons name={goalIcon(goal)} size={30} color={C.green} />
          <View style={S.flex}>
            <Text style={S.goalFallbackTitle}>{displayName}</Text>
            <Text style={S.cardSub}>{metaParts.join(" • ")}</Text>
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
      <View style={S.goalBody}>
        {isZeroMonthly ? (
          usesTarget && hasTarget ? (
            <>
              <Text style={S.goalMonthly}>
                {remaining <= 0
                  ? `${tr("Målet er nådd", "Goal reached")} • ${fmtPct(Math.min(100, pct), locale)}`
                  : `${fmtPct(pct, locale)} ${tr("spart", "saved")}`}
              </Text>
              <Text style={S.goalSaved}>
                {kr(scaledSaved)}
                <Text style={S.goalTarget}>
                  {" "}
                  {tr("av", "of")} {kr(scaledTarget)}
                </Text>
                {remaining > 0 ? (
                  <Text style={S.goalTarget}>
                    {" · "}
                    {kr(Math.round(remaining))} {tr("gjenstår", "left")}
                  </Text>
                ) : null}
              </Text>
              <Progress val={Math.min(100, pct)} />
              <Text style={S.cardSub}>
                {isBusiness
                  ? tr(
                      "Ingen fast månedlig avsetning",
                      "No recurring monthly transfer",
                    )
                  : tr(
                      "Ingen fast månedlig sparing",
                      "No fixed monthly saving",
                    )}
              </Text>
            </>
          ) : (
            <>
              <Text style={S.goalMonthly}>
                {isBusiness
                  ? tr("Saldo", "Balance")
                  : tr("Beholdning", "Balance")}
                : {kr(scaledSaved)}
              </Text>
              <Text style={S.cardSub}>
                {isBusiness
                  ? tr(
                      "Ingen fast månedlig avsetning",
                      "No recurring monthly transfer",
                    )
                  : tr(
                      "Ingen fast månedlig sparing",
                      "No fixed monthly saving",
                    )}
              </Text>
            </>
          )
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
                : tr("Totalt satt inn", "Total saved")}
              : {kr(scaledSaved)}
              {usesTarget && hasTarget ? (
                <Text style={S.goalTarget}>
                  {" "}
                  {tr("av", "of")} {kr(scaledTarget)}
                </Text>
              ) : null}
            </Text>
            {usesTarget && hasTarget ? (
              <>
                <Progress val={Math.min(100, pct)} />
                <Text style={S.cardSub}>
                  {fmtPct(pct, locale)}
                  {` • ${
                    isBusiness
                      ? tr("inngår i Resultat", "included in Result")
                      : tr("lagt til i budsjettet", "included in budget")
                  }`}
                </Text>
              </>
            ) : (
              <Text style={S.cardSub}>
                {isBusiness
                  ? tr("Inngår i Resultat", "Included in Result")
                  : tr("Lagt til i budsjettet", "Included in budget")}
              </Text>
            )}
          </>
        )}

        {isZeroMonthly ? (
          remaining <= 0 && usesTarget && hasTarget ? (
            <View style={S.goalForecast}>
              <Ionicons
                name="checkmark-circle-outline"
                size={18}
                color={C.green}
              />
              <Text style={S.goalForecastText}>
                {tr("Målet er nådd", "Goal reached")}
              </Text>
            </View>
          ) : suggestions.length > 0 && activeSuggestion && onSetMonthly ? (
            <View
              style={{
                marginTop: 10,
                padding: 12,
                borderRadius: 14,
                backgroundColor: C.pale,
                borderWidth: 1,
                borderColor: "rgba(12, 98, 78, 0.16)",
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Ionicons
                  name="calculator-outline"
                  size={16}
                  color={C.green}
                />
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: "800",
                    color: C.green,
                  }}
                >
                  {tr(
                    "Regneeksempler fra budsjettet",
                    "Examples from your budget",
                  )}
                </Text>
              </View>
              <Text
                style={{
                  fontSize: 12,
                  color: C.sub,
                  marginTop: 4,
                  lineHeight: 17,
                }}
              >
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
                      `Med ${kr(activeSuggestion.monthly)}/mnd utgjør innbetalingene målbeløpet på ca. ${durationText(activeSuggestion.monthsToGoal, locale)} (uten renter/avkastning).`,
                      `At ${kr(activeSuggestion.monthly)}/mo, contributions reach the target in about ${durationText(activeSuggestion.monthsToGoal, locale)} (excluding interest/returns).`,
                    )
                  : tr(
                      `Tilsvarer ${fmtPct(activeSuggestion.shareOfSurplusPct, locale)} av registrert overskudd per måned.`,
                      `Equals ${fmtPct(activeSuggestion.shareOfSurplusPct, locale)} of your recorded monthly surplus.`,
                    )}
              </Text>
              <Pressable
                onPress={() => onSetMonthly(activeSuggestion.monthly)}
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
              <Text
                style={{
                  fontSize: 10.5,
                  color: C.muted,
                  marginTop: 7,
                  lineHeight: 15,
                }}
              >
                {goal.category === "Fond"
                  ? tr(
                      "Kun regneeksempel basert på dine tall. Fondsverdier svinger — avkastning, risiko og gebyrer er ikke medregnet.",
                      "Calculation example based on your figures only. Fund values fluctuate — returns, risk, and fees are not included.",
                    )
                  : tr(
                      "Regneeksempel basert kun på tallene du har lagt inn. Du velger beløp selv.",
                      "Calculation example based solely on the figures you entered. You choose the amount yourself.",
                    )}
              </Text>
            </View>
          ) : (
            <View style={S.goalForecast}>
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={C.green}
              />
              <Text style={S.goalForecastText}>
                {tr(
                  "Ingen ledig sum i budsjettet denne måneden. Oppdater beholdningen eller legg til innbetaling under.",
                  "No remaining surplus in this month's budget. Update the balance or add a deposit below.",
                )}
              </Text>
            </View>
          )
        ) : (
          <View style={S.goalForecast}>
            <Ionicons
              name={
                remaining <= 0 && usesTarget && hasTarget
                  ? "checkmark-circle-outline"
                  : "time-outline"
              }
              size={18}
              color={C.green}
            />
            <Text style={S.goalForecastText}>{forecast}</Text>
          </View>
        )}

        {planText && !isZeroMonthly ? (
          <View style={S.goalPlan}>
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
          style={({ pressed }) => [S.extraToggle, pressed && S.pressedSubtle]}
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
          <View style={S.sliderBox}>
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
          </View>
        ) : null}
      </View>
    </View>
  );
}
