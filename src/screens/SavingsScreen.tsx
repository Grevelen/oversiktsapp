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
import { fmtPct, groupDigits, kr, num } from "../domain/formatters";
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
import { GroupLinkModal } from "../components/GroupLinkModal";
import {
  LinkedGroupCard,
  type OrganizationProps,
} from "../components/LinkedGroupCard";

const QUICK_DEPOSIT_PRESETS = [500, 1000, 2500, 5000];
const BUSINESS_DEPOSIT_PRESETS = [5000, 10000, 25000, 50000];

export function SavingsScreen({
  annual,
  personFilter,
  onResetPersonFilter,
  goals,
  people,
  monthlyOperatingExpense = 0,
  organization,
  add,
  del,
  edit,
  update,
}: {
  annual: boolean;
  personFilter: PersonFilter;
  onResetPersonFilter: () => void;
  goals: Goal[];
  people: Person[];
  monthlyOperatingExpense?: number;
  organization: OrganizationProps;
  add: () => void;
  del: (id: string, title: string) => void;
  edit: (id: string) => void;
  update: (id: string, amount: number) => void;
}) {
  const { tr, trCat, trGoalCat, locale, isBusiness } = useI18n();
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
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

  const renderGoalCard = ({ goal: g, share }: { goal: Goal; share: number }) => (
    <GoalCard
      key={g.id}
      annual={annual}
      goal={g}
      share={share}
      peopleTag={
        formatSplitsSummary(g.splits, people) ||
        (people.length > 0 && isSharedItem(g.splits, validPersonIds)
          ? tr("Felles", "Shared")
          : "")
      }
      del={() => del(g.id, trCat(g.name))}
      edit={() => edit(g.id)}
      update={(n) => update(g.id, n)}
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
  peopleTag,
  del,
  edit,
  update,
}: {
  goal: Goal;
  annual: boolean;
  share: number;
  peopleTag: string;
  del: () => void;
  edit: () => void;
  update: (n: number) => void;
}) {
  const { tr, trCat, trGoalCat, isBusiness } = useI18n();
  const presets = isBusiness ? BUSINESS_DEPOSIT_PRESETS : QUICK_DEPOSIT_PRESETS;
  const defaultPreset = isBusiness ? 5000 : 500;
  const [depositInput, setDepositInput] = useState(
    groupDigits(
      String(Math.max(defaultPreset, Math.round(goal.monthly || defaultPreset * 2))),
    ),
  );
  const [showExtra, setShowExtra] = useState(false);

  const displayName = trCat(goal.name);
  const ratio = share / 100;
  const scaledMonthly = goal.monthly * ratio;
  const scaledSaved = Math.round(goal.saved * ratio);
  const scaledTarget = Math.round(goal.target * ratio);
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

  const parsedDeposit = num(depositInput);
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
              {fmtPct(pct)}
              {goal.monthly > 0
                ? ` • ${
                    isBusiness
                      ? tr("inngår i Resultat", "included in Result")
                      : tr("lagt til i budsjettet", "included in budget")
                  }`
                : ""}
            </Text>
          </>
        ) : goal.monthly > 0 ? (
          <Text style={S.cardSub}>
            {isBusiness
              ? tr("Inngår i Resultat", "Included in Result")
              : tr("Lagt til i budsjettet", "Included in budget")}
          </Text>
        ) : null}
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
        {planText ? (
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
        <Pressable
          onPress={() => {
            setShowExtra((v) => {
              const next = !v;
              if (next) {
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
              ? isBusiness
                ? tr("Skjul overføring", "Hide transfer")
                : tr("Skjul ekstra innbetaling", "Hide extra deposit")
              : isBusiness
                ? tr("Registrer overføring / innskudd", "Record transfer / deposit")
                : tr("Legg til ekstra innbetaling", "Add extra deposit")}
          </Text>
          <Ionicons
            name={showExtra ? "chevron-up" : "chevron-down"}
            size={17}
            color={C.green}
          />
        </Pressable>
        {showExtra ? (
          <View style={S.sliderBox}>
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
          </View>
        ) : null}
      </View>
    </View>
  );
}
